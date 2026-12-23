import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import manifest from "../manifest";

describe("web app manifest", () => {
  it("meets the browser's install requirements", () => {
    const m = manifest();
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    const sizes = m.icons?.filter((i) => i.purpose === "any").map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });

  it("lists icons that exist at the size they claim", () => {
    for (const icon of manifest().icons ?? []) {
      const png = readFileSync(path.join(process.cwd(), "public", icon.src));
      // Width and height sit at bytes 16 and 20 of a PNG.
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
  });
});
