"use client";

import { ChevronRight, Plus } from "lucide-react";
import * as React from "react";

import { AppMark } from "@/components/brand/app-logo";
import { SyncStatus } from "@/components/layout/sync-status";
import { MonthPicker } from "@/components/dashboard/navbar";
import { FrostPanel, HeroBackdrop, type BackdropVariant } from "@/components/layout/hero-backdrop";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";

/**
 * The hero: full width and edge to edge at the top, rounded only at the
 * bottom where it meets the sheet, over the moving ember silk
 * (`HeroBackdrop`). The header row (mark, optional
 * greeting, month picker and the page's primary action) stays visible when
 * the sheet is open; the body below it fades as the sheet rises.
 *
 * `value` is the headline figure; `body` replaces label + value entirely
 * (the dashboard's swipeable pages). `children` sit under the body.
 */
export function AppHero({
  label,
  value,
  action,
  showMonthPicker = false,
  eyebrow,
  title,
  body,
  backdrop = "water",
  children,
}: {
  /** Small caption above the headline figure, e.g. "Total Savings". */
  label?: string;
  /** The headline figure. */
  value?: React.ReactNode;
  /**
   * The round "+" on the right. Omit to hide it. `emphasis` makes it the
   * ember primary action (Home's "Add transaction") instead of quiet glass.
   */
  action?: { label: string; onClick: () => void; emphasis?: boolean };
  showMonthPicker?: boolean;
  /** Small line above `title` beside the mark, e.g. "Good evening". */
  eyebrow?: string;
  /** Beside the mark, e.g. "Your November". */
  title?: string;
  /** Replaces label + value. */
  body?: React.ReactNode;
  /** The moving background's look. */
  backdrop?: BackdropVariant;
  /** Supporting content under the body. */
  children?: React.ReactNode;
}) {
  return (
    <section
      data-hero-root
      // Top padding = the status-bar inset plus a gap, so the header clears
      // the soft blur iOS draws just below the status bar in standalone mode
      // (0.75rem left the top of the buttons inside it).
      className="hero-ground relative isolate overflow-hidden hero-edge rounded-b-[1.9rem] px-3 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-3"
    >
      <HeroBackdrop variant={backdrop} />
      {/* iOS 26 home-screen apps blur whatever sits under the status bar
          (part of its glass look; there's no way to turn it off). Over the
          moving backdrop that shows as a smeared band, so the top fades to
          the status-bar tone (#0b0403, the theme colour) and the blur has
          nothing to smear. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[calc(env(safe-area-inset-top)+0.5rem)] bg-linear-to-b from-[#0b0403] from-60% to-transparent"
      />

      <header data-hero-header className="relative z-10 flex items-center gap-2.5 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/14"
            role="img"
            aria-label="Flow"
          >
            <AppMark className="size-6 text-white" />
          </div>
          {(eyebrow || title) && (
            <div className="min-w-0">
              {eyebrow && <p className="truncate text-[11px] text-white/60">{eyebrow}</p>}
              {title && <p className="truncate text-[15px] font-medium text-white">{title}</p>}
            </div>
          )}
          {/* Offline / waiting-to-sync note; renders nothing when all synced. */}
          <SyncStatus />
        </div>

        {/* The month picker and "+" are 44px, and each reaches 4px further
            (::after) so near-misses count. */}
        <div className="flex shrink-0 items-center gap-2">
          {showMonthPicker && <MonthPicker compact className="relative after:absolute after:-inset-1" />}
          {action && (
            <button
              type="button"
              aria-label={action.label}
              onClick={action.onClick}
              className={cn(
                "press press-icon relative flex size-11 shrink-0 items-center justify-center rounded-full text-white after:absolute after:-inset-1",
                action.emphasis
                  ? // Lit ember: a warm gradient with a bright top edge and a
                    // glow underneath, the one thing on the hero that's filled.
                    "bg-linear-to-b from-[#ff9d62] via-[#ee6a2e] to-[#c2410c] shadow-[inset_0_1px_0_rgba(255,232,214,0.6),inset_0_0_0_1px_rgba(255,190,150,0.35),0_10px_24px_-8px_rgba(240,106,46,0.85),0_0_0_4px_rgba(240,122,58,0.14)]"
                  : "bg-white/10 ring-1 ring-white/14 hover:bg-white/16",
              )}
            >
              <Plus className="size-[1.3rem]" strokeWidth={action.emphasis ? 2.25 : 1.75} />
            </button>
          )}
        </div>
      </header>

      <div
        data-hero-content
        className="relative flex flex-col items-center pt-8 text-center [@media(max-height:760px)]:pt-5"
      >
        {body ?? (
          <>
            {label && <p className="text-[13px] text-white/70">{label}</p>}
            <HeroFigure className="mt-1">{value}</HeroFigure>
          </>
        )}
        {children}
      </div>
    </section>
  );
}

/**
 * A headline figure: thin, large, white fading to peach. Wraps any value;
 * `HeroAmount` adds the quieter currency sign.
 */
export function HeroFigure({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  // The headline keeps the same white-to-peach on every page, whatever the
  // sign; the message under it carries the good / bad colour.
  const isAmount = React.isValidElement(children) && children.type === HeroAmount;
  return (
    <div className={cn("hero-figure hero-headline text-[3.4rem] text-white [@media(max-height:700px)]:text-[2.9rem]", className)}>
      {isAmount ? children : <span>{children}</span>}
    </div>
  );
}

/**
 * A section heading inside the sheet: title (and optional subtitle) on the
 * left, an optional control on the right. `centered` gives the quiet,
 * centred caption used above simple lists.
 */
export function SheetSection({
  title,
  subtitle,
  action,
  centered = false,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  centered?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      {centered ? (
        <h2 className="text-center text-xs font-medium text-white/50">
          {title}
        </h2>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-medium text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-pretty text-white/45">{subtitle}</p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * The pill-style segmented toggle used inside the sheet (and, in its light
 * tone, on the white entry screen). The outline is one element that slides
 * and resizes to the selected option, rather than each option drawing its
 * own border, so switching animates from one pill to the other.
 */
export function SheetToggle<T extends string>({
  value,
  options,
  onChange,
  label,
  compact = false,
  tone = "dark",
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  /** Tighter pills, for sharing a row with another control. */
  compact?: boolean;
  /** "light" for white surfaces: dark text and outline. */
  tone?: "dark" | "light";
  className?: string;
}) {
  const groupRef = React.useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = React.useState<{ left: number; width: number } | null>(null);
  // No slide on the first placement, only on changes after it.
  const [animate, setAnimate] = React.useState(false);

  React.useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const measure = () => {
      const active = group.querySelector<HTMLElement>('[aria-pressed="true"]');
      setIndicator(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    // Fonts loading or the container resizing changes the pills' widths.
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    return () => observer.disconnect();
  }, [value]);

  React.useEffect(() => {
    if (!indicator || animate) return;
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, [indicator, animate]);

  const light = tone === "light";

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={label}
      className={cn("relative flex shrink-0 items-center", compact ? "gap-0" : "gap-1", className)}
    >
      {indicator && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 rounded-full border-[1.5px] motion-reduce:transition-none",
            light ? "border-neutral-900" : "border-white",
            animate && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
          style={{ width: indicator.width, transform: `translateX(${indicator.left}px)` }}
        />
      )}
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={selected}
            className={cn(
              // A transparent border keeps each pill the same size as the outline.
              "relative rounded-full border-[1.5px] border-transparent py-1.5 lowercase whitespace-nowrap transition-colors duration-200",
              compact ? "px-3 text-[13px]" : light ? "px-4 text-[15px]" : "px-4 text-sm",
              light
                ? selected
                  ? "text-neutral-900"
                  : "text-neutral-900 hover:text-neutral-500"
                : selected
                  ? "text-white"
                  : "text-white/50 hover:text-white",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A small round icon button for row actions (edit, delete, …). */
export function RowIconButton({
  className,
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "press press-icon flex size-8 shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white [&_svg]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}

/** The dark pill button used for secondary actions inside the sheet. */
export function SheetButton({
  className,
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "press flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 text-xs text-white/80 hover:bg-white/15 [&_svg]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A hero money figure that counts to its value, with a quieter currency sign.
 * A negative amount gets a "−".
 */
export function HeroAmount({ value }: { value: number }) {
  const negative = value < 0;
  return (
    <>
      <span className="hero-figure-sign">{negative ? "−৳" : "৳"}</span>
      <span>
        <AnimatedNumber value={Math.abs(value)} />
      </span>
      {negative && <span className="sr-only">(deficit)</span>}
    </>
  );
}

/**
 * A section's action on Home ("Manage", "View all"): a small glass pill in
 * ember with a chevron.
 */
export function SheetLink({
  className,
  children,
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "press flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#d9531a]/10 pr-2 pl-3 text-xs text-[#ffd0b8] ring-1 ring-[#f0956a]/22 ring-inset hover:bg-[#d9531a]/16",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRight className="size-3.5 text-[#f9b48c]" strokeWidth={2} />
    </button>
  );
}

/**
 * The frosted card that sits at the bottom of a hero: a blurred copy of the
 * water behind it, a warm tint from the top right, grain, a hairline edge
 * and a light slowly circling it.
 */
export function HeroCard({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "glass-edge relative isolate mt-6 w-full overflow-hidden rounded-[1.6rem] p-3.5 text-left shadow-[0_24px_44px_-22px_rgba(0,0,0,0.85)] [@media(max-height:760px)]:mt-4",
        className,
      )}
      {...props}
    >
      <FrostPanel />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(90% 70% at 100% 0%, rgba(255,140,80,0.18), transparent 65%), " +
            "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.02) 45%, rgba(0,0,0,0.12) 100%), " +
            "rgba(16,6,3,0.44)",
        }}
      />
      <div aria-hidden="true" className="film-grain pointer-events-none absolute inset-0 -z-10" />
      <div aria-hidden="true" className="edge-light" />
      {children}
    </div>
  );
}

/**
 * One figure in a hero card's row: a small caps label (with an optional
 * colour dot) over a thin number with a quieter ৳.
 */
export function HeroStat({
  label,
  dot,
  children,
  first = false,
}: {
  label: string;
  dot?: string;
  children: React.ReactNode;
  first?: boolean;
}) {
  return (
    <div className={cn("min-w-0 px-2.5", first ? "pl-0.5" : "border-l border-white/12")}>
      <dt className="flex items-center gap-1.5 text-[10.5px] tracking-[0.04em] text-white/60 uppercase">
        {dot && <i className={cn("size-1.5 rounded-full", dot)} />}
        {label}
      </dt>
      <dd className="hero-figure mt-0.5 text-[1.25rem]" style={{ fontWeight: 400 }}>
        {children}
      </dd>
    </div>
  );
}
