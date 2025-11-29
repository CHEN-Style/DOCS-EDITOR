"use client";

import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "../../../lib/i18n/LanguageContext";
import LanguageSwitcher from "../../../components/LanguageSwitcher";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

export default function EditorPage({ params }) {
  const { id } = params || {};
  const { t } = useLanguage();

  const [editorConfig, setEditorConfig] = useState(null);
  const [docsServer, setDocsServer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // AI 对话相关状态
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content: "", // Will be set by useEffect when locale is ready
    },
  ]);
  const [input, setInput] = useState("");
  const [snippet, setSnippet] = useState("");
  const [sending, setSending] = useState(false);
  const [snippetExpanded, setSnippetExpanded] = useState(true); // 片段折叠状态

  const hasSnippet = useMemo(() => snippet.trim().length > 0, [snippet]);

  // 设置欢迎消息（当语言改变时更新）
  useEffect(() => {
    setMessages((prev) => {
      const newMessages = [...prev];
      if (newMessages[0]?.id === "welcome") {
        newMessages[0] = {
          id: "welcome",
          role: "assistant",
          content: t("editor.welcomeMessage"),
        };
      }
      return newMessages;
    });
  }, [t]);

  // 监听 ONLYOFFICE 插件通过 postMessage 发送的选中片段
  useEffect(() => {
    const handleMessage = (event) => {
      const { data } = event || {};
      if (!data || data.source !== "onlyoffice-doc-ai") return;
      if (data.type !== "selection") return;

      const text = (data.payload?.text || "").trim();
      if (!text) return;

      setSnippet(text);
      setSnippetExpanded(true); // 自动展开片段
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // 监听剪贴板复制事件，自动捕获用户在 ONLYOFFICE 中复制的内容
  useEffect(() => {
    console.log("🎯 剪贴板监听器已安装");
    
    const handleCopy = async (event) => {
      console.log("📋 检测到复制事件", event);
      
      // 添加一个小延迟，确保剪贴板内容已经更新
      setTimeout(async () => {
        try {
          // 使用 Clipboard API 读取剪贴板内容
          const text = await navigator.clipboard.readText();
          console.log("✅ 成功读取剪贴板内容，长度:", text?.length);
          if (text && text.trim()) {
            console.log("📝 设置片段:", text.substring(0, 50) + "...");
            setSnippet(text.trim());
            setSnippetExpanded(true); // 自动展开片段
          }
        } catch (err) {
          // 如果没有权限或 API 不可用，静默失败
          console.error("❌ 无法读取剪贴板内容:", err);
        }
      }, 100);
    };

    const handleFocus = () => {
      console.log("🔍 窗口获得焦点，尝试读取剪贴板");
      setTimeout(async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text && text.trim()) {
            console.log("✅ 焦点事件读取到剪贴板内容，长度:", text.length);
            setSnippet(text.trim());
          }
        } catch (err) {
          console.log("焦点事件无法读取剪贴板:", err.message);
        }
      }, 100);
    };

    // 监听整个文档的复制事件
    document.addEventListener("copy", handleCopy);
    window.addEventListener("focus", handleFocus);
    
    return () => {
      document.removeEventListener("copy", handleCopy);
      window.removeEventListener("focus", handleFocus);
      console.log("🔌 剪贴板监听器已卸载");
    };
  }, []);

  // 获取文档编辑配置
  useEffect(() => {
    if (!id) return;

    let cancelled = false;
    const fetchConfig = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/editor-config/${id}`);
        if (!res.ok) throw new Error(t("editor.loadError"));
        const data = await res.json();
        if (!cancelled) {
          setEditorConfig(data.config);
          setDocsServer(data.docsServer);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || t("editor.configError"));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchConfig();

    return () => {
      cancelled = true;
    };
  }, [id, t]);

  // 动态加载 ONLYOFFICE 脚本并初始化编辑器
  useEffect(() => {
    if (!editorConfig || !docsServer) return;

    const scriptId = "onlyoffice-api-script";
    const initEditor = () => {
      // eslint-disable-next-line no-undef
      const editor = new DocsAPI.DocEditor("onlyoffice-editor", editorConfig);

      return editor;
    };

    const existingScript = document.getElementById(scriptId);
    if (existingScript) {
      initEditor();
      return;
    }

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = `${docsServer}/web-apps/apps/api/documents/api.js`;
    script.onload = initEditor;
    script.onerror = () => {
      setError(t("editor.scriptError"));
    };
    document.body.appendChild(script);
  }, [editorConfig, docsServer, t]);

  const handleSend = async () => {
    const question = input.trim();
    if (!question) return;
    if (!id) return;

    const currentSnippet = snippet.trim();

    setSending(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: "user",
        content: question,
        snippet: currentSnippet,
      },
    ]);

    setInput("");

    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/tasks/${id}/qa`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          snippet: currentSnippet,
          question,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data?.error || t("editor.agentError");
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-error-${Date.now()}`,
            role: "assistant",
            content: `${t("editor.agentCallFailed")}${msg}`,
          },
        ]);
        return;
      }

      const data = await res.json();
      const answer = data?.answer || t("editor.agentNoResponse");
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: answer,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content: `${t("editor.agentCallFailed")}${err.message || t("editor.agentError")}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sending) {
        handleSend();
      }
    }
  };

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }

        /* 自定义滚动条样式 - Webkit (Chrome, Safari, Edge) */
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }

        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(148, 163, 184, 0.3);
          border-radius: 3px;
          transition: background 0.2s ease;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(148, 163, 184, 0.5);
        }

        /* 自定义滚动条样式 - Firefox */
        .custom-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
        }

        /* 片段卡片独立滚动区域 */
        .snippet-scroll::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }

        .snippet-scroll::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.3);
          border-radius: 2px;
        }

        .snippet-scroll::-webkit-scrollbar-thumb {
          background: rgba(34, 197, 94, 0.4);
          border-radius: 2px;
        }

        .snippet-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(34, 197, 94, 0.6);
        }

        .snippet-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(34, 197, 94, 0.4) rgba(15, 23, 42, 0.3);
        }
      `}</style>
      <header
        style={{
          padding: "10px 20px",
          borderBottom: "1px solid #e5e5ea",
          backgroundColor: "#ffffffdd",
          backdropFilter: "blur(10px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "999px",
                background:
                  "radial-gradient(circle at 30% 30%, #4ade80, #22c55e)",
              }}
            />
            <h1
              style={{
                margin: 0,
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              {t("common.appName")} · {t("editor.workspace")}
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "#6b7280" }}>
            {t("editor.documentId")}{id}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              fontSize: 12,
              color: "#9ca3af",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "999px",
                backgroundColor: loading ? "#f97316" : "#22c55e",
              }}
            />
            {loading ? t("editor.editorLoading") : t("editor.editorReady")}
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          padding: "10px 10px 10px 16px",
          gap: 10,
        }}
      >
        {/* 左侧：ONLYOFFICE 编辑器区域 */}
        <section
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            background: "#fff",
            borderRadius: 12,
            boxShadow: "0 16px 40px rgba(15, 23, 42, 0.12)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {error && (
            <div
              style={{
                padding: 8,
                fontSize: 13,
                color: "#b91c1c",
                backgroundColor: "#fef2f2",
                borderBottom: "1px solid #fee2e2",
              }}
            >
              {error}
            </div>
          )}
          <div
            id="onlyoffice-editor"
            style={{
              width: "100%",
              height: "100%",
            }}
          />
        </section>

        {/* 右侧：类 Cursor AI 对话 Sidebar */}
        <aside
          style={{
            width: 400,
            maxWidth: "36%",
            minWidth: 320,
            borderRadius: 12,
            background: "linear-gradient(to bottom, #0f172a, #020617)",
            color: "#e5e7eb",
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(148, 163, 184, 0.1)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "14px 16px 12px",
              borderBottom: "1px solid rgba(148, 163, 184, 0.12)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              background: "rgba(15, 23, 42, 0.5)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 600, color: "#f1f5f9" }}>
                {t("editor.aiAssistant")}
              </span>
              <span style={{ fontSize: 11, color: "#94a3b8", lineHeight: "1.5" }}>
                {t("editor.aiSubtitle")}
              </span>
            </div>
            
            {/* 读取剪贴板按钮区域 */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    console.log("🔍 尝试读取剪贴板，长度:", text?.length);
                    if (text && text.trim()) {
                      setSnippet(text.trim());
                      setSnippetExpanded(true); // 自动展开片段
                      console.log("✅ 手动读取剪贴板成功");
                    } else {
                      alert(t("editor.clipboardEmpty"));
                    }
                  } catch (err) {
                    console.error("❌ 读取剪贴板失败:", err);
                    alert(t("editor.clipboardPermissionDenied"));
                  }
                }}
                style={{
                  border: "1px solid rgba(100, 116, 139, 0.3)",
                  background: "rgba(30, 41, 59, 0.8)",
                  color: "#cbd5e1",
                  fontSize: 11,
                  cursor: "pointer",
                  padding: "7px 12px",
                  borderRadius: 6,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  e.target.style.background = "rgba(51, 65, 85, 0.9)";
                  e.target.style.borderColor = "rgba(148, 163, 184, 0.4)";
                }}
                onMouseLeave={(e) => {
                  e.target.style.background = "rgba(30, 41, 59, 0.8)";
                  e.target.style.borderColor = "rgba(100, 116, 139, 0.3)";
                }}
                title={t("editor.readClipboardButton")}
              >
                {t("editor.readClipboardButton")}
              </button>
              {hasSnippet && (
                <button
                  type="button"
                  onClick={() => setSnippet("")}
                  style={{
                    border: "1px solid rgba(148, 163, 184, 0.2)",
                    background: "transparent",
                    color: "#94a3b8",
                    fontSize: 11,
                    cursor: "pointer",
                    padding: "7px 12px",
                    borderRadius: 6,
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    transition: "all 0.15s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.target.style.background = "rgba(239, 68, 68, 0.15)";
                    e.target.style.color = "#fca5a5";
                    e.target.style.borderColor = "rgba(239, 68, 68, 0.3)";
                  }}
                  onMouseLeave={(e) => {
                    e.target.style.background = "transparent";
                    e.target.style.color = "#94a3b8";
                    e.target.style.borderColor = "rgba(148, 163, 184, 0.2)";
                  }}
                  title={t("editor.clearSnippetButton")}
                >
                  {t("editor.clearSnippetButton")}
                </button>
              )}
            </div>

            {/* 已捕获片段卡片 - 可折叠 */}
            {hasSnippet && (
              <div
                style={{
                  marginTop: 8,
                  borderRadius: 8,
                  background: "rgba(30, 41, 59, 0.8)",
                  border: "1px solid rgba(100, 116, 139, 0.3)",
                  overflow: "hidden",
                  transition: "all 0.25s ease",
                  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
                }}
              >
                {/* 片段头部 - 可点击折叠/展开 */}
                <div
                  onClick={() => setSnippetExpanded(!snippetExpanded)}
                  style={{
                    padding: "10px 12px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    cursor: "pointer",
                    background: "rgba(15, 23, 42, 0.4)",
                    transition: "background 0.15s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(15, 23, 42, 0.6)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(15, 23, 42, 0.4)";
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        backgroundColor: "#22c55e",
                        animation: "pulse 2s infinite",
                      }}
                    />
                    <span style={{ fontSize: 11, fontWeight: 600, color: "#cbd5e1" }}>
                      {t("editor.capturedSnippet")}
                    </span>
                    <span style={{ fontSize: 10, color: "#64748b" }}>
                      ({snippet.length} {t("editor.snippetChars")})
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 14,
                      color: "#94a3b8",
                      transition: "transform 0.25s ease",
                      transform: snippetExpanded ? "rotate(180deg)" : "rotate(0deg)",
                      display: "inline-block",
                    }}
                  >
                    ▼
                  </span>
                </div>

                {/* 片段内容 - 可折叠 */}
                <div
                  style={{
                    maxHeight: snippetExpanded ? "200px" : "0",
                    opacity: snippetExpanded ? 1 : 0,
                    transition: "all 0.25s ease",
                    overflow: "hidden",
                  }}
                >
                  <div
                    className="snippet-scroll"
                    style={{
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      lineHeight: "1.6",
                      backgroundColor: "rgba(15, 23, 42, 0.6)",
                      padding: "10px 12px",
                      fontSize: 11,
                      color: "#cbd5e1",
                      maxHeight: "180px",
                      overflowY: "auto",
                    }}
                  >
                    {snippet}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 消息列表容器 - 带自定义滚动条 */}
          <div
            className="custom-scrollbar"
            style={{
              flex: 1,
              minHeight: 0,
              padding: "12px 14px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
              overflowY: "auto",
            }}
          >
            {/* 消息气泡 */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  alignSelf:
                    msg.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "85%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  background:
                    msg.role === "user"
                      ? "rgba(59, 130, 246, 0.12)"
                      : "rgba(30, 41, 59, 0.6)",
                  border: msg.role === "user" 
                    ? "1px solid rgba(59, 130, 246, 0.3)"
                    : "1px solid rgba(100, 116, 139, 0.25)",
                  fontSize: 12,
                  color: msg.role === "user" ? "#dbeafe" : "#e2e8f0",
                  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
                  lineHeight: "1.6",
                }}
              >
                <div
                  style={{
                    marginBottom: 6,
                    fontSize: 10,
                    color: msg.role === "user" ? "#93c5fd" : "#94a3b8",
                    fontWeight: 500,
                  }}
                >
                  {msg.role === "user" ? t("editor.userLabel") : t("editor.assistantLabel")}
                </div>
                <div
                  style={{
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {/* 思考中指示器 */}
            {sending && (
              <div
                style={{
                  alignSelf: "flex-start",
                  maxWidth: "80%",
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid rgba(100, 116, 139, 0.25)",
                  background: "rgba(30, 41, 59, 0.6)",
                  fontSize: 11,
                  color: "#94a3b8",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    backgroundColor: "#22c55e",
                    animation: "pulse 1.5s infinite",
                  }}
                />
                {t("editor.thinking")}
              </div>
            )}
          </div>

          {/* 输入区 */}
          <div
            style={{
              padding: "12px 14px 14px",
              borderTop: "1px solid rgba(148, 163, 184, 0.12)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              background: "rgba(15, 23, 42, 0.4)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10,
                color: "#64748b",
              }}
            >
              <span>
                {t("editor.enterToSend")}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 8,
              }}
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  hasSnippet
                    ? t("editor.askWithSnippet")
                    : t("editor.askAboutDoc")
                }
                className="custom-scrollbar"
                style={{
                  flex: 1,
                  resize: "none",
                  minHeight: 44,
                  maxHeight: 120,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid rgba(100, 116, 139, 0.3)",
                  backgroundColor: "rgba(30, 41, 59, 0.8)",
                  color: "#e5e7eb",
                  fontSize: 12,
                  outline: "none",
                  fontFamily: "inherit",
                  lineHeight: "1.5",
                  transition: "all 0.15s ease",
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = "rgba(148, 163, 184, 0.5)";
                  e.target.style.backgroundColor = "rgba(30, 41, 59, 0.95)";
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "rgba(100, 116, 139, 0.3)";
                  e.target.style.backgroundColor = "rgba(30, 41, 59, 0.8)";
                }}
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={sending || !input.trim()}
                style={{
                  padding: "10px 18px",
                  borderRadius: 8,
                  border: "none",
                  background:
                    sending || !input.trim()
                      ? "rgba(71, 85, 105, 0.5)"
                      : "linear-gradient(135deg, #3b82f6, #2563eb)",
                  color: sending || !input.trim() ? "#64748b" : "#fff",
                  fontSize: 12,
                  fontWeight: 500,
                  cursor:
                    sending || !input.trim() ? "not-allowed" : "pointer",
                  boxShadow:
                    sending || !input.trim()
                      ? "none"
                      : "0 4px 12px rgba(59, 130, 246, 0.3)",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  if (!sending && input.trim()) {
                    e.target.style.background = "linear-gradient(135deg, #2563eb, #1d4ed8)";
                    e.target.style.transform = "translateY(-1px)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!sending && input.trim()) {
                    e.target.style.background = "linear-gradient(135deg, #3b82f6, #2563eb)";
                    e.target.style.transform = "translateY(0)";
                  }
                }}
              >
                {sending ? t("editor.sending") : t("editor.sendButton")}
              </button>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

