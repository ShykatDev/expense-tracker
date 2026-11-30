"use client";

import type { MonthPlan } from "@/lib/month-plan";
import { ordinal } from "@/lib/recurring";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/** The dots' gradient, dark rust at the left edge to warm peach at the right. */
const FROM = [74, 22, 8];
const TO = [244, 150, 104];

function columnColor(column: number, columns: number) {
  const t = columns > 1 ? column / (columns - 1) : 1;
  const [r, g, b] = FROM.map((from, i) => Math.round(from + (TO[i] - from) * t));
  return `rgb(${r} ${g} ${b})`;
}

/**
 * The first thing in the sheet: where the month stands. Two aligned columns
 * (the month on the left, safe-to-spend on the right), one dot per day with
 * the days gone shading from dark rust to peach across the card, and a
 * footer with the next bill and what's left.
 */
export function DaysLeftCard({ plan, monthAnchor }: { plan: MonthPlan; monthAnchor: Date }) {
  const monthLong = monthAnchor.toLocaleDateString("en-US", { month: "long" });
  const isPast = plan.today === null && plan.daysLeft === 0;
  const lastDay = !isPast && plan.today !== null && plan.daysLeft === 0;
  const over = plan.left < 0;
  const nextBill = plan.bills.find((b) => plan.today === null || b.day >= plan.today) ?? null;
  const columns = Math.ceil(plan.days / 2);

  const headline = isPast ? "Complete" : lastDay ? "Last day" : null;
  const progress = isPast
    ? `${plan.days} days`
    : `${plan.today ?? 0} of ${plan.days} days`;

  return (
    <section
      aria-label={
        isPast
          ? `${monthLong} is complete`
          : lastDay
            ? `Last day of ${monthLong}`
            : `${plan.daysLeft} days left in ${monthLong}`
      }
      className="glass-card overflow-hidden p-4"
    >
      {/* A soft ember light in the top right corner. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_80%_at_100%_0%,rgba(232,96,36,0.16),transparent_70%)]"
      />

      {/* Two columns with the same rhythm: a small label, then the value,
          so labels share a top line and values share a baseline. */}
      <div className="grid grid-cols-[1fr_auto] items-end gap-x-4">
        <p className="text-[10.5px] tracking-[0.06em] text-white/45 uppercase">
          {monthLong} · {progress}
        </p>
        <p className="text-right text-[10.5px] tracking-[0.06em] text-white/45 uppercase">
          {isPast ? "Saved" : lastDay ? "Safe today" : "Safe to spend"}
        </p>

        <div className="mt-1.5 flex items-baseline gap-2">
          {headline ? (
            <span className="hero-figure text-[2.1rem] leading-none">
              <span>{headline}</span>
            </span>
          ) : (
            <>
              <span className="hero-figure text-[2.6rem] leading-none">
                <span>{plan.daysLeft}</span>
              </span>
              <span className="text-[13px] text-white/60">
                {plan.daysLeft === 1 ? "day left" : "days left"}
              </span>
            </>
          )}
        </div>
        <p className="mt-1.5 flex items-baseline justify-end gap-1 text-right">
          <span
            className={cn(
              "text-[1.35rem] leading-none font-light tabular-nums",
              !isPast && over ? "text-white/40" : "text-white",
            )}
          >
            {formatCurrency(
              isPast ? plan.income - plan.expense : over ? 0 : plan.perDay,
            )}
          </span>
          {!isPast && !lastDay && !over && <span className="text-[11px] text-white/45">/day</span>}
        </p>
      </div>

      <div
        className="mt-4 grid justify-items-center gap-y-1.5"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {Array.from({ length: plan.days }, (_, i) => {
          const day = i + 1;
          const isToday = day === plan.today;
          const gone = isPast || (plan.today !== null && day < plan.today);
          const isBill = !gone && !isToday && nextBill?.day === day;
          return (
            <i
              key={day}
              className={cn(
                "relative size-[15px] rounded-full",
                isToday
                  ? "day-pulse bg-white shadow-[0_0_10px_1px_rgba(255,190,150,0.45)]"
                  : isBill
                    ? "shadow-[inset_0_0_0_1px_rgba(240,140,95,0.8)]"
                    : !gone && "bg-white/[0.06]",
              )}
              style={gone ? { backgroundColor: columnColor(i % columns, columns) } : undefined}
            />
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-4 border-t border-white/6 pt-3 text-[11px] text-white/50">
        <span className="flex items-center gap-1.5">
          <i className="h-1.5 w-3 rounded-full bg-linear-to-r from-[#4a1608] to-[#f49668]" />
          {plan.daysGone} gone
        </span>
        {nextBill && !isPast && (
          <span className="flex min-w-0 items-center gap-1.5">
            <i className="size-2 shrink-0 rounded-full shadow-[inset_0_0_0_1.2px_rgba(240,140,95,0.8)]" />
            <span className="truncate">
              {nextBill.category} {nextBill.day === plan.today ? "due today" : `· ${ordinal(nextBill.day)}`}
            </span>
          </span>
        )}
        {!isPast && (
          <span
            className={cn(
              "ml-auto shrink-0 tabular-nums",
              over ? "text-[#f58cb4]" : "text-white",
            )}
          >
            {formatCurrency(plan.left)} {over ? "over" : "left"}
          </span>
        )}
      </div>
    </section>
  );
}
