import * as React from "react";

import { cn } from "@/lib/utils";

/** The mark's two streams: a bright current over a fainter one, like money moving. */
export const FLOW_PATH_TOP = "M12 27 C18 21 24 21 30 27 C36 33 42 33 48 27 L52 23";
export const FLOW_PATH_BOTTOM = "M12 40 C18 34 24 34 30 40 C36 46 42 46 48 40 L52 36";

/**
 * The Flow app icon as inline SVG — the same drawing as `app/icon.svg`: two
 * flowing streams on the hero's ember tile.
 *
 * With `animated`, the streams draw themselves on a loop, the fainter one a
 * beat behind (see `.flow-line` in globals.css) — the launch screen shows
 * this while data loads.
 */
export function AppLogo({
  className,
  animated = false,
}: {
  className?: string;
  animated?: boolean;
}) {
  // Gradient ids must be unique per instance, or two logos on one page would
  // fight over the same <defs>.
  const id = React.useId().replace(/:/g, "");

  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a8361a" />
          <stop offset="0.55" stopColor="#5a1a0a" />
          <stop offset="1" stopColor="#0b0403" />
        </linearGradient>
        <radialGradient
          id={`${id}-glow`}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(46 20) rotate(90) scale(30)"
        >
          <stop offset="0" stopColor="#e8602a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#e8602a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-line`} x1="10" y1="0" x2="54" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffc2a3" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id}-bg)`} />
      <rect width="64" height="64" rx="15" fill={`url(#${id}-glow)`} />
      <path
        d={FLOW_PATH_TOP}
        pathLength={100}
        stroke={`url(#${id}-line)`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? "flow-line" : undefined}
      />
      <path
        d={FLOW_PATH_BOTTOM}
        pathLength={100}
        stroke="#ffc2a3"
        strokeOpacity="0.4"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? "flow-line flow-line-late" : undefined}
      />
    </svg>
  );
}

/**
 * The minimal Flow mark for the page header: just the two streams, in the
 * current text colour, with no tile.
 */
export function AppMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="9 17 46 30"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <path
        d={FLOW_PATH_TOP}
        stroke="currentColor"
        strokeOpacity="0.85"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={FLOW_PATH_BOTTOM}
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
