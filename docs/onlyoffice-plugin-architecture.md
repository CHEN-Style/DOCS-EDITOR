## ONLYOFFICE 插件本地化与集成方案（草稿）

### 背景

- **现状**：当前使用 `onlyoffice/documentserver` Docker 镜像，插件文件位于容器内部（`/var/www/onlyoffice/documentserver/sdkjs-plugins/...`），每次修改都需要进入容器或 `docker cp`，开发迭代成本较高。
- **为什么要本地化插件**
  - 插件现在散落在容器内部，**无法直接在 IDE 中方便地编辑、搜索、重构**，也无法自然进入现有的 git 流程（code review、分支管理等）。
  - 对于一个会频繁迭代的 AI 插件（包括 prompt、UI、交互细节），**开发效率和可维护性非常重要**，每次都进容器改文件会严重影响迭代节奏。
  - 将插件源码完全放在本地仓库（例如 `onlyoffice-plugins/doc-ai/`）中，可以像维护其他前后端代码一样维护插件，**统一开发体验**。
- **为什么要修改插件本身**
  - 业务上需要：从 ONLYOFFICE 文档中获取“当前选中的文本片段”，并将其发送给外部的前端页面/后端服务，用于 AI 总结、问答等功能，这不是官方默认插件能直接满足的需求。
  - 因此需要在插件的 `code.js` 中：
    - 使用 ONLYOFFICE 的 API（如 `GetSelectedText`）获取选中内容；
    - 通过 `window.parent.postMessage(...)` 或其他机制，**把内容发给外层应用**（例如 Next.js 页面），作为 AI 请求的上下文；
    - 根据业务需要调整插件的按钮行为、UI 文案等。
  - 这类改动不可避免地需要“自己写插件逻辑”，而不是仅仅用现成插件，所以**一旦决定要做 AI 深度集成，就必须对插件代码进行定制开发**。
- **目标**：插件源码完全托管在本地代码仓库中（和前后端一起管理），通过 Docker volume 挂载给 Document Server 使用，从而：
  - 在本地直接编辑插件代码（`config.json / index.html / code.js`）；
  - 不再需要进入容器修改文件；
  - 可以和其他代码一起版本控制、review、协作。

### 设计思路（高层）

- **Document Server 仍然通过 Docker 运行**
  - ONLYOFFICE Document Server 是一个独立的大型服务，不适合“嵌入”到 Node/Python 后端进程内部。
  - 插件是 Document Server 前端 JS 环境中的扩展，因此仍然需要通过 Document Server 加载。

- **插件源码完全本地化**
  - 在项目中新建目录，例如：
    - `onlyoffice-plugins/`
      - `doc-ai/`
        - `config.json`
        - `index.html`
        - `code.js`
  - 所有插件相关逻辑（包括和前端 `postMessage` 约定的协议）都放在上述目录，进入正常的 git 管理和代码评审流程。

- **通过 Docker volume 将本地插件目录挂载到 Document Server**
  - 容器内插件目录：`/var/www/onlyoffice/documentserver/sdkjs-plugins`
  - 本地目录：`./onlyoffice-plugins`
  - 使用 volume：
    - `docker-compose.yml` 示例：

```yaml
services:
  documentserver:
    image: onlyoffice/documentserver
    ports:
      - "8082:80"               # 示例端口，按实际调整
    volumes:
      - ./onlyoffice-plugins:/var/www/onlyoffice/documentserver/sdkjs-plugins
```

    - 或者 `docker run` 示例：

```bash
docker run -d --name onlyoffice-documentserver ^
  -p 8082:80 ^
  -v D:\proj\docs-editor\onlyoffice-plugins:/var/www/onlyoffice/documentserver/sdkjs-plugins ^
  onlyoffice/documentserver
```

- **与前端的通信协议保持不变**
  - 插件在 `code.js` 中从 ONLYOFFICE 获取当前选中内容，并通过 `postMessage` 发给外层的 Next.js 页面：

```javascript
window.Asc.plugin.button = function (id) {
  window.Asc.plugin.executeMethod("GetSelectedText", [], function (selectedText) {
    const text = (selectedText || "").trim();
    if (!text) {
      window.Asc.plugin.executeCommand("close", "");
      return;
    }

    window.parent.postMessage(
      {
        source: "onlyoffice-doc-ai",
        type: "selection",
        payload: { text },
      },
      "*"
    );

    window.Asc.plugin.executeCommand("close", "");
  });
};
```

  - 前端在 `editor/[id]/page.jsx` 中通过 `window.addEventListener("message", ...)` 监听上述消息，更新右侧 AI Sidebar 的“已捕获片段”和问答上下文。

### 和后端的启动方式集成（思路）

- **目标体验**：希望“启动后端”时，Document Server 也能一起启动，避免手动多次操作。
- **可行方案**：
  - 在 `backend/package.json` 中新增脚本，使用 `concurrently` 之类的工具并行启动后端服务和 `docker compose up documentserver`；
  - 或者在顶层添加一个统一的启动脚本（Node / Python / PowerShell 均可），完成：
    - 检查 Document Server 容器是否已存在 / 启动；
    - 启动后端服务；
    - （可选）在 README 中记录一条“一键启动”命令。

### 后续落地步骤（暂存）

- **步骤 1**：在仓库中新建 `onlyoffice-plugins/doc-ai/` 目录，并迁移/补全现有插件的 `config.json / index.html / code.js`。
- **步骤 2**：调整当前用于启动 ONLYOFFICE Document Server 的 Docker 命令或 `docker-compose.yml`，挂载 `onlyoffice-plugins` 到容器的 `sdkjs-plugins` 目录。
- **步骤 3**：验证插件在新目录结构下仍能被 Document Server 识别，并能与前端通过 `postMessage` 正常交互。
- **步骤 4**（可选）：增加统一的“开发环境一键启动”脚本，使后端和 Document Server 可以一起启动。


