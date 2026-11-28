"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/config";

interface ThemeContextValue {
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_KEY = "chomnenh_theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem(THEME_KEY, darkMode ? "dark" : "light");
  }, [darkMode]);

  useEffect(() => {
    queueMicrotask(() => {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") {
        setDarkModeState(saved === "dark");
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setDarkModeState(true);
      }
    });
  }, []);

  const setDarkMode = useCallback((isDark: boolean) => {
    setDarkModeState(isDark);
    const uid = auth.currentUser?.uid;
    if (uid) {
      setDoc(doc(db, "settings", uid), { darkModeEnabled: isDark }, { merge: true }).catch(() => {});
    }
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode(!darkMode);
  }, [darkMode, setDarkMode]);

  return (
    <ThemeContext.Provider value={{ darkMode, setDarkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
