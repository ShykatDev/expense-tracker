"use client";

import { Check, Repeat, X } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { RowIconButton } from "@/components/layout/app-shell";
import { RecurringConfirmDialog } from "@/components/recurring/recurring-confirm-dialog";
import { useRecurring } from "@/components/recurring/recurring-provider";
import { RecurringCategoryIcon } from "@/components/recurring/recurring-shared";
import { Card } from "@/components/ui/card";
import { daysFromToday, describeDue, type RecurringOccurrence } from "@/lib/recurring";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/** Rows shown before the rest fold behind "+N more". */
const VISIBLE_ROWS = 3;

/**
 * The recurring entries waiting on the user: due today or overdue, oldest
 * first. ✓ adds it to the history as scheduled; tapping the row opens the
 * confirm dialog to change the amount; × skips it. Renders nothing when
 * nothing is due, so it can sit on the dashboard unconditionally.
 */
export function RecurringDueCard({
  className,
  showHeader = true,
  compact = false,
}: {
  className?: string;
  /** Off where a section heading above already says what this is. */
  showHeader?: boolean;
  /**
   * Home's version: each entry as its own compact row with a white "Paid"
   * button (and a small × to skip), no heading.
   */
  compact?: boolean;
}) {
  const { due, now, confirmOccurrence, skipOccurrence } = useRecurring();
  const [expanded, setExpanded] = React.useState(false);
  const [editing, setEditing] = React.useState<RecurringOccurrence | null>(null);

  if (due.length === 0) return null;

  const visible = expanded ? due : due.slice(0, VISIBLE_ROWS);
  const hidden = due.length - visible.length;

  function confirm(occurrence: RecurringOccurrence) {
    if (confirmOccurrence(occurrence)) {
      toast.success(`${occurrence.category} · ${formatCurrency(occurrence.amount)} added`);
    }
  }

  function skip(occurrence: RecurringOccurrence) {
    skipOccurrence(occurrence);
    toast.info(`Skipped ${occurrence.category}`);
  }

  if (compact) {
    return (
      <>
        <div className={cn("flex flex-col gap-2", className)}>
          {visible.map((occurrence) => {
            const overdue = daysFromToday(occurrence.dueDate, now) < 0;
            return (
              <div
                key={`${occurrence.ruleId}:${occurrence.periodKey}`}
                className="flex items-center gap-2.5 rounded-[1.15rem] bg-[#120d0b] py-2.5 pr-2.5 pl-3 ring-1 ring-[#d9531a]/22 ring-inset"
              >
                <button
                  type="button"
                  onClick={() => setEditing(occurrence)}
                  aria-label={`Review ${occurrence.category}`}
                  className="press [--press-to:0.98] flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#d9531a]/16 text-[#f9b48c]">
                    <Repeat className="size-[1.05rem]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-white">{occurrence.category}</span>
                    <span
                      className={cn(
                        "block truncate text-xs",
                        overdue ? "text-amber-300/90" : "text-[#f9b48c]",
                      )}
                    >
                      {formatCurrency(occurrence.amount)} · {describeDue(occurrence.dueDate, now)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Skip ${occurrence.category}`}
                  onClick={() => skip(occurrence)}
                  className="press press-icon flex size-8 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/8 hover:text-white"
                >
                  <X className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => confirm(occurrence)}
                  aria-label={`Mark ${occurrence.category} as paid`}
                  className="press flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-3 text-xs font-medium text-[#170905] shadow-[0_6px_14px_-6px_rgba(0,0,0,0.8)]"
                >
                  <Check className="size-3.5" strokeWidth={2.5} />
                  {occurrence.type === "income" ? "Received" : "Paid"}
                </button>
              </div>
            );
          })}
          {due.length > VISIBLE_ROWS && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="press h-8 rounded-full text-xs text-white/55 hover:bg-white/6 hover:text-white"
            >
              {expanded ? "Show less" : `+${hidden} more due`}
            </button>
          )}
        </div>
        <RecurringConfirmDialog
          key={editing ? `${editing.ruleId}:${editing.periodKey}` : "none"}
          occurrence={editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Card className={cn("gap-0 bg-[#120d0b] py-1.5 ring-1 ring-[#d9531a]/22 ring-inset", className)}>
        {showHeader && (
          <div className="flex items-center gap-2 px-4 pt-2 pb-1.5">
            <Repeat className="size-3.5 text-[#ffc2a3]" />
            <h3 className="text-xs font-medium text-white/70">
              Recurring · {due.length} due
            </h3>
          </div>
        )}

        {visible.map((occurrence) => {
          const overdue = daysFromToday(occurrence.dueDate, now) < 0;
          return (
            <div
              key={`${occurrence.ruleId}:${occurrence.periodKey}`}
              className="flex items-center gap-2 px-4 py-2"
            >
              <button
                type="button"
                onClick={() => setEditing(occurrence)}
                aria-label={`Review ${occurrence.category}`}
                className="press [--press-to:0.98] -my-1 -ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-1 pl-2 text-left hover:bg-white/4 active:bg-white/6"
              >
                <RecurringCategoryIcon type={occurrence.type} category={occurrence.category} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white/90">
                    {occurrence.category}
                    {/* The note tells apart two items in one category. */}
                    {occurrence.note && (
                      <span className="text-white/50"> · {occurrence.note}</span>
                    )}
                  </span>
                  <span className="block truncate text-xs tabular-nums text-white/50">
                    {occurrence.type === "income" ? "+" : ""}
                    {formatCurrency(occurrence.amount)}
                    {" · "}
                    <span className={overdue ? "text-amber-300/90" : undefined}>
                      {describeDue(occurrence.dueDate, now)}
                    </span>
                  </span>
                </span>
              </button>

              <RowIconButton
                aria-label={`Skip ${occurrence.category}`}
                onClick={() => skip(occurrence)}
                className="bg-white/6"
              >
                <X />
              </RowIconButton>
              <button
                type="button"
                aria-label={`Confirm ${occurrence.category}`}
                onClick={() => confirm(occurrence)}
                className="press press-icon flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#170905] shadow-[0_6px_14px_-6px_rgba(0,0,0,0.8)]"
              >
                <Check className="size-4" strokeWidth={2.5} />
              </button>
            </div>
          );
        })}

        {due.length > VISIBLE_ROWS && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="press mx-4 mt-0.5 mb-1.5 h-8 rounded-full text-xs text-white/55 hover:bg-white/6 hover:text-white"
          >
            {expanded ? "Show less" : `+${hidden} more`}
          </button>
        )}
      </Card>

      <RecurringConfirmDialog
        key={editing ? `${editing.ruleId}:${editing.periodKey}` : "none"}
        occurrence={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </>
  );
}
