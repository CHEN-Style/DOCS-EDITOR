"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../lib/i18n/LanguageContext";
import LanguageSwitcher from "../components/LanguageSwitcher";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleUpload = async (e) => {
    e.preventDefault();
    setError("");
    if (!file) {
      setError(t("home.selectFileError"));
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${BACKEND_BASE_URL}/api/upload`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error(t("home.uploadError"));
      const data = await res.json();

      // 上传成功后跳转到编辑器页面
      if (data?.id) {
        router.push(`/editor/${data.id}`);
      } else {
        throw new Error(t("home.uploadSuccessNoId"));
      }
    } catch (err) {
      setError(err.message || t("home.operationFailed"));
    } finally {
      setUploading(false);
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
      <header
        style={{
          padding: "16px 32px",
          borderBottom: "1px solid #e5e5ea",
          backgroundColor: "#ffffffaa",
          backdropFilter: "blur(10px)",
          position: "sticky",
          top: 0,
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            {t("common.appName")}
          </h1>
          <p style={{ margin: "4px 0 0", color: "#666" }}>
            {t("home.subtitle")}
          </p>
        </div>
        <LanguageSwitcher />
      </header>

      <main
        style={{
          flex: 1,
          overflow: "hidden",
          padding: "32px 32px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        <section
          style={{
            background: "#fff",
            borderRadius: 16,
            padding: 24,
            boxShadow: "0 18px 45px rgba(15, 23, 42, 0.08)",
            maxWidth: 720,
          }}
        >
          <h2
            style={{
              margin: 0,
              marginBottom: 8,
              fontSize: 18,
              fontWeight: 600,
            }}
          >
            {t("home.sectionTitle")}
          </h2>
          <p style={{ margin: 0, marginBottom: 16, color: "#6b7280" }}>
            {t("home.sectionDescription")}
          </p>

          <form
            onSubmit={handleUpload}
            style={{ display: "flex", flexDirection: "column", gap: 16 }}
          >
            <label
              style={{
                fontWeight: 500,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {t("home.selectFile")}
              <input
                type="file"
                accept=".doc,.docx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
            <button
              type="submit"
              disabled={uploading}
              style={{
                padding: "10px 18px",
                borderRadius: 999,
                border: "none",
                background:
                  "linear-gradient(135deg, #2563eb, #4f46e5, #7c3aed)",
                color: "#fff",
                fontWeight: 500,
                cursor: uploading ? "not-allowed" : "pointer",
                boxShadow: "0 10px 25px -5px rgba(37, 99, 235, 0.55)",
                alignSelf: "flex-start",
              }}
            >
              {uploading ? t("home.uploading") : t("home.uploadButton")}
            </button>
          </form>

          {error && (
            <p style={{ marginTop: 12, color: "#dc2626", fontSize: 14 }}>
              {error}
            </p>
          )}

          <p style={{ marginTop: 16, fontSize: 13, color: "#9ca3af" }}>
            {t("home.backendNote")}{" "}
            <code style={{ background: "#f3f4f6", padding: "2px 6px" }}>
              {BACKEND_BASE_URL}
            </code>
            {t("home.onlyofficeNote")}{" "}
            <code style={{ background: "#f3f4f6", padding: "2px 6px" }}>
              ONLYOFFICE_DOCS_URL
            </code>
            {t("home.onlyofficeNoteEnd")}
          </p>
        </section>
      </main>
    </div>
  );
}

