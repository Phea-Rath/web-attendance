"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTheme } from "@/providers/ThemeProvider";
import { getSeason } from "@/lib/utils/season";
import {
  PILE_BUCKET_PX,
  PILE_MAX_HEIGHT,
  breakOff,
  compactPile,
  depositSnow,
  depositVolume,
  maxHeightForWidth,
  pileFullness,
  resizePile,
} from "@/lib/utils/snowPile";
import {
  LAYERS,
  LAYER_ORDER,
  flakeKeyframes,
  flakePosition,
  gustSamples,
  layerCounts,
  planFlake,
  snowfallIntensity,
  type FlakePlan,
  type LayerName,
} from "@/lib/utils/snowMotion";
import {
  grainCount,
  pickWeighted,
  shakeLoose,
  simulatePowder,
  type PowderTarget,
} from "@/lib/utils/snowPowder";
import { CLUMP_PUFF_SHARE, simulateClump } from "@/lib/utils/snowClump";
import { cssColorAlpha } from "@/lib/utils/cssColor";

const MAX_FLAKES = 220;
const PX_PER_FLAKE = 7000; // one flake per this many square px of screen

/**
 * Elements snow can settle on: every GlassCard, buttons, form fields, and
 * anything opting in with data-snow-card (e.g. the AppleInput field box).
 */
const SNOW_SURFACE_SELECTOR = ".glass-panel, [data-snow-card], button, input, textarea, select";
const CONTROL_TAGS = new Set(["BUTTON", "INPUT", "TEXTAREA", "SELECT"]);
const SKIP_INPUT_TYPES = new Set(["hidden", "checkbox", "radio", "range", "file", "color", "image"]);
const MIN_SURFACE_WIDTH = 48; // skip icon buttons and chips
const MIN_SURFACE_HEIGHT = 24;
const MAX_SURFACES = 80;
const SAME_EDGE_PX = 6; // a child whose top edge matches its parent's adds nothing

// Falling clumps of snow shed by heavy piles.
const CLUMP_MIN_VOLUME = 6; // px·bucket of overflow before a clump drops
const CLUMP_MAX_VOLUME = 24;
const MAX_CLUMPS = 40;
const HEAVY_FULLNESS = 0.75; // piles fuller than this start breaking off
const BREAK_RATE = 0.15; // break-offs per second for a completely full pile

// Jolts: anything that moves or touches a component shakes its snow loose
// as powder. Strengths are the share of the snow knocked off (0..1).
const PRESS_SHAKE = 0.9; // pressing / clicking the component itself
const PARENT_PRESS_SHAKE = 0.3; // the card around what was pressed
const TYPE_SHAKE = 0.12; // each keystroke in a field
const THEME_SHAKE = 0.35; // switching light/dark
// Like real snow on a moving box, settled snow is shaken loose by a change of
// speed (a scroll starting, stopping or reversing), not by steady movement.
const JOLT_DV = 400; // px/s change of speed before snow shakes loose
const JOLT_DV_FULL = 3000; // px/s change that shakes as hard as it gets
const JOLT_SMOOTH_S = 0.1; // speed is compared with its average over ~this long
const SCROLL_SHAKE_MAX = 0.6; // scrolling never shakes as hard as a press
const JUMP_PX = 3; // a component that jumps further than this (no scroll) is jolted
const JUMP_FULL_PX = 40;
const SHAKE_COOLDOWN_MS = 120; // a pile can't be jolted again sooner than this
// Powder flies as small tufts of 4-6 grains that spread out as they fall.
// Grains in the air cost almost nothing, but starting each animation does
// (measured: 6 new animations a frame took scrolling from 53 to 30 fps), so
// one animation moves a whole tuft.
const MAX_POWDER = 60; // tufts in the air at once
const GRAINS_PER_TUFT = 4;
// When scrolling starts, every pile is jolted at once: jolts past this many
// new tufts in one frame wait for the next.
const MAX_NEW_TUFTS_PER_FRAME = 4;
const MUTATION_REFRESH_FRAMES = 6; // re-scan this soon after the page changes
const SURFACE_REFRESH_FRAMES = 30; // full re-scan of cards about twice a second
const SCROLL_SETTLE_FRAMES = 8; // full re-scan this many frames after scrolling stops
// Checking a component isn't covered (by a modal, sticky header, ...) is the
// costliest test: the first hit-test of a frame makes the browser bring its
// hit-testing data up to date (measured 2-5 ms), later ones are cheap. So the
// checks run in batches every few frames, and an answer is reused until it is
// this old.
const HIT_TEST_EVERY_FRAMES = 6;
const HIT_TEST_BUDGET_MS = 3;
const HIT_TEST_STALE_MS = 2000;
const COMPACT_EVERY_S = 2; // settled snow compacts in small steps this often

// Powder tufts and clumps are reused elements of a fixed size, scaled per use,
// so a jolt never creates or deletes page elements. They have no will-change:
// the browser promotes them only while their animation runs, so idle ones
// cost nothing.
const TUFT_PX = 12;
const CLUMP_PX = 10;

// Adaptive quality: if frames run long, shed flakes (farthest first).
const QUALITY_WINDOW_FRAMES = 120;
const QUALITY_WARMUP_FRAMES = 300; // ~5 s: let the page finish loading first
const SLOW_FRAME_MS = 19; // average frame slower than ~52 fps
const STALL_TRIM = 0.05; // ignore the slowest 5% of frames (one-off stalls)
const MIN_FLAKE_SHARE = 0.4;

/**
 * A six-armed snowflake as a pre-coloured image. (A CSS mask would let one
 * image follow the theme, but masks measured ~6 fps slower on animated flakes.)
 */
function crystalImage(color: string): string {
  const arm = "M0 0V-10.5M0-6l-3.2-3.2M0-6l3.2-3.2";
  const arms = [0, 60, 120, 180, 240, 300]
    .map((deg) => `<path transform='rotate(${deg})' d='${arm}'/>`)
    .join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -12 24 24'><g stroke='${color}' stroke-width='1.6' stroke-linecap='round' fill='none'>${arms}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const CRYSTAL_LIGHT = crystalImage("rgb(125,165,215)");
const CRYSTAL_DARK = crystalImage("rgb(255,255,255)");

type LiveFlake = {
  el: HTMLDivElement;
  layer: LayerName;
  plan: FlakePlan | null;
  anim: Animation | null;
  prevBottom: number | null;
};

/** Snow held by one component, kept across scans while it stays on the page. */
type PileState = {
  heights: Float32Array;
  maxHeight: number;
  fullness: number;
  spillLeft: number; // overflow volume waiting to drop off each end
  spillRight: number;
  lastShakeMs: number;
  vx: number; // the component's recent average speed, px/s (NaN: not known yet)
  vy: number;
};

type Surface = {
  el: Element;
  left: number;
  top: number;
  width: number;
  pile: PileState;
  visible: boolean;
  strip: PileStrip;
};

/** A jolt measured during the read phase, applied in the write phase. */
type Jolt = { s: Surface; strength: number; vx: number; vy: number };

/** Visible component tops, as both the simulation and the page see them. */
type Targets = { list: PowderTarget[]; els: Element[] };

/** A small canvas holding one card's settled snow, moved with a transform. */
type PileStrip = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number; // css px the canvas is currently sized for
  placed: string; // last position/visibility written, to skip no-op style writes
};

// The strip extends past the pile on each side so the shadow isn't clipped.
const STRIP_PAD_X = 4;
const STRIP_PAD_TOP = 6;
const STRIP_HEIGHT = PILE_MAX_HEIGHT + STRIP_PAD_TOP + 4;

function styleFlake(el: HTMLDivElement, plan: FlakePlan) {
  const s = el.style;
  s.width = s.height = `${plan.size}px`;
  // Invisible unless its animation is playing (the keyframes carry its
  // opacity), so a flake waiting out a lull doesn't hang in the air.
  s.opacity = "0";
  if (plan.crystal) {
    s.borderRadius = "";
    s.background = "var(--snow-crystal) center / 100% 100% no-repeat";
  } else {
    // Softer edges for farther flakes stand in for depth-of-field blur.
    const core = Math.round(55 - LAYERS[plan.layer].softness * 40);
    s.borderRadius = "50%";
    s.background = `radial-gradient(circle, var(--snow-core) 0 ${core}%, var(--snow-edge) ${core + 18}%, transparent 72%)`;
  }
}

function animationProgress(anim: Animation | null, durationMs: number): number | null {
  const t = anim?.currentTime;
  return typeof t === "number" ? t / durationMs : null;
}

/**
 * Full-screen falling snow, shown only during the Christmas season.
 *
 * Falling flakes are small elements moved by the browser's compositor, so
 * they cost almost nothing per frame. Snow that lands on the top edge of a
 * card, button or field builds up a soft layer in a small canvas per
 * component, repainted only when that snow changes. When a layer gets heavy,
 * overflow slides off its ends and chunks break loose; these clumps fall
 * under gravity and can settle on components further down. Jolting a
 * component (scrolling fast, pressing it, typing in it, switching tabs or
 * theme, or it vanishing) shakes its snow loose as drifting powder, some of
 * which settles on components below. Snowfall comes in lulls and heavier
 * spells, and settled snow slowly compacts. Purely decorative: it never
 * intercepts clicks and is hidden for users who prefer reduced motion.
 */
export function SeasonalSnow() {
  const rootRef = useRef<HTMLDivElement>(null);
  const pileLayerRef = useRef<HTMLDivElement>(null);
  const clumpLayerRef = useRef<HTMLDivElement>(null);
  const powderLayerRef = useRef<HTMLDivElement>(null);
  const { darkMode, themeStyle } = useTheme();
  const darkRef = useRef(darkMode);
  const redrawRef = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    darkRef.current = darkMode;
    redrawRef.current?.();
  }, [darkMode, themeStyle]);

  // Decide on the client only, so the server render never mismatches.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    queueMicrotask(() => setActive(!reduced && getSeason() === "christmas"));
  }, []);

  useEffect(() => {
    if (!active) return;
    const root = rootRef.current;
    const pileLayer = pileLayerRef.current;
    const clumpLayer = clumpLayerRef.current;
    const powderLayer = powderLayerRef.current;
    if (!root || !pileLayer || !clumpLayer || !powderLayer) return;
    let disposed = false;

    let width = 0;
    let height = 0;
    let frame = 0;
    let tickCount = 0;
    const slant = -0.05 + Math.random() * 0.2; // steady wind for this visit
    const startedAt = performance.now();
    const intensityPhases: [number, number] = [Math.random() * Math.PI * 2, Math.random() * Math.PI * 2];

    // ---- Falling flakes (compositor-driven) --------------------------------
    // Wind gusts are built into each flake's own path (not by moving whole
    // layers), which saves the compositor three full-screen moving layers.
    const gusts = gustSamples();
    const layerEls = {} as Record<LayerName, HTMLDivElement>;
    for (const name of LAYER_ORDER) {
      const layer = document.createElement("div");
      layer.style.cssText = "position:absolute;inset:0";
      root.appendChild(layer);
      layerEls[name] = layer;
    }

    let flakes: LiveFlake[] = [];

    const launch = (f: LiveFlake, midFall: boolean) => {
      f.anim?.cancel();
      // Snowfall comes in lulls and heavier spells: during a lull, a flake
      // that finishes waits (invisible) for a while before falling again.
      let delay = 0;
      if (!midFall) {
        const intensity = snowfallIntensity(performance.now() - startedAt, intensityPhases);
        if (Math.random() > intensity) {
          const [lo, hi] = LAYERS[f.layer].speed;
          delay = ((height / ((lo + hi) / 2)) * 1000) * (0.3 + Math.random() * 0.7);
        }
      }
      // A flake keeps its look for life; restarting only gives it a new path,
      // so the browser doesn't have to restyle or repaint it.
      // All flakes read gusts from one clock (performance.now), so the
      // whole snowfall leans with the same wind at the same moment.
      const progress = midFall ? Math.random() : 0;
      const plan = planFlake(f.layer, width, height, slant, Math.random, f.plan ?? undefined, {
        samples: gusts,
        nowMs: performance.now() + delay,
        progress,
      });
      if (!f.plan) styleFlake(f.el, plan);
      f.plan = plan;
      f.prevBottom = null;
      const anim = f.el.animate(flakeKeyframes(plan), {
        duration: plan.durationMs,
        delay,
        easing: "linear",
      });
      if (midFall) anim.currentTime = progress * plan.durationMs;
      anim.onfinish = () => launch(f, false);
      f.anim = anim;
    };

    const removeFlake = (f: LiveFlake) => {
      f.anim?.cancel();
      f.el.remove();
    };

    const buildFlakes = () => {
      flakes.forEach(removeFlake);
      flakes = [];
      const total = Math.min(MAX_FLAKES, Math.round((width * height) / PX_PER_FLAKE));
      const counts = layerCounts(total);
      for (const name of LAYER_ORDER) {
        for (let i = 0; i < counts[name]; i++) {
          const el = document.createElement("div");
          el.style.cssText = "position:absolute;left:0;top:0;will-change:transform";
          layerEls[name].appendChild(el);
          const f: LiveFlake = { el, layer: name, plan: null, anim: null, prevBottom: null };
          launch(f, true);
          flakes.push(f);
        }
      }
      minFlakes = Math.round(flakes.length * MIN_FLAKE_SHARE);
    };

    // ---- Snow settled on components -----------------------------------------
    // Each component gets its own small canvas strip on its top edge.
    // Scrolling only moves strips (a compositor transform); a strip is
    // repainted only when its snow changes. Piles are kept per element, so
    // they survive scrolling and are dropped when a component leaves the page.
    //
    // Every frame has a read phase (positions, hit-tests) and then a write
    // phase (moving strips, releasing powder, painting). Mixing the two makes
    // the browser lay the page out again for every read after a write.
    const piles = new WeakMap<Element, PileState>();
    const strips = new WeakMap<Element, PileStrip>();
    const radii = new WeakMap<Element, number>();
    let solid = new WeakMap<Element, boolean>();
    let surfaces: Surface[] = [];
    let framesSinceRefresh = SURFACE_REFRESH_FRAMES;
    let scrolledSinceRefresh = false;
    let repaintAll = false;
    const dirtyPiles = new Set<Surface>();
    // Filled during the read phase, applied during the write phase.
    let pendingJolts: Jolt[] = [];
    let droppedSurfaces: Surface[] = [];
    let vanishedSurfaces: Surface[] = [];

    const measure = (el: Element, r: DOMRect) => {
      let radius = radii.get(el);
      if (radius === undefined) {
        radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        radii.set(el, radius);
      }
      // Keep the snow on the flat part of the top edge, not past the corners.
      // (Pill buttons report a huge radius; the real curve is half the height.)
      const inset = Math.min(radius, r.height / 2, r.width / 4) * 0.5;
      return { left: r.left + inset, top: r.top, width: r.width - inset * 2 };
    };

    const inView = (r: DOMRect) =>
      r.width >= MIN_SURFACE_WIDTH &&
      r.height >= MIN_SURFACE_HEIGHT &&
      r.top >= 0 &&
      r.top <= height &&
      r.right >= 0 &&
      r.left <= width;

    /** Buttons and fields only hold snow if they draw a visible box. */
    const hasVisibleBox = (el: Element): boolean => {
      if (!CONTROL_TAGS.has(el.tagName)) return true;
      let result = solid.get(el);
      if (result === undefined) {
        if (el instanceof HTMLInputElement && SKIP_INPUT_TYPES.has(el.type)) {
          result = false;
        } else {
          const cs = getComputedStyle(el);
          result =
            cssColorAlpha(cs.backgroundColor) > 0.05 ||
            cs.backgroundImage !== "none" ||
            parseFloat(cs.borderTopWidth) > 0;
        }
        solid.set(el, result);
      }
      return result;
    };

    const stripFor = (el: Element): PileStrip => {
      let strip = strips.get(el);
      if (!strip) {
        const canvas = document.createElement("canvas");
        canvas.style.cssText = `position:absolute;left:0;top:0;height:${STRIP_HEIGHT}px;will-change:transform`;
        strip = { canvas, ctx: canvas.getContext("2d")!, width: 0, placed: "" };
        strips.set(el, strip);
      }
      return strip;
    };

    const pileFor = (el: Element, surfaceWidth: number): PileState => {
      const buckets = Math.max(1, Math.round(surfaceWidth / PILE_BUCKET_PX));
      const maxHeight = maxHeightForWidth(surfaceWidth);
      let pile = piles.get(el);
      if (!pile) {
        pile = {
          heights: new Float32Array(buckets),
          maxHeight,
          fullness: 0,
          spillLeft: 0,
          spillRight: 0,
          lastShakeMs: 0,
          vx: NaN,
          vy: NaN,
        };
        piles.set(el, pile);
      } else if (pile.heights.length !== buckets) {
        pile.maxHeight = maxHeight;
        pile.heights = resizePile(pile.heights, buckets, maxHeight);
        pile.fullness = pileFullness(pile.heights, maxHeight);
      }
      return pile;
    };

    /** Write phase only: put a strip where its component is. */
    const placeStrip = (s: Surface) => {
      const c = s.strip.canvas;
      if (c.parentNode !== pileLayer) {
        pileLayer.appendChild(c);
        s.strip.placed = "";
      }
      const transform = `translate3d(${(s.left - STRIP_PAD_X).toFixed(1)}px, ${(s.top - PILE_MAX_HEIGHT - STRIP_PAD_TOP).toFixed(1)}px, 0)`;
      const placed = s.visible ? transform : "none";
      // Writing an unchanged style still makes the browser recalculate styles.
      if (placed === s.strip.placed) return;
      s.strip.placed = placed;
      c.style.display = s.visible ? "" : "none";
      if (s.visible) c.style.transform = transform;
    };

    const tracePile = (ctx: CanvasRenderingContext2D, pile: Float32Array, w: number, dy: number) => {
      const base = PILE_MAX_HEIGHT + STRIP_PAD_TOP + 1 + dy; // overlap the border slightly
      const step = w / pile.length;
      let px = STRIP_PAD_X;
      let py = base;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let i = 0; i < pile.length; i++) {
        const x = STRIP_PAD_X + (i + 0.5) * step;
        const y = base - pile[i];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      ctx.quadraticCurveTo(px, py, STRIP_PAD_X + w, base);
      ctx.closePath();
    };

    const paintPile = (s: Surface) => {
      const strip = s.strip;
      const w = Math.round(s.width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (strip.width !== w) {
        strip.width = w;
        strip.canvas.width = (w + STRIP_PAD_X * 2) * dpr;
        strip.canvas.height = STRIP_HEIGHT * dpr;
        strip.canvas.style.width = `${w + STRIP_PAD_X * 2}px`;
      }
      const { ctx } = strip;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w + STRIP_PAD_X * 2, STRIP_HEIGHT);
      const heights = s.pile.heights;
      let peak = 0;
      for (let i = 0; i < heights.length; i++) if (heights[i] > peak) peak = heights[i];
      if (peak < 0.2) return;
      const dark = darkRef.current;
      // A solid offset copy as the shadow: soft enough, and far cheaper than shadowBlur.
      ctx.fillStyle = dark ? "rgba(0, 0, 0, 0.35)" : "rgba(80, 115, 160, 0.28)";
      tracePile(ctx, heights, w, 1.5);
      ctx.fill();
      ctx.fillStyle = dark ? "rgba(246, 249, 255, 0.95)" : "#ffffff";
      tracePile(ctx, heights, w, 0);
      ctx.fill();
    };

    // ---- Which components are on screen and uncovered ------------------------
    // The browser reports which candidates are on screen, so a scan only
    // measures those instead of every button on the page. Whether a component
    // is covered is checked by hit-testing, a little each frame.
    let candidates: Element[] = [];
    let candidatesDirty = true;
    const onScreen = new Set<Element>();
    const hits = new WeakMap<Element, { onTop: boolean; at: number }>();
    let verifyQueue: Element[] = [];
    let urgentVerify = false;

    const scheduleRefresh = (withinFrames: number) => {
      framesSinceRefresh = Math.max(framesSinceRefresh, SURFACE_REFRESH_FRAMES - withinFrames);
    };

    const visibility = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      scheduleRefresh(MUTATION_REFRESH_FRAMES);
    });

    const collectCandidates = () => {
      const next = Array.from(document.querySelectorAll(SNOW_SURFACE_SELECTOR)).filter((el) => !root.contains(el));
      const nextSet = new Set(next);
      const prevSet = new Set(candidates);
      for (const el of candidates) {
        if (nextSet.has(el)) continue;
        visibility.unobserve(el);
        onScreen.delete(el);
      }
      for (const el of next) if (!prevSet.has(el)) visibility.observe(el);
      candidates = next;
      candidatesDirty = false;
    };

    /** Is the top edge of `el` really visible (not behind a popup or header)? */
    const hitTest = (el: Element, r: DOMRect) => {
      const y = r.top + 3;
      const onTop = [0.2, 0.5, 0.8].some((t) => {
        const hit = document.elementFromPoint(r.left + r.width * t, y);
        return hit !== null && el.contains(hit);
      });
      const before = hits.get(el);
      hits.set(el, { onTop, at: performance.now() });
      // Covered or uncovered since the last check: update the surfaces soon.
      if (before && before.onTop !== onTop) scheduleRefresh(1);
      return onTop;
    };

    /** Read phase: re-check the stalest components until the time slice is used. */
    const verifyHits = (until: number) => {
      if (urgentVerify) {
        // The page changed: re-check the components holding snow first.
        urgentVerify = false;
        verifyQueue = surfaces.map((s) => s.el);
      }
      while (performance.now() < until) {
        if (verifyQueue.length === 0) {
          const staleBefore = performance.now() - HIT_TEST_STALE_MS;
          for (const el of onScreen) if ((hits.get(el)?.at ?? 0) < staleBefore) verifyQueue.push(el);
          if (verifyQueue.length === 0) return;
        }
        const el = verifyQueue.pop()!;
        if (!el.isConnected || !onScreen.has(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0) hitTest(el, r);
      }
    };

    /** Read phase: rebuild the list of components holding snow. */
    const refreshSurfaces = () => {
      if (candidatesDirty) collectCandidates();
      const found: Surface[] = [];
      const hitUntil = performance.now() + HIT_TEST_BUDGET_MS;
      for (const el of candidates) {
        if (found.length >= MAX_SURFACES) break;
        if (!onScreen.has(el) || !hasVisibleBox(el)) continue;
        const r = el.getBoundingClientRect();
        if (!inView(r)) continue;
        // Skip a child that shares its parent's top edge (e.g. a full-width
        // header button): the parent's snow already covers that edge.
        const parent = el.parentElement?.closest(SNOW_SURFACE_SELECTOR);
        if (parent && Math.abs(parent.getBoundingClientRect().top - r.top) < SAME_EDGE_PX) continue;
        // Not behind a modal, a sticky header or a scroll container's edge.
        // New components are checked now while time allows, the rest soon after.
        const hit = hits.get(el);
        let onTop: boolean;
        if (hit) onTop = hit.onTop;
        else if (performance.now() < hitUntil) onTop = hitTest(el, r);
        else {
          verifyQueue.push(el);
          continue;
        }
        if (!onTop) continue;

        const m = measure(el, r);
        found.push({ el, ...m, pile: pileFor(el, m.width), visible: true, strip: stripFor(el) });
      }

      const previous = new Map(surfaces.map((s) => [s.el, s] as const));
      const stillHere = new Set(found.map((s) => s.el));
      for (const s of found) {
        if (previous.has(s.el)) continue;
        s.pile.vx = NaN; // its speed is measured afresh from the next frame
        s.pile.vy = NaN;
      }

      // A component that vanished (tab switch, closed panel, re-render) drops
      // all its snow as powder where it was; one that merely scrolled out of
      // view or went behind a popup keeps its snow for later.
      for (const s of surfaces) {
        if (stillHere.has(s.el)) continue;
        droppedSurfaces.push(s);
        const gone = !s.el.isConnected || s.el.getBoundingClientRect().width === 0;
        if (gone && s.visible) vanishedSurfaces.push(s);
      }

      // A component that jumped without scrolling (layout switch, expanding
      // section, animation) gets jolted in the direction it moved.
      if (!scrolledSinceRefresh) {
        for (const s of found) {
          const before = previous.get(s.el);
          if (!before) continue;
          const dx = s.left - before.left;
          const dy = s.top - before.top;
          const dist = Math.hypot(dx, dy);
          if (dist <= JUMP_PX) continue;
          pendingJolts.push({
            s,
            strength: Math.max(0.2, Math.min(1, dist / JUMP_FULL_PX)),
            vx: Math.sign(dx) * Math.min(300, Math.abs(dx) * 6),
            vy: Math.sign(dy) * Math.min(300, Math.abs(dy) * 6),
          });
        }
      }
      scrolledSinceRefresh = false;

      surfaces = found;
      if (repaintAll) {
        found.forEach((s) => dirtyPiles.add(s));
        repaintAll = false;
      }
      framesSinceRefresh = 0;
    };

    /**
     * Read phase, every frame: follow known components, no hit-testing.
     * A component that suddenly changes speed (a scroll starting, stopping
     * or reversing, a sliding panel) jolts its snow, which keeps some of the
     * component's momentum.
     */
    let lastPositionsAt = performance.now();
    const updatePositions = () => {
      const now = performance.now();
      const dt = Math.max(1 / 120, (now - lastPositionsAt) / 1000);
      lastPositionsAt = now;
      for (const s of surfaces) {
        const oldLeft = s.left;
        const oldTop = s.top;
        const r = s.el.getBoundingClientRect();
        Object.assign(s, measure(s.el, r));
        s.visible = inView(r);
        const vx = (s.left - oldLeft) / dt;
        const vy = (s.top - oldTop) / dt;
        const p = s.pile;
        if (Number.isNaN(p.vx)) {
          // Just came into view: start from its current speed, no jolt.
          p.vx = vx;
          p.vy = vy;
          continue;
        }
        const dv = Math.hypot(vx - p.vx, vy - p.vy);
        const k = 1 - Math.exp(-dt / JOLT_SMOOTH_S);
        p.vx += (vx - p.vx) * k;
        p.vy += (vy - p.vy) * k;
        if (s.visible && dv > JOLT_DV) {
          const strength = SCROLL_SHAKE_MAX * Math.min(1, (dv - JOLT_DV) / (JOLT_DV_FULL - JOLT_DV));
          const clampV = (v: number) => Math.max(-800, Math.min(800, v * 0.5));
          pendingJolts.push({ s, strength: Math.max(0.08, strength), vx: clampV(vx), vy: clampV(vy) });
        }
      }
    };

    redrawRef.current = () => {
      // Hover and theme colours can change whether a button draws a box.
      solid = new WeakMap();
      surfaces.forEach(paintPile);
      repaintAll = true; // strips not on screen right now repaint when they return
      // Switching theme jolts everything a little.
      // (Queued, so it shares the per-frame grain budget.)
      for (const s of surfaces) if (s.visible) pendingJolts.push({ s, strength: THEME_SHAKE, vx: 0, vy: -40 });
    };

    /** Where on a surface's pile an x position falls, or -1 if it misses. */
    const bucketAt = (s: Surface, x: number) => {
      if (!s.visible || x < s.left || x > s.left + s.width) return -1;
      const n = s.pile.heights.length;
      return Math.min(n - 1, Math.floor(((x - s.left) / s.width) * n));
    };

    /** Visible component tops for flight simulations, built once per frame. */
    let targetsCache: Targets = { list: [], els: [] };
    let targetsTick = -1;
    const targetsNow = (): Targets => {
      if (targetsTick === tickCount) return targetsCache;
      const visible = surfaces.filter((t) => t.visible);
      targetsCache = {
        list: visible.map((t, id) => ({ id, left: t.left, width: t.width, top: t.top - 1 })),
        els: visible.map((t) => t.el),
      };
      targetsTick = tickCount;
      return targetsCache;
    };

    /** Settle snow that arrived at `x` on `el`, wherever that component is now. */
    const settleOn = (el: Element, x: number, volume: number) => {
      const target = surfaces.find((t) => t.el === el);
      const idx = target ? bucketAt(target, x) : -1;
      if (target && idx >= 0) addSnow(target, idx, volume, 0);
      return target && idx >= 0 ? { target, idx } : null;
    };

    // ---- Powder: snow shaken loose by a jolt --------------------------------
    // Each grain's flight is worked out once and played by the compositor on
    // a reused element. When it ends on another component, its snow is added there.
    const freeTufts: HTMLDivElement[] = [];
    let tuftsMade = 0;
    let tuftsThisFrame = 0;
    const powderAnims = new Set<Animation>();

    const takeTuft = (): HTMLDivElement | null => {
      const reused = freeTufts.pop();
      if (reused) return reused;
      if (tuftsMade >= MAX_POWDER) return null;
      tuftsMade++;
      // A tuft: a few soft grains scattered in a small box, each tuft different.
      const grains: string[] = [];
      const count = 4 + Math.floor(Math.random() * 3);
      for (let g = 0; g < count; g++) {
        const r = 0.7 + Math.random() * 0.9;
        const gx = (r + Math.random() * (TUFT_PX - 2 * r)).toFixed(1);
        const gy = (r + Math.random() * (TUFT_PX - 2 * r)).toFixed(1);
        grains.push(
          `radial-gradient(circle at ${gx}px ${gy}px, var(--snow-core) 0 ${(r * 0.55).toFixed(2)}px, ` +
            `var(--snow-edge) ${(r * 0.85).toFixed(2)}px, transparent ${r.toFixed(2)}px)`,
        );
      }
      const el = document.createElement("div");
      el.style.cssText =
        `position:absolute;left:0;top:0;width:${TUFT_PX}px;height:${TUFT_PX}px;opacity:0;` +
        `background:${grains.join(",")}`;
      powderLayer.appendChild(el);
      return el;
    };

    const launchTuft = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      volume: number,
      targets: Targets,
      sourceId: number,
    ) => {
      const flight = simulatePowder(x, y, vx, vy, targets.list, sourceId, height);
      if (flight.durationMs <= 0) return;
      const el = takeTuft();
      if (!el) return;
      const half = TUFT_PX / 2;
      const total = flight.durationMs / 1000;
      // The tuft starts packed and spreads out (grows) as it drifts, turning slowly.
      const size = 0.75 + Math.random() * 0.4;
      const rot0 = Math.random() * 360;
      const spin = (Math.random() - 0.5) * 120;
      // No fill: when it ends the element is back to its own style, invisible.
      const anim = el.animate(
        flight.frames.map((f) => {
          const u = f.t / total;
          const scale = size * (0.55 + 0.75 * u);
          return {
            transform:
              `translate3d(${(f.x - half).toFixed(1)}px, ${(f.y - half).toFixed(1)}px, 0) ` +
              `rotate(${(rot0 + spin * f.t).toFixed(0)}deg) scale(${scale.toFixed(2)})`,
            opacity: f.opacity,
            offset: Math.min(1, u),
          };
        }),
        { duration: flight.durationMs, easing: "linear" },
      );
      powderAnims.add(anim);
      tuftsThisFrame++;
      const landedOn = flight.landedOn >= 0 ? targets.els[flight.landedOn] : null;
      anim.onfinish = () => {
        powderAnims.delete(anim);
        freeTufts.push(el);
        if (!disposed && landedOn) settleOn(landedOn, flight.landX, volume);
      };
    };

    const releasePowder = (
      from: Surface,
      removed: Float32Array,
      before: Float32Array,
      strength: number,
      vx0: number,
      vy0: number,
    ) => {
      let volume = 0;
      for (let i = 0; i < removed.length; i++) volume += removed[i];
      const tufts = Math.min(Math.ceil(grainCount(volume) / GRAINS_PER_TUFT), MAX_POWDER - powderAnims.size);
      if (tufts <= 0) return;
      const perTuft = volume / tufts;
      const targets = targetsNow();
      const sourceId = targets.els.indexOf(from.el);
      const step = from.width / Math.max(1, removed.length);
      for (let g = 0; g < tufts; g++) {
        const i = pickWeighted(removed);
        launchTuft(
          from.left + (i + Math.random()) * step,
          from.top - before[i] * Math.random(),
          vx0 + (Math.random() - 0.5) * 140 * strength,
          vy0 - (15 + Math.random() * 55) * strength,
          perTuft,
          targets,
          sourceId,
        );
      }
    };

    /** Jolt a component: knock loose `strength` of its snow as powder. */
    const shake = (s: Surface, strength: number, vx0 = 0, vy0 = 0) => {
      const p = s.pile;
      const now = performance.now();
      if (p.fullness < 0.01 || now - p.lastShakeMs < SHAKE_COOLDOWN_MS) return;
      p.lastShakeMs = now;
      const before = p.heights.slice();
      const removed = shakeLoose(p.heights, strength, Math.random, p.maxHeight);
      p.fullness = pileFullness(p.heights, p.maxHeight);
      dirtyPiles.add(s);
      releasePowder(s, removed, before, strength, vx0, vy0);
    };

    /** A component vanished: all of its snow falls where it was. */
    const burst = (s: Surface) => {
      const p = s.pile;
      if (p.fullness < 0.01) return;
      const before = p.heights.slice();
      p.heights.fill(0);
      p.fullness = 0;
      p.spillLeft = p.spillRight = 0;
      releasePowder(s, before, before, 0.7, 0, -20);
    };

    /** The surfaces containing an element, innermost first. */
    const surfacesAround = (target: Element | null) => {
      if (!target) return [];
      const around = surfaces.filter((s) => s.visible && s.el.contains(target));
      // Depth = how many of the others contain it; the innermost is deepest.
      const depth = new Map(
        around.map((s) => [s, around.filter((o) => o !== s && o.el.contains(s.el)).length] as const),
      );
      return around.sort((a, b) => depth.get(b)! - depth.get(a)!);
    };

    const onPress = (target: Element | null) => {
      surfacesAround(target).forEach((s, depth) =>
        shake(s, depth === 0 ? PRESS_SHAKE : PARENT_PRESS_SHAKE, 0, depth === 0 ? -70 : -30),
      );
    };

    const onPointerDown = (e: PointerEvent) => onPress(e.target as Element | null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") onPress(document.activeElement);
    };
    const onInput = (e: Event) => {
      const around = surfacesAround(e.target as Element | null);
      if (around[0]) shake(around[0], TYPE_SHAKE, 0, -25);
    };

    // Re-scan soon after the page changes (tab switch, panel opens, list
    // re-renders) so vanished or moved components drop their snow promptly.
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (root.contains(r.target)) continue; // our own snow elements
        candidatesDirty = true;
        urgentVerify = true;
        scheduleRefresh(MUTATION_REFRESH_FRAMES);
        return;
      }
    });

    // ---- Falling clumps: snow shed by heavy piles ---------------------------
    // Like powder, a clump's fall is worked out once and played by the
    // compositor on a reused element.
    const freeClumps: HTMLDivElement[] = [];
    let clumpsMade = 0;
    const clumpAnims = new Set<Animation>();

    const takeClump = (): HTMLDivElement | null => {
      const reused = freeClumps.pop();
      if (reused) return reused;
      if (clumpsMade >= MAX_CLUMPS) return null;
      clumpsMade++;
      const el = document.createElement("div");
      // Irregular blob outline so clumps don't look like dots.
      const r = () => 40 + Math.round(Math.random() * 20);
      el.style.cssText =
        `position:absolute;left:0;top:0;width:${CLUMP_PX}px;height:${CLUMP_PX * 0.85}px;opacity:0;` +
        `border-radius:${r()}% ${r()}% ${r()}% ${r()}% / ${r()}% ${r()}% ${r()}% ${r()}%;` +
        "background:var(--snow-clump);box-shadow:0 1px 1.5px var(--snow-clump-shadow)";
      clumpLayer.appendChild(el);
      return el;
    };

    /** A clump hit a component: most of it sticks, the rest bursts into powder. */
    const clumpImpact = (el: Element, x: number, volume: number, size: number) => {
      const puff = volume * CLUMP_PUFF_SHARE;
      const landed = settleOn(el, x, volume - puff);
      if (!landed) return;
      const { target, idx } = landed;
      const tufts = Math.min(Math.max(2, Math.ceil(grainCount(puff) / GRAINS_PER_TUFT)), MAX_POWDER - powderAnims.size);
      if (tufts <= 0) return;
      const targets = targetsNow();
      const y = target.top - target.pile.heights[idx] - 1;
      for (let g = 0; g < tufts; g++) {
        // Thrown up and out; some settles back on the same component.
        launchTuft(
          x + (Math.random() - 0.5) * size,
          y,
          (Math.random() - 0.5) * 140,
          -(30 + Math.random() * 80),
          puff / tufts,
          targets,
          -1,
        );
      }
    };

    const spawnClump = (source: Element, x: number, y: number, volume: number, vx: number) => {
      const el = takeClump();
      if (!el) return;
      const size = Math.min(13, 3.5 + Math.sqrt(volume) * 1.7);
      const targets = targetsNow();
      const flight = simulateClump(x, y, vx, Math.random() * 30, size, targets.list, targets.els.indexOf(source), height);
      if (flight.durationMs <= 0) {
        freeClumps.push(el);
        return;
      }
      const scale = (size / CLUMP_PX).toFixed(2);
      const hx = CLUMP_PX / 2;
      const hy = (CLUMP_PX * 0.85) / 2;
      const total = flight.durationMs / 1000;
      const anim = el.animate(
        flight.frames.map((f) => ({
          transform: `translate3d(${(f.x - hx).toFixed(1)}px, ${(f.y - hy).toFixed(1)}px, 0) rotate(${f.rot.toFixed(0)}deg) scale(${scale})`,
          opacity: 1,
          offset: Math.min(1, f.t / total),
        })),
        { duration: flight.durationMs, easing: "linear" },
      );
      clumpAnims.add(anim);
      const landedOn = flight.landedOn >= 0 ? targets.els[flight.landedOn] : null;
      anim.onfinish = () => {
        clumpAnims.delete(anim);
        freeClumps.push(el);
        if (!disposed && landedOn) clumpImpact(landedOn, flight.landX, volume, size);
      };
    };

    /** Add snow to a surface and drop whatever overflows off its ends. */
    const addSnow = (s: Surface, idx: number, volume: number | null, amount: number) => {
      const p = s.pile;
      const spilled =
        volume !== null
          ? depositVolume(p.heights, idx, volume, p.maxHeight)
          : depositSnow(p.heights, idx, amount, undefined, p.maxHeight);
      p.fullness = pileFullness(p.heights, p.maxHeight);
      dirtyPiles.add(s);
      if (spilled <= 0) return;
      // Overflow slides toward the nearer end and drops off as a clump.
      if (idx < p.heights.length / 2) p.spillLeft += spilled;
      else p.spillRight += spilled;
      const y = s.top - 2;
      if (p.spillLeft >= CLUMP_MIN_VOLUME) {
        spawnClump(s.el, s.left + 1, y, Math.min(CLUMP_MAX_VOLUME, p.spillLeft), -(20 + Math.random() * 40));
        p.spillLeft = 0;
      }
      if (p.spillRight >= CLUMP_MIN_VOLUME) {
        spawnClump(s.el, s.left + s.width - 1, y, Math.min(CLUMP_MAX_VOLUME, p.spillRight), 20 + Math.random() * 40);
        p.spillRight = 0;
      }
    };

    /** Heavy piles now and then lose a chunk, which falls in front of the component. */
    const breakHeavyPiles = (dtSec: number) => {
      for (const s of surfaces) {
        const p = s.pile;
        if (!s.visible || p.fullness < HEAVY_FULLNESS) continue;
        const pressure = (p.fullness - HEAVY_FULLNESS) / (1 - HEAVY_FULLNESS);
        if (Math.random() > dtSec * BREAK_RATE * pressure) continue;
        const n = p.heights.length;
        const len = Math.max(2, Math.min(Math.floor(n / 2), 4 + Math.floor(Math.random() * 7)));
        const start = Math.floor(Math.random() * Math.max(1, n - len));
        const volume = breakOff(p.heights, start, len, 0.6 + Math.random() * 0.3, p.maxHeight);
        p.fullness = pileFullness(p.heights, p.maxHeight);
        dirtyPiles.add(s);
        if (volume < 1) continue;
        // Split into a few pieces across the broken stretch.
        const pieces = Math.min(3, Math.max(1, Math.round(volume / 8)));
        for (let k = 0; k < pieces; k++) {
          const x = s.left + ((start + ((k + 0.5) / pieces) * len) / n) * s.width;
          const y = s.top - p.heights[Math.min(n - 1, start + Math.floor(len / 2))];
          spawnClump(s.el, x, y, volume / pieces, (Math.random() - 0.5) * 50);
        }
      }
    };

    /** Settled snow slowly compacts, so piles level off instead of staying full. */
    let compactTimer = 0;
    const compactPiles = (dtSec: number) => {
      compactTimer += dtSec;
      if (compactTimer < COMPACT_EVERY_S) return;
      for (const s of surfaces) {
        const p = s.pile;
        if (p.fullness < 0.02) continue;
        const change = compactPile(p.heights, compactTimer, p.maxHeight);
        p.fullness = pileFullness(p.heights, p.maxHeight);
        if (change > 0.02) dirtyPiles.add(s);
      }
      compactTimer = 0;
    };

    // ---- Landing: flakes that just reached a component -----------------------
    const checkLandings = () => {
      if (surfaces.length === 0) return;
      for (const f of flakes) {
        const profile = LAYERS[f.layer];
        if (!f.plan || profile.landChance === 0) continue;
        const u = animationProgress(f.anim, f.plan.durationMs);
        if (u === null || u < 0 || u > 1) continue;
        const pos = flakePosition(f.plan, u);
        const x = pos.x; // gusts are already part of the planned path
        const bottom = pos.y + f.plan.size * 0.3;
        const prev = f.prevBottom;
        f.prevBottom = bottom;
        if (prev === null) continue;
        for (const s of surfaces) {
          const idx = bucketAt(s, x);
          if (idx < 0) continue;
          const surfaceY = s.top - s.pile.heights[idx];
          if (prev <= surfaceY && bottom > surfaceY && Math.random() < profile.landChance) {
            addSnow(s, idx, null, profile.landAmount * (f.plan.crystal ? 1.4 : 1));
            launch(f, false);
            break;
          }
        }
      }
    };

    // ---- Adaptive quality ---------------------------------------------------
    // Judged by the average frame of each window with the slowest few trimmed
    // (a median would hide a steady mix of on-time and dropped frames), and
    // only after two slow windows in a row, so page-load hiccups don't count.
    let minFlakes = 0;
    let frames = 0;
    let lastFrame = 0;
    let slowWindows = 0;
    const frameTimes: number[] = [];
    const adaptQuality = (now: number) => {
      const delta = now - lastFrame;
      lastFrame = now;
      if (++frames < QUALITY_WARMUP_FRAMES) return;
      frameTimes.push(delta);
      if (frameTimes.length < QUALITY_WINDOW_FRAMES) return;
      frameTimes.sort((x, y) => x - y);
      const kept = frameTimes.slice(0, Math.ceil(frameTimes.length * (1 - STALL_TRIM)));
      const average = kept.reduce((sum, t) => sum + t, 0) / kept.length;
      frameTimes.length = 0;
      slowWindows = average > SLOW_FRAME_MS ? slowWindows + 1 : 0;
      if (slowWindows < 2 || flakes.length <= minFlakes) return;
      slowWindows = 0;
      // Shed 15%, farthest flakes first: they matter least to the look.
      let shed = Math.min(flakes.length - minFlakes, Math.ceil(flakes.length * 0.15));
      for (const name of LAYER_ORDER) {
        for (let i = flakes.length - 1; i >= 0 && shed > 0; i--) {
          if (flakes[i].layer !== name) continue;
          removeFlake(flakes[i]);
          flakes.splice(i, 1);
          shed--;
        }
      }
    };

    // ---- Main loop: only bookkeeping, no per-flake drawing ----------------
    let lastTick = performance.now();
    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (now - lastTick) / 1000));
      lastTick = now;
      tickCount++;

      // Read phase: every layout read of the frame, before anything is written.
      // Follow components every frame so snow stays put through scrolling and
      // animated layouts.
      updatePositions();
      if (++framesSinceRefresh >= SURFACE_REFRESH_FRAMES) refreshSurfaces();
      if (tickCount % HIT_TEST_EVERY_FRAMES === 0) verifyHits(performance.now() + HIT_TEST_BUDGET_MS);

      // Write phase.
      for (const s of droppedSurfaces) {
        s.strip.canvas.remove();
        s.strip.placed = "";
      }
      droppedSurfaces = [];
      for (const s of vanishedSurfaces) burst(s);
      vanishedSurfaces = [];
      // Jolts past this frame's budget of new tufts wait for the next frame.
      tuftsThisFrame = 0;
      const jolts = pendingJolts;
      pendingJolts = [];
      for (const j of jolts) {
        if (tuftsThisFrame < MAX_NEW_TUFTS_PER_FRAME) shake(j.s, j.strength, j.vx, j.vy);
        else if (pendingJolts.length < MAX_SURFACES) pendingJolts.push(j);
      }
      for (const s of surfaces) {
        placeStrip(s);
        if (s.strip.width !== Math.round(s.width)) dirtyPiles.add(s);
      }
      checkLandings();
      breakHeavyPiles(dtSec);
      compactPiles(dtSec);
      if (dirtyPiles.size > 0) {
        dirtyPiles.forEach(paintPile);
        dirtyPiles.clear();
      }
      adaptQuality(now);
      frame = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      scrolledSinceRefresh = true;
      // Re-scan for newly revealed cards shortly after scrolling stops.
      framesSinceRefresh = SURFACE_REFRESH_FRAMES - SCROLL_SETTLE_FRAMES;
    };

    const setup = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      buildFlakes();
      framesSinceRefresh = SURFACE_REFRESH_FRAMES;
      repaintAll = true;
    };

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(setup, 200);
    };

    const onVisibility = () => {
      // Positions jump while the tab is hidden; don't mistake that for a landing,
      // and don't count the gap as a slow frame.
      for (const f of flakes) f.prevBottom = null;
      frameTimes.length = 0;
      frames = Math.min(frames, QUALITY_WARMUP_FRAMES - 30);
    };

    setup();
    frame = requestAnimationFrame(tick);
    window.addEventListener("resize", onResize);
    // Capture so scrolling inside any container (not just the window) moves the piles.
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown, { capture: true, passive: true });
    document.addEventListener("input", onInput, { capture: true, passive: true });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden"],
    });
    return () => {
      disposed = true;
      observer.disconnect();
      visibility.disconnect();
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("keydown", onKeyDown, { capture: true });
      document.removeEventListener("input", onInput, { capture: true });
      powderAnims.forEach((a) => a.cancel());
      clumpAnims.forEach((a) => a.cancel());
      powderLayer.replaceChildren();
      cancelAnimationFrame(frame);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      flakes.forEach(removeFlake);
      pileLayer.replaceChildren();
      clumpLayer.replaceChildren();
      for (const name of LAYER_ORDER) layerEls[name].remove();
      redrawRef.current = null;
    };
  }, [active]);

  if (!active) return null;

  const themeVars = (
    darkMode
      ? {
          "--snow-core": "rgba(255, 255, 255, 1)",
          "--snow-edge": "rgba(255, 255, 255, 0.35)",
          "--snow-crystal": CRYSTAL_DARK,
          "--snow-clump": "rgba(246, 249, 255, 0.97)",
          "--snow-clump-shadow": "rgba(0, 0, 0, 0.4)",
        }
      : {
          // Light backgrounds need a cooler, deeper tint for flakes to read.
          "--snow-core": "rgba(170, 200, 238, 1)",
          "--snow-edge": "rgba(95, 135, 190, 0.6)",
          "--snow-crystal": CRYSTAL_LIGHT,
          "--snow-clump": "#ffffff",
          "--snow-clump-shadow": "rgba(80, 115, 160, 0.45)",
        }
  ) as CSSProperties;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-testid="seasonal-snow"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      style={{ ...themeVars, contain: "strict" }}
    >
      {/* Settled snow sits under the falling flakes. */}
      <div ref={pileLayerRef} className="absolute inset-0" />
      {/* Clumps sliding off heavy piles. */}
      <div ref={clumpLayerRef} className="absolute inset-0" />
      {/* Powder shaken loose when a component is jolted. */}
      <div ref={powderLayerRef} className="absolute inset-0" />
    </div>
  );
}
