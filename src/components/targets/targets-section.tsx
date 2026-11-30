"use client";

import { Target, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { useCategories } from "@/components/categories/categories-provider";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { TargetDialog } from "@/components/targets/target-dialog";
import { getTargetState } from "@/components/targets/target-meter";
import { useTargets } from "@/components/targets/targets-provider";
import { RowIconButton, SheetLink, SheetSection } from "@/components/layout/app-shell";
import { findCategoryByKey, resolveCategories } from "@/lib/categories";
import {
  monthKey as toMonthKey,
  resolveTargetAmount,
  targetValueMonth,
  type CategoryTarget,
} from "@/lib/targets";
import { formatCompactNumber, formatCurrency, isWithinDateRange } from "@/lib/transactions";
import { undoToast } from "@/lib/undo-toast";
import { cn } from "@/lib/utils";

function formatMonthLabel(month: string) {
  const [year, monthIndex] = month.split("-").map(Number);
  if (!year || !monthIndex) return month;
  return new Date(year, monthIndex - 1, 1).toLocaleDateString("en-US", {
    month: "short",
  });
}

export function TargetsSection() {
  const { categories } = useCategories();
  const {
    targets,
    upsertTarget,
    removeTarget,
    restoreTarget,
    setTargetOverride,
    isLoaded,
  } = useTargets();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  /**
   * Bumped every time the form opens, so it remounts empty: nothing from
   * the last submission (or a cancelled draft) is left in it.
   */
  const [formKey, setFormKey] = React.useState(0);
  const [editing, setEditing] = React.useState<CategoryTarget | null>(null);

  const currentMonth = React.useMemo(() => {
    const now = new Date();
    return {
      key: toMonthKey(now),
      label: now.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    };
  }, []);

  // This month's spending per category, so each target shows how close it is.
  const { transactions } = useTransactions();
  const spentByLabel = React.useMemo(() => {
    const now = new Date();
    const map: Record<string, number> = {};
    for (const t of transactions) {
      if (t.type !== "expense" || !isWithinDateRange(t.createdAt, "month", now)) continue;
      map[t.category] = (map[t.category] ?? 0) + t.amount;
    }
    return map;
  }, [transactions]);

  const expenseCategories = React.useMemo(
    () => resolveCategories("expense", categories.expense),
    [categories.expense],
  );

  const allCustomCategories = React.useMemo(
    () => [...categories.income, ...categories.expense],
    [categories.income, categories.expense],
  );

  const rows = React.useMemo(
    () =>
      targets
        .map((target) => {
          const category = findCategoryByKey(
            target.categoryKey,
            allCustomCategories,
          );
          return {
            target,
            label: category?.label ?? target.categoryLabel,
            icon: category?.icon,
            deleted: !category,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label)),
    [targets, allCustomCategories],
  );

  /**
   * A new target sets the starting cap for every month. Changing one saves
   * the value for the current month only; later months carry it forward
   * until they get their own value, and earlier months keep theirs.
   */
  function handleSubmit(input: {
    categoryKey: string;
    categoryLabel: string;
    amount: number;
  }) {
    const existing = targets.find((t) => t.categoryKey === input.categoryKey);

    if (existing) {
      setTargetOverride(input.categoryKey, currentMonth.key, input.amount);
    } else {
      upsertTarget({
        categoryKey: input.categoryKey,
        categoryLabel: input.categoryLabel,
        amount: input.amount,
      });
    }

    toast.success(
      existing
        ? `Updated ${input.categoryLabel} target`
        : `Set a target for ${input.categoryLabel}`,
    );
  }

  /** Removes at once, with Undo in the toast instead of a confirm dialog. */
  function handleDelete(target: CategoryTarget) {
    removeTarget(target.categoryKey);
    undoToast(`Removed ${target.categoryLabel} limit`, () => restoreTarget(target));
  }

  return (
    <SheetSection
      title="Monthly budgets"
      subtitle="Limits for the categories you chose"
      action={
        <SheetLink
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
            setFormKey((key) => key + 1);
          }}
        >
          Set budget
        </SheetLink>
      }
    >
      {!isLoaded ? (
        <div className="glass-card flex flex-col gap-2 p-4">
          {[0, 1].map((index) => (
            <div key={index} className="h-10 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="glass-card flex flex-col items-center gap-1 px-6 py-7 text-center">
          <Target className="mb-1 size-4 text-[#f9b48c]" />
          <p className="text-sm text-white">No budgets yet</p>
          <p className="text-xs text-white/50">Set a monthly limit for any category.</p>
        </div>
      ) : (
        // The same thin two-colour bars as Home's Budgets card. Tap a row to
        // change its limit; the bin removes it (with Undo).
        <div className="glass-card flex flex-col gap-1 p-2">
          {rows.map((row) => {
            const cap = resolveTargetAmount(row.target, currentMonth.key);
            const spent = spentByLabel[row.label] ?? 0;
            const { percent, isOver, isNear, isReached } = getTargetState(spent, cap);
            const attention = isOver || isNear;
            const remaining = cap - spent;
            const sourceMonth = targetValueMonth(row.target, currentMonth.key);
            const carriedFrom =
              sourceMonth && sourceMonth !== currentMonth.key ? formatMonthLabel(sourceMonth) : null;
            const Icon = row.icon ?? Target;

            return (
              <div key={row.target.categoryKey} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(row.target);
                    setDialogOpen(true);
                    setFormKey((key) => key + 1);
                  }}
                  aria-label={`Edit ${row.label} budget`}
                  className="press [--press-to:0.98] grid min-w-0 flex-1 grid-cols-[2rem_1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl p-2 text-left hover:bg-white/3"
                >
                  <span
                    className={cn(
                      "row-span-2 flex size-8 items-center justify-center rounded-[0.65rem]",
                      attention ? "bg-[#d9531a]/14 text-[#f5a37a]" : "bg-white/6 text-white/75",
                    )}
                  >
                    <Icon className="size-[0.95rem]" />
                  </span>
                  <span className="min-w-0 truncate text-[13px] text-white">
                    {row.label}
                    <span className="ml-1.5 text-[11.5px] text-white/40">
                      of ৳{formatCompactNumber(cap)}
                      {carriedFrom && ` · since ${carriedFrom}`}
                    </span>
                  </span>
                  <span className="text-right text-[13px] font-medium tabular-nums text-white">
                    {formatCurrency(spent)}
                  </span>
                  <span className="h-1 overflow-hidden rounded-full bg-white/6">
                    <i
                      className={cn("block h-full rounded-full", attention ? "accent-gradient-x" : "bg-white/60")}
                      style={{ width: `${Math.max(3, Math.min(percent, 100))}%` }}
                    />
                  </span>
                  <span
                    className={cn(
                      "justify-self-end text-[11px] whitespace-nowrap tabular-nums",
                      isOver ? "text-[#f58cb4]" : isNear ? "text-[#f5a37a]" : "text-white/45",
                    )}
                  >
                    {isReached
                      ? "Reached"
                      : isOver
                        ? `${formatCurrency(Math.abs(remaining))} over`
                        : `${formatCurrency(remaining)} left`}
                  </span>
                </button>
                <RowIconButton
                  aria-label={`Remove ${row.label} budget`}
                  onClick={() => handleDelete(row.target)}
                  className="size-7 text-white/35"
                >
                  <Trash2 />
                </RowIconButton>
              </div>
            );
          })}
        </div>
      )}

      <TargetDialog
        key={`${editing?.categoryKey ?? "create"}-${formKey}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={editing ? "edit" : "create"}
        categories={expenseCategories}
        initial={
          editing
            ? {
                categoryKey: editing.categoryKey,
                categoryLabel: editing.categoryLabel,
                amount: resolveTargetAmount(editing, currentMonth.key),
              }
            : undefined
        }
        initialMonthLabel={currentMonth.label}
        onSubmit={handleSubmit}
      />

    </SheetSection>
  );
}
