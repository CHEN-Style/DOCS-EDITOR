## ONLYOFFICE Docs Collaborative Editor – Project Overview

This repository contains a **minimal, but realistic** implementation of a collaborative document editing experience built on top of **ONLYOFFICE Docs Server**.

The goal of this project is not just to embed an editor, but to explore how an AI‑assisted workflow can be layered on top of a traditional document editor, while keeping the architecture simple, modular, and production‑friendly.

For a step‑by‑step local setup (Docker, env files, Python venv, troubleshooting, etc.), please refer to:

- `docs/deployment-guide.md` – **how to run the full stack locally**

For a deeper dive into the Python AI Agent internals and how it integrates with the backend, see:

- `backend/agent-sdk/DESIGN.md` – **Agent SDK architecture, responsibilities, and APIs**

---

### 1. Motivation & Problem Statement

Traditional online editors (including Google Docs / Office 365) are great at **editing**, but weak at:

- **Context‑aware assistance**: “Explain this contract clause in plain English”, “Summarize only section 3.2”, “Draft a reply based on this paragraph”.
- **Document‑centric AI**: Most LLM demos ignore structure (headings, sections, selections) and just send the whole file as plain text.
- **Separation of concerns**: Many teams tightly couple editor, storage, and AI, making it hard to swap components.

This project aims to provide a **clear, minimal architecture** that solves:

- **How to integrate ONLYOFFICE Docs as a pure document engine** (no business logic inside the editor server).
- **How to manage document lifecycle** (upload → edit → save back to backend).
- **How to build an AI side‑panel** that understands the user’s current selection, and can safely call LLMs (Gemini/OpenAI) without polluting the core editor.

The result is a small but complete blueprint that a team can extend into:

- A contract review assistant
- A legal document drafting helper
- A knowledge worker writing assistant

---

### 2. High‑Level Architecture

At a high level, the system is split into four clear components:

- **Frontend (Next.js 14)** – UI, upload flow, editor embedding, AI side panel, and i18n.
- **Backend (Node.js + Express)** – File storage, ONLYOFFICE config generation, webhooks, and a thin API layer over the AI agent.
- **AI Agent SDK (Python)** – Encapsulated logic for calling Gemini / OpenAI, working with DOCX, and shaping prompts.
- **ONLYOFFICE Docs Server (Docker)** – External document rendering + real‑time editing engine.

Conceptual diagram:

```text
Browser (Next.js UI)
  ├─ Upload DOCX → Backend `/api/upload`
  ├─ Open Editor → Backend `/api/editor-config/:id`
  ├─ Ask AI      → Backend `/api/ai/query`
  │
Backend (Node.js)
  ├─ Stores file locally in `backend/storage`
  ├─ Builds ONLYOFFICE config (callbacks, file URL)
  ├─ Receives ONLYOFFICE callbacks on save
  ├─ Delegates AI work to Python agent
  │
Python Agent (agent-sdk)
  ├─ Reads DOCX, extracts relevant content
  ├─ Calls Gemini / OpenAI with structured prompts
  └─ Returns concise, structured answers
  │
ONLYOFFICE Docs Server (Docker)
  ├─ Loads document via URL from backend
  ├─ Renders editor in browser via JS SDK
  └─ Calls backend callback URL on save
```

**Key design principles:**

- **Editor engine is stateless and external** – ONLYOFFICE is treated as a black‑box microservice.
- **Backend owns all documents** – No business logic or persistence inside ONLYOFFICE.
- **AI is a separate process** – Python agent can evolve independently (different models, providers, or prompt logic).

---

### 3. Feature Overview

- **Document Upload & Editing**
  - Upload `.docx` / `.doc` from the homepage.
  - The document is saved to `backend/storage` with a UUID.
  - Frontend opens an embedded ONLYOFFICE editor for that specific document.

- **Safe Save Flow**
  - Editor never writes directly to storage.
  - ONLYOFFICE calls a backend callback when the user saves.
  - Backend downloads the latest file from ONLYOFFICE and overwrites local storage.

- **AI Assistant Panel**
  - Resides on the right of the editor page.
  - Captures the user’s current selection from the document (via clipboard bridge).
  - Sends structured prompts + snippets to the Python agent.
  - Displays step‑by‑step reasoning and answers to the user.

- **Internationalization (i18n)**
  - Fully bilingual **Chinese + English** UI.
  - Global language switcher in the top‑right corner.
  - Lightweight implementation based on React Context and a simple `translations.js` map.

- **MVP Scope (Intentionally Limited)**
  - Local file‑system storage only.
  - No authentication or multi‑tenant logic.
  - No advanced permission system.
  - JWT for ONLYOFFICE is disabled for simplicity (can be enabled later).

The idea is to stay minimal while making sure every key integration point is real and production‑grade.

---

### 4. Repository Structure

```text
.
├─ frontend/                # Next.js 14 app (UI + editor + AI panel)
│  ├─ app/
│  │  ├─ page.jsx           # Upload homepage
│  │  └─ editor/[id]/page.jsx  # Editor + AI assistant
│  ├─ components/
│  │  └─ LanguageSwitcher.jsx
│  └─ lib/i18n/
│     ├─ LanguageContext.jsx
│     └─ translations.js
│
├─ backend/                 # Node.js + Express API
│  ├─ src/index.js          # HTTP API, ONLYOFFICE config, callbacks
│  ├─ storage/              # Persisted DOCX files
│  ├─ data/task/            # AI agent task inputs/outputs
│  ├─ agent-sdk/            # Python AI agent package
│  │  ├─ doc_agent.py
│  │  ├─ example_usage.py
│  │  ├─ local_config.py    # Local API keys (git‑ignored)
│  │  └─ requirements.txt
│  └─ .env                  # Backend runtime config
│
├─ docs/                    # Project documentation
│  └─ deployment-guide.md   # Detailed local deployment guide
│
└─ README.md                # High‑level overview (this file)
```

---

### 5. Design Choices & Rationale

#### 5.1 Separate Backend from ONLYOFFICE

- **Why?** We want to be able to:
  - Swap ONLYOFFICE with another editor in the future.
  - Host ONLYOFFICE on a different machine or even a different network segment.
  - Keep security‑sensitive logic (auth, audit, business rules) away from the editor engine.
- **How?**
  - Backend exposes file URLs for ONLYOFFICE to load.
  - ONLYOFFICE calls backend callbacks for saving.
  - Backend is the single source of truth for documents.

#### 5.2 Python Agent as a Sidecar

- **Why Python?**
  - Best ecosystem for LLM tooling and document processing (`python-docx`, etc.).
  - Easy to integrate multiple providers (Gemini, OpenAI, others via `litellm`).
- **Why not put AI directly in Node.js?**
  - Clear separation of concerns: Node.js focuses on HTTP and glue code; Python focuses on AI.
  - Easier to experiment with prompts/models without touching the web stack.
  - Potential to run the agent as a separate scalable service later.

#### 5.3 Lightweight i18n

- No heavy libraries like `react-intl` or `i18next` for now.
- A simple object map + `LanguageContext` is:
  - Easier to read for new contributors.
  - Sufficient for a two‑language MVP.
  - Trivial to extend to more languages later.

#### 5.4 MVP‑First, Production‑Ready Later

We deliberately **opted for a thin but realistic vertical slice**:

- Real Dockerized ONLYOFFICE server.
- Real DOCX files and file I/O.
- Real model providers (Gemini / OpenAI), not mocks.

But we intentionally **did not** build:

- User management / RBAC.
- Shared cursors or advanced collaboration logic.
- Database persistence.

This keeps the codebase small enough to read in one sitting, while still being a credible starting point for a production product.

---

### 6. How the End‑to‑End Flow Works

1. **User opens the homepage** (`/`):
   - Chooses a local `.docx` file.
   - Clicks “Upload & Open Editor”.

2. **Frontend uploads the file**:
   - Sends a `POST /api/upload` request with the file.
   - Backend stores it under `backend/storage/{uuid}.docx`.
   - Backend returns the generated `id`.

3. **Frontend opens the editor page** (`/editor/{id}`):
   - Calls `GET /api/editor-config/:id`.
   - Backend generates ONLYOFFICE config:
     - File URL for ONLYOFFICE to load.
     - Callback URL for saving.
   - Frontend embeds ONLYOFFICE via its JS SDK with that config.

4. **User edits and saves**:
   - When the user saves in ONLYOFFICE, Docs Server hits the backend callback.
   - Backend downloads the latest file from the URL provided by ONLYOFFICE.
   - Local `backend/storage/{id}.docx` is updated.

5. **User interacts with the AI panel**:
   - Selection or snippet from the document is captured.
   - Frontend sends the snippet + user question to backend.
   - Backend forwards the job to the Python agent.
   - Agent calls Gemini/OpenAI, processes the response, and sends it back.
   - Frontend renders the answer in the chat‑like panel.

---

### 7. Local Development

For a step‑by‑step local setup (Docker, env files, Python venv, troubleshooting, etc.), please refer to:

- `docs/deployment-guide.md` – **how to run the full stack locally**

For a deeper dive into the Python AI Agent internals and how it integrates with the backend, see:

- `backend/agent-sdk/DESIGN.md` – **Agent SDK architecture, responsibilities, and APIs**

The deployment guide contains:
- Full prerequisite list.
- Docker commands and configuration notes.
- `.env` examples and variable explanations.
- Common error patterns and how to fix them.

---

### 8. Roadmap & Possible Extensions

This MVP is designed as a **starter kit**. Some natural extensions:

- **Persistence & Metadata**
  - Move document metadata to a database (PostgreSQL / MongoDB).
  - Track versions, owners, and timestamps.

- **Authentication & Authorization**
  - Add user accounts and permissions.
  - Limit which documents a user can access.

- **Advanced AI Features**
  - Document‑level summaries and section outlines.
  - Suggested edits / redlines directly applied to DOCX.
  - Knowledge‑base integration (vector search + RAG).

- **Production‑Grade ONLYOFFICE Setup**
  - Enable JWT signing for all editor requests.
  - Run Docs Server behind a reverse proxy with TLS.

- **Multi‑tenant & Team Workspaces**
  - Separate workspaces per team or organization.
  - Shared views, comments, and review workflows.

The current codebase is intentionally small, but the architecture is meant to grow into a full‑featured collaborative document AI product.

---

## 中文概览：项目初衷与架构思路

> 本节是对上文英文内容的中文摘要，方便中文读者快速理解项目背景与设计思路。

### 1. 为什么要做这个项目？

- 传统在线文档（如 Google Docs / Office 365）专注于「编辑」，但在以下方面存在不足：
  - **缺少上下文感知的智能助手**：很难针对某个小节/条款进行解释、总结或生成回复。
  - **对文档结构“不敏感”的 AI 集成**：很多 LLM Demo 只是把整篇文本丢给模型，忽略标题、段落、用户选区等结构信息。
  - **编辑器 / 存储 / AI 强耦合**：一旦耦合设计，后续很难替换任一组件。

本项目希望给出一个 **清晰、最小却完整的架构蓝本**，回答几个核心问题：

- ONLYOFFICE 作为 **纯文档引擎** 应该如何接入？
- 文档从「上传 → 编辑 → 保存回后端」的生命周期如何管理？
- 如何在编辑器旁边挂一个 **安全、可扩展的 AI 侧边栏**，而不污染核心编辑逻辑？

### 2. 整体架构概览

系统被拆成四个清晰的部分：

- **前端（Next.js 14）**：负责页面 UI、上传流程、嵌入 ONLYOFFICE 编辑器、AI 侧边栏和多语言切换。
- **后端（Node.js + Express）**：负责文件存储、生成 ONLYOFFICE 配置、处理保存回调，以及对接 Python AI Agent 的 HTTP API。
- **AI Agent（Python）**：封装对 Gemini / OpenAI 等模型的调用逻辑，并通过 `python-docx` 等库理解 DOCX 文档。
- **ONLYOFFICE Docs Server（Docker）**：独立部署的文档渲染与协同编辑引擎。

设计原则：

- **ONLYOFFICE 完全外部化**：当作“黑盒”微服务，不在其中放任何业务逻辑。
- **文档所有权在后端**：后端是文档的唯一「真相源」，存储与版本更新都在后端。
- **AI 独立成进程/服务**：Python Agent 可以独立演进，便于更换模型或复杂 Prompt 逻辑。

### 3. 端到端流程（简版）

1. 用户访问首页 `/`，选择本地 `.docx` 文件，点击「上传并打开编辑器」。
2. 前端调用 `POST /api/upload`：
   - 后端将文件保存到 `backend/storage/{uuid}.docx`；
   - 返回对应的文档 `id`。
3. 前端跳转到 `/editor/{id}`：
   - 调用 `GET /api/editor-config/:id`；
   - 后端生成 ONLYOFFICE 所需配置（文件 URL + 回调 URL）；
   - 前端用 JS SDK 嵌入 ONLYOFFICE 编辑器。
4. 用户在 ONLYOFFICE 中编辑并保存：
   - Docs Server 调用后端回调接口；
   - 后端根据回调中的 URL 拉取最新文件，覆盖本地存储。
5. 用户在右侧 AI 面板中提问：
   - 前端收集用户选区或片段，连同问题一起发给后端；
   - 后端把任务转给 Python Agent；
   - Agent 调用 Gemini / OpenAI，整理结果后返回；
   - 前端以对话形式展示 AI 回答。

### 4. MVP 范围与未来扩展

当前实现刻意保持 **「竖切一条完整链路」但尽量简单**：

- ✅ 真实的 ONLYOFFICE Docker 部署与回调机制。
- ✅ 真实 DOCX 文件读写与本地存储。
- ✅ 真实对接 Gemini / OpenAI，而不是 mock。

暂未实现、但可以在此基础上扩展：

- 用户体系、权限与多租户工作区。
- 数据库存储文档元数据、版本与审计信息。
- 更复杂的 AI 能力（文档级总结、自动改写、知识库检索 + RAG 等）。
- 生产级 ONLYOFFICE 部署（开启 JWT、接入反向代理与 TLS 等）。

换句话说，这个仓库希望成为一个 **可以“一眼看完”的小型样板工程**：既足够真实，又足够轻量，便于你在此基础上继续演化成自己的协同文档 + AI 产品。

