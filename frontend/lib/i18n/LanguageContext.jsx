"use client";

import { createContext, useContext, useState, useEffect } from "react";
import { translations, getTranslation } from "./translations";

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [locale, setLocale] = useState("zh");

  // 从 localStorage 读取保存的语言偏好
  useEffect(() => {
    const saved = localStorage.getItem("preferred-language");
    if (saved && (saved === "zh" || saved === "en")) {
      setLocale(saved);
    }
  }, []);

  // 切换语言
  const toggleLanguage = () => {
    const newLocale = locale === "zh" ? "en" : "zh";
    setLocale(newLocale);
    localStorage.setItem("preferred-language", newLocale);
  };

  // 设置特定语言
  const setLanguage = (lang) => {
    if (lang === "zh" || lang === "en") {
      setLocale(lang);
      localStorage.setItem("preferred-language", lang);
    }
  };

  // 翻译函数
  const t = (key) => getTranslation(locale, key);

  return (
    <LanguageContext.Provider value={{ locale, toggleLanguage, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

// 自定义 Hook
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}

