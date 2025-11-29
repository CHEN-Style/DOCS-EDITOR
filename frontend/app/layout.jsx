import { LanguageProvider } from "../lib/i18n/LanguageContext";

export const metadata = {
  title: "ONLYOFFICE Docs Editor MVP",
  description: "Upload and edit DOCX online with ONLYOFFICE",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="zh-CN"
      style={{
        height: "100%",
      }}
    >
      <body
        style={{
          margin: 0,
          height: "100%",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif",
          background: "#f5f5f7",
          overflow: "hidden",
        }}
      >
        <LanguageProvider>
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            {children}
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}


