import { describe, expect, it } from "vitest";
import { CLUMP_LAND_CHANCE, CLUMP_TERMINAL_SPEED, simulateClump } from "@/lib/utils/snowClump";
import type { PowderTarget } from "@/lib/utils/snowPowder";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("clump flight", () => {
  it("speeds up as it falls, up to a terminal speed, and leaves the screen", () => {
    const f = simulateClump(100, 0, 0, 0, 8, [], -1, 1000, seeded(1));
    expect(f.landedOn).toBe(-1);
    expect(f.frames[f.frames.length - 1].y).toBeGreaterThan(1000);
    const speed = (a: number, b: number) =>
      (f.frames[b].y - f.frames[a].y) / (f.frames[b].t - f.frames[a].t);
    expect(speed(4, 5)).toBeGreaterThan(speed(1, 2));
    expect(speed(f.frames.length - 3, f.frames.length - 2)).toBeLessThanOrEqual(CLUMP_TERMINAL_SPEED + 1);
  });

  it("tumbles as it falls", () => {
    const f = simulateClump(100, 0, 30, 0, 8, [], -1, 600, seeded(2));
    const rots = new Set(f.frames.map((fr) => Math.round(fr.rot)));
    expect(rots.size).toBeGreaterThan(3);
  });

  it("usually lands on a component below, never on its source, resting on top", () => {
    const own: PowderTarget = { id: 1, left: 0, width: 400, top: 105 };
    const below: PowderTarget = { id: 2, left: 0, width: 400, top: 300 };
    let landed = 0;
    for (let n = 0; n < 200; n++) {
      const f = simulateClump(200, 100, 0, 0, 10, [own, below], 1, 2000, seeded(50 + n));
      expect(f.landedOn).not.toBe(1);
      if (f.landedOn === 2) {
        landed++;
        const last = f.frames[f.frames.length - 1];
        expect(last.y + 10 * 0.4).toBeCloseTo(300, 5);
      }
    }
    expect(landed / 200).toBeGreaterThan(CLUMP_LAND_CHANCE - 0.1);
  });

  it("keeps frame times increasing so they map to keyframe offsets", () => {
    const f = simulateClump(0, 0, 50, -40, 6, [], -1, 800, seeded(3));
    for (let i = 1; i < f.frames.length; i++) expect(f.frames[i].t).toBeGreaterThan(f.frames[i - 1].t);
    expect(f.frames[f.frames.length - 1].t * 1000).toBeCloseTo(f.durationMs, 5);
  });
});
