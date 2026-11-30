"use client";

import { ArrowDownRight, ArrowUpRight, CopyPlus, Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { createElement } from "react";

import { useAccounts } from "@/components/accounts/accounts-provider";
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
import { resolveCategoryIcon } from "@/lib/categories";
import { haptic } from "@/lib/haptics";
import {
  formatCurrency,
  groupTransactionsByDay,
  type CustomCategory,
  type Transaction,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

/**
 * Older entries were saved at midnight with no real time, so a 12:00 AM
 * timestamp is treated as "no time" rather than shown.
 */
/** "Today", "Yesterday", or a short date: "20 Nov" (with the year if not this year). */
function shortDay(createdAt: number) {
  const date = new Date(createdAt);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
}

function formatTime(createdAt: number) {
  const date = new Date(createdAt);
  if (date.getHours() === 0 && date.getMinutes() === 0) return null;
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** Renders a transaction's category icon; resolved by label at render time. */
function CategoryIcon({
  transaction,
  customCategories,
  className,
}: {
  transaction: Transaction;
  customCategories: CustomCategory[];
  className?: string;
}) {
  return createElement(
    resolveCategoryIcon(transaction.type, transaction.category, customCategories),
    { className },
  );
}

/**
 * Transactions grouped by day. Each row is one tap target that opens a small
 * sheet with the details and the edit / delete actions, so the list itself
 * stays as clean as the rest of the dashboard. Rows also swipe: left to
 * delete, right to copy the entry to today (when `onDuplicate` is given).
 */
export function TransactionHistory({
  transactions,
  customCategories = [],
  onEdit,
  onDelete,
  onDuplicate,
  emptyMessage = "No entries for this period yet.",
  showDayHeaders = true,
}: {
  transactions: Transaction[];
  customCategories?: CustomCategory[];
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  /** Copies the entry to today; enables swipe-right and the sheet button. */
  onDuplicate?: (transaction: Transaction) => void;
  emptyMessage?: string;
  /** Off where the section title already names the day (Home's "Today"). */
  showDayHeaders?: boolean;
}) {
  const [selected, setSelected] = React.useState<Transaction | null>(null);
  const groups = groupTransactionsByDay(transactions);

  if (groups.length === 0) {
    return (
      <Card className="items-center justify-center px-6 py-10 text-center text-sm text-white/50">
        {emptyMessage}
      </Card>
    );
  }

  // Running row index across day groups, for the entrance cascade.
  let rowIndex = 0;

  return (
    // Without day headers the groups read as one list, so they sit as
    // close together as the cards inside them.
    <div className={cn("flex flex-col", showDayHeaders ? "gap-5" : "gap-2")}>
      {groups.map((group) => {
        const net = group.items.reduce(
          (sum, t) => sum + (t.type === "income" ? t.amount : -t.amount),
          0,
        );
        return (
          <div key={group.label} className="flex flex-col gap-2">
            {showDayHeaders && (
            <div className="flex items-center justify-between px-1 text-xs">
              <span className="font-medium text-white/50">{group.label}</span>
              {/* No minus sign: a day that spent more than it earned shows in red. */}
              <span className={cn("tabular-nums", net < 0 ? "text-rose-300/70" : "text-white/50")}>
                {net > 0 && "+"}
                {formatCurrency(net)}
              </span>
            </div>
            )}
            <div className="flex flex-col gap-2">
              {group.items.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  customCategories={customCategories}
                  onSelect={() => setSelected(transaction)}
                  onSwipeDelete={() => onDelete(transaction)}
                  onSwipeDuplicate={onDuplicate && (() => onDuplicate(transaction))}
                  index={rowIndex++}
                  showDay={!showDayHeaders}
                />
              ))}
            </div>
          </div>
        );
      })}

      <TransactionSheet
        transaction={selected}
        customCategories={customCategories}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        onEdit={(transaction) => {
          setSelected(null);
          onEdit(transaction);
        }}
        onDelete={(transaction) => {
          setSelected(null);
          onDelete(transaction);
        }}
        onDuplicate={
          onDuplicate &&
          ((transaction) => {
            setSelected(null);
            onDuplicate(transaction);
          })
        }
      />
    </div>
  );
}

/**
 * The account an entry went through, by name — but only once there is more
 * than one account; with just Cash it would be noise on every row.
 */
function useAccountLabel(transaction: Transaction | null) {
  const { hasMultipleAccounts, getAccount } = useAccounts();
  if (!transaction || !hasMultipleAccounts) return null;
  return getAccount(transaction.accountId).name;
}

/** How far a row has to travel before letting go triggers its action. */
const SWIPE_TRIGGER_PX = 96;
/**
 * Movement before a touch counts as a swipe or a scroll. It matches the Home
 * sheet's drag (see ExpandableSheet), and so does the rule — sideways wins
 * only when the finger moved more across than down — so the row and the
 * sheet always agree on who owns a gesture.
 */
const SWIPE_DECIDE_PX = 6;

/**
 * Horizontal swipe on a row, driven by pointer events that write the
 * transform straight to the DOM (no React render per move). `touch-action:
 * pan-y` keeps vertical scrolling native. Crossing the trigger distance
 * ticks once, and the action runs on release.
 */
function useRowSwipe({
  onLeft,
  onRight,
}: {
  onLeft: () => void;
  onRight?: () => void;
}) {
  const contentRef = React.useRef<HTMLButtonElement>(null);
  const actionRef = React.useRef<HTMLDivElement>(null);
  const gesture = React.useRef<{
    id: number;
    x: number;
    y: number;
    mode: "pending" | "swipe" | "scroll";
    armed: boolean;
    dx: number;
  } | null>(null);
  /** The click that follows a swipe's pointerup must not open the sheet. */
  const swallowClickUntil = React.useRef(0);

  const paint = (dx: number, animate: boolean) => {
    const content = contentRef.current;
    const action = actionRef.current;
    if (!content || !action) return;
    content.style.transition = animate ? "transform 220ms cubic-bezier(0.32,0.72,0,1)" : "none";
    content.style.transform = dx === 0 ? "" : `translate3d(${dx}px,0,0)`;
    // On the way back (dx 0) the layer keeps its side and closes towards
    // it, instead of flipping colour or anchor mid-animation.
    if (dx !== 0) action.dataset.side = dx < 0 ? "delete" : "duplicate";
    const fromRight = action.dataset.side === "delete";
    action.dataset.armed = String(Math.abs(dx) >= SWIPE_TRIGGER_PX);
    // Rows are translucent, so the action layer is clipped to the gap the
    // row leaves behind rather than hidden under an opaque row.
    action.style.transition = animate ? "clip-path 220ms cubic-bezier(0.32,0.72,0,1)" : "none";
    action.style.clipPath = fromRight
      ? `inset(0 0 0 calc(100% - ${Math.abs(dx)}px))`
      : `inset(0 calc(100% - ${Math.abs(dx)}px) 0 0)`;
  };

  const reset = (animate = true) => {
    gesture.current = null;
    paint(0, animate);
  };

  const handlers = {
    onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      gesture.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        mode: "pending",
        armed: false,
        dx: 0,
      };
    },
    onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
      const g = gesture.current;
      if (!g || g.id !== event.pointerId || g.mode === "scroll") return;
      let dx = event.clientX - g.x;
      const dy = event.clientY - g.y;

      if (g.mode === "pending") {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DECIDE_PX) return;
        if (Math.abs(dx) <= Math.abs(dy)) {
          g.mode = "scroll";
          return;
        }
        g.mode = "swipe";
        event.currentTarget.setPointerCapture(event.pointerId);
      }

      // No duplicate action: a right swipe only gives a little.
      if (dx > 0 && !onRight) dx = dx / 6;
      // Past the trigger, resist instead of following 1:1.
      const abs = Math.abs(dx);
      if (abs > SWIPE_TRIGGER_PX) {
        dx = Math.sign(dx) * (SWIPE_TRIGGER_PX + (abs - SWIPE_TRIGGER_PX) / 3);
      }
      g.dx = dx;

      const armed = Math.abs(dx) >= SWIPE_TRIGGER_PX && (dx < 0 || !!onRight);
      if (armed !== g.armed) {
        g.armed = armed;
        if (armed) haptic("tick");
      }
      paint(dx, false);
    },
    onPointerUp(event: React.PointerEvent<HTMLButtonElement>) {
      const g = gesture.current;
      if (!g || g.id !== event.pointerId) return;
      if (g.mode !== "swipe") {
        gesture.current = null;
        return;
      }
      swallowClickUntil.current = event.timeStamp + 400;
      const { armed, dx } = g;
      reset();
      if (!armed) return;
      if (dx < 0) onLeft();
      else onRight?.();
    },
    onPointerCancel() {
      reset();
    },
    onClickCapture(event: React.MouseEvent<HTMLButtonElement>) {
      if (event.timeStamp < swallowClickUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };

  return { contentRef, actionRef, handlers };
}

function TransactionRow({
  transaction,
  customCategories,
  onSelect,
  onSwipeDelete,
  onSwipeDuplicate,
  index,
  showDay = false,
}: {
  transaction: Transaction;
  customCategories: CustomCategory[];
  onSelect: () => void;
  onSwipeDelete: () => void;
  onSwipeDuplicate?: () => void;
  /** Position in the whole list, for the staggered entrance. */
  index: number;
  /** Puts "Today", "Yesterday" or "20 Nov" before the time, where no day header says it. */
  showDay?: boolean;
}) {
  const isIncome = transaction.type === "income";
  const time = formatTime(transaction.createdAt);
  // "Today" adds nothing in front of a time; only older days say which day.
  const day = showDay ? shortDay(transaction.createdAt) : undefined;
  const dayLabel = day === "Today" ? undefined : day;
  const accountLabel = useAccountLabel(transaction);
  const { contentRef, actionRef, handlers } = useRowSwipe({
    onLeft: onSwipeDelete,
    onRight: onSwipeDuplicate,
  });

  return (
    // Rises in when it first appears: on load in a short cascade, and on
    // its own when a new entry is added.
    <div
      className="rise relative overflow-hidden rounded-[1.15rem] bg-[#0f0f10] ring-1 ring-white/6 ring-inset"
      style={{ "--i": index } as React.CSSProperties}
    >
      {/* Revealed under the row as it slides; colours come from data-side
          and brighten once data-armed says letting go will act. */}
      <div
        ref={actionRef}
        aria-hidden="true"
        data-side="none"
        data-armed="false"
        style={{ clipPath: "inset(0 100% 0 0)" }}
        className={cn(
          "group/swipe absolute inset-0 flex items-center justify-between px-5 text-xs font-medium",
          "data-[side=delete]:bg-rose-500/15 data-[side=delete]:text-rose-200 data-[side=delete]:data-[armed=true]:bg-rose-500 data-[side=delete]:data-[armed=true]:text-white",
          "data-[side=duplicate]:bg-emerald-500/15 data-[side=duplicate]:text-emerald-200 data-[side=duplicate]:data-[armed=true]:bg-emerald-500 data-[side=duplicate]:data-[armed=true]:text-emerald-950",
        )}
      >
        <span className="flex items-center gap-1.5 group-data-[side=delete]/swipe:invisible">
          <CopyPlus className="size-4" />
          Add again today
        </span>
        <span className="flex items-center gap-1.5 group-data-[side=duplicate]/swipe:invisible">
          Delete
          <Trash2 className="size-4" />
        </span>
      </div>

      <button
        ref={contentRef}
        type="button"
        onClick={onSelect}
        {...handlers}
        className="relative flex w-full touch-pan-y items-center gap-3 bg-[#0f0f10] px-3.5 py-3 text-left transition-colors select-none [-webkit-touch-callout:none] hover:bg-[#151516] active:bg-[#18181a]"
        aria-label={`${transaction.category}, ${isIncome ? "income" : "expense"} ${formatCurrency(transaction.amount)}${transaction.note ? `, ${transaction.note}` : ""}. Show actions`}
      >
        <span
          className={cn(
            "relative flex size-10 shrink-0 items-center justify-center rounded-xl",
            "bg-white/6", isIncome ? "text-emerald-300" : "text-white/80",
          )}
        >
          <CategoryIcon
            transaction={transaction}
            customCategories={customCategories}
            className="size-4"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-white">{transaction.category}</span>
          {transaction.note && (
            <span className="block truncate text-xs text-white/65">{transaction.note}</span>
          )}
          <span className="block truncate text-xs text-white/45">
            {[dayLabel && time ? `${dayLabel}, ${time}` : (dayLabel ?? time), accountLabel]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-sm font-medium tabular-nums text-white">
            {isIncome ? "+" : "−"}
            {formatCurrency(transaction.amount)}
          </span>
          <span className={cn("block text-[11px]", isIncome ? "text-emerald-300" : "text-rose-300/90")}>
            {isIncome ? "Income" : "Expense"}
          </span>
        </span>
      </button>
    </div>
  );
}

function TransactionSheet({
  transaction,
  customCategories,
  onOpenChange,
  onEdit,
  onDelete,
  onDuplicate,
}: {
  transaction: Transaction | null;
  customCategories: CustomCategory[];
  onOpenChange: (open: boolean) => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  onDuplicate?: (transaction: Transaction) => void;
}) {
  // Keep the last transaction around while the sheet animates closed.
  const [shown, setShown] = React.useState(transaction);
  if (transaction && transaction !== shown) setShown(transaction);

  const isIncome = shown?.type === "income";
  const TypeIcon = isIncome ? ArrowUpRight : ArrowDownRight;
  const accountLabel = useAccountLabel(shown);

  return (
    <Dialog open={transaction !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {shown && (
          <>
            <DialogHeader className="items-center pr-0 pt-2 text-center">
              <span
                className={cn(
                  "flex size-14 items-center justify-center rounded-full",
                  "bg-white/8", isIncome ? "text-emerald-300" : "text-rose-300",
                )}
              >
                <CategoryIcon
                  transaction={shown}
                  customCategories={customCategories}
                  className="size-6"
                />
              </span>
              <DialogTitle className="mt-2 text-3xl font-light tabular-nums">
                {isIncome && "+"}
                {formatCurrency(shown.amount)}
              </DialogTitle>
              <DialogDescription className="flex items-center gap-1.5">
                <TypeIcon className="size-3.5" />
                {shown.category} ·{" "}
                {new Date(shown.createdAt).toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
                {formatTime(shown.createdAt) && ` · ${formatTime(shown.createdAt)}`}
              </DialogDescription>
              {(shown.note || accountLabel) && (
                <p className="max-w-full text-sm text-white/70 wrap-break-word">
                  {shown.note}
                  {shown.note && accountLabel && " · "}
                  {accountLabel && <span className="text-white/50">{accountLabel}</span>}
                </p>
              )}
            </DialogHeader>

            <DialogFooter>
              <Button size="lg" onClick={() => onEdit(shown)}>
                <Pencil />
                Edit
              </Button>
              <Button variant="destructive" size="lg" onClick={() => onDelete(shown)}>
                <Trash2 />
                Delete
              </Button>
              {onDuplicate && (
                <Button variant="outline" size="lg" onClick={() => onDuplicate(shown)}>
                  <CopyPlus />
                  Add again today
                </Button>
              )}
            </DialogFooter>
            {onDuplicate && (
              <p className="-mt-2 text-center text-[11px] text-white/40">
                Tip: swipe a row left to delete, right to add it again today
              </p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
