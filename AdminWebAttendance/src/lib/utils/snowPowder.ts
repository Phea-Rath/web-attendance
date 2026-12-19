/**
 * Powder snow: what comes off a pile when its component is jolted.
 *
 * Unlike clumps, powder is light. It puffs up and out, is slowed hard by the
 * air, flutters, drifts down slowly and mostly thins out and disappears;
 * some of it settles on components below. Each grain's whole flight is
 * worked out once when it is shaken loose, so the browser's compositor can
 * play it with no per-frame work.
 */

import { PILE_MAX_HEIGHT, relaxPile } from "@/lib/utils/snowPile";

export const POWDER_GRAVITY = 260; // px/s², light flakes accelerate gently
const TERMINAL: [number, number] = [45, 110]; // px/s, slow like real powder
const DRAG = 2.2; // how quickly the air kills sideways speed, per second
const LIFE_S: [number, number] = [1.4, 3.2]; // seconds before a grain has thinned out
const FADE_FROM = 0.45; // grains start thinning out after this share of their life
const STEP_S = 1 / 30;
const RECORD_EVERY = 2; // keyframe every other step (~15 per second)
const SETTLE_FADE_S = 0.12; // a grain that lands melts into the pile this fast
export const POWDER_LAND_CHANCE = 0.45;

type Rand = () => number;
const between = (r: Rand, [a, b]: [number, number]) => a + r() * (b - a);

/** A component top that powder could settle on, in viewport px. */
export interface PowderTarget {
  id: number;
  left: number;
  width: number;
  top: number; // y of the snow surface (component top minus its pile)
}

export interface PowderFrame {
  x: number;
  y: number;
  opacity: number;
  t: number; // seconds since the grain came loose
}

export interface PowderFlight {
  frames: PowderFrame[];
  durationMs: number;
  landedOn: number; // target id, or -1 if it thinned out or left the screen
  landX: number;
}

/**
 * Work out a grain's flight from where it came loose until it settles,
 * thins out or leaves the screen.
 */
export function simulatePowder(
  x: number,
  y: number,
  vx: number,
  vy: number,
  targets: PowderTarget[],
  sourceId: number,
  viewportHeight: number,
  rand: Rand = Math.random,
): PowderFlight {
  const terminal = between(rand, TERMINAL);
  const life = between(rand, LIFE_S);
  const flutterAmp = 10 + rand() * 25; // px/s
  const flutterHz = 1.5 + rand() * 1.5;
  const flutterPhase = rand() * Math.PI * 2;
  const opacityAt = (t: number) =>
    t < FADE_FROM * life ? 1 : Math.max(0, 1 - (t - FADE_FROM * life) / ((1 - FADE_FROM) * life));

  const frames: PowderFrame[] = [{ x, y, opacity: 1, t: 0 }];
  let t = 0;
  let step = 0;
  while (t < life && y < viewportHeight + 10) {
    t += STEP_S;
    step++;
    vy = Math.min(terminal, vy + POWDER_GRAVITY * STEP_S);
    vx *= Math.exp(-DRAG * STEP_S);
    const prevY = y;
    x += (vx + Math.sin(flutterPhase + t * flutterHz * Math.PI * 2) * flutterAmp) * STEP_S;
    y += vy * STEP_S;

    // Settling: only on the way down, and only some grains stick.
    if (vy > 0) {
      for (const target of targets) {
        if (target.id === sourceId) continue;
        if (x < target.left || x > target.left + target.width) continue;
        if (prevY <= target.top && y > target.top && rand() < POWDER_LAND_CHANCE) {
          const o = opacityAt(t);
          frames.push({ x, y: target.top, opacity: o, t });
          frames.push({ x, y: target.top, opacity: 0, t: t + SETTLE_FADE_S });
          return { frames, durationMs: (t + SETTLE_FADE_S) * 1000, landedOn: target.id, landX: x };
        }
      }
    }
    if (step % RECORD_EVERY === 0) frames.push({ x, y, opacity: opacityAt(t), t });
  }
  const last = frames[frames.length - 1];
  if (last.t !== t) frames.push({ x, y, opacity: opacityAt(t), t });
  return { frames, durationMs: t * 1000, landedOn: -1, landX: x };
}

/**
 * Shake a pile: knock loose about `strength` (0..1) of its snow, more where
 * it is deep. Returns how much came off each bucket.
 */
export function shakeLoose(
  pile: Float32Array,
  strength: number,
  rand: Rand = Math.random,
  maxHeight = PILE_MAX_HEIGHT,
): Float32Array {
  const removed = new Float32Array(pile.length);
  const s = Math.max(0, Math.min(1, strength));
  if (s === 0) return removed;
  let before = 0;
  let taken = 0;
  for (let i = 0; i < pile.length; i++) {
    before += pile[i];
    const take = Math.min(pile[i], pile[i] * s * (0.6 + rand() * 0.4));
    pile[i] -= take;
    removed[i] = take;
    taken += take;
  }
  relaxPile(pile, maxHeight);
  // Settling can trim snow over the rounded ends; that falls off too.
  let after = 0;
  for (let i = 0; i < pile.length; i++) after += pile[i];
  const trimmed = before - taken - after;
  if (trimmed > 0 && pile.length > 0) {
    removed[0] += trimmed / 2;
    removed[pile.length - 1] += trimmed / 2;
  }
  return removed;
}

/** Pick a bucket at random, weighted by how much snow came off it. */
export function pickWeighted(weights: Float32Array, rand: Rand = Math.random): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  if (total <= 0) return Math.floor(rand() * weights.length);
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** How many grains to show for a given volume of snow shaken loose. */
export function grainCount(volume: number): number {
  if (volume < 0.5) return 0;
  return Math.max(3, Math.min(36, Math.round(volume / 1.2)));
}
