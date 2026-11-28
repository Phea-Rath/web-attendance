"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/config";
import enMessages from "@/lib/i18n/en.json";
import kmMessages from "@/lib/i18n/km.json";

export type AppLanguage = "en" | "km";

const MESSAGES: Record<AppLanguage, Record<string, string>> = {
  en: enMessages as Record<string, string>,
  km: kmMessages as Record<string, string>,
};

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);
const LANG_KEY = "chomnenh_lang";

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>("en");
  const hydratedRef = useRef(false);

  useEffect(() => {
    document.documentElement.lang = lang;
    if (hydratedRef.current) {
      localStorage.setItem(LANG_KEY, lang);
    }
  }, [lang]);

  useEffect(() => {
    queueMicrotask(() => {
      const saved = localStorage.getItem(LANG_KEY);
      hydratedRef.current = true;
      if (saved === "en" || saved === "km") {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    });
  }, []);

  const setLang = useCallback((next: AppLanguage) => {
    hydratedRef.current = true;
    localStorage.setItem(LANG_KEY, next);
    setLangState(next);
    const uid = auth.currentUser?.uid;
    if (uid) {
      setDoc(
        doc(db, "settings", uid),
        { language: next === "km" ? "Khmer" : "English" },
        { merge: true },
      ).catch(() => {});
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "km" : "en");
  }, [lang, setLang]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      let template = MESSAGES[lang]?.[key] ?? MESSAGES.en[key] ?? key;
      if (params) {
        for (const [paramKey, paramVal] of Object.entries(params)) {
          template = template.replaceAll(`{${paramKey}}`, String(paramVal));
        }
      }
      return template;
    },
    [lang],
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
