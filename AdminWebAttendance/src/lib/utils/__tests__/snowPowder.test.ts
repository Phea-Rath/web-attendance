import { describe, expect, it } from "vitest";
import { pileCapacity, pileVolume, relaxPile } from "@/lib/utils/snowPile";
import {
  POWDER_LAND_CHANCE,
  grainCount,
  pickWeighted,
  shakeLoose,
  simulatePowder,
  type PowderTarget,
} from "@/lib/utils/snowPowder";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A pile filled to capacity and settled, as it would be on a real component. */
const fullPile = (n: number) => {
  const pile = new Float32Array(n).map((_, i) => pileCapacity(i, n));
  relaxPile(pile);
  return pile;
};

describe("powder snow", () => {
  it("knocks loose more snow the harder the shake, and conserves it", () => {
    const gentle = fullPile(40);
    const hard = fullPile(40);
    const before = pileVolume(gentle);
    const a = shakeLoose(gentle, 0.2, seeded(1));
    const b = shakeLoose(hard, 0.9, seeded(1));
    const sum = (x: Float32Array) => x.reduce((s, v) => s + v, 0);
    expect(sum(b)).toBeGreaterThan(sum(a));
    expect(pileVolume(gentle) + sum(a)).toBeCloseTo(before, 3);
    expect(shakeLoose(fullPile(10), 0).every((v) => v === 0)).toBe(true);
  });

  it("drifts down slowly and thins out when nothing is below", () => {
    const flight = simulatePowder(100, 100, 40, -50, [], -1, 2000, seeded(2));
    expect(flight.landedOn).toBe(-1);
    const first = flight.frames[0];
    const last = flight.frames[flight.frames.length - 1];
    expect(last.opacity).toBeCloseTo(0, 2);
    expect(last.y).toBeGreaterThan(first.y);
    // Light powder: well under the fall speed of a dropped clump.
    expect((last.y - first.y) / (flight.durationMs / 1000)).toBeLessThan(120);
    // It puffed upward before falling.
    expect(Math.min(...flight.frames.map((f) => f.y))).toBeLessThan(first.y);
  });

  it("can settle on a component below, but never back on its own", () => {
    const below: PowderTarget = { id: 7, left: 0, width: 400, top: 130 };
    const own: PowderTarget = { id: 1, left: 0, width: 400, top: 110 };
    let landed = 0;
    for (let n = 0; n < 200; n++) {
      const f = simulatePowder(200, 100, 0, 0, [own, below], 1, 2000, seeded(100 + n));
      expect(f.landedOn).not.toBe(1);
      if (f.landedOn === 7) {
        landed++;
        const last = f.frames[f.frames.length - 1];
        expect(last.y).toBeCloseTo(130, 5);
        expect(last.opacity).toBe(0);
      }
    }
    // Roughly the landing chance, give or take randomness.
    expect(landed / 200).toBeGreaterThan(POWDER_LAND_CHANCE - 0.15);
    expect(landed / 200).toBeLessThan(POWDER_LAND_CHANCE + 0.15);
  });

  it("keeps frame times in order so they map to keyframe offsets", () => {
    const f = simulatePowder(0, 0, 80, -30, [], -1, 900, seeded(4));
    for (let i = 1; i < f.frames.length; i++) {
      expect(f.frames[i].t).toBeGreaterThan(f.frames[i - 1].t);
    }
    expect(f.frames[f.frames.length - 1].t * 1000).toBeCloseTo(f.durationMs, 5);
  });

  it("picks grains from where the snow came off", () => {
    const w = new Float32Array([0, 0, 5, 0]);
    for (let n = 0; n < 20; n++) expect(pickWeighted(w, seeded(n))).toBe(2);
  });

  it("shows more grains for more snow, within limits", () => {
    expect(grainCount(0.1)).toBe(0);
    expect(grainCount(2)).toBeGreaterThanOrEqual(3);
    expect(grainCount(30)).toBeGreaterThan(grainCount(5));
    expect(grainCount(10000)).toBe(36);
  });
});
