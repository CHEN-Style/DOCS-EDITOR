# Agent SDK (Python) for DOCX-Aware ADK Agent

This directory contains a minimal Agent SDK built on top of the
[Google Agent Development Kit (ADK)](https://google.github.io/adk-docs/)
for the docs-editor backend.

## Capabilities

The DOCX Agent implemented here supports:

- **Memory-enabled**: Remembers recent conversation history using ADK's
  `InMemorySessionService` + `InMemoryMemoryService` and the `load_memory` tool.
- **DOCX-aware**: Given a `task_id`, it can automatically locate and load the
  corresponding DOCX file under:

  ```text
  backend/data/task/<task_id>/*.docx
  ```

- **Dual-mode Question Answering**:
  1. **Snippet-based Q&A**: Takes a user-selected snippet from the DOCX plus a question
     - The agent understands that the snippet is **already part of the document**
     - When asked "does this appear elsewhere?", it looks for **additional** occurrences
     - Uses both the snippet and full document context when needed
  
  2. **Direct Document Q&A**: Answers questions about the entire document without snippets
     - Supports summarization, overview, key concepts extraction
     - Automatically loads the full document when needed
     - Examples: *"总结这个文档"*, *"文档主要讲了什么？"*

Typical use cases:
- *"这段片段在文档其他地方出现过吗？"* (snippet-based)
- *"这段内容和文档的哪些部分相关？"* (snippet-based)
- *"帮我总结一下这个文档的要点"* (direct document Q&A)
- *"文档中提到了哪些关键概念？"* (direct document Q&A)

## Installation

From the `backend/agent-sdk` directory:

```bash
pip install -r requirements.txt
```

## Configuration

The agent supports both **Gemini** (default) and **OpenAI-compatible** models.

### Option 1: Using Gemini (default)

Create a `local_config.py` file in `backend/agent-sdk/`:

```python
# backend/agent-sdk/local_config.py
GOOGLE_API_KEY = "your-gemini-api-key"
USE_MODEL = "gemini"  # This is the default
```

Get your Gemini API key from [Google AI Studio](https://aistudio.google.com/).

### Option 2: Using OpenAI-compatible models

```python
# backend/agent-sdk/local_config.py
OPENAI_API_KEY = "your-openai-api-key"
USE_MODEL = "openai"

# Optional: for OpenAI-compatible services (Azure, local deployments, etc.)
OPENAI_BASE_URL = "https://your-custom-endpoint.com/v1"
```

The agent will use `gpt-4o-mini` by default, or you can set the `OPENAI_MODEL` environment variable.

## Python API

Main entrypoints are defined in `doc_agent.py`:

- `answer_question_with_snippet(...)` – async
- `answer_question_with_snippet_sync(...)` – sync wrapper

```python
from agent_sdk import answer_question_with_snippet

# Snippet-based question answering
answer = await answer_question_with_snippet(
    task_id="your-task-id",        # backend/data/task/<task_id>/*.docx
    session_id="session-1",        # for multi-turn memory
    user_id="user-123",
    snippet="DOCX 里的某一小段内容……",
    question="这段话在文档其他地方也出现过吗？",
)
print(answer)

# Direct document question answering (snippet can be empty string)
answer = await answer_question_with_snippet(
    task_id="your-task-id",
    session_id="session-1",
    user_id="user-123",
    snippet="",  # No snippet provided
    question="请总结一下这个文档的主要内容",
)
print(answer)
```

The sync version is convenient if you call this from a non-async
environment (for example, from a Node.js child process via `python -m`).

## Notes

- **Memory**: In this MVP, memory is in-process only (in-memory). It is suitable for
  a single backend process; for production, you may want to switch to
  Vertex AI Memory Bank as shown in `AGENT-GUIDE/day-3b-agent-memory.ipynb`.
  
- **Snippet Context Awareness**: The agent is designed to understand that user-provided
  snippets are **already part of the document**. When users ask "does this appear elsewhere?",
  the agent correctly interprets this as looking for **additional** occurrences beyond
  the user's selection.
  
- **Flexible Querying**: The same API supports both snippet-based questions and direct
  document questions. Simply pass an empty string for `snippet` when asking about the
  document as a whole.
  
- **Best Practices**: The agent follows ADK best practices demonstrated in the AGENT-GUIDE
  notebooks:
  - Function tools with structured `{"status": "...", ...}` responses
  - `HttpRetryOptions` for robust API calls
  - Clear instructions describing how and when to use tools
  - Support for multiple LLM providers (Gemini, OpenAI)


