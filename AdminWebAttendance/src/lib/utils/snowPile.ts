/**
 * Height map of snow resting on the top edge of a card, button or field.
 * Each bucket covers PILE_BUCKET_PX horizontal pixels and stores a height in px.
 * Volumes are measured in px·bucket (sum of heights).
 */
export const PILE_BUCKET_PX = 4;
export const PILE_MAX_HEIGHT = 10;
const MIN_PILE_HEIGHT = 3;
const CORNER_PX = 14; // snow thins out over the rounded corners
const MAX_STEP = 1.2; // steepest height difference allowed between neighbours
const DEFAULT_SPREAD = 3;

/** Small components hold a thinner layer than wide cards. */
export function maxHeightForWidth(width: number): number {
  return Math.min(PILE_MAX_HEIGHT, Math.max(MIN_PILE_HEIGHT, width / 16));
}

export function pileCapacity(index: number, length: number, maxHeight = PILE_MAX_HEIGHT): number {
  const x = (index + 0.5) * PILE_BUCKET_PX;
  const width = length * PILE_BUCKET_PX;
  const fromEdge = Math.min(x, width - x);
  const t = Math.max(0, Math.min(1, fromEdge / CORNER_PX));
  return maxHeight * Math.sqrt(t);
}

export function pileVolume(pile: Float32Array): number {
  let v = 0;
  for (let i = 0; i < pile.length; i++) v += pile[i];
  return v;
}

/** How full the pile is, 0 (bare) to 1 (holding all it can). */
export function pileFullness(pile: Float32Array, maxHeight = PILE_MAX_HEIGHT): number {
  let cap = 0;
  for (let i = 0; i < pile.length; i++) cap += pileCapacity(i, pile.length, maxHeight);
  return cap > 0 ? pileVolume(pile) / cap : 0;
}

/** Resample a pile onto a new number of buckets (component was resized). */
export function resizePile(pile: Float32Array, length: number, maxHeight = PILE_MAX_HEIGHT): Float32Array {
  const next = new Float32Array(Math.max(0, length));
  if (pile.length === 0 || length === 0) return next;
  for (let i = 0; i < length; i++) {
    const src = Math.min(pile.length - 1, Math.floor((i / length) * pile.length));
    next[i] = Math.min(pile[src], pileCapacity(i, length, maxHeight));
  }
  return next;
}

/** Let snow slide off steep spots so the pile keeps a soft, rounded shape. */
export function relaxPile(pile: Float32Array, maxHeight = PILE_MAX_HEIGHT): void {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < pile.length - 1; i++) {
      const diff = pile[i] - pile[i + 1];
      if (Math.abs(diff) <= MAX_STEP) continue;
      const move = (Math.abs(diff) - MAX_STEP) / 2;
      if (diff > 0) {
        pile[i] -= move;
        pile[i + 1] += move;
      } else {
        pile[i] += move;
        pile[i + 1] -= move;
      }
    }
  }
  for (let i = 0; i < pile.length; i++) {
    pile[i] = Math.min(pile[i], pileCapacity(i, pile.length, maxHeight));
  }
}

function kernelSum(spread: number): number {
  let sum = 0;
  for (let d = -spread; d <= spread; d++) sum += 1 - Math.abs(d) / (spread + 1);
  return sum;
}

/**
 * Add a landed flake's snow around a bucket, spread like a small mound.
 * Returns the volume that did not fit and slid off the pile.
 */
export function depositSnow(
  pile: Float32Array,
  center: number,
  amount: number,
  spread = DEFAULT_SPREAD,
  maxHeight = PILE_MAX_HEIGHT,
): number {
  if (pile.length === 0) return amount * kernelSum(spread);
  const before = pileVolume(pile);
  const c = Math.round(center);
  let added = 0;
  for (let d = -spread; d <= spread; d++) {
    const w = amount * (1 - Math.abs(d) / (spread + 1));
    const i = c + d;
    added += w;
    if (i < 0 || i >= pile.length) continue; // fell past the end
    pile[i] += w;
  }
  relaxPile(pile, maxHeight);
  return Math.max(0, added - (pileVolume(pile) - before));
}

/** Add a given volume of snow (e.g. a falling clump). Returns what didn't fit. */
export function depositVolume(
  pile: Float32Array,
  center: number,
  volume: number,
  maxHeight = PILE_MAX_HEIGHT,
): number {
  return depositSnow(pile, center, volume / kernelSum(DEFAULT_SPREAD), DEFAULT_SPREAD, maxHeight);
}

/**
 * A chunk of the pile breaks loose: remove `fraction` of the snow in
 * [start, start + length). Returns the volume removed.
 */
export function breakOff(
  pile: Float32Array,
  start: number,
  length: number,
  fraction: number,
  maxHeight = PILE_MAX_HEIGHT,
): number {
  const from = Math.max(0, Math.floor(start));
  const to = Math.min(pile.length, Math.floor(start + length));
  let removed = 0;
  for (let i = from; i < to; i++) {
    // Taper the break so it leaves a dip, not a square notch.
    const t = (i - from + 0.5) / Math.max(1, to - from);
    const take = pile[i] * fraction * Math.sin(Math.PI * t);
    pile[i] -= take;
    removed += take;
  }
  relaxPile(pile, maxHeight);
  return removed;
}

/**
 * Settled snow slowly compacts and sublimates, faster the deeper it is, so a
 * pile reaches a natural steady level instead of staying full forever.
 * At full depth it loses about 1% per second; a thin layer barely changes.
 * Returns the largest height change, so callers can skip repainting.
 */
const COMPACT_RATE = 0.01; // per second at full depth

export function compactPile(pile: Float32Array, dtSec: number, maxHeight = PILE_MAX_HEIGHT): number {
  const fullness = pileFullness(pile, maxHeight);
  const keep = Math.exp(-COMPACT_RATE * fullness * fullness * Math.max(0, dtSec));
  let maxChange = 0;
  for (let i = 0; i < pile.length; i++) {
    const next = pile[i] * keep;
    maxChange = Math.max(maxChange, pile[i] - next);
    pile[i] = next;
  }
  return maxChange;
}
