import { describe, expect, it } from "vitest";
import {
  PILE_MAX_HEIGHT,
  breakOff,
  compactPile,
  depositSnow,
  depositVolume,
  maxHeightForWidth,
  pileCapacity,
  pileFullness,
  pileVolume,
  relaxPile,
  resizePile,
} from "@/lib/utils/snowPile";

describe("snow pile on card tops", () => {
  it("holds less snow over the rounded corners than in the middle", () => {
    expect(pileCapacity(0, 50)).toBeLessThan(pileCapacity(25, 50));
    expect(pileCapacity(25, 50)).toBe(PILE_MAX_HEIGHT);
    expect(pileCapacity(49, 50)).toBeCloseTo(pileCapacity(0, 50));
  });

  it("builds a mound where flakes land, highest at the landing spot", () => {
    const pile = new Float32Array(50);
    depositSnow(pile, 25, 1);
    expect(pile[25]).toBeGreaterThan(0);
    expect(pile[25]).toBeGreaterThanOrEqual(pile[23]);
    expect(pile[23]).toBeGreaterThan(pile[20]);
    expect(pile[0]).toBe(0);
  });

  it("never piles above the card's capacity however much falls", () => {
    const pile = new Float32Array(40);
    for (let n = 0; n < 2000; n++) depositSnow(pile, n % 40, 2);
    for (let i = 0; i < pile.length; i++) {
      expect(pile[i]).toBeLessThanOrEqual(pileCapacity(i, pile.length) + 1e-6);
    }
    expect(pile[20]).toBeCloseTo(PILE_MAX_HEIGHT, 0);
  });

  it("smooths out steep spikes", () => {
    const pile = new Float32Array(30);
    pile[15] = 8;
    relaxPile(pile);
    expect(pile[15]).toBeLessThan(8);
    expect(pile[14]).toBeGreaterThan(0);
    expect(pile[16]).toBeGreaterThan(0);
  });

  it("gives small buttons a thinner layer than wide cards", () => {
    expect(maxHeightForWidth(60)).toBeLessThan(maxHeightForWidth(400));
    expect(maxHeightForWidth(400)).toBe(PILE_MAX_HEIGHT);
    expect(maxHeightForWidth(10)).toBeGreaterThan(0);
  });

  it("spills nothing while there is room, and the overflow once full", () => {
    const pile = new Float32Array(50);
    expect(depositSnow(pile, 25, 1)).toBeCloseTo(0, 5);
    let spilled = 0;
    for (let n = 0; n < 1000; n++) spilled += depositSnow(pile, n % 50, 2);
    expect(spilled).toBeGreaterThan(0);
    expect(pileFullness(pile)).toBeGreaterThan(0.5);
  });

  it("conserves snow: what lands either stays or spills", () => {
    const pile = new Float32Array(30);
    let landed = 0;
    let spilled = 0;
    for (let n = 0; n < 500; n++) {
      const volume = 3;
      landed += volume;
      spilled += depositVolume(pile, (n * 7) % 30, volume, 6);
    }
    expect(pileVolume(pile) + spilled).toBeCloseTo(landed, 3);
  });

  it("counts snow landing past the end of a pile as spilled", () => {
    const pile = new Float32Array(10);
    expect(depositSnow(pile, 0, 1)).toBeGreaterThan(0);
  });

  it("breaks a chunk loose and reports how much fell", () => {
    const pile = new Float32Array(40).map((_, i) => Math.min(4, pileCapacity(i, 40)));
    const before = pileVolume(pile);
    const removed = breakOff(pile, 10, 10, 0.7);
    expect(removed).toBeGreaterThan(0);
    expect(pileVolume(pile)).toBeCloseTo(before - removed, 3);
    // The break leaves a dip in the middle of the range, not at its ends.
    expect(pile[15]).toBeLessThan(pile[10]);
  });

  it("measures fullness from bare to full", () => {
    expect(pileFullness(new Float32Array(20))).toBe(0);
    const full = new Float32Array(20).map((_, i) => pileCapacity(i, 20));
    expect(pileFullness(full)).toBeCloseTo(1, 5);
  });

  it("compacts deep snow faster than a thin layer, never below zero", () => {
    const deep = new Float32Array(40).map((_, i) => pileCapacity(i, 40));
    const thin = new Float32Array(40).map((_, i) => pileCapacity(i, 40) * 0.2);
    const deepBefore = pileVolume(deep);
    const thinBefore = pileVolume(thin);
    compactPile(deep, 10);
    compactPile(thin, 10);
    const deepLoss = 1 - pileVolume(deep) / deepBefore;
    const thinLoss = 1 - pileVolume(thin) / thinBefore;
    expect(deepLoss).toBeGreaterThan(0);
    expect(deepLoss).toBeGreaterThan(thinLoss * 5);
    for (const h of deep) expect(h).toBeGreaterThanOrEqual(0);
    expect(compactPile(new Float32Array(10), 5)).toBe(0);
  });

  it("keeps the snow when a card is resized", () => {
    const pile = new Float32Array(40).fill(5);
    const wider = resizePile(pile, 80);
    expect(wider.length).toBe(80);
    expect(wider[40]).toBe(5);
    expect(resizePile(pile, 0).length).toBe(0);
  });
});
