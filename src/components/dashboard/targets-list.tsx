"use client";

import { Target } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { SheetButton, SheetLink, SheetSection } from "@/components/layout/app-shell";
import { getTargetState } from "@/components/targets/target-meter";
import { findCategoryByKey } from "@/lib/categories";
import { getCategoryIconByKey } from "@/lib/category-icons";
import {
  computeTargetProgress,
  computeTargetStatus,
  resolveTargetAmount,
  type CategoryTarget,
} from "@/lib/targets";
import { formatCompactNumber, formatCurrency, type CustomCategory } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/**
 * The monthly budget targets on one glass card, in the same thin-bar style
 * as the rest of Home.
 */
export function TargetsList({
  monthKey,
  spentByCategoryLabel,
  targets,
  customCategories = [],
}: {
  monthKey: string;
  spentByCategoryLabel: Record<string, number>;
  targets: CategoryTarget[];
  customCategories?: CustomCategory[];
}) {
  const router = useRouter();

  if (targets.length === 0) {
    return (
      <section className="glass-card flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
        <Target className="size-5 text-muted-foreground" />
        <p className="text-sm text-foreground">
          No monthly targets yet
        </p>
        <p className="max-w-xs text-xs text-muted-foreground">
          Set a cap for a category to track how close you are to it.
        </p>
        <SheetButton className="mt-2" onClick={() => router.push("/categories")}>
          <Target />
          Set targets
        </SheetButton>
      </section>
    );
  }

  const rows = targets
    .map((target) => {
      const category = findCategoryByKey(target.categoryKey, customCategories);
      const label = category?.label ?? target.categoryLabel;
      const cap = resolveTargetAmount(target, monthKey);
      const spent = spentByCategoryLabel[label] ?? 0;

      return {
        key: target.categoryKey,
        label,
        icon: category?.icon,
        cap,
        spent,
        status: computeTargetStatus(spent, cap),
        progress: computeTargetProgress(spent, cap),
      };
    })
    .sort((a, b) => {
      if (a.status === "over" && b.status !== "over") return -1;
      if (b.status === "over" && a.status !== "over") return 1;
      return b.progress - a.progress;
    });

  return (
    <SheetSection
      title="Budgets"
      subtitle="Monthly limits you’ve set"
      action={
        <SheetLink onClick={() => router.push("/categories")}>Manage</SheetLink>
      }
    >
      {/* Thin bars in two colours: white while on track, ember once a
          budget needs attention (close to its cap, or over). The line under
          each amount says which. */}
      <div className="glass-card flex flex-col gap-3.5 p-4">
        {rows.map((row) => {
          const Icon = row.icon ?? getCategoryIconByKey(null);
          const remaining = row.cap - row.spent;
          const { percent, isOver, isReached, isNear } = getTargetState(row.spent, row.cap);
          const attention = isOver || isNear;

          return (
            <div
              key={row.key}
              className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 gap-y-2"
            >
              <span
                className={cn(
                  "row-span-2 flex size-8 items-center justify-center rounded-[0.65rem]",
                  attention ? "bg-[#d9531a]/14 text-[#f5a37a]" : "bg-white/6 text-white/75",
                )}
              >
                <Icon className="size-[0.95rem]" />
              </span>
              <p className="min-w-0 truncate text-[13px] text-white">
                {row.label}
                <span className="ml-1.5 text-[11.5px] text-white/40">
                  of ৳{formatCompactNumber(row.cap)}
                </span>
              </p>
              <p className="text-right text-[13px] font-medium tabular-nums text-white">
                {formatCurrency(row.spent)}
              </p>
              <span
                className="h-1 overflow-hidden rounded-full bg-white/6"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(percent, 100)}
                aria-label={`${row.label}: ${percent}% of budget`}
              >
                <i
                  className={cn(
                    "block h-full rounded-full",
                    attention ? "accent-gradient-x" : "bg-white/60",
                  )}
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
            </div>
          );
        })}
      </div>
    </SheetSection>
  );
}
