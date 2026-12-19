/**
 * Clumps: chunks of packed snow that slide off or break loose from a heavy
 * pile. They are dense, so they speed up under gravity (unlike powder),
 * tumble as they fall, and usually stick when they hit a component below.
 *
 * Like powder, the whole fall is worked out once so the browser's compositor
 * can play it; no script runs per clump per frame.
 */

import type { PowderTarget } from "@/lib/utils/snowPowder";

export const CLUMP_GRAVITY = 1400; // px/s²
export const CLUMP_TERMINAL_SPEED = 650; // px/s
const AIR_DRAG = 1.5; // sideways slow-down per second
const STEP_S = 1 / 60;
const RECORD_EVERY = 2; // ~30 keyframes per second: fast falls need them
export const CLUMP_LAND_CHANCE = 0.85;
/** Share of a landing clump's snow that bursts into powder on impact. */
export const CLUMP_PUFF_SHARE = 0.25;

type Rand = () => number;

export interface ClumpFrame {
  x: number;
  y: number;
  rot: number; // degrees
  t: number; // seconds since it came loose
}

export interface ClumpFlight {
  frames: ClumpFrame[];
  durationMs: number;
  landedOn: number; // target id, or -1 if it fell off the screen
  landX: number;
}

/**
 * Work out a clump's fall from (x, y) until it lands on a target below
 * (never its source) or leaves the bottom of the screen.
 * `size` is its diameter in px: its lower edge is what touches down.
 */
export function simulateClump(
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  targets: PowderTarget[],
  sourceId: number,
  viewportHeight: number,
  rand: Rand = Math.random,
): ClumpFlight {
  const spin = (rand() - 0.5) * 360;
  let rot = rand() * 360;
  const frames: ClumpFrame[] = [{ x, y, rot, t: 0 }];
  const reach = size * 0.4; // centre to the lower edge
  let t = 0;
  let step = 0;
  // A generous cap: even a slow clump crosses any screen well within this.
  const maxT = 6;
  while (y - size < viewportHeight && t < maxT) {
    t += STEP_S;
    step++;
    const prevBottom = y + reach;
    vy = Math.min(CLUMP_TERMINAL_SPEED, vy + CLUMP_GRAVITY * STEP_S);
    vx *= Math.max(0, 1 - AIR_DRAG * STEP_S);
    x += vx * STEP_S;
    y += vy * STEP_S;
    rot += spin * STEP_S;
    const bottom = y + reach;

    for (const target of targets) {
      if (target.id === sourceId) continue;
      if (x < target.left || x > target.left + target.width) continue;
      if (prevBottom <= target.top && bottom > target.top && rand() < CLUMP_LAND_CHANCE) {
        frames.push({ x, y: target.top - reach, rot, t });
        return { frames, durationMs: t * 1000, landedOn: target.id, landX: x };
      }
    }
    if (step % RECORD_EVERY === 0) frames.push({ x, y, rot, t });
  }
  if (frames[frames.length - 1].t !== t) frames.push({ x, y, rot, t });
  return { frames, durationMs: t * 1000, landedOn: -1, landX: x };
}
