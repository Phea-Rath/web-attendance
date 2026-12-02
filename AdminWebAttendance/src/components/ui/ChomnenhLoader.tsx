"use client";

import React, { useId } from "react";

export type ChomnenhLoaderSize = "sm" | "md" | "lg";

const SIZE_MAP: Record<ChomnenhLoaderSize, { box: string; svg: number }> = {
  sm: { box: "h-7 w-7", svg: 24 },
  md: { box: "h-11 w-11", svg: 38 },
  lg: { box: "h-16 w-16", svg: 58 },
};

const TOP_CREST_PATH =
  "M 0 257 C 0 115 107 0 240 0 L 948 0 C 935 210 770 257 680 257 L 0 257 Z";
const BOTTOM_MONOGRAM_PATH =
  "M 4 470 L 132 342 L 302 342 L 302 540 L 213 540 L 213 825 L 723 825 L 723 386 L 931 335 L 931 902 L 811 1021 L 123 1021 L 4 902 L 4 470 Z";

export interface ChomnenhLoaderProps {
  size?: ChomnenhLoaderSize;
  className?: string;
}

/**
 * Chomnenh brand loading indicator using a pen-drawing animation of the
 * two-part `ច` emblem (sequential stroke trace -> metallic fill reveal -> shimmer).
 */
export function ChomnenhLoader({
  size = "md",
  className = "",
}: ChomnenhLoaderProps) {
  const uid = useId().replace(/:/g, "");
  const silverId = `chomnenh-silver-${uid}`;
  const goldId = `chomnenh-gold-${uid}`;
  const clipId = `chomnenh-clip-${uid}`;
  const shimmerId = `chomnenh-shimmer-${uid}`;
  const dims = SIZE_MAP[size];

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`relative inline-flex items-center justify-center ${dims.box} ${className}`}
    >
      <svg
        width={dims.svg}
        height={Math.round(dims.svg * (1024 / 950))}
        viewBox="0 0 950 1024"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={silverId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#95A3B3" />
            <stop offset="35%" stopColor="#E2E7ED" />
            <stop offset="70%" stopColor="#6B7A88" />
            <stop offset="100%" stopColor="#1A2B4C" />
          </linearGradient>
          <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FCD34D" />
            <stop offset="50%" stopColor="#C6A033" />
            <stop offset="100%" stopColor="#9A7418" />
          </linearGradient>
          <linearGradient id={shimmerId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={TOP_CREST_PATH} />
            <path d={BOTTOM_MONOGRAM_PATH} />
          </clipPath>
        </defs>

        {/* Metallic fills revealed after stroke drawing finishes */}
        <g className="animate-chomnenh-fill-bloom">
          <path d={TOP_CREST_PATH} fill={`url(#${silverId})`} />
          <path d={BOTTOM_MONOGRAM_PATH} fill={`url(#${goldId})`} />
        </g>

        {/* Diagonal shimmer sweep clipped to `ច` */}
        <g clipPath={`url(#${clipId})`}>
          <rect
            x="-200"
            y="-40"
            width="420"
            height="1120"
            fill={`url(#${shimmerId})`}
            className="animate-chomnenh-shimmer"
          />
        </g>

        {/* Sequential pen-drawing strokes */}
        <path
          d={TOP_CREST_PATH}
          pathLength={1}
          stroke={`url(#${silverId})`}
          strokeWidth={28}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-chomnenh-draw-top"
        />
        <path
          d={BOTTOM_MONOGRAM_PATH}
          pathLength={1}
          stroke={`url(#${goldId})`}
          strokeWidth={28}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-chomnenh-draw-bottom"
        />
      </svg>
    </div>
  );
}
