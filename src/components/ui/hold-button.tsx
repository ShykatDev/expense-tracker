"use client";

import * as React from "react";

import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** How long the button has to be held. */
const HOLD_MS = 1500;

/**
 * A destructive button that only fires after being pressed and held: a red
 * fill sweeps across while held, and the action runs when it's full. Letting
 * go early cancels. It replaces "type DELETE to confirm": just as hard to
 * trigger by accident, but one deliberate gesture instead of typing.
 *
 * Works with touch, mouse and keyboard (hold Space or Enter). The fill is
 * driven by requestAnimationFrame writing a clip-path straight to the DOM,
 * so holding doesn't re-render React on every frame.
 */
export function HoldButton({
  onConfirm,
  children,
  holdingLabel = "Keep holding…",
  busy = false,
  busyLabel,
  disabled = false,
  className,
  icon,
  tone = "rose",
}: {
  onConfirm: () => void;
  /** The idle label, e.g. "Hold to delete everything". */
  children: React.ReactNode;
  holdingLabel?: React.ReactNode;
  /** After confirming, while the action runs. */
  busy?: boolean;
  busyLabel?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  icon?: React.ReactNode;
  /** Red for the most destructive action; amber for a lesser one. */
  tone?: "rose" | "amber";
}) {
  const fillRef = React.useRef<HTMLSpanElement>(null);
  const frame = React.useRef<number | null>(null);
  const startedAt = React.useRef(0);
  const [holding, setHolding] = React.useState(false);

  const setProgress = (value: number, animate: boolean) => {
    const fill = fillRef.current;
    if (!fill) return;
    fill.style.transition = animate ? "clip-path 250ms ease-out" : "none";
    fill.style.clipPath = `inset(0 ${(1 - value) * 100}% 0 0)`;
  };

  const stop = React.useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  React.useEffect(() => stop, [stop]);

  function start() {
    if (disabled || busy || frame.current !== null) return;
    setHolding(true);
    startedAt.current = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - startedAt.current) / HOLD_MS, 1);
      setProgress(progress, false);
      if (progress < 1) {
        frame.current = requestAnimationFrame(tick);
        return;
      }
      frame.current = null;
      setHolding(false);
      haptic("heavy");
      onConfirm();
    };
    frame.current = requestAnimationFrame(tick);
  }

  function cancel() {
    if (frame.current === null) return;
    stop();
    setHolding(false);
    // Let go early: the fill slides back.
    setProgress(0, true);
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-label={typeof children === "string" ? children : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") cancel();
      }}
      onBlur={cancel}
      // Long-press would otherwise open the browser's text/context menu.
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "relative flex h-12 w-full touch-none items-center justify-center gap-2 overflow-hidden rounded-full px-5 text-sm font-medium ring-1 select-none [-webkit-touch-callout:none] disabled:opacity-60",
        tone === "amber"
          ? "bg-amber-500/15 text-amber-200 ring-amber-400/30"
          : "bg-rose-500/15 text-rose-200 ring-rose-400/30",
        // While held, a glow and a brighter ring lift it off the dark
        // ember glass, so the sweep reads clearly.
        holding &&
          (tone === "amber"
            ? "shadow-[0_0_24px_-4px_rgba(253,224,71,0.55)] ring-yellow-200/70"
            : "shadow-[0_0_24px_-4px_rgba(251,113,133,0.6)] ring-rose-300/70"),
        className,
      )}
    >
      {/* The idle label, light on the tinted button. */}
      <span className="relative flex items-center gap-2 text-center">
        {icon}
        {busy ? (busyLabel ?? children) : holding ? holdingLabel : children}
      </span>
      {/* The fill sweeps in from the left (revealed with clip-path) and
          carries its own dark copy of the label, so each part of the text
          reads against whatever is behind it. */}
      <span
        ref={fillRef}
        aria-hidden="true"
        style={{ clipPath: "inset(0 100% 0 0)" }}
        className={cn(
          "absolute inset-0 flex items-center justify-center gap-2 px-5 text-center",
          // Light and saturated: an amber-500 fill sank into the brown
          // background behind it.
          tone === "amber"
            ? "bg-linear-to-r from-yellow-200 to-amber-300 text-[#2a1600]"
            : "bg-linear-to-r from-rose-500 to-pink-400 text-white",
        )}
      >
        {icon}
        {busy ? (busyLabel ?? children) : holding ? holdingLabel : children}
      </span>
    </button>
  );
}
