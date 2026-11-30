"use client";

import { Check, Flame } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

import { useTransactions } from "@/components/dashboard/transactions-provider";
import { SparkleBurst } from "@/components/goals/sparkle-burst";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { computeStreak, dayKey, STREAK_SHOWN_STORAGE_KEY, type Streak } from "@/lib/streak";
import { cn } from "@/lib/utils";

/** A beat after the splash screen lifts, so the page settles first. */
const SHOW_DELAY_MS = 450;
const EXIT_MS = 260;

function alreadyShownToday(today: string) {
  try {
    return window.localStorage.getItem(STREAK_SHOWN_STORAGE_KEY) === today;
  } catch {
    return false;
  }
}

function markShown(today: string) {
  try {
    window.localStorage.setItem(STREAK_SHOWN_STORAGE_KEY, today);
  } catch {
    // Storage blocked: it may play again on the next visit, which is harmless.
  }
}

/**
 * The daily streak moment: the first time Home opens on a new day, a flame
 * pops in, the streak counts up and the last seven days fill in one by one.
 *
 * It waits for the stored entries and for the splash screen to leave, plays
 * once per calendar day (kept in localStorage, per device), and stays away
 * while there is no streak to show. Tap anywhere, or press Escape, to close.
 */
export function StreakCelebration() {
  const { transactions, isLoaded } = useTransactions();
  const [streak, setStreak] = React.useState<Streak | null>(null);
  const [leaving, setLeaving] = React.useState(false);
  const [burst, setBurst] = React.useState(0);

  // Read once the data is in; later entries must not re-trigger it today.
  const transactionsRef = React.useRef(transactions);
  React.useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);
  const router = useRouter();

  React.useEffect(() => {
    if (!isLoaded) return;
    const today = dayKey(new Date());
    if (alreadyShownToday(today)) return;

    const root = document.documentElement;
    let timer = 0;
    let observer: MutationObserver | null = null;

    const show = () => {
      timer = window.setTimeout(() => {
        const next = computeStreak(transactionsRef.current);
        if (next.current < 1) return;
        markShown(today);
        setStreak(next);
        if (next.loggedToday) setBurst(Date.now());
      }, SHOW_DELAY_MS);
    };

    if (root.classList.contains("app-loading")) {
      observer = new MutationObserver(() => {
        if (root.classList.contains("app-loading")) return;
        observer?.disconnect();
        show();
      });
      observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    } else {
      show();
    }

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [isLoaded]);

  const close = React.useCallback((then?: () => void) => {
    setLeaving(true);
    window.setTimeout(() => {
      setStreak(null);
      setLeaving(false);
      then?.();
    }, EXIT_MS);
  }, []);

  React.useEffect(() => {
    if (!streak) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [streak, close]);

  if (!streak) return null;

  const { current, loggedToday, best, week } = streak;
  const isBest = current >= best && current > 1;
  const headline = loggedToday
    ? current === 1
      ? "Streak started!"
      : "Streak extended!"
    : "Keep it going";
  const detail = loggedToday
    ? isBest
      ? "Your longest run yet. See you tomorrow."
      : `Best so far: ${best} days. See you tomorrow.`
    : `Add an entry today to make it ${current + 1}.`;

  // Portalled to <body>, like SparkleBurst, so the scaled page scroller
  // doesn't re-anchor this fixed layer.
  return createPortal(
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-title"
        onClick={() => close()}
        className={cn(
          "fixed inset-0 z-[55] flex touch-none items-center justify-center bg-black/60 px-6 backdrop-blur-md",
          leaving ? "streak-backdrop-out" : "streak-backdrop-in",
        )}
      >
        <div
          className={cn(
            "relative flex w-full max-w-[340px] flex-col items-center overflow-hidden rounded-[2rem] px-6 pt-9 pb-6 text-center ring-1 ring-white/10",
            leaving ? "streak-card-out" : "streak-card-in",
          )}
          style={{
            background:
              "radial-gradient(80% 55% at 50% 0%, rgba(232,96,42,0.35) 0%, rgba(232,96,42,0) 70%), linear-gradient(180deg, #3a1207 0%, #140602 60%, #080302 100%)",
          }}
        >
          {/* The flame: a glow that breathes behind it, a pop, then a flicker. */}
          <div className="relative flex size-28 items-center justify-center">
            <span className="streak-glow absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(249,140,80,0.55)_0%,rgba(249,140,80,0)_70%)]" />
            <span className="streak-ring absolute inset-2 rounded-full ring-2 ring-[#f9b48c]/40" />
            <span className="streak-flame-pop relative">
              <Flame
                className={cn(
                  "streak-flicker size-16 drop-shadow-[0_6px_24px_rgba(249,115,22,0.7)]",
                  loggedToday ? "fill-[#ff8a3d] text-[#ffd2b3]" : "fill-[#ff8a3d]/55 text-[#ffd2b3]/80",
                )}
                strokeWidth={1.5}
              />
            </span>
          </div>

          <p className="streak-rise mt-3 text-[4rem] leading-none font-light tracking-[-0.04em] text-white tabular-nums [--i:2]">
            <AnimatedNumber value={current} duration={1100} />
          </p>
          <p className="streak-rise mt-1 text-sm text-[#ffc2a3]/75 [--i:3]">
            day{current === 1 ? "" : "s"} in a row
          </p>

          <h2
            id="streak-title"
            className="streak-rise mt-5 text-lg font-medium tracking-[-0.01em] text-white [--i:4]"
          >
            {headline}
          </h2>
          <p className="streak-rise mt-1 text-[13px] leading-relaxed text-white/55 [--i:5]">
            {detail}
          </p>

          {/* The last seven days, filling in left to right. */}
          <ol className="mt-6 grid w-full grid-cols-7 gap-1.5" aria-label="Last seven days">
            {week.map((day, i) => (
              <li key={day.key} className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    "streak-dot flex size-8 items-center justify-center rounded-full",
                    day.logged
                      ? "bg-gradient-to-b from-[#ffb07a] to-[#e8602a] text-black shadow-[0_4px_14px_-4px_rgba(232,96,42,0.8)]"
                      : "bg-white/8 ring-1 ring-white/10",
                    day.isToday && !day.logged && "streak-today ring-[#f9b48c]/60",
                  )}
                  style={{ "--i": i } as React.CSSProperties}
                  aria-label={`${day.isToday ? "Today" : day.label}: ${day.logged ? "logged" : "not logged"}`}
                >
                  {day.logged && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span
                  className={cn(
                    "text-[10px]",
                    day.isToday ? "font-medium text-white" : "text-white/40",
                  )}
                >
                  {day.isToday ? "Today" : day.label}
                </span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              close(loggedToday ? undefined : () => router.push("/transaction"));
            }}
            className="press streak-rise mt-7 h-12 w-full rounded-full bg-white text-sm font-medium text-black [--i:8]"
          >
            {loggedToday ? "Nice" : "Let’s log today"}
          </button>
        </div>
      </div>
      <SparkleBurst burst={burst} />
    </>,
    document.body,
  );
}
