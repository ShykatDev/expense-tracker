"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { useCategories } from "@/components/categories/categories-provider";
import { SheetSection } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { haptic } from "@/lib/haptics";
import { formatCurrency, type Transaction } from "@/lib/transactions";
import { cn } from "@/lib/utils";

import { TransactionHistory } from "./transaction-history";
import { useTransactionActions } from "./use-transaction-actions";

/** How long a day has to be held to jump straight to adding an entry. */
const LONG_PRESS_MS = 450;
/** A finger that drifts further than this is scrolling, not holding. */
const LONG_PRESS_SLOP_PX = 10;

/** "2026-11-05": the entry screen's `?date=` format, in local time. */
export function toDateParam(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Press-and-hold on calendar days. Tapping still works as a click; a hold
 * fires `onLongPress` and swallows the click that follows it.
 */
function useLongPress(onLongPress: (day: number) => void) {
  const press = React.useRef<{
    id: number;
    x: number;
    y: number;
    timer: number;
  } | null>(null);
  const swallowClickUntil = React.useRef(0);

  const cancel = React.useCallback(() => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }, []);
  React.useEffect(() => cancel, [cancel]);

  return (day: number, enabled: boolean) => ({
    onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      cancel();
      if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
      press.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        timer: window.setTimeout(() => {
          press.current = null;
          swallowClickUntil.current = performance.now() + 800;
          onLongPress(day);
        }, LONG_PRESS_MS),
      };
    },
    onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
      const p = press.current;
      if (!p || p.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) > LONG_PRESS_SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // Android's long-press menu (and desktop right-click) would cover it.
    onContextMenu(event: React.MouseEvent) {
      event.preventDefault();
    },
    /** True when this click is the tail of a long press and should be ignored. */
    isSwallowed() {
      return performance.now() < swallowClickUntil.current;
    },
  });
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Sequential navy → blue steps, taken from the hero and accent gradients so
 * the heaviest days glow the same blue as the rest of the sheet. Index 0 is
 * a day with nothing spent.
 */
const SHADES = [
  { bg: "rgba(255,255,255,0.04)", text: "rgba(255,255,255,0.45)" },
  { bg: "#0f2a63", text: "rgba(255,255,255,0.75)" },
  { bg: "#173a82", text: "rgba(255,255,255,0.85)" },
  { bg: "#2a55b0", text: "#ffffff" },
  { bg: "#4b7ad6", text: "#ffffff" },
  { bg: "#7fa3ec", text: "#0a1f52" },
];

/**
 * Spend → shade index. A square-root scale keeps a month with one huge rent
 * day from flattening every other day into the faintest step.
 */
function shadeIndex(total: number, max: number) {
  if (total <= 0 || max <= 0) return 0;
  const steps = SHADES.length - 1;
  return Math.max(1, Math.ceil(Math.sqrt(total / max) * steps));
}

interface DayCell {
  day: number;
  total: number;
  count: number;
}

/** One cell per day of the anchor's month with its expense total and count. */
function buildDays(transactions: Transaction[], monthAnchor: Date): DayCell[] {
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: DayCell[] = Array.from({ length: daysInMonth }, (_, i) => ({
    day: i + 1,
    total: 0,
    count: 0,
  }));
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    const date = new Date(t.createdAt);
    if (date.getFullYear() !== year || date.getMonth() !== month) continue;
    const cell = cells[date.getDate() - 1];
    cell.total += t.amount;
    cell.count += 1;
  }
  return cells;
}

/**
 * The navbar month as a calendar, each day shaded by what was spent on it
 * (expenses only). Tapping a day opens a sheet with that day's entries
 * (which swipe like the rest); holding a day jumps to adding one on it.
 */
export function SpendingCalendar({
  transactions,
  monthAnchor,
}: {
  /** The navbar month's transactions. */
  transactions: Transaction[];
  monthAnchor: Date;
}) {
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const leading = new Date(year, month, 1).getDay();

  const days = React.useMemo(
    () => buildDays(transactions, monthAnchor),
    [transactions, monthAnchor],
  );

  const total = days.reduce((sum, d) => sum + d.total, 0);
  const peak = days.reduce<DayCell | null>(
    (best, d) => (d.total > 0 && (!best || d.total > best.total) ? d : best),
    null,
  );
  const max = peak?.total ?? 0;

  // Keyed by month so a pick never carries over to another month.
  const monthId = `${year}-${month}`;
  const [selected, setSelected] = React.useState<{ monthId: string; day: number } | null>(
    null,
  );
  const selectedDay = selected?.monthId === monthId ? days[selected.day - 1] : null;

  const router = useRouter();
  const addOnDay = (day: number) => {
    haptic("heavy");
    router.push(`/transaction?date=${toDateParam(new Date(year, month, day))}`);
  };
  const longPress = useLongPress(addOnDay);

  const openDay = (day: number) => {
    haptic("tick");
    setSelected({ monthId, day });
  };

  // Nothing spent this month: an empty grid says nothing, so leave it out.
  if (total === 0) return null;

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const today = isCurrentMonth ? now.getDate() : null;

  const dayLabel = (day: number) =>
    new Date(year, month, day).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

  return (
    <SheetSection
      title="Spending calendar"
      subtitle={
        total > 0 ? `${formatCurrency(total)} spent this month` : "Nothing spent this month yet"
      }
      action={
        <div aria-hidden="true" className="flex shrink-0 items-center gap-1 text-[10px] text-white/40">
          Less
          {SHADES.map((shade) => (
            <span
              key={shade.bg}
              className="size-2.5 rounded-[3px]"
              style={{ backgroundColor: shade.bg }}
            />
          ))}
          More
        </div>
      }
    >
      <div className="flex flex-col gap-3 rounded-3xl bg-white/6 p-4">
        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-white/40">
          {WEEKDAYS.map((label, index) => (
            <span key={index} aria-hidden="true">
              {label}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leading }, (_, i) => (
            <span key={`pad-${i}`} aria-hidden="true" />
          ))}
          {days.map((cell) => {
            const shade = SHADES[shadeIndex(cell.total, max)];
            const isSelected = selectedDay?.day === cell.day;
            const isFuture = today !== null && cell.day > today;
            const { isSwallowed, ...press } = longPress(cell.day, !isFuture);
            return (
              <button
                key={cell.day}
                type="button"
                aria-haspopup="dialog"
                aria-label={`${dayLabel(cell.day)}: ${
                  cell.total > 0 ? formatCurrency(cell.total) : "no spending"
                }. Show entries`}
                {...press}
                onClick={() => {
                  if (isSwallowed()) return;
                  openDay(cell.day);
                }}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-xl text-[11px] font-medium tabular-nums ring-inset transition-[box-shadow,transform] duration-150 select-none [-webkit-touch-callout:none] active:scale-90",
                  isSelected
                    ? "ring-2 ring-white"
                    : cell.day === today
                      ? "ring-1 ring-white/40"
                      : "ring-0",
                  isFuture && "opacity-40",
                )}
                style={{ backgroundColor: shade.bg, color: shade.text }}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        <p className="pt-1 text-center text-xs text-white/50">
          Tap a day for its entries · hold to add one
        </p>
      </div>

      {peak && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-3xl bg-white/6 px-4 py-3">
            <p className="text-[11px] text-white/50">Month total</p>
            <p className="mt-1 text-sm font-medium tabular-nums text-white">
              {formatCurrency(total)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openDay(peak.day)}
            className="rounded-3xl bg-white/6 px-4 py-3 text-left transition-colors hover:bg-white/10"
          >
            <p className="text-[11px] text-white/50">Most expensive day</p>
            <p className="mt-1 truncate text-sm font-medium tabular-nums text-white">
              {formatCurrency(peak.total)}
              <span className="font-normal text-white/50"> · {dayLabel(peak.day)}</span>
            </p>
          </button>
        </div>
      )}

      <DaySheet
        date={selectedDay ? new Date(year, month, selectedDay.day) : null}
        transactions={transactions}
        canAdd={selectedDay !== null && (today === null || selectedDay.day <= today)}
        onAdd={addOnDay}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      />
    </SheetSection>
  );
}

/** One day's entries, opened from the calendar. */
function DaySheet({
  date,
  transactions,
  canAdd,
  onAdd,
  onOpenChange,
}: {
  /** The open day, or null when closed. */
  date: Date | null;
  /** The month's transactions; the day's are picked out here. */
  transactions: Transaction[];
  /** False for future days. */
  canAdd: boolean;
  onAdd: (day: number) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { categories } = useCategories();
  const actions = useTransactionActions();
  const customCategories = React.useMemo(
    () => [...categories.income, ...categories.expense],
    [categories.income, categories.expense],
  );

  // Keep the last day around while the sheet animates closed.
  const [shown, setShown] = React.useState(date);
  if (date && date.getTime() !== shown?.getTime()) setShown(date);

  const entries = React.useMemo(() => {
    if (!shown) return [];
    const key = shown.toDateString();
    return transactions
      .filter((t) => new Date(t.createdAt).toDateString() === key)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [transactions, shown]);

  const spent = entries.reduce((sum, t) => (t.type === "expense" ? sum + t.amount : sum), 0);
  const earned = entries.reduce((sum, t) => (t.type === "income" ? sum + t.amount : sum), 0);

  return (
    <Dialog open={date !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {shown && (
          <>
            <DialogHeader>
              <DialogTitle>
                {shown.toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </DialogTitle>
              <DialogDescription>
                {entries.length === 0
                  ? "Nothing logged on this day."
                  : [
                      `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`,
                      spent > 0 && `${formatCurrency(spent)} spent`,
                      earned > 0 && `${formatCurrency(earned)} earned`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </DialogDescription>
            </DialogHeader>

            {entries.length > 0 && (
              <TransactionHistory
                transactions={entries}
                showDayHeaders={false}
                customCategories={customCategories}
                {...actions}
              />
            )}

            {canAdd && (
              <DialogFooter>
                <Button size="lg" onClick={() => onAdd(shown.getDate())}>
                  <Plus />
                  Add an entry on{" "}
                  {shown.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </Button>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
