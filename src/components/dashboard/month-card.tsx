"use client";

import * as React from "react";

import { FrostPanel } from "@/components/layout/hero-backdrop";
import type { MonthPlan } from "@/lib/month-plan";
import { formatCompactNumber } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/**
 * The month at a glance, inside the hero: income, spent and saved in short
 * form, then one thin bar per day. Spent days are soft peach, heavy days ember,
 * today white, the days still to come faint (with known bills a little
 * brighter). Frosted glass over the moving silk, with a light slowly
 * circling its edge.
 */
export function MonthCard({ plan, monthAnchor }: { plan: MonthPlan; monthAnchor: Date }) {
  const max = Math.max(...plan.daily, 1);
  const billDays = new Set(plan.bills.map((b) => b.day));
  const monthShort = monthAnchor.toLocaleDateString("en-US", { month: "short" });
  const saved = plan.income - plan.expense;

  const heavyLabel = plan.heavyRun
    ? plan.heavyRun.start === plan.heavyRun.end
      ? `${plan.heavyRun.start} ${monthShort} · heavy`
      : `${plan.heavyRun.start}–${plan.heavyRun.end} ${monthShort} · heavy`
    : null;

  return (
    <div className="glass-edge relative isolate mt-6 w-full overflow-hidden rounded-[1.6rem] px-3.5 pt-3.5 pb-3 text-left shadow-[0_24px_44px_-22px_rgba(0,0,0,0.85)] [@media(max-height:760px)]:mt-4">
      <FrostPanel />
      {/* Warm tint lit from the top right, over the frosted copy. */}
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

      <dl className="grid grid-cols-3">
        <Stat label="Income" dot="bg-emerald-300" value={plan.income} first />
        <Stat label="Spent" dot="bg-rose-300" value={plan.expense} />
        <Stat label="Saved" dot="bg-[#d9531a]" value={saved} />
      </dl>

      <div className="mt-3.5 flex h-14 items-end justify-between" aria-hidden="true">
        {plan.daily.map((amount, i) => {
          const day = i + 1;
          const future = plan.today !== null && day > plan.today;
          const isToday = day === plan.today;
          return (
            <i
              key={day}
              className={cn(
                "w-[3px] shrink-0 rounded-full",
                isToday
                  ? "bg-white"
                  : future
                    ? billDays.has(day)
                      ? "bg-white/26"
                      : "bg-white/12"
                    : plan.heavyDays.has(day)
                      ? "bg-[#f07a3a]"
                      : "bg-[#f9b48c]/50",
              )}
              style={{ height: `${future && !billDays.has(day) ? 14 : 12 + (amount / max) * 88}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-white/55">
        <span>1 {monthShort}</span>
        {heavyLabel && <span className="font-medium text-[#f9a070]">{heavyLabel}</span>}
        <span>
          {plan.days} {monthShort}
        </span>
      </div>
    </div>
  );
}

function Stat({
  label,
  dot,
  value,
  first = false,
}: {
  label: string;
  dot: string;
  value: number;
  first?: boolean;
}) {
  const negative = value < 0;
  return (
    <div className={cn("min-w-0 px-2.5", first ? "pl-0.5" : "border-l border-white/12")}>
      <dt className="flex items-center gap-1.5 text-[10.5px] tracking-[0.04em] text-white/60 uppercase">
        <i className={cn("size-1.5 rounded-full", dot)} />
        {label}
      </dt>
      {/* .hero-figure is unlayered CSS, so its weight is set inline here. */}
      <dd className="hero-figure mt-0.5 text-[1.4rem]" style={{ fontWeight: 400 }}>
        <span className="hero-figure-sign">{negative ? "−৳" : "৳"}</span>
        <span>{formatCompactNumber(Math.abs(value))}</span>
      </dd>
    </div>
  );
}
