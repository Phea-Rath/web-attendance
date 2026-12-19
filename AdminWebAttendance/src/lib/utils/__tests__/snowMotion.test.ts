import { describe, expect, it } from "vitest";
import {
  LAYERS,
  LAYER_ORDER,
  flakeKeyframes,
  flakePosition,
  MIN_INTENSITY,
  gustSamples,
  interpolate,
  layerCounts,
  planFlake,
  snowfallIntensity,
} from "@/lib/utils/snowMotion";

/** Small deterministic random source so plans are reproducible. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("snow motion model", () => {
  it("makes nearer layers bigger, brighter and faster (parallax)", () => {
    for (let i = 1; i < LAYER_ORDER.length; i++) {
      const farther = LAYERS[LAYER_ORDER[i - 1]];
      const nearer = LAYERS[LAYER_ORDER[i]];
      expect(nearer.size[0]).toBeGreaterThanOrEqual(farther.size[1]);
      expect(nearer.speed[0]).toBeGreaterThanOrEqual(farther.speed[1]);
      expect(nearer.opacity[0]).toBeGreaterThanOrEqual(farther.opacity[1]);
      expect(nearer.gust).toBeGreaterThan(farther.gust);
    }
  });

  it("never settles far flakes, and settles nearer flakes more often and more heavily", () => {
    expect(LAYERS.far.landChance).toBe(0);
    expect(LAYERS.mid.landChance).toBeGreaterThan(0);
    expect(LAYERS.near.landChance).toBeGreaterThan(LAYERS.mid.landChance);
    expect(LAYERS.near.landAmount).toBeGreaterThan(LAYERS.mid.landAmount);
  });

  it("keeps big crystals to roughly one flake in ten", () => {
    const share = LAYER_ORDER.reduce((sum, l) => sum + LAYERS[l].share * LAYERS[l].crystalChance, 0);
    expect(share).toBeGreaterThan(0.06);
    expect(share).toBeLessThan(0.14);
  });

  it("splits the flake budget across layers without losing any", () => {
    for (const total of [0, 7, 25, 140]) {
      const c = layerCounts(total);
      expect(c.far + c.mid + c.near).toBe(total);
    }
  });

  it("falls from above the screen to below it", () => {
    const plan = planFlake("near", 1200, 800, 0.1, seeded(1));
    expect(flakePosition(plan, 0).y).toBeLessThan(0);
    expect(flakePosition(plan, 1).y).toBeGreaterThan(800);
    expect(plan.durationMs).toBeGreaterThan(0);
  });

  it("gives flakes different sway rhythms", () => {
    const rand = seeded(7);
    const lengths = new Set(
      Array.from({ length: 20 }, () => planFlake("mid", 1200, 800, 0, rand).xs.length),
    );
    expect(lengths.size).toBeGreaterThan(3);
  });

  it("locates a flake exactly where its keyframes put it", () => {
    const plan = planFlake("near", 1200, 800, 0.15, seeded(3));
    const frames = flakeKeyframes(plan);
    const n = frames.length - 1;
    for (const i of [0, Math.floor(n / 3), n]) {
      const { x, y } = flakePosition(plan, i / n);
      const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(String(frames[i].transform));
      expect(m).not.toBeNull();
      expect(Number(m![1]) + plan.size / 2).toBeCloseTo(x, 1);
      expect(Number(m![2]) + plan.size / 2).toBeCloseTo(y, 1);
    }
  });

  it("keeps a flake's look when replanning only its path", () => {
    const rand = seeded(5);
    const first = planFlake("near", 1200, 800, 0, rand);
    const next = planFlake("near", 1200, 800, 0, rand, first);
    expect(next.size).toBe(first.size);
    expect(next.crystal).toBe(first.crystal);
    expect(next.opacity).toBe(first.opacity);
    expect(next.xs).not.toEqual(first.xs);
  });

  it("pushes flakes with the shared gusts, near ones further than far ones", () => {
    const gust = { samples: Array.from({ length: 49 }, () => 1), nowMs: 0 }; // steady full gust
    const calm = planFlake("near", 1200, 800, 0, seeded(9));
    const windy = planFlake("near", 1200, 800, 0, seeded(9), undefined, gust);
    expect(windy.xs[0] - calm.xs[0]).toBeCloseTo(LAYERS.near.gust, 5);
    const farCalm = planFlake("far", 1200, 800, 0, seeded(9));
    const farWindy = planFlake("far", 1200, 800, 0, seeded(9), undefined, gust);
    expect(farWindy.xs[0] - farCalm.xs[0]).toBeCloseTo(LAYERS.far.gust, 5);
    expect(LAYERS.near.gust).toBeGreaterThan(LAYERS.far.gust);
  });

  it("samples near flakes' sway more finely so their path looks smooth", () => {
    expect(LAYERS.near.swaySamples).toBeGreaterThan(LAYERS.far.swaySamples);
    expect(LAYERS.near.swaySamples).toBeGreaterThanOrEqual(12);
  });

  it("carries the flake's opacity in its keyframes", () => {
    const plan = planFlake("mid", 1200, 800, 0, seeded(8));
    for (const k of flakeKeyframes(plan)) expect(k.opacity).toBe(plan.opacity);
  });

  it("varies snowfall between lulls and heavy spells", () => {
    const phases: [number, number] = [0.3, 1.7];
    const values = Array.from({ length: 400 }, (_, i) => snowfallIntensity(i * 2000, phases));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(MIN_INTENSITY - 1e-9);
    expect(Math.max(...values)).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
    // Changes slowly: a few seconds apart it barely moves.
    expect(Math.abs(snowfallIntensity(5000, phases) - snowfallIntensity(7000, phases))).toBeLessThan(0.05);
  });

  it("interpolates linearly between samples", () => {
    expect(interpolate([0, 10, 20], 0.25)).toBeCloseTo(5);
    expect(interpolate([0, 10, 20], 1)).toBe(20);
    expect(interpolate([4], 0.5)).toBe(4);
  });

  it("produces gusts that loop smoothly and stay within -1..1", () => {
    const g = gustSamples(seeded(11));
    expect(g[0]).toBeCloseTo(g[g.length - 1], 6);
    for (const v of g) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });
});
