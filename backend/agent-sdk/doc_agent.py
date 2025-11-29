from __future__ import annotations

import asyncio
import io
import json
import os
import sys
from pathlib import Path
from typing import Optional

# Windows 上强制使用 UTF-8 编码，避免中文乱码
if sys.platform == "win32":
    sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8", errors="replace")
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

# 确保脚本所在目录在 Python 路径中（无论从哪个工作目录调用）
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

#
# Optional local configuration
# ----------------------------
# If backend/agent-sdk/local_config.py exists, we treat it as a LOCAL-ONLY
# config (not committed to Git) that can provide API keys.
# This allows developers to "hard-code" their own key locally without
# affecting other environments.
#
# 支持的配置项:
#   GOOGLE_API_KEY   - Gemini 模型的 API Key
#   OPENAI_API_KEY   - OpenAI 模型的 API Key
#   OPENAI_BASE_URL  - OpenAI API 的 Base URL（可选，用于兼容 API）
#   USE_MODEL        - 使用的模型提供商: "gemini" 或 "openai"（默认 "gemini"）
#
GOOGLE_API_KEY: Optional[str] = None
OPENAI_API_KEY: Optional[str] = None
OPENAI_BASE_URL: Optional[str] = None
USE_MODEL: str = "gemini"  # 默认使用 Gemini

try:  # pragma: no cover - optional local config
    # 尝试相对导入（作为包的一部分导入时）
    from .local_config import GOOGLE_API_KEY  # type: ignore[attr-defined,import-not-found]
except ImportError:
    try:
        # 直接运行脚本时使用绝对导入
        from local_config import GOOGLE_API_KEY  # type: ignore[import-not-found,no-redef]
    except ImportError:
        pass

# 尝试导入 OpenAI 配置
try:  # pragma: no cover - optional local config
    from .local_config import OPENAI_API_KEY  # type: ignore[attr-defined,import-not-found]
except ImportError:
    try:
        from local_config import OPENAI_API_KEY  # type: ignore[import-not-found,no-redef]
    except ImportError:
        pass

try:  # pragma: no cover - optional local config
    from .local_config import OPENAI_BASE_URL  # type: ignore[attr-defined,import-not-found]
except ImportError:
    try:
        from local_config import OPENAI_BASE_URL  # type: ignore[import-not-found,no-redef]
    except ImportError:
        pass

try:  # pragma: no cover - optional local config
    from .local_config import USE_MODEL  # type: ignore[attr-defined,import-not-found]
except ImportError:
    try:
        from local_config import USE_MODEL  # type: ignore[import-not-found,no-redef]
    except ImportError:
        pass

# Set API keys into environment
if GOOGLE_API_KEY:
    os.environ.setdefault("GOOGLE_API_KEY", GOOGLE_API_KEY)
if OPENAI_API_KEY:
    os.environ.setdefault("OPENAI_API_KEY", OPENAI_API_KEY)

from docx import Document
from google.adk.agents import LlmAgent
from google.adk.models.google_llm import Gemini
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.adk.memory import InMemoryMemoryService
from google.adk.tools import load_memory
from google.genai import types


# 注意：由于 LlmAgent 类来自 google.adk.agents 包，
# ADK 会推断 app_name 应为 "agents"。如果使用其他名称，
# 会导致 session 查找失败。
APP_NAME = "agents"

_session_service = InMemorySessionService()
_memory_service = InMemoryMemoryService()

_retry_config = types.HttpRetryOptions(
    attempts=5,
    exp_base=7,
    initial_delay=1,
    http_status_codes=[429, 500, 503, 504],
)


def _get_model():
    """
    根据配置返回对应的模型实例。
    
    支持:
    - Gemini (默认): 使用 Google Gemini 模型
    - OpenAI: 通过 LiteLLM 使用 OpenAI 兼容的模型
    """
    model_type = USE_MODEL.lower() if USE_MODEL else "gemini"
    
    if model_type == "openai":
        # 使用 OpenAI 模型（通过 LiteLLM）
        model_name = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        
        # 如果设置了自定义 base_url，需要配置 LiteLLM
        if OPENAI_BASE_URL:
            # 对于兼容 OpenAI API 的服务（如 Azure、本地部署等）
            # LiteLLM 使用 openai/ 前缀 + api_base 参数
            return LiteLlm(
                model=f"openai/{model_name}",
                api_base=OPENAI_BASE_URL,
            )
        else:
            # 标准 OpenAI API
            return LiteLlm(model=f"openai/{model_name}")
    else:
        # 默认使用 Gemini
        return Gemini(model="gemini-2.5-flash-lite", retry_options=_retry_config)


def _task_root(task_id: str) -> Path:
    """
    Resolve the root directory for a given task id.

    Layout (created by backend):
        backend/data/task/<task_id>/*.docx
    """
    # backend/agent-sdk/doc_agent.py -> backend/
    backend_root = Path(__file__).resolve().parents[1]
    return backend_root / "data" / "task" / task_id


def _find_task_docx(task_id: str) -> Optional[Path]:
    """Find the first .docx file under backend/data/task/<task_id>/."""
    root = _task_root(task_id)
    if not root.exists() or not root.is_dir():
        return None
    for p in sorted(root.iterdir()):
        if p.is_file() and p.suffix.lower() == ".docx":
            return p
    return None


def _read_docx_text(path: Path) -> str:
    """Extract plain text from a DOCX file."""
    doc = Document(str(path))
    parts: list[str] = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)
    return "\n".join(parts)


def _make_load_task_doc_tool(task_id: str):
    """
    Create a zero-arg tool function bound to a specific task id.

    This follows ADK function-tool best practices:
      - clear docstring
      - structured response with status + data
    """

    def load_task_doc() -> dict:
        """
        Loads the full DOCX document for the current task and returns its text.

        The document is expected to be located under:
            backend/data/task/<task_id>/*.docx

        Returns:
            On success:
                {
                    "status": "success",
                    "text": "<full-docx-text>",
                    "path": "<absolute-path>"
                }
            On failure:
                {
                    "status": "error",
                    "error_message": "<reason>"
                }
        """

        doc_path = _find_task_docx(task_id)
        if not doc_path:
            return {
                "status": "error",
                "error_message": (
                    f"未找到任务 {task_id} 对应的 DOCX 文件，请确认 "
                    f"'backend/data/task/{task_id}' 目录下存在 .docx 文件。"
                ),
            }

        try:
            text = _read_docx_text(doc_path)
        except Exception as exc:  # pragma: no cover - defensive
            return {
                "status": "error",
                "error_message": f"读取 DOCX 失败: {exc}",
            }

        return {
            "status": "success",
            "text": text,
            "path": str(doc_path),
        }

    return load_task_doc


def _create_doc_agent(task_id: str) -> LlmAgent:
    """
    Create an ADK LlmAgent that:
      - 具备 Memory（通过 load_memory 工具）
      - 能按需加载当前 task 的完整 DOCX 文本
      - 支持基于片段的问答，也支持直接对文档的通用问答（概括、总结等）
    """

    load_task_doc_tool = _make_load_task_doc_tool(task_id)

    instruction = """
你是一个面向 DOCX 技术文档的智能助手，能够回答关于文档的各种问题。

**工作模式**：
你可能会遇到两种情况：

1. **基于片段的问答**（用户提供了【DOCX 片段】）：
   - 片段是用户从原始文档中选中并截取的内容，**本身就是文档的一部分**
   - 当用户问"这个片段在文档其他地方出现过吗"等问题时：
     * "其他地方"是指**除了用户截取的这个位置之外**的地方
     * 只找到一次匹配 → "没有在其他地方出现"
     * 找到两次或更多 → "在其他地方也出现过"
   - 优先基于片段回答，必要时结合全文上下文

2. **直接的文档问答**（用户没有提供片段，直接提问）：
   - 用户可能直接询问文档内容，例如：
     * "总结一下这个文档"
     * "文档主要讲了什么？"
     * "帮我概括文档的要点"
     * "文档中提到了哪些关键概念？"
   - 对于这类问题，你**必须**先调用 `load_task_doc` 加载完整文档
   - 然后基于全文内容进行分析和回答

**使用工具的原则**：
1. 如果用户只提供了片段，且问题只需要片段本身就能回答 → 直接回答
2. 如果涉及以下情况，**必须**调用 `load_task_doc` 加载完整文档：
   - 用户没有提供片段，直接询问文档内容（总结、概括、主题等）
   - 片段在全文中的位置、出现次数、重复情况
   - 全文中与片段相关的其他段落、关联部分
   - 文档整体结构、前后文关系、上下文分析
   - 任何需要查看"全文"或"其他地方"的问题
3. 如果需要回顾之前的对话历史，可以调用 `load_memory` 工具

**回答要求**：
- 描述位置时使用自然语言（"在文档开头"、"在第三节"），而非行号
- 回答"出现次数"时，明确区分用户截取位置和其他位置
- 对于总结/概括类问题，提供清晰、结构化的回答
- 如果文档内容不足以回答问题，如实说明，不要编造内容
- 保持专业、准确、有条理
""".strip()

    agent = LlmAgent(
        name="docx_context_agent",
        model=_get_model(),  # 根据配置选择 Gemini 或 OpenAI
        description="DOCX 文档智能问答 Agent：支持基于片段的分析和直接文档问答（带 Memory）。",
        instruction=instruction,
        tools=[
            load_task_doc_tool,  # 加载当前 task 的完整 DOCX
            load_memory,  # 读取记忆（InMemoryMemoryService）
        ],
    )

    return agent


async def answer_question_with_snippet(
    task_id: str,
    session_id: str,
    user_id: str,
    snippet: str,
    question: str,
) -> str:
    """
    使用带 Memory 的 DOCX Agent 回答问题。

    参数：
        task_id:   任务 ID，对应 backend/data/task/<task_id>/ 下的 DOCX 文件。
        session_id: 会话 ID，用于在多轮对话中复用记忆。
        user_id:   用户 ID，用于区分不同用户的记忆空间。
        snippet:   用户从 DOCX 中截取的片段内容（可以为空，表示没有选中片段）。
        question:  用户的问题。

    返回：
        模型生成的最终答案文本（如果没有答案则可能为空字符串）。
    """

    agent = _create_doc_agent(task_id)

    runner = Runner(
        agent=agent,
        app_name=APP_NAME,
        session_service=_session_service,
        memory_service=_memory_service,
    )

    # 根据是否有 snippet 生成不同的 prompt
    has_snippet = snippet and snippet.strip()
    
    if has_snippet:
        # 基于片段的问答模式
        user_prompt = (
            "下面是用户从当前 DOCX 文档中**选中并截取**的一段原文内容，以及他基于该片段提出的问题。\n\n"
            "【DOCX 片段】（用户从文档中截取的原文）:\n"
            f"{snippet}\n\n"
            "【用户问题】:\n"
            f"{question}\n\n"
            "请注意：\n"
            "1. 这个片段本身就来自当前文档，所以它至少在文档中出现过一次（用户截取的位置）。\n"
            "2. 如果用户问到'其他地方'、'还有吗'、'出现过几次'等问题，请理解为：除了用户截取的这个位置之外，是否还有其他地方出现。\n"
            "3. 请结合片段本身，以及在需要时通过工具加载的整篇 DOCX 文本来进行分析和回答。"
        )
    else:
        # 直接文档问答模式
        user_prompt = (
            "用户想要了解当前 DOCX 文档的相关信息。\n\n"
            "【用户问题】:\n"
            f"{question}\n\n"
            "请注意：\n"
            "1. 用户没有提供特定的文档片段，这是一个关于整个文档的问题。\n"
            "2. 对于总结、概括、主题分析等问题，你需要先使用 `load_task_doc` 工具加载完整文档。\n"
            "3. 基于文档内容提供准确、结构化的回答。"
        )

    query_content = types.Content(
        role="user",
        parts=[types.Part(text=user_prompt)],
    )

    # 确保 session 存在（如果不存在则创建）
    existing_session = await _session_service.get_session(
        app_name=APP_NAME,
        user_id=user_id,
        session_id=session_id,
    )
    if existing_session is None:
        await _session_service.create_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=session_id,
        )

    final_answer: str = ""

    async for event in runner.run_async(
        user_id=user_id,
        session_id=session_id,
        new_message=query_content,
    ):
        if event.is_final_response() and event.content and event.content.parts:
            # 这里简单地取第一个 text 部分作为最终答案
            for part in event.content.parts:
                if getattr(part, "text", None):
                    final_answer = part.text

    # 将本轮会话写入 Memory，便于后续轮次回顾
    try:
        session = await _session_service.get_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=session_id,
        )
        await _memory_service.add_session_to_memory(session)
    except Exception:
        # Memory 写入失败不应影响主流程，静默忽略即可。
        pass

    return final_answer


def answer_question_with_snippet_sync(
    task_id: str,
    session_id: str,
    user_id: str,
    snippet: str,
    question: str,
) -> str:
    """
    同步封装，便于在非 async 环境（例如 Node.js 子进程）中直接调用。
    """

    return asyncio.run(
        answer_question_with_snippet(
            task_id=task_id,
            session_id=session_id,
            user_id=user_id,
            snippet=snippet,
            question=question,
        )
    )
#
# CLI 接口：支持从 stdin 读取 JSON，便于 Node.js 子进程直接调用。
#


def _main_from_stdin() -> int:
    """
    从 stdin 读取 JSON：
        {
          "task_id": "...",
          "session_id": "...",   # 可选，默认使用 task_id
          "user_id": "...",      # 可选，默认 "anonymous"
          "snippet": "...",
          "question": "..."
        }

    输出 JSON 到 stdout：
        { "answer": "..." }
        或
        { "error": "..." }
    """

    def _clean_unicode(s: str) -> str:
        """清理字符串中的非法 Unicode 字符（如 Windows 路径中的 surrogate 字符）"""
        if not s:
            return s
        return s.encode('utf-8', errors='replace').decode('utf-8')

    try:
        payload = json.load(sys.stdin)
    except Exception as exc:  # pragma: no cover - CLI 防御性代码
        error_msg = _clean_unicode(str(exc))
        print(json.dumps({"error": f"Invalid JSON input: {error_msg}"}, ensure_ascii=True))
        return 1

    task_id = payload.get("task_id")
    if not task_id:
        print(json.dumps({"error": "Missing 'task_id' in input JSON"}, ensure_ascii=True))
        return 1

    session_id = payload.get("session_id") or task_id
    user_id = payload.get("user_id") or "anonymous"
    # 清理输入中可能存在的非法 Unicode 字符
    snippet = _clean_unicode(payload.get("snippet") or "")
    question = _clean_unicode(payload.get("question") or "")

    try:
        answer = answer_question_with_snippet_sync(
            task_id=task_id,
            session_id=session_id,
            user_id=user_id,
            snippet=snippet,
            question=question,
        )
    except Exception as exc:  # pragma: no cover - CLI 防御性代码
        # 清理错误消息中的非法 Unicode 字符
        error_msg = str(exc).encode('utf-8', errors='replace').decode('utf-8')
        print(json.dumps({"error": f"Agent execution failed: {error_msg}"}, ensure_ascii=True))
        return 1

    # 清理 answer 中可能存在的非法 Unicode 字符（如 Windows 路径中的 surrogate 字符）
    if answer:
        answer = answer.encode('utf-8', errors='replace').decode('utf-8')
    print(json.dumps({"answer": answer}, ensure_ascii=True))
    return 0


if __name__ == "__main__":  # pragma: no cover - CLI 入口
    exit_code = _main_from_stdin()
    raise SystemExit(exit_code)
