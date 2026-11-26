"use client";

import {
  CalendarClock,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  PiggyBank,
  ReceiptText,
  TriangleAlert,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { useCategories } from "@/components/categories/categories-provider";
import { useGoals } from "@/components/goals/goals-provider";
import { useTargets } from "@/components/targets/targets-provider";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  checkAffordability,
  formatDelay,
  isNotableImpact,
  type Affordability,
  type AffordVerdict,
} from "@/lib/affordability";
import { computeBudgetStandings } from "@/lib/budget-alerts";
import { resolveCategories } from "@/lib/categories";
import { computeSavingsPace, sortGoalsByPriority } from "@/lib/goals";
import { computeSavings } from "@/lib/savings";
import { monthKey } from "@/lib/targets";
import { formatCurrency, isWithinDateRange } from "@/lib/transactions";
import { cn } from "@/lib/utils";

import { useTransactions } from "./transactions-provider";

/** How many goals to name before "and N more". */
const MAX_GOALS_LISTED = 3;

const VERDICT_META: Record<
  AffordVerdict,
  { title: string; icon: typeof CircleCheck; className: string; iconClass: string }
> = {
  comfortable: {
    title: "Yes, comfortably",
    icon: CircleCheck,
    className: "bg-emerald-500/[0.08] ring-emerald-400/20",
    iconClass: "text-emerald-300",
  },
  tight: {
    title: "Yes, but it's tight",
    icon: TriangleAlert,
    className: "bg-amber-400/[0.06] ring-amber-300/15",
    iconClass: "text-amber-200",
  },
  "delays-goals": {
    title: "Yes, but your goals wait",
    icon: CalendarClock,
    className: "bg-amber-400/[0.06] ring-amber-300/15",
    iconClass: "text-amber-200",
  },
  "over-budget": {
    title: "It goes over budget",
    icon: CircleX,
    className: "bg-rose-500/[0.08] ring-rose-400/20",
    iconClass: "text-rose-300",
  },
  short: {
    title: "Not from this month's savings",
    icon: CircleX,
    className: "bg-rose-500/[0.08] ring-rose-400/20",
    iconClass: "text-rose-300",
  },
};

/** The one sentence under the verdict. */
function verdictDetail(result: Affordability, price: number) {
  const firstGoal = result.goalImpacts.find(isNotableImpact) ?? result.goalImpacts[0];
  switch (result.verdict) {
    case "short":
      return `It's ${formatCurrency(price - result.savingsBefore)} more than you've saved this month.`;
    case "over-budget":
      return `${result.budget!.categoryLabel} would go ${formatCurrency(-result.budget!.leftAfter)} over its budget.`;
    case "delays-goals":
      return firstGoal.lostReady
        ? `Your savings would no longer cover ${firstGoal.goal.label}.`
        : `${firstGoal.goal.label} gets pushed back ${formatDelay(firstGoal.delayDays ?? 0)}.`;
    case "tight":
      return `${result.budget!.categoryLabel} would be at ${result.budget!.percentAfter}% of its budget.`;
    default:
      return "Your goals and budgets stay on track.";
  }
}

function formatShortDate(time: number) {
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * "Can I afford it?": type a price (and optionally the category it would go
 * under) and see, live, what buying it now does to this month's savings,
 * your goals' estimated dates and that category's budget.
 */
export function AffordCheckDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { transactions } = useTransactions();
  const { goals } = useGoals();
  const { targets } = useTargets();
  const { categories, hidden } = useCategories();

  const [amount, setAmount] = React.useState("");
  const [categoryLabel, setCategoryLabel] = React.useState<string | null>(null);

  // Start fresh each time it opens.
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setAmount("");
      setCategoryLabel(null);
    }
  }

  const price = Number(amount) || 0;
  const customCategories = React.useMemo(
    () => [...categories.income, ...categories.expense],
    [categories.income, categories.expense],
  );

  // A purchase happens now, so it's measured against the current month,
  // whichever month the navbar is showing.
  const now = new Date();
  const currentMonth = monthKey(now);

  const savings = React.useMemo(
    () =>
      computeSavings(
        transactions.filter((t) => isWithinDateRange(t.createdAt, "month", new Date())),
      ),
    [transactions],
  );
  const pace = React.useMemo(() => computeSavingsPace(transactions), [transactions]);
  const activeGoals = React.useMemo(
    () => sortGoalsByPriority(goals.filter((g) => g.status === "active")),
    [goals],
  );
  const standings = React.useMemo(
    () =>
      computeBudgetStandings({
        targets,
        monthKey: currentMonth,
        transactions,
        customCategories,
      }),
    [targets, currentMonth, transactions, customCategories],
  );

  // Expense categories with a budget first: picking one of those is what
  // makes the budget line show up.
  const categoryOptions = React.useMemo(() => {
    const budgeted = new Set(standings.map((s) => s.categoryLabel));
    return resolveCategories("expense", categories.expense)
      .filter((c) => !hidden.expense.includes(c.key))
      .sort((a, b) => Number(budgeted.has(b.label)) - Number(budgeted.has(a.label)));
  }, [categories.expense, hidden.expense, standings]);

  const result = React.useMemo(
    () =>
      price > 0
        ? checkAffordability({
            price,
            savings,
            goalsInPriorityOrder: activeGoals,
            pace,
            budget: standings.find((s) => s.categoryLabel === categoryLabel) ?? null,
          })
        : null,
    [price, savings, activeGoals, pace, standings, categoryLabel],
  );

  const pickedHasBudget = standings.some((s) => s.categoryLabel === categoryLabel);

  function logIt() {
    const params = new URLSearchParams({ type: "expense", amount });
    if (categoryLabel) params.set("category", categoryLabel);
    onOpenChange(false);
    router.push(`/transaction?${params}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Can I afford it?</DialogTitle>
          <DialogDescription>
            See what buying it now does to your savings, goals and budget.
          </DialogDescription>
        </DialogHeader>

        <AmountInput
          value={amount}
          onChange={setAmount}
          label="Price"
          className="text-5xl font-bold"
        />

        <div className="-mx-6 flex gap-2 overflow-x-auto px-6 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categoryOptions.map((category) => {
            const Icon = category.icon;
            const selected = category.label === categoryLabel;
            return (
              <button
                key={category.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setCategoryLabel(selected ? null : category.label)}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs transition-colors active:scale-95",
                  selected ? "bg-white text-black" : "bg-white/8 text-white/75 hover:bg-white/12",
                )}
              >
                <Icon className="size-3.5" />
                {category.label}
              </button>
            );
          })}
        </div>

        {result ? (
          <AffordResult result={result} price={price} />
        ) : (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-white/45">
            <CircleHelp className="size-3.5" />
            Type a price
            {categoryOptions.length > 0 && ", and pick a category to check its budget"}
          </p>
        )}

        {categoryLabel && !pickedHasBudget && result && (
          <p className="-mt-2 text-center text-[11px] text-white/40">
            {categoryLabel} has no monthly budget, so only savings and goals are checked.
          </p>
        )}

        {result && (
          <DialogFooter>
            <Button size="lg" onClick={logIt}>
              <ReceiptText />
              Bought it? Log it as an expense
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AffordResult({ result, price }: { result: Affordability; price: number }) {
  const meta = VERDICT_META[result.verdict];
  const Icon = meta.icon;
  const listed = result.goalImpacts.slice(0, MAX_GOALS_LISTED);
  const more = result.goalImpacts.length - listed.length;

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("flex items-start gap-3 rounded-3xl p-4 ring-1", meta.className)} aria-live="polite">
        <Icon className={cn("mt-0.5 size-5 shrink-0", meta.iconClass)} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">{meta.title}</p>
          <p className="mt-0.5 text-xs text-white/65">{verdictDetail(result, price)}</p>
        </div>
      </div>

      <Card className="gap-0 py-1">
        <ImpactRow
          icon={<PiggyBank className="size-4" />}
          label="Saved this month"
          value={
            <>
              <span className="text-white/45">{formatCurrency(result.savingsBefore)} → </span>
              <span className={cn(result.savingsAfter < 0 && "text-rose-300")}>
                {formatCurrency(result.savingsAfter)}
              </span>
            </>
          }
        />

        {result.budget && (
          <ImpactRow
            icon={<TriangleAlert className="size-4" />}
            label={`${result.budget.categoryLabel} budget`}
            value={
              result.budget.leftAfter >= 0 ? (
                <>
                  {formatCurrency(result.budget.leftAfter)}
                  <span className="text-white/45"> left · {result.budget.percentAfter}%</span>
                </>
              ) : (
                <span className="text-rose-300">
                  {formatCurrency(-result.budget.leftAfter)} over
                </span>
              )
            }
          />
        )}

        {listed.map((impact) => (
          <ImpactRow
            key={impact.goal.id}
            icon={<CalendarClock className="size-4" />}
            label={impact.goal.label}
            value={
              impact.lostReady ? (
                <span className="text-amber-200">no longer covered</span>
              ) : (
                <>
                  {formatDelay(impact.delayDays ?? 0)} later
                  {impact.newDate !== null && (
                    <span className="text-white/45"> · {formatShortDate(impact.newDate)}</span>
                  )}
                </>
              )
            }
          />
        ))}
        {more > 0 && (
          <p className="px-4 pb-2.5 pt-1 text-xs text-white/45">
            and {more} more {more === 1 ? "goal" : "goals"} pushed back
          </p>
        )}
      </Card>
    </div>
  );
}

function ImpactRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/8 text-white/70">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-white/85">{label}</span>
      <span className="shrink-0 text-right text-xs font-medium tabular-nums text-white">
        {value}
      </span>
    </div>
  );
}

/** A one-row card that opens the check; used on Home and Goals. */
export function AffordCheckCard({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Card className={cn("gap-0 py-1", className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/4 active:bg-white/6"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/8">
            <CircleHelp className="size-4 text-white" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-white/85">Can I afford it?</span>
            <span className="block text-xs text-white/50">
              Check a price against your goals and budgets
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-white/50" />
        </button>
      </Card>
      <AffordCheckDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
