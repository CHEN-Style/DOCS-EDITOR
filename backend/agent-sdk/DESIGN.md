## Agent SDK Design (backend/agent-sdk, English Overview)

This document describes the design of the **DOCX-aware Agent SDK** under `backend/agent-sdk/`: its responsibilities, internal architecture, and public APIs. It is primarily used as a Python sidecar for the Node.js backend.

---

### 1. Goals and Role

- **Role**: `agent-sdk` is an independent **Python subsystem** focused on:
  - Understanding DOCX documents;
  - Calling LLMs (Gemini or OpenAI-compatible via LiteLLM).
- **Goals**:
  - Provide the Node.js backend with a **stable, unified** document QA interface;
  - Support both **snippet-based QA** and **whole-document QA**;
  - Include **in-memory conversation history (Memory)** to support multi-turn dialogs;
  - Decouple business logic from concrete model providers (Gemini / OpenAI).
- **Out of scope**:
  - HTTP APIs, routing, authentication (owned by the Node.js backend);
  - Document upload and storage (backend prepares DOCX files under `backend/data/task/<task_id>`).

You can think of `agent-sdk` as an **“AI sidecar”** next to the Node.js backend: it understands DOCX files and talks to LLMs, exposing a small, stable interface (functions / CLI) to the rest of the system.

---

### 2. Directory Layout and Modules

```text
backend/agent-sdk/
  ├─ __init__.py          # Public entrypoint (answer_question_with_snippet)
  ├─ doc_agent.py         # Core implementation: model selection, DOCX tools, agent, CLI
  ├─ example_usage.py     # Local demo / debugging script
  ├─ local_config.py      # Local dev config (API keys etc., git-ignored)
  ├─ requirements.txt     # Python dependencies
  └─ DESIGN.md            # This design document (EN + CN)
```

- **`__init__.py`**
  - Exports `answer_question_with_snippet(...)` as the package-level main API:
    - `from agent_sdk import answer_question_with_snippet`
    - Makes the primary capability of this package explicit.

- **`doc_agent.py`** (core file)
  - Loads configuration and environment variables (Gemini / OpenAI keys, model choice);
  - Implements DOCX reading utilities (`python-docx`);
  - Constructs a Google ADK `LlmAgent` and `Runner`;
  - Provides both async and sync APIs:
    - `answer_question_with_snippet(...)` (async)
    - `answer_question_with_snippet_sync(...)` (sync wrapper)
  - Exposes a CLI entry (`_main_from_stdin`) for integration with a Node child process via `stdin/stdout`.

- **`example_usage.py`**
  - Demonstrates three typical flows:
    - Snippet-based QA;
    - Whole-document QA (no snippet);
    - Multi-turn conversation using Memory.
  - Useful for local testing without involving the Node backend.

- **`local_config.py`**
  - Local-only config file (ignored by Git) to store:
    - `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `USE_MODEL`, etc.

---

### 3. Dependencies and Tech Stack

`requirements.txt`:

```text
google-adk
python-docx
litellm
```

- **Google ADK (`google-adk`)**
  - Provides `LlmAgent`, `Runner`, `InMemorySessionService`, `InMemoryMemoryService`, `load_memory`, etc.;
  - Encapsulates LLM calls, tools, and session/memory management.

- **python-docx**
  - Reads `.docx` files and extracts plain text;
  - Wrapped by `_read_docx_text(path: Path) -> str`.

- **LiteLLM (`litellm`)**
  - Normalizes calls to OpenAI and OpenAI-compatible endpoints;
  - Used in `_get_model()` to build `LiteLlm` instances.

---

### 4. Model Selection and Config Loading

- Import from `local_config` (if present) and set environment variables (only when absent) for:
  - `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `USE_MODEL`.
- `_get_model()` chooses between:
  - `"gemini"` (default): `Gemini(model="gemini-2.5-flash-lite", retry_options=_retry_config)`;
  - `"openai"`: `LiteLlm(...)`, supporting:
    - Default OpenAI: `LiteLlm(model="openai/gpt-4o-mini")`;
    - Custom base URL: `LiteLlm(model="openai/<model>", api_base=OPENAI_BASE_URL)`.
- Uses `types.HttpRetryOptions` with exponential backoff (5 attempts, base 7) for status codes `[429, 500, 503, 504]`.

Design principle: **the Agent SDK hides model selection + retry details and exposes a single QA interface to callers**.

---

### 5. DOCX Task Layout Convention

The backend is responsible for storing the uploaded DOCX files. The Agent SDK relies on a simple convention:

```text
backend/data/task/<task_id>/*.docx
```

- `_task_root(task_id: str) -> Path`: maps `task_id` to `backend/data/task/<task_id>/`;
- `_find_task_docx(task_id: str) -> Optional[Path]`: finds the first `.docx` under that directory;
- `_read_docx_text(path: Path) -> str`: reads and concatenates non-empty paragraphs as plain text.

As long as the backend puts the document at the expected path and passes in the correct `task_id`, the Agent SDK will automatically locate and read the document.

---

### 6. Tools: `load_task_doc`

`_make_load_task_doc_tool(task_id: str)` creates a zero-argument tool function `load_task_doc()`:

- Behavior:
  - Locate the DOCX for the given `task_id`;
  - Load full text and return structured data.

- On success:

```json
{
  "status": "success",
  "text": "<full-docx-text>",
  "path": "<absolute-path>"
}
```

- On error:

```json
{
  "status": "error",
  "error_message": "..."
}
```

This follows ADK best practices for function tools:
- Simple signature (no parameters);
- Clear docstring to help the model understand when/how to call it;
- Unified `status` field for robust prompting.

---

### 7. Agent Construction: `_create_doc_agent(task_id)`

`_create_doc_agent(task_id: str) -> LlmAgent` builds the ADK `LlmAgent`:

- **Tools**
  - `load_task_doc_tool` to load the full DOCX for the current task;
  - `load_memory` to restore past conversation from `InMemoryMemoryService`.

- **Instruction design**
  - Explicitly distinguishes two modes:
    1. Snippet-based QA (user provides a snippet from the document);
    2. Whole-document QA (no snippet; e.g., “summarize the document”).
  - Clarifies semantics around “does this appear elsewhere?”:
    - The snippet **already appears at least once** (the selection);
    - The agent must search for **additional occurrences** when answering.
  - Specifies when `load_task_doc` must be used:
    - No snippet is provided;
    - Questions about document-wide structure, locations, counts, etc.

- **Agent config (simplified)**:

```python
agent = LlmAgent(
    name="docx_context_agent",
    model=_get_model(),
    description="DOCX QA agent: snippet-based and full-document QA with memory.",
    instruction=instruction,
    tools=[load_task_doc_tool, load_memory],
)
```

The system prompt encodes **when and how** to use tools, so the agent behaves correctly across different scenarios.

---

### 8. Public API: `answer_question_with_snippet`

#### 8.1 Async version

```python
async def answer_question_with_snippet(
    task_id: str,
    session_id: str,
    user_id: str,
    snippet: str,
    question: str,
) -> str:
    ...
```

- `task_id`: maps to `backend/data/task/<task_id>/*.docx`;
- `session_id`: identifies a multi-turn conversation (for Memory);
- `user_id`: separates memory between users;
- `snippet`: a piece of text from the DOCX (empty string = no snippet);
- `question`: the user’s question.

High-level flow:
1. Build the agent: `agent = _create_doc_agent(task_id)`;
2. Create `Runner` with `InMemorySessionService` and `InMemoryMemoryService`;
3. Build different prompts depending on whether `snippet` is empty or not;
4. Call `runner.run_async(...)`, stream events, and extract the final text response;
5. Save the session into Memory for future turns (best-effort; ignore failures).

#### 8.2 Sync wrapper

```python
def answer_question_with_snippet_sync(...) -> str:
    return asyncio.run(
        answer_question_with_snippet(...)
    )
```

This is convenient for non-async environments (e.g., Node child processes invoking `python -m` or a script) and exposes the same input/output contract.

---

### 9. CLI Entry and Node.js Integration

`doc_agent.py` includes `_main_from_stdin()` and a `__main__` guard so it can be run as a CLI:

- **stdin (JSON)**:

```json
{
  "task_id": "...",
  "session_id": "...",  // optional, defaults to task_id
  "user_id": "...",     // optional, defaults to "anonymous"
  "snippet": "...",
  "question": "..."
}
```

- **stdout (JSON)**:

```json
{ "answer": "..." }
// or
{ "error": "..." }
```

On Windows, stdin/stdout/stderr are wrapped with UTF-8 and the helper `_clean_unicode` replaces invalid characters so that JSON remains parseable. The Node backend can spawn this script as a child process, write JSON to stdin, and parse the resulting JSON from stdout.

---

### 10. Memory Model and Multi-turn Dialogs

- `InMemorySessionService`:
  - Manages session lifecycle;
  - Uses `app_name + user_id + session_id` as the key.
- `InMemoryMemoryService`:
  - Stores sessions into Memory after completion;
  - Provides the `load_memory` tool to load relevant history.

Current implementation is **in-process only**, suitable for a single backend process. For production or multi-instance deployments, it can be swapped out for Vertex AI Memory Bank or a custom persistent Memory backend.

---

### 11. Future Extensions

Potential directions:
- Richer document structure (headings, sections, numbering) for more precise answers;
- Pluggable Memory backends (Redis/DB/external service) for shared multi-instance memory;
- More tools: chapter-based loading, version diffing, suggestion generation, etc.;
- Better observability: logging prompts, tool usage, and responses for debugging.

---

The goal of this design is to encapsulate **model selection, DOCX processing, memory management, and tool orchestration** inside Python, while presenting a small, stable QA interface to the Node backend and leaving room for future evolution.

---

## Agent SDK 设计文档（backend/agent-sdk）

本设计文档说明 `backend/agent-sdk/` 目录下 **DOCX 感知型智能 Agent SDK** 的职责、内部架构与对外接口，方便前后端开发者以及未来扩展时参考。

---

### 1. 设计目标与角色定位

- **定位**：`agent-sdk` 是一个 **独立的 Python 子系统**，主要负责「理解 DOCX 文档 + 调用大模型（Gemini / OpenAI）」。
- **目标**：
  - 为 Node.js 后端提供一个 **稳定、统一** 的文档问答能力接口；
  - 支持 **基于片段** 和 **基于整篇文档** 的两种问答模式；
  - 内置 **记忆（Memory）**，支持多轮对话；
  - 与具体模型提供商解耦（Gemini / OpenAI 兼容）。
- **不负责的内容**：
  - HTTP 服务、路由、鉴权（由 Node.js 后端处理）；
  - 文档上传与存储（由 `backend` 负责，在 `backend/data/task/<task_id>` 中准备好 DOCX）。

可以把 `agent-sdk` 理解为：**“Node 后端身边的 AI sidecar”**，负责「看懂 DOCX + 调 LLM」，对上游暴露简单的函数/CLI 接口。

---

### 2. 目录结构与模块职责

```text
backend/agent-sdk/
  ├─ __init__.py          # 对外导出主入口（answer_question_with_snippet）
  ├─ doc_agent.py         # 核心实现：模型选择、DOCX 工具、Agent 构造、CLI
  ├─ example_usage.py     # 本地调试/演示脚本
  ├─ local_config.py      # 本地开发配置（API Key 等，已 .gitignore）
  ├─ requirements.txt     # Python 依赖
  └─ DESIGN.md            # 本设计文档
```

- **`__init__.py`**
  - 暴露 `answer_question_with_snippet(...)` 作为包级入口，便于：
    - `from agent_sdk import answer_question_with_snippet`（Python 内部使用）；
    - 清晰表明这个包的「主能力」是什么。

- **`doc_agent.py`**（核心文件）
  - 处理 **配置与环境变量**（Gemini / OpenAI key、模型选择）；
  - 构建 **DOCX 读取工具**（基于 `python-docx`）；
  - 构造基于 **Google ADK** 的 `LlmAgent` + `Runner`；
  - 实现 **异步/同步 API**：
    - `answer_question_with_snippet(...)`（async）
    - `answer_question_with_snippet_sync(...)`（sync）
  - 提供一个 **CLI 入口** `_main_from_stdin()`，支持通过 `stdin/stdout` 与 Node 子进程通信。

- **`example_usage.py`**
  - 演示三种典型使用方式：
    - 基于片段的问答；
    - 无片段的整文问答；
    - 利用 Memory 的多轮对话。
  - 方便开发者在不依赖 Node 后端的前提下 **本地验证 Agent 行为**。

- **`local_config.py`**
  - 本地开发用的配置文件，支持：
    - `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `USE_MODEL` 等。
  - 不会提交到 Git，避免泄露密钥。

---

### 3. 外部依赖与技术栈

`requirements.txt`:

```text
google-adk
python-docx
litellm
```

- **Google ADK (`google-adk`)**
  - 提供 `LlmAgent`, `Runner`, `InMemorySessionService`, `InMemoryMemoryService`, `load_memory` 等；
  - 封装了对大模型的调用流程、工具（tools）机制、Session / Memory 管理等。

- **python-docx**
  - 用于从 `.docx` 文件中提取纯文本；
  - 封装在 `_read_docx_text(path: Path) -> str` 辅助函数中。

- **LiteLLM (`litellm`)**
  - 为 OpenAI 及 OpenAI 兼容接口提供统一调用封装；
  - 在 `_get_model()` 中用于构造 `LiteLlm` 模型实例。

---

### 4. 模型选择与配置加载流程

核心逻辑集中在 `doc_agent.py` 顶部部分：

1. **本地配置覆盖环境变量**
   - 尝试从 `.local_config` 或 `local_config` 导入：
     - `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `USE_MODEL`
   - 如导入成功，则写入 `os.environ`（仅在环境变量缺失时）：
     - `os.environ.setdefault("GOOGLE_API_KEY", GOOGLE_API_KEY)`
     - `os.environ.setdefault("OPENAI_API_KEY", OPENAI_API_KEY)`

2. **模型选择函数 `_get_model()`**

   - 通过 `USE_MODEL` 决定使用哪类模型：
     - `"gemini"`（默认）：返回 `Gemini(model="gemini-2.5-flash-lite", retry_options=_retry_config)`
     - `"openai"`：返回 `LiteLlm(...)`，支持：
       - 标准 OpenAI：`LiteLlm(model="openai/gpt-4o-mini")`
       - 自定义 Base URL：`LiteLlm(model="openai/<model>", api_base=OPENAI_BASE_URL)`

3. **重试策略**

   - 使用 `types.HttpRetryOptions`：
     - `attempts=5`
     - `exp_base=7`
     - 针对状态码 `[429, 500, 503, 504]` 进行指数退避重试；
   - 减少短暂网络/限流故障对上游的影响。

整体思路：**Agent SDK 内部自处理「选哪个模型」和「怎么重试」的问题，对外只暴露统一的问答接口。**

---

### 5. DOCX 任务与文件布局约定

Agent SDK 不负责上传 / 存储文档，而是约定 **后端预先在固定路径准备好 DOCX**：

```text
backend/data/task/<task_id>/*.docx
```

相关辅助函数：

- `_task_root(task_id: str) -> Path`
  - 将 `task_id` 映射为任务根目录：`backend/data/task/<task_id>/`。

- `_find_task_docx(task_id: str) -> Optional[Path]`
  - 在上述目录下查找第一个 `.docx` 文件；
  - 若目录不存在或没有 `.docx`，返回 `None`。

- `_read_docx_text(path: Path) -> str`
  - 使用 `python-docx` 读取文档；
  - 遍历 `doc.paragraphs`，按段落拼接非空行，返回纯文本字符串。

> 通过这种约定，Node 后端只需负责「把用户上传的 DOCX 放在指定目录，并传入对应的 `task_id`」，Agent SDK 即可自动找到并读取文档内容。

---

### 6. 工具（Tools）设计：`load_task_doc`

`_make_load_task_doc_tool(task_id: str)` 会生成一个 **零参数的工具函数** `load_task_doc()`：

- 行为：
  - 根据 `task_id` 自动查找 DOCX；
  - 读取全文，返回结构化结果。

- 返回格式（成功）：

```json
{
  "status": "success",
  "text": "<full-docx-text>",
  "path": "<absolute-path>"
}
```

- 返回格式（错误）：

```json
{
  "status": "error",
  "error_message": "..."
}
```

设计要点：

- 符合 ADK 对「函数工具」的最佳实践：
  - 简单的零参数签名；
  - 清晰的 docstring，便于模型理解工具用途；
  - 统一的 `status` 字段，便于在 prompt 中要求模型检查状态。

---

### 7. Agent 构造：`_create_doc_agent(task_id)`

`_create_doc_agent(task_id: str) -> LlmAgent` 负责构建真正的 ADK `LlmAgent`：

- **工具注入**
  - `load_task_doc_tool`：加载当前任务的完整 DOCX 文本；
  - `load_memory`：从 `InMemoryMemoryService` 中读取历史会话。

- **指令（instruction）设计要点**
  - 明确区分两种工作模式：
    1. **基于片段的问答**：用户提供一个来自文档的片段；
    2. **整文问答**：用户直接问“总结文档”等，不提供片段。
  - 对「出现次数」的解释非常具体：
    - 至少出现一次 = 用户截取的位置；
    - 需要判断「是否在其他位置也出现」时，必须查找文档中的 **额外出现**。
  - 明确说明 **何时必须调用 `load_task_doc`**：
    - 用户没有提供片段；
    - 涉及全文结构、位置、出现次数等问题。

- **Agent 配置**

```python
agent = LlmAgent(
    name="docx_context_agent",
    model=_get_model(),  # Gemini 或 OpenAI
    description="DOCX 文档智能问答 Agent：支持基于片段的分析和直接文档问答（带 Memory）。",
    instruction=instruction,
    tools=[load_task_doc_tool, load_memory],
)
```

通过这种方式，我们把「**什么时候用工具 / 怎么用工具**」写进了 Agent 的系统提示中，使其在不同场景下采取正确的行为。

---

### 8. 对外核心 API：`answer_question_with_snippet`

#### 8.1 异步版本

```python
async def answer_question_with_snippet(
    task_id: str,
    session_id: str,
    user_id: str,
    snippet: str,
    question: str,
) -> str:
    ...
```

- **参数语义**：
  - `task_id`：文档任务 ID，对应 `backend/data/task/<task_id>/*.docx`；
  - `session_id`：会话 ID，用于多轮对话复用 Memory；
  - `user_id`：用户 ID，用于区分不同用户的记忆空间；
  - `snippet`：从 DOCX 中截取的片段（可为空字符串，表示”无片段“）；
  - `question`：用户问题。

- **内部流程概述**：
  1. 基于 `task_id` 构建 Agent：`agent = _create_doc_agent(task_id)`；
  2. 创建 `Runner`，注入：
     - `app_name="agents"`（与 ADK 的 session 命名约定匹配）；
     - `_session_service`（InMemorySessionService）；
     - `_memory_service`（InMemoryMemoryService）。
  3. 根据是否有 `snippet` 生成不同的 `user_prompt`：
     - 有片段：强调“该片段来自文档本身”，并解释「其他地方」的语义；
     - 无片段：强调“这是关于整篇文档的问题”，要求先用 `load_task_doc`。
  4. 构造 `types.Content` 并调用：

     ```python
     async for event in runner.run_async(...):
         if event.is_final_response():
             提取 event.content.parts 中的 text 作为最终答案
     ```

  5. 将本轮会话写入 Memory，便于后续轮次回顾：
     - `_memory_service.add_session_to_memory(session)`；
     - 若失败则静默忽略，不影响主流程。

#### 8.2 同步封装

```python
def answer_question_with_snippet_sync(...) -> str:
    return asyncio.run(
        answer_question_with_snippet(...)
    )
```

- 方便在非 async 环境中调用（例如从 Node.js 通过子进程直接执行 Python 脚本）；
- 对 Node 侧来说，只需关心：
  - 输入：`(task_id, session_id, user_id, snippet, question)`；
  - 输出：`answer` 字符串。

---

### 9. CLI 入口与 Node.js 子进程集成

文件末尾提供了一个 CLI 入口 `_main_from_stdin()`，并在 `if __name__ == "__main__":` 中调用：

- **输入（stdin, JSON）**：

```json
{
  "task_id": "...",
  "session_id": "...",  // 可选，默认使用 task_id
  "user_id": "...",     // 可选，默认 "anonymous"
  "snippet": "...",
  "question": "..."
}
```

- **输出（stdout, JSON）**：

```json
{ "answer": "..." }
// 或
{ "error": "..." }
```

- **错误处理与编码兼容性**：
  - 在 Windows 下强制使用 UTF-8 包装 `stdin/stdout/stderr`，避免中文乱码；
  - `_clean_unicode` 函数会将非法 Unicode 字符替换为安全字符，防止 JSON 解析失败；
  - 对 JSON 解析错误、Agent 执行异常分别返回结构化错误信息。

> Node 后端可以通过类似 `python backend/agent-sdk/doc_agent.py` 的方式启动子进程，将 JSON 写入 stdin，再从 stdout 解析结果，从而与 Agent SDK 解耦。

---

### 10. 内存模型与多轮对话

- **Session Service**：`_session_service = InMemorySessionService()`
  - 管理会话生命周期（创建、查询）；
  - 通过 `app_name + user_id + session_id` 唯一标识一次会话。

- **Memory Service**：`_memory_service = InMemoryMemoryService()`
  - 用于在会话结束后将对话内容写入 Memory；
  - 通过 `load_memory` 工具为 Agent 提供历史上下文。

- **MVP 限制**：
  - 当前实现为 **进程内内存**；
  - 适用于单进程/单实例开发环境；
  - 生产环境可以替换为：
    - Vertex AI Memory Bank；
    - 或自定义的持久化 Memory 实现。

---

### 11. 扩展建议

在现有设计之上，可以考虑的扩展方向包括：

- **支持更多文档结构信息**
  - 不仅提取纯文本，还提取标题层级、编号、小节等结构；
  - 允许根据「章节」/「条款号」进行定位回答。

- **可插拔的 Memory 存储**
  - 抽象 Memory 接口，支持 Redis / 数据库 / 外部服务；
  - 在多实例部署下共享会话和记忆。

- **更丰富的工具集**
  - 如：按章节加载文档、对比两个版本的差异、生成修订建议等；
  - 通过 ADK 的 tools 机制向 Agent 暴露更多「可调用能力」。

- **监控与调试**
  - 在开发/调试环境中记录：
    - 每次调用的输入 prompt / 使用的工具 / LLM 响应；
  - 方便对复杂文档问答场景进行优化。

---

通过以上设计，`backend/agent-sdk` 将「模型选择、DOCX 处理、多轮 Memory、工具调用逻辑」全部封装在 Python 侧，对 Node 后端暴露的是一个简单稳定的问答接口，同时保留了充分的扩展空间，方便未来演进为更强大的文档智能中枢。


