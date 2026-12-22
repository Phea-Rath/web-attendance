/**
 * Appearance has two independent parts, both held on <html>:
 *  - the style ("glass" or "system") as data-theme
 *  - light / dark as the "dark" class
 * THEME_INIT_SCRIPT sets both before first paint; the DOM is then the source
 * of truth that ThemeProvider reads.
 */
export type ThemeStyle = "glass" | "system";

export const THEME_STYLES: ThemeStyle[] = ["glass", "system"];
export const DARK_KEY = "chomnenh_theme";
export const STYLE_KEY = "chomnenh_theme_style";

export function parseThemeStyle(value: string | null | undefined): ThemeStyle {
  return value === "system" ? "system" : "glass";
}

/** Runs inline in <head>, so it must stay self-contained. */
export const THEME_INIT_SCRIPT = `(function(){try{
var e=document.documentElement,d=localStorage.getItem("${DARK_KEY}"),s=localStorage.getItem("${STYLE_KEY}");
e.classList.toggle("dark",d==="dark"||(d!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches));
e.dataset.theme=s==="system"?"system":"glass";
}catch(_){}})()`;

const listeners = new Set<() => void>();

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const readDarkMode = () => document.documentElement.classList.contains("dark");
export const readThemeStyle = () => parseThemeStyle(document.documentElement.dataset.theme);

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the choice still applies until reload.
  }
}

export function applyDarkMode(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  save(DARK_KEY, dark ? "dark" : "light");
  listeners.forEach((l) => l());
}

export function applyThemeStyle(style: ThemeStyle) {
  document.documentElement.dataset.theme = style;
  save(STYLE_KEY, style);
  listeners.forEach((l) => l());
}
