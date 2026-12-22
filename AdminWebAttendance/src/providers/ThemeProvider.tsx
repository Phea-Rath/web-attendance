"use client";

import React, { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/config";
import {
  DEFAULT_THEME_STYLE,
  applyDarkMode,
  applyThemeStyle,
  readDarkMode,
  readThemeStyle,
  subscribeTheme,
  type ThemeStyle,
} from "@/lib/theme";

interface ThemeContextValue {
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  /** Visual style, independent of light / dark. Remembered per browser. */
  themeStyle: ThemeStyle;
  setThemeStyle: (style: ThemeStyle) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const darkMode = useSyncExternalStore(subscribeTheme, readDarkMode, () => false);
  const themeStyle = useSyncExternalStore<ThemeStyle>(
    subscribeTheme,
    readThemeStyle,
    () => DEFAULT_THEME_STYLE,
  );

  const setDarkMode = useCallback((isDark: boolean) => {
    applyDarkMode(isDark);
    const uid = auth.currentUser?.uid;
    if (uid) {
      setDoc(doc(db, "settings", uid), { darkModeEnabled: isDark }, { merge: true }).catch(() => {});
    }
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode(!darkMode);
  }, [darkMode, setDarkMode]);

  return (
    <ThemeContext.Provider
      value={{ darkMode, setDarkMode, toggleDarkMode, themeStyle, setThemeStyle: applyThemeStyle }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
