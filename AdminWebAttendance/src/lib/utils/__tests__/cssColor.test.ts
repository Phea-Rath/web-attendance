import { describe, expect, it } from "vitest";
import { cssColorAlpha } from "@/lib/utils/cssColor";

describe("cssColorAlpha", () => {
  it("treats colours without an alpha part as opaque, whatever their channels", () => {
    expect(cssColorAlpha("rgb(0, 0, 0)")).toBe(1);
    expect(cssColorAlpha("rgb(255, 59, 0)")).toBe(1);
    expect(cssColorAlpha("rgb(26, 43, 76)")).toBe(1);
    expect(cssColorAlpha("hsl(120, 50%, 0%)")).toBe(1);
    expect(cssColorAlpha("white")).toBe(1);
  });

  it("reads alpha from rgba and hsla", () => {
    expect(cssColorAlpha("rgba(0, 0, 0, 0)")).toBe(0);
    expect(cssColorAlpha("rgba(255, 255, 255, 0.5)")).toBe(0.5);
    expect(cssColorAlpha("hsla(0, 0%, 100%, 0.25)")).toBe(0.25);
  });

  it("reads alpha from the modern slash syntax, including percentages", () => {
    expect(cssColorAlpha("rgb(0 0 0 / 0.4)")).toBeCloseTo(0.4);
    expect(cssColorAlpha("color(srgb 1 1 1 / 50%)")).toBeCloseTo(0.5);
    expect(cssColorAlpha("oklch(0.7 0.1 200 / 0)")).toBe(0);
  });

  it("treats transparent and empty as invisible", () => {
    expect(cssColorAlpha("transparent")).toBe(0);
    expect(cssColorAlpha("")).toBe(0);
  });
});
