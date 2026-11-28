import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/lib/i18n/en.json";
import km from "@/lib/i18n/km.json";

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("EN/KM i18n dictionary parity", () => {
  const enObj = en as Record<string, string>;
  const kmObj = km as Record<string, string>;

  it("has identical keys in en.json and km.json", () => {
    const enKeys = Object.keys(enObj).sort();
    const kmKeys = Object.keys(kmObj).sort();
    expect(kmKeys).toEqual(enKeys);
  });

  it("has no empty values in either locale", () => {
    for (const [key, val] of Object.entries(enObj)) {
      expect(val.trim().length, `en.${key} is empty`).toBeGreaterThan(0);
    }
    for (const [key, val] of Object.entries(kmObj)) {
      expect(val.trim().length, `km.${key} is empty`).toBeGreaterThan(0);
    }
  });

  it("defines every t(...) key referenced across src/", () => {
    const srcRoot = path.resolve(__dirname, "../../..");
    const files = collectSourceFiles(srcRoot);
    const missing: string[] = [];
    for (const f of files) {
      const content = fs.readFileSync(f, "utf8");
      const matches = content.matchAll(/\bt\(\s*["']([a-zA-Z0-9_.-]+)["']\s*(?:,|\))/g);
      for (const m of matches) {
        const key = m[1];
        if (!(key in enObj) || !(key in kmObj)) {
          missing.push(`${path.relative(srcRoot, f)} -> ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
