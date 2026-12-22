import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DARK_KEY,
  STYLE_KEY,
  THEME_INIT_SCRIPT,
  applyDarkMode,
  applyThemeStyle,
  readDarkMode,
  readThemeStyle,
  subscribeTheme,
} from "@/lib/theme";

const runInit = (prefersDark = false) => {
  vi.stubGlobal("matchMedia", () => ({ matches: prefersDark }));
  new Function(THEME_INIT_SCRIPT)();
};

describe("theme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "font-vars";
    delete document.documentElement.dataset.theme;
  });

  it("defaults to the system style and the OS light/dark preference", () => {
    runInit(true);
    expect(readThemeStyle()).toBe("system");
    expect(readDarkMode()).toBe(true);
    expect(localStorage.getItem(DARK_KEY)).toBeNull();
  });

  it("restores the saved style and dark mode after a reload", () => {
    applyThemeStyle("system");
    applyDarkMode(true);
    document.documentElement.className = "font-vars";
    delete document.documentElement.dataset.theme;

    runInit();
    expect(readThemeStyle()).toBe("system");
    expect(readDarkMode()).toBe(true);
    expect(document.documentElement.classList.contains("font-vars")).toBe(true);
  });

  it("keeps style and dark mode independent", () => {
    applyThemeStyle("system");
    applyDarkMode(true);
    applyDarkMode(false);
    expect(readThemeStyle()).toBe("system");
  });

  it("keeps glass for someone who chose it", () => {
    applyThemeStyle("glass");
    delete document.documentElement.dataset.theme;
    runInit();
    expect(readThemeStyle()).toBe("glass");
  });

  it("falls back to the default for an unknown saved style", () => {
    localStorage.setItem(STYLE_KEY, "nope");
    runInit();
    expect(readThemeStyle()).toBe("system");
  });

  it("notifies subscribers until they unsubscribe", () => {
    const fn = vi.fn();
    const stop = subscribeTheme(fn);
    applyThemeStyle("system");
    stop();
    applyThemeStyle("glass");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
