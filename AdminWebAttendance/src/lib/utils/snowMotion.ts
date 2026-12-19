/**
 * Motion model for falling snow.
 *
 * Every flake belongs to a depth layer. Far flakes are small, faint and slow;
 * near flakes are bigger, brighter and faster, which gives the snow parallax.
 * A flake's whole fall is planned up front as a list of samples so it can be
 * played by the browser's compositor (Web Animations) and still be located
 * exactly from JavaScript when we need to know whether it hit a card.
 */

export type LayerName = "far" | "mid" | "near";

export interface LayerProfile {
  share: number; // fraction of all flakes in this layer
  size: [number, number]; // dot diameter in px
  speed: [number, number]; // fall speed in px per second
  opacity: [number, number];
  sway: [number, number]; // side-to-side amplitude in px
  swayPeriod: [number, number]; // seconds per sway cycle
  gust: number; // how far wind gusts push this layer, in px
  crystalChance: number; // chance a flake is a six-armed crystal
  crystalScale: number; // crystal size relative to a dot of the same layer
  softness: number; // 0 = crisp dot, 1 = very soft dot
  landChance: number; // chance a flake sticks when it reaches a component
  landAmount: number; // peak height (px) of the mound a landed dot leaves
  swaySamples: number; // keyframes per sway cycle; more for near flakes, whose path is easier to see
}

export const LAYERS: Record<LayerName, LayerProfile> = {
  far: {
    share: 0.45,
    size: [1.5, 2.5],
    speed: [22, 38],
    opacity: [0.3, 0.5],
    sway: [4, 10],
    swayPeriod: [5, 9],
    gust: 14,
    crystalChance: 0,
    crystalScale: 1,
    softness: 0.8,
    landChance: 0, // far flakes are behind the page: they never settle on it
    landAmount: 0,
    swaySamples: 8,
  },
  mid: {
    share: 0.33,
    size: [2.5, 4],
    speed: [40, 65],
    opacity: [0.5, 0.75],
    sway: [8, 18],
    swayPeriod: [4, 7],
    gust: 28,
    crystalChance: 0.08,
    crystalScale: 3,
    softness: 0.5,
    landChance: 0.3,
    landAmount: 1.2,
    swaySamples: 12,
  },
  near: {
    share: 0.22,
    size: [4, 6.5],
    speed: [65, 105],
    opacity: [0.75, 1],
    sway: [14, 30],
    swayPeriod: [3, 6],
    gust: 48,
    crystalChance: 0.4,
    crystalScale: 2.6,
    softness: 0.25,
    landChance: 0.5,
    landAmount: 2.2,
    swaySamples: 16,
  },
};

export const LAYER_ORDER: LayerName[] = ["far", "mid", "near"];

/** Wind gusts repeat over this period; long enough not to feel looped. */
export const GUST_PERIOD_MS = 27000;
const GUST_SAMPLES = 48;
const MIN_SAMPLES_PER_SECOND = 2; // enough to follow the slow gust curve
const MAX_SAMPLES = 240;

export interface FlakePlan {
  layer: LayerName;
  crystal: boolean;
  size: number; // rendered width/height in px
  opacity: number;
  durationMs: number;
  startY: number; // centre y at the start of the fall
  endY: number; // centre y at the end of the fall
  xs: number[]; // centre x at evenly spaced moments of the fall
  rot0: number; // degrees
  spin: number; // degrees turned over the whole fall
}

type Rand = () => number;

/** Position (0..1) within the repeating gust period for a clock time in ms. */
function gustPhase(ms: number): number {
  return (((ms % GUST_PERIOD_MS) + GUST_PERIOD_MS) % GUST_PERIOD_MS) / GUST_PERIOD_MS;
}
const between = (r: Rand, [a, b]: [number, number]) => a + r() * (b - a);

export type FlakeLook = Pick<FlakePlan, "crystal" | "size" | "opacity">;

/** Shared wind gusts, built into each flake's path (see gustSamples). */
export interface GustClock {
  samples: number[]; // one gust period, -1..1
  nowMs: number; // current time on the shared gust clock
  progress?: number; // how far into its fall the flake starts (0..1), default 0
}

/**
 * Plan one flake's fall across a viewport of the given size.
 * `slant` is the steady wind: horizontal px drifted per px fallen.
 * Pass `look` to keep an existing flake's appearance and only plan a new
 * path, so restarting a flake doesn't make the browser restyle it.
 */
export function planFlake(
  layer: LayerName,
  width: number,
  height: number,
  slant: number,
  rand: Rand = Math.random,
  look?: FlakeLook,
  gust?: GustClock,
): FlakePlan {
  const p = LAYERS[layer];
  const crystal = look ? look.crystal : rand() < p.crystalChance;
  const dot = between(rand, p.size);
  const size = look ? look.size : crystal ? dot * p.crystalScale : dot;
  // Big open crystals catch more air and fall a little slower than dense pellets.
  const speed = between(rand, p.speed) * (crystal ? 0.85 : 1);
  const startY = -size - 10;
  const endY = height + size + 10;
  const fall = endY - startY;
  const durationMs = (fall / speed) * 1000;

  const drift = slant * fall;
  const sway = between(rand, p.sway);
  const swayCycles = durationMs / 1000 / between(rand, p.swayPeriod);
  const phase = rand() * Math.PI * 2;
  const pad = p.gust + sway + size;
  const minX = Math.min(0, -drift) - pad;
  const maxX = width + Math.max(0, -drift) + pad;
  const x0 = minX + rand() * (maxX - minX);

  const samples = Math.min(
    MAX_SAMPLES,
    Math.max(2, Math.ceil(swayCycles * p.swaySamples), Math.ceil((durationMs / 1000) * MIN_SAMPLES_PER_SECOND)),
  );
  // A flake starting mid-fall began its fall in the past.
  const gustStart = gust ? gust.nowMs - (gust.progress ?? 0) * durationMs : 0;
  const xs: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    // Gusts follow one shared clock, so every flake on screen is pushed by
    // the same wind at the same moment, near ones further than far ones.
    const g = gust ? interpolate(gust.samples, gustPhase(gustStart + u * durationMs)) * p.gust : 0;
    xs.push(x0 + drift * u + sway * Math.sin(Math.PI * 2 * swayCycles * u + phase) + g);
  }

  return {
    layer,
    crystal,
    size,
    opacity: look ? look.opacity : between(rand, p.opacity),
    durationMs,
    startY,
    endY,
    xs,
    rot0: rand() * 60,
    spin: crystal ? (rand() - 0.5) * 240 : 0,
  };
}

/** Linear interpolation through evenly spaced samples, as the compositor plays them. */
export function interpolate(values: number[], u: number): number {
  if (values.length === 1) return values[0];
  const t = Math.max(0, Math.min(1, u)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(t));
  return values[i] + (values[i + 1] - values[i]) * (t - i);
}

/** Centre of the flake at progress u (0 = start of the fall, 1 = end). */
export function flakePosition(plan: FlakePlan, u: number): { x: number; y: number } {
  return {
    x: interpolate(plan.xs, u),
    y: plan.startY + (plan.endY - plan.startY) * Math.max(0, Math.min(1, u)),
  };
}

/** Web Animations keyframes for the planned fall. */
export function flakeKeyframes(plan: FlakePlan): Keyframe[] {
  const n = plan.xs.length - 1;
  const half = plan.size / 2;
  return plan.xs.map((x, i) => {
    const u = i / n;
    const y = plan.startY + (plan.endY - plan.startY) * u;
    const rotate = plan.crystal ? ` rotate(${(plan.rot0 + plan.spin * u).toFixed(1)}deg)` : "";
    return {
      transform: `translate3d(${(x - half).toFixed(2)}px, ${(y - half).toFixed(2)}px, 0)${rotate}`,
      // Opacity lives in the animation, not the element, so a flake waiting
      // out a lull (animation delay) is invisible.
      opacity: plan.opacity,
    };
  });
}

/**
 * Shared wind gusts, -1..1, sampled over one gust period. All layers use the
 * same gusts (it is one wind), scaled by each layer's `gust` distance.
 */
export function gustSamples(rand: Rand = Math.random): number[] {
  const a = rand() * Math.PI * 2;
  const b = rand() * Math.PI * 2;
  const out: number[] = [];
  for (let i = 0; i <= GUST_SAMPLES; i++) {
    const u = i / GUST_SAMPLES;
    out.push(0.65 * Math.sin(Math.PI * 2 * u + a) + 0.35 * Math.sin(Math.PI * 6 * u + b));
  }
  return out;
}

/** Split a flake budget across layers by their share, keeping the total. */
export function layerCounts(total: number): Record<LayerName, number> {
  const near = Math.round(total * LAYERS.near.share);
  const mid = Math.round(total * LAYERS.mid.share);
  return { far: Math.max(0, total - near - mid), mid, near };
}

/**
 * How heavily it is snowing right now, 0.4 (a lull) to 1 (a heavy spell).
 * Two slow waves (about 3 min and 1 min) so lulls and spells come and go
 * without an obvious rhythm. `phases` makes each visit different.
 */
export const MIN_INTENSITY = 0.4;
const INTENSITY_SLOW_MS = 170000;
const INTENSITY_FAST_MS = 67000;

export function snowfallIntensity(ms: number, phases: [number, number]): number {
  const wave =
    0.6 * Math.sin((Math.PI * 2 * ms) / INTENSITY_SLOW_MS + phases[0]) +
    0.4 * Math.sin((Math.PI * 2 * ms) / INTENSITY_FAST_MS + phases[1]);
  // wave is -1..1; map to MIN_INTENSITY..1
  return MIN_INTENSITY + ((wave + 1) / 2) * (1 - MIN_INTENSITY);
}
