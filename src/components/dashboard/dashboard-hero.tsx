"use client";

import { TrendingDown, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { AppHero, HeroAmount, HeroFigure } from "@/components/layout/app-shell";
import type { MonthPlan } from "@/lib/month-plan";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

import { MonthCard } from "./month-card";

const noopSubscribe = () => () => {};

function greeting(hour: number) {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * The dashboard hero: a greeting, then pages that swipe sideways (savings,
 * safe to spend, this month against last) and the month card underneath.
 */
export function DashboardHero({
  plan,
  monthAnchor,
  previousMonthSavings,
  previousMonthExpense,
}: {
  plan: MonthPlan;
  monthAnchor: Date;
  /** Last month's savings, or null when nothing was logged then. */
  previousMonthSavings: number | null;
  previousMonthExpense: number | null;
}) {
  const router = useRouter();
  const savings = plan.income - plan.expense;
  const monthLong = monthAnchor.toLocaleDateString("en-US", { month: "long" });
  const previousName = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() - 1, 1).toLocaleDateString(
    "en-US",
    { month: "long" },
  );
  // The server can't know the visitor's hour: it renders "Hello", and the
  // client swaps in the time-of-day greeting on hydration.
  const hello = React.useSyncExternalStore(
    noopSubscribe,
    () => greeting(new Date().getHours()),
    () => "Hello",
  );

  const pages: React.ReactNode[] = [
    <HeroPage key="savings" label="Total savings">
      <HeroFigure tone={savings > 0 ? "positive" : savings < 0 ? "negative" : undefined}>
        <HeroAmount value={savings} />
      </HeroFigure>
      {savings < 0 ? (
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-rose-300">
          <TrendingDown className="size-3.5" />
          You spent {formatCurrency(savings)} more than you earned
        </p>
      ) : previousMonthSavings !== null && previousMonthSavings !== 0 ? (
        <Change
          diff={savings - previousMonthSavings}
          base={previousMonthSavings}
          noun={`than ${previousName}`}
          upIsGood
        />
      ) : plan.income > 0 ? (
        <p className="mt-1 text-[13px] text-emerald-300">
          You’re keeping {Math.round((savings / plan.income) * 100)}% of what you earn
        </p>
      ) : (
        <p className="mt-1 text-[13px] text-white/60">Add your income to see what you keep</p>
      )}
    </HeroPage>,
  ];
  if (plan.today !== null) {
    const over = plan.left < 0;
    pages.push(
      <HeroPage key="safe" label={over ? "Over plan by" : "Safe to spend"}>
        <HeroFigure>
          <HeroAmount value={Math.abs(plan.left)} />
        </HeroFigure>
        <p className="mt-1 text-[13px] text-white/60">
          {over
            ? "after the bills still due this month"
            : plan.daysLeft === 0
              ? `today is the last day of ${monthLong}`
              : `about ${formatCurrency(plan.perDay)} a day · ${plan.daysLeft} ${plan.daysLeft === 1 ? "day" : "days"} left`}
        </p>
      </HeroPage>,
    );
  }
  if (previousMonthExpense !== null) {
    const diff = plan.expense - previousMonthExpense;
    pages.push(
      <HeroPage key="compare" label={`Spent in ${monthLong}`}>
        <HeroFigure>
          <HeroAmount value={plan.expense} />
        </HeroFigure>
        <p className={cn("mt-1 text-[13px]", diff > 0 ? "text-rose-300" : "text-emerald-300")}>
          {formatCurrency(Math.abs(diff))} {diff > 0 ? "more" : "less"} than {previousName}
        </p>
      </HeroPage>,
    );
  }

  return (
    <AppHero
      eyebrow={hello}
      title={`Your ${monthLong}`}
      showMonthPicker
      action={{ label: "Add transaction", onClick: () => router.push("/transaction") }}
      body={<HeroPager pages={pages} />}
    >
      <MonthCard plan={plan} monthAnchor={monthAnchor} />
    </AppHero>
  );
}

function HeroPage({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex w-full shrink-0 snap-center flex-col items-center px-2">
      <p className="text-[13px] text-white/70">{label}</p>
      <div className="mt-0.5 flex flex-col items-center">{children}</div>
    </div>
  );
}

/**
 * Sideways pages with native scroll snapping (no gesture code), and dots
 * that follow. A single page shows no dots.
 */
function HeroPager({ pages }: { pages: React.ReactNode[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="flex w-full flex-col items-center">
      <div
        ref={ref}
        className="flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pages}
      </div>
      {pages.length > 1 && (
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {pages.map((_, i) => (
            <i
              key={i}
              className={cn(
                "size-1.5 rounded-full transition-colors duration-300",
                i === active ? "bg-white" : "bg-white/30",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Change({
  diff,
  base,
  noun,
  upIsGood,
}: {
  diff: number;
  base: number;
  noun: string;
  upIsGood: boolean;
}) {
  const pct = Math.round((Math.abs(diff) / Math.abs(base)) * 100);
  const up = diff >= 0;
  const good = up === upIsGood;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <p className={cn("mt-1 flex items-center gap-1.5 text-[13px]", good ? "text-emerald-300" : "text-rose-300")}>
      <Icon className="size-3.5" />
      {pct}% {up ? "more" : "less"} {noun}
    </p>
  );
}

/**
 * Income and expense side by side (History's hero); each one opens the add
 * screen for its type.
 */
export function HeroFigures({ income, expense }: { income: number; expense: number }) {
  const router = useRouter();
  return (
    <div className="mt-5 mb-3 flex w-full max-w-sm items-center [@media(max-height:760px)]:mt-4">
      <HeroFigureButton
        label="Income"
        value={income}
        dot="bg-emerald-300"
        onClick={() => router.push("/transaction?type=income")}
      />
      <span aria-hidden="true" className="h-9 w-px shrink-0 bg-white/12" />
      <HeroFigureButton
        label="Expense"
        value={expense}
        dot="bg-rose-300"
        onClick={() => router.push("/transaction?type=expense")}
      />
    </div>
  );
}

function HeroFigureButton({
  label,
  value,
  dot,
  onClick,
}: {
  label: string;
  value: number;
  dot: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} ${formatCurrency(value)}. Add ${label.toLowerCase()}`}
      className="press flex flex-1 flex-col items-center gap-0.5 rounded-2xl px-2 py-1 hover:bg-white/5"
    >
      <span className="flex items-center gap-1.5 text-[10.5px] tracking-[0.04em] text-white/60 uppercase">
        <i className={cn("size-1.5 rounded-full", dot)} />
        {label}
      </span>
      <span className="hero-figure text-lg" style={{ fontWeight: 400 }}>
        <span className="hero-figure-sign">৳</span>
        <span>{Math.round(value).toLocaleString("en-US")}</span>
      </span>
    </button>
  );
}
