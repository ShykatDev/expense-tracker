"use client";

import * as React from "react";

import { HeroCard } from "@/components/layout/app-shell";
import type { MonthPlan } from "@/lib/month-plan";
import { formatCompactNumber } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/**
 * The month at a glance, inside the hero: income and spent in short form
 * (saved is the headline above), then one thin bar per day. Spent days are soft peach, heavy days ember,
 * today white, the days still to come faint (with known bills a little
 * brighter). Frosted glass over the moving silk, with a light slowly
 * circling its edge.
 */
export function MonthCard({ plan, monthAnchor }: { plan: MonthPlan; monthAnchor: Date }) {
  const max = Math.max(...plan.daily, 1);
  const billDays = new Set(plan.bills.map((b) => b.day));
  const monthShort = monthAnchor.toLocaleDateString("en-US", { month: "short" });

  const heavyLabel = plan.heavyRun
    ? plan.heavyRun.start === plan.heavyRun.end
      ? `${plan.heavyRun.start} ${monthShort} · heavy`
      : `${plan.heavyRun.start}–${plan.heavyRun.end} ${monthShort} · heavy`
    : null;

  return (
    <HeroCard>

      {/* Saved is the hero's headline, so only what made it up here. */}
      <dl className="grid grid-cols-2">
        <Stat label="Income" dot="bg-emerald-300" value={plan.income} first />
        <Stat label="Spent" dot="bg-rose-300" value={plan.expense} />
      </dl>

      <div className="hero-compact-hide mt-3.5 flex h-14 items-end justify-between" aria-hidden="true">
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
      <div className="hero-compact-hide mt-1.5 flex justify-between text-[10.5px] text-white/55">
        <span>1 {monthShort}</span>
        {heavyLabel && <span className="font-medium text-[#f9a070]">{heavyLabel}</span>}
        <span>
          {plan.days} {monthShort}
        </span>
      </div>
    </HeroCard>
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
