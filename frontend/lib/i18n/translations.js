// 中英文翻译配置
export const translations = {
  zh: {
    // 公共部分
    common: {
      appName: "DOCS-EDITOR",
      loading: "加载中...",
      error: "错误",
      success: "成功",
      cancel: "取消",
      confirm: "确认",
      save: "保存",
      delete: "删除",
      edit: "编辑",
      close: "关闭",
      back: "返回",
      next: "下一步",
      previous: "上一步",
      upload: "上传",
      download: "下载",
      retry: "重试",
    },

    // 首页
    home: {
      subtitle: "上传 DOCX 文件，在专门为文档打造的 IDE 中进行深度编辑",
      sectionTitle: "打开你的文档项目",
      sectionDescription:
        "支持上传 DOCX 文件，上传后会自动进入编辑工作区。后续会支持文档列表、版本管理等 IDE 能力。",
      selectFile: "选择 DOCX 文件",
      uploadButton: "上传并进入编辑器",
      uploading: "上传中...",
      selectFileError: "请先选择一个 DOCX 文件",
      uploadError: "上传失败",
      uploadSuccessNoId: "上传成功但未返回文档 ID",
      operationFailed: "操作失败",
      backendNote: "确保后端运行在",
      onlyofficeNote: "，ONLYOFFICE Docs 服务地址在后端环境变量",
      onlyofficeNoteEnd: "中配置。",
    },

    // 编辑器页面
    editor: {
      loading: "正在加载文档...",
      loadError: "获取编辑配置失败",
      configError: "加载编辑器配置失败",
      scriptError: "加载 ONLYOFFICE 前端脚本失败,请检查 Docs 服务是否可用。",
      documentEditor: "文档编辑器",
      workspace: "工作区",
      documentId: "文档 ID：",
      editorLoading: "正在加载编辑器...",
      editorReady: "编辑器已就绪，右侧可使用 AI 对话",
      aiAssistant: "AI 助手",
      aiSubtitle: "基于文档片段或全文进行智能问答",
      readClipboardButton: "📋 读取剪贴板",
      clearSnippetButton: "清除片段",
      capturedSnippet: "已捕获片段",
      snippetChars: "字符",
      clipboardEmpty: "剪贴板为空",
      clipboardPermissionDenied: "读取剪贴板失败，请确保允许访问剪贴板权限",
      enterToSend: "Enter 发送 · Shift+Enter 换行",
      askWithSnippet: "针对片段提问...",
      askAboutDoc: "询问文档相关问题...",
      sendButton: "发送",
      sending: "发送中...",
      userLabel: "You",
      assistantLabel: "Assistant",
      thinking: "正在思考...",
      agentCallFailed: "调用 Agent 失败：",
      agentNoResponse: "（Agent 未返回内容）",
      agentError: "Agent 调用失败",
      welcomeMessage: "我是基于当前 DOCX 文档的 AI 助手。先在左侧选中或复制一段内容，然后在这里提问，我会结合片段和整篇文档来回答。",
    },

    // AI Panel
    aiPanel: {
      title: "AI Assistant",
      capturedSnippet: "捕获的片段",
      noSnippet: "暂无捕获内容",
      characters: "字符",
      readClipboard: "读取剪贴板",
      clearSnippet: "清除片段",
      copyInstruction: "💡 在 ONLYOFFICE 编辑器中选中文字后，按 Ctrl+C 或使用右键菜单复制，即可自动捕获。",
      messageInputPlaceholder: "输入消息...",
      sendButton: "发送",
      sending: "发送中...",
      welcomeTitle: "👋 欢迎使用 AI 文档助手",
      welcomeSubtitle: "您可以：",
      welcomeFeature1: "📝 复制文档片段，AI 将基于上下文回答",
      welcomeFeature2: "💬 直接提问，获取写作建议",
      welcomeFeature3: "✨ 让 AI 帮你润色、扩写、总结内容",
      userLabel: "你",
      aiLabel: "AI",
      thinking: "思考中...",
      errorPrefix: "错误：",
      sendError: "发送失败",
      clipboardReadSuccess: "已读取剪贴板内容",
      clipboardReadError: "读取剪贴板失败",
      snippetCleared: "片段已清除",
      collapse: "折叠",
      expand: "展开",
    },
  },

  en: {
    // Common
    common: {
      appName: "DOCS-EDITOR",
      loading: "Loading...",
      error: "Error",
      success: "Success",
      cancel: "Cancel",
      confirm: "Confirm",
      save: "Save",
      delete: "Delete",
      edit: "Edit",
      close: "Close",
      back: "Back",
      next: "Next",
      previous: "Previous",
      upload: "Upload",
      download: "Download",
      retry: "Retry",
    },

    // Home Page
    home: {
      subtitle: "Upload DOCX files and edit them deeply in a document-focused IDE",
      sectionTitle: "Open Your Document Project",
      sectionDescription:
        "Upload DOCX files to automatically enter the editing workspace. Future features will include document lists, version control, and other IDE capabilities.",
      selectFile: "Select DOCX File",
      uploadButton: "Upload and Enter Editor",
      uploading: "Uploading...",
      selectFileError: "Please select a DOCX file first",
      uploadError: "Upload failed",
      uploadSuccessNoId: "Upload succeeded but no document ID returned",
      operationFailed: "Operation failed",
      backendNote: "Make sure the backend is running at",
      onlyofficeNote: ", and ONLYOFFICE Docs service address is configured in backend environment variable",
      onlyofficeNoteEnd: ".",
    },

    // Editor Page
    editor: {
      loading: "Loading document...",
      loadError: "Failed to get editor config",
      configError: "Failed to load editor configuration",
      scriptError: "Failed to load ONLYOFFICE script. Please check if Docs service is available.",
      documentEditor: "Document Editor",
      workspace: "Workspace",
      documentId: "Document ID: ",
      editorLoading: "Loading editor...",
      editorReady: "Editor ready. You can use AI chat on the right",
      aiAssistant: "AI Assistant",
      aiSubtitle: "Intelligent Q&A based on document snippets or full text",
      readClipboardButton: "📋 Read Clipboard",
      clearSnippetButton: "Clear Snippet",
      capturedSnippet: "Captured Snippet",
      snippetChars: "chars",
      clipboardEmpty: "Clipboard is empty",
      clipboardPermissionDenied: "Failed to read clipboard. Please ensure clipboard access permission is granted.",
      enterToSend: "Enter to send · Shift+Enter for new line",
      askWithSnippet: "Ask about the snippet...",
      askAboutDoc: "Ask about the document...",
      sendButton: "Send",
      sending: "Sending...",
      userLabel: "You",
      assistantLabel: "Assistant",
      thinking: "Thinking...",
      agentCallFailed: "Agent call failed: ",
      agentNoResponse: "(Agent returned no content)",
      agentError: "Agent call failed",
      welcomeMessage: "I'm an AI assistant based on the current DOCX document. Select or copy a passage on the left, then ask questions here. I'll answer based on the snippet and the entire document.",
    },

    // AI Panel
    aiPanel: {
      title: "AI Assistant",
      capturedSnippet: "Captured Snippet",
      noSnippet: "No content captured",
      characters: "chars",
      readClipboard: "Read Clipboard",
      clearSnippet: "Clear Snippet",
      copyInstruction: "💡 Select text in ONLYOFFICE editor, press Ctrl+C or use right-click menu to copy, and it will be captured automatically.",
      messageInputPlaceholder: "Type a message...",
      sendButton: "Send",
      sending: "Sending...",
      welcomeTitle: "👋 Welcome to AI Document Assistant",
      welcomeSubtitle: "You can:",
      welcomeFeature1: "📝 Copy document snippets, AI will answer based on context",
      welcomeFeature2: "💬 Ask questions directly to get writing suggestions",
      welcomeFeature3: "✨ Let AI polish, expand, or summarize content for you",
      userLabel: "You",
      aiLabel: "AI",
      thinking: "Thinking...",
      errorPrefix: "Error: ",
      sendError: "Failed to send",
      clipboardReadSuccess: "Clipboard content read",
      clipboardReadError: "Failed to read clipboard",
      snippetCleared: "Snippet cleared",
      collapse: "Collapse",
      expand: "Expand",
    },
  },
};

// 获取翻译文本的辅助函数
export function getTranslation(locale, key) {
  const keys = key.split(".");
  let value = translations[locale];

  for (const k of keys) {
    if (value && typeof value === "object") {
      value = value[k];
    } else {
      return key; // 如果找不到翻译，返回 key 本身
    }
  }

  return value || key;
}

