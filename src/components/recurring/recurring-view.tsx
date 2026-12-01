"use client";

import { Check, ChevronDown, MoreHorizontal, Pause, Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import {
  AppHero,
  HeroAmount,
  HeroCard,
  HeroFigure,
  SheetLink,
  SheetSection,
} from "@/components/layout/app-shell";
import { RecurringDueCard } from "@/components/recurring/recurring-due-card";
import { useRecurring } from "@/components/recurring/recurring-provider";
import { RecurringRuleDialog } from "@/components/recurring/recurring-rule-dialog";
import { RecurringCategoryIcon } from "@/components/recurring/recurring-shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RecurringRuleInput } from "@/hooks/use-recurring";
import {
  clampDayOfMonth,
  daysFromToday,
  daysInMonth,
  nextOccurrence,
  occurrencesBetween,
  ordinal,
  pendingOccurrences,
  type RecurringOccurrence,
  type RecurringRule,
} from "@/lib/recurring";
import { formatCompactNumber, formatCurrency } from "@/lib/transactions";
import { undoToast } from "@/lib/undo-toast";
import { cn } from "@/lib/utils";

/** Roughly what a rule costs (or brings in) per month, for the group totals. */
function monthlyEquivalent(rule: RecurringRule) {
  if (rule.frequency === "weekly") return (rule.amount * 52) / 12;
  if (rule.frequency === "yearly") return rule.amount / 12;
  return rule.amount;
}

/** "Every 1st", "Every Mon", "Yearly · Nov 5": the schedule in a few words. */
function shortSchedule(rule: RecurringRule) {
  const start = new Date(rule.startDate);
  if (rule.frequency === "weekly") {
    return `Every ${start.toLocaleDateString("en-US", { weekday: "short" })}`;
  }
  if (rule.frequency === "yearly") {
    return `Yearly · ${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  }
  return `Every ${ordinal(clampDayOfMonth(rule.dayOfMonth))}`;
}

/** First and last moment of the month containing `now`. */
function monthBounds(now: number) {
  const date = new Date(now);
  return {
    start: new Date(date.getFullYear(), date.getMonth(), 1).getTime(),
    end: new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime() - 1,
    days: daysInMonth(date.getFullYear(), date.getMonth()),
  };
}

/** "Today", "3 days", "Overdue" — the short status chip for a row. */
function statusChip(rule: RecurringRule, next: RecurringOccurrence | null, now: number) {
  if (rule.paused) return { text: "Paused", tone: "muted" as const };
  if (!next) return { text: "No date", tone: "muted" as const };
  const days = daysFromToday(next.dueDate, now);
  if (days < 0) return { text: "Overdue", tone: "late" as const };
  if (days === 0) return { text: "Today", tone: "soon" as const };
  if (days === 1) return { text: "Tomorrow", tone: "soon" as const };
  return { text: `${days} days`, tone: days <= 3 ? ("soon" as const) : ("muted" as const) };
}

type RuleRow = { rule: RecurringRule; next: RecurringOccurrence | null };

/**
 * Rules sharing a category, in list order (a group sits where its earliest
 * member would). Categories with one rule come back as groups of one.
 */
function groupByCategory(rows: RuleRow[]) {
  const groups = new Map<string, RuleRow[]>();
  for (const row of rows) {
    groups.set(row.rule.category, [...(groups.get(row.rule.category) ?? []), row]);
  }
  return [...groups.entries()].map(([category, members]) => ({ category, rows: members }));
}

/**
 * The recurring page: what's due this month in the hero with the month's
 * schedule on a line, what needs you next when collapsed, and every rule
 * grouped as bills or income. Reads from `RecurringProvider`.
 */
export function RecurringView() {
  const { rules, due, now, addRule, updateRule, removeRule, restoreRule, setPaused, isLoaded } =
    useRecurring();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  /** Bumped every time the form opens, so it remounts empty. */
  const [formKey, setFormKey] = React.useState(0);
  const [editing, setEditing] = React.useState<RecurringRule | null>(null);

  const bounds = React.useMemo(() => monthBounds(now), [now]);

  // Unconfirmed occurrences through the end of this month, overdue included.
  const month = React.useMemo(() => {
    let expense = 0;
    let income = 0;
    let bills = 0;
    for (const rule of rules) {
      for (const occurrence of pendingOccurrences(rule, bounds.end)) {
        if (occurrence.type === "income") {
          income += occurrence.amount;
        } else {
          expense += occurrence.amount;
          bills += 1;
        }
      }
    }
    return { expense, income, bills };
  }, [rules, bounds.end]);

  // Everything scheduled this month, handled or not, for the hero's line.
  const schedule = React.useMemo(
    () =>
      rules
        .flatMap((rule) => occurrencesBetween(rule, bounds.start, bounds.end))
        .sort((a, b) => a.dueDate - b.dueDate),
    [rules, bounds.start, bounds.end],
  );

  const rows = React.useMemo<RuleRow[]>(
    () =>
      rules
        .map((rule) => ({ rule, next: nextOccurrence(rule) }))
        .sort((a, b) => {
          if (a.rule.paused !== b.rule.paused) return a.rule.paused ? 1 : -1;
          return (a.next?.dueDate ?? Infinity) - (b.next?.dueDate ?? Infinity);
        }),
    [rules],
  );
  const activeCount = rules.filter((rule) => !rule.paused).length;

  const groups = React.useMemo(
    () =>
      (["expense", "income"] as const).map((type) => {
        const typed = rows.filter((row) => row.rule.type === type);
        return {
          type,
          title: type === "expense" ? "Bills & payments" : "Income",
          rows: typed,
          perMonth: typed
            .filter((row) => !row.rule.paused)
            .reduce((sum, row) => sum + monthlyEquivalent(row.rule), 0),
        };
      }),
    [rows],
  );

  // What's coming next that isn't already waiting (due or overdue).
  const upcoming = React.useMemo(
    () =>
      rows
        .filter((row) => !row.rule.paused && row.next && daysFromToday(row.next.dueDate, now) > 0)
        .slice(0, 2),
    [rows, now],
  );

  function openEdit(rule: RecurringRule) {
    setEditing(rule);
    setDialogOpen(true);
    setFormKey((key) => key + 1);
  }

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
    setFormKey((key) => key + 1);
  }

  function togglePause(rule: RecurringRule) {
    setPaused(rule.id, !rule.paused);
    toast.success(rule.paused ? `Resumed ${rule.category}` : `Paused ${rule.category}`);
  }

  function handleSubmit(input: RecurringRuleInput) {
    if (editing) {
      updateRule(editing.id, input);
      toast.success(`Updated ${input.category}`);
      return;
    }
    addRule(input);
    toast.success(`Added ${input.category}`);
  }

  /** Deletes at once, with Undo in the toast instead of a confirm dialog. */
  function handleDelete(rule: RecurringRule) {
    removeRule(rule.id);
    undoToast(`Deleted ${rule.category}`, () => restoreRule(rule));
  }

  const summary =
    month.bills === 0 && month.income === 0
      ? rules.length === 0
        ? "Set up rent, salary and bills once"
        : "All caught up this month"
      : [
          month.bills > 0 && `${month.bills} ${month.bills === 1 ? "bill" : "bills"} left`,
          month.income > 0 && `${formatCurrency(month.income)} income expected`,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <>
      <ExpandableSheet
        hint="Swipe up for all recurring"
        hero={
          <AppHero
            eyebrow="Recurring"
            title={rules.length === 0 ? "Nothing set up" : `${activeCount} active`}
            action={{ label: "Add recurring", onClick: openCreate }}
            body={
              <div className="flex flex-col items-center">
                <p className="text-[13px] text-white/70">Still due this month</p>
                <HeroFigure className="mt-0.5">
                  <HeroAmount value={month.expense} />
                </HeroFigure>
                <p className="mt-1 text-[13px] text-white/60">{summary}</p>
              </div>
            }
          >
            {/* Shown whenever something is active, even if nothing falls in
                this month yet (a rule added after its day starts next month). */}
            {activeCount > 0 && (
              <ScheduleCard
                schedule={schedule}
                bounds={bounds}
                now={now}
                bills={groups[0].perMonth}
                income={groups[1].perMonth}
                nextUp={rows.find((row) => !row.rule.paused && row.next)?.next ?? null}
              />
            )}
          </AppHero>
        }
        peek={() =>
          !isLoaded ? (
            <div className="glass-card h-32 animate-pulse" />
          ) : rules.length === 0 ? (
            <EmptyRecurring onAdd={openCreate} />
          ) : (
            <div className="flex flex-col gap-2">
              <RecurringDueCard compact />
              {upcoming.length > 0 ? (
                <section aria-label="Coming up" className="glass-card flex flex-col py-1">
                  <p className="px-3.5 pt-2.5 pb-1 text-[11px] text-white/50">Coming up</p>
                  {upcoming.map((row) => (
                    <RuleRowItem key={row.rule.id} row={row} now={now} onEdit={() => openEdit(row.rule)} showDate />
                  ))}
                </section>
              ) : (
                due.length === 0 && (
                  <p className="glass-card flex items-center justify-center gap-2 px-5 py-4 text-xs text-white/55">
                    <Check className="size-3.5 text-[#f9b48c]" />
                    All caught up for now
                  </p>
                )
              )}
            </div>
          )
        }
        details={
          <SheetSection
            title="Your recurring"
            subtitle="Tap one to edit · nothing is added until you confirm"
            action={<SheetLink onClick={openCreate}>Add</SheetLink>}
          >
            {rows.length === 0 ? (
              <EmptyRecurring onAdd={openCreate} />
            ) : (
              <div className="flex flex-col gap-5">
                {groups.map((group) =>
                  group.rows.length === 0 ? null : (
                    <div key={group.type} className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between px-1 text-[11px]">
                        <h3 className="text-white/65">{group.title}</h3>
                        <span className="tabular-nums text-white/40">
                          ≈ {formatCurrency(group.perMonth)} a month
                        </span>
                      </div>
                      <div className="glass-card flex flex-col py-1">
                        {groupByCategory(group.rows).map((entry) =>
                          entry.rows.length === 1 ? (
                            <RuleRowItem
                              key={entry.rows[0].rule.id}
                              row={entry.rows[0]}
                              now={now}
                              onEdit={() => openEdit(entry.rows[0].rule)}
                              onTogglePause={() => togglePause(entry.rows[0].rule)}
                              onDelete={() => handleDelete(entry.rows[0].rule)}
                            />
                          ) : (
                            <CategoryGroup
                              key={entry.category}
                              category={entry.category}
                              rows={entry.rows}
                              now={now}
                              onEdit={openEdit}
                              onTogglePause={togglePause}
                              onDelete={handleDelete}
                            />
                          ),
                        )}
                      </div>
                    </div>
                  ),
                )}
                <button
                  type="button"
                  onClick={openCreate}
                  className="press [--press-to:0.98] flex h-12 items-center justify-center gap-1.5 rounded-[1.15rem] text-[13px] text-[#f9b48c] ring-1 ring-[#f0956a]/30 ring-inset [background-image:repeating-linear-gradient(135deg,rgba(240,149,106,0.05)_0_6px,transparent_6px_12px)]"
                >
                  <Plus className="size-4" />
                  Add recurring
                </button>
              </div>
            )}
          </SheetSection>
        }
      />

      <RecurringRuleDialog
        key={`${editing?.id ?? "create"}-${formKey}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing ?? undefined}
        onSubmit={handleSubmit}
      />
    </>
  );
}

/**
 * One rule as a glass row: category tile, name with its schedule (or next
 * date), the amount and a status chip. Tapping opens the editor; the "⋯"
 * menu pauses, resumes or deletes. Paused rules are dimmed.
 */
function RuleRowItem({
  row,
  now,
  onEdit,
  onTogglePause,
  onDelete,
  showDate = false,
  nested = false,
}: {
  row: RuleRow;
  now: number;
  onEdit: () => void;
  onTogglePause?: () => void;
  onDelete?: () => void;
  /** Show the next date instead of the schedule (the "Coming up" card). */
  showDate?: boolean;
  /** Inside a category group: no icon, and the note leads instead of the category. */
  nested?: boolean;
}) {
  const { rule, next } = row;
  const income = rule.type === "income";
  const chip = statusChip(rule, next, now);
  const per = rule.frequency === "weekly" ? "/wk" : rule.frequency === "yearly" ? "/yr" : "";

  return (
    <div className={cn("flex items-center gap-2 px-3.5 py-2", nested && "py-1.5 pl-[4.1rem]", rule.paused && "opacity-50")}>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${rule.category}`}
        className="press [--press-to:0.98] flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left"
      >
        {!nested && <RecurringCategoryIcon type={rule.type} category={rule.category} className="rounded-xl" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] text-white">
            {nested ? rule.note || rule.category : rule.category}
            {!nested && rule.note && <span className="text-white/45"> · {rule.note}</span>}
          </span>
          <span className="block truncate text-xs text-white/45">
            {showDate && next
              ? new Date(next.dueDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
              : rule.paused
                ? "Paused"
                : shortSchedule(rule)}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={cn("block text-[13px] font-medium tabular-nums", income ? "text-emerald-300" : "text-white")}>
            {income && "+"}
            {formatCurrency(rule.amount)}
            <span className="text-[11px] font-normal text-white/40">{per}</span>
          </span>
          <span
            className={cn(
              "mt-0.5 inline-block rounded-full px-2 py-px text-[10.5px] whitespace-nowrap",
              chip.tone === "late"
                ? "bg-[#f58cb4]/12 text-[#f58cb4]"
                : chip.tone === "soon"
                  ? "bg-[#d9531a]/14 text-[#f9b48c]"
                  : "bg-white/7 text-white/55",
            )}
          >
            {chip.text}
          </span>
        </span>
      </button>
      {onTogglePause && onDelete && (
        <RuleMenu label={rule.category} paused={rule.paused} onEdit={onEdit} onTogglePause={onTogglePause} onDelete={onDelete} />
      )}
    </div>
  );
}

/**
 * Several rules in one category, folded into a single row: the category,
 * how many and what they are, the monthly total and the soonest chip. Tap
 * to open it; each rule then gets its own row to edit, pause or delete.
 */
function CategoryGroup({
  category,
  rows,
  now,
  onEdit,
  onTogglePause,
  onDelete,
}: {
  category: string;
  rows: RuleRow[];
  now: number;
  onEdit: (rule: RecurringRule) => void;
  onTogglePause: (rule: RecurringRule) => void;
  onDelete: (rule: RecurringRule) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const type = rows[0].rule.type;
  const income = type === "income";
  const active = rows.filter((row) => !row.rule.paused);
  const total = active.reduce((sum, row) => sum + monthlyEquivalent(row.rule), 0);
  const mixed = active.some((row) => row.rule.frequency !== "monthly");
  // Rows are already sorted soonest first, paused last.
  const chip = statusChip(rows[0].rule, rows[0].next, now);
  const names = rows.map((row) => row.rule.note || shortSchedule(row.rule)).join(", ");

  return (
    <div className={cn("flex flex-col", active.length === 0 && "opacity-50")}>
      <div className="flex items-center gap-2 px-3.5 py-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={`${category}, ${rows.length} recurring`}
          className="press [--press-to:0.98] flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left"
        >
          <span className="relative shrink-0">
            <RecurringCategoryIcon type={type} category={category} className="rounded-xl" />
            <span className="absolute -right-1 -bottom-1 flex size-[1.1rem] items-center justify-center rounded-full bg-[#2a120a] text-[9.5px] font-medium tabular-nums text-[#f9b48c] ring-1 ring-[#f0956a]/40">
              {rows.length}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] text-white">{category}</span>
            <span className="block truncate text-xs text-white/45">{names}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className={cn("block text-[13px] font-medium tabular-nums", income ? "text-emerald-300" : "text-white")}>
              {income && "+"}
              {formatCurrency(Math.round(total))}
              {mixed && <span className="text-[11px] font-normal text-white/40">/mo</span>}
            </span>
            <span
              className={cn(
                "mt-0.5 inline-block rounded-full px-2 py-px text-[10.5px] whitespace-nowrap",
                chip.tone === "late"
                  ? "bg-[#f58cb4]/12 text-[#f58cb4]"
                  : chip.tone === "soon"
                    ? "bg-[#d9531a]/14 text-[#f9b48c]"
                    : "bg-white/7 text-white/55",
              )}
            >
              {chip.text}
            </span>
          </span>
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center text-white/45">
            <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} />
          </span>
        </button>
      </div>
      {open && (
        <div className="relative pb-1 before:absolute before:top-0 before:bottom-3 before:left-[2.6rem] before:w-px before:bg-white/10">
          {rows.map((row) => (
            <RuleRowItem
              key={row.rule.id}
              row={row}
              now={now}
              nested
              onEdit={() => onEdit(row.rule)}
              onTogglePause={() => onTogglePause(row.rule)}
              onDelete={() => onDelete(row.rule)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RuleMenu({
  label,
  paused,
  onEdit,
  onTogglePause,
  onDelete,
}: {
  label: string;
  paused: boolean;
  onEdit: () => void;
  onTogglePause: () => void;
  onDelete: () => void;
}) {
  const item = "gap-2.5 rounded-xl px-3 py-2.5 text-[13px] text-white/85 focus:bg-white/8 [&_svg]:size-4 [&_svg]:text-white/50";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More for ${label}`}
        className="press press-icon flex size-8 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/8 hover:text-white"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem className={item} onClick={onEdit}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onClick={onTogglePause}>
          {paused ? <Play /> : <Pause />}
          {paused ? "Resume" : "Pause"}
        </DropdownMenuItem>
        <DropdownMenuItem className={cn(item, "text-[#f58cb4] [&_svg]:text-[#f58cb4]/80")} onClick={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type ScheduleItem = RecurringOccurrence & { handled: boolean };

/** Days 1–15 and 16–end: the two halves the timeline can split into. */
const HALF = 15;
/** The shortest stretch a range is drawn over, so a lone dot isn't stretched across the card. */
const MIN_SPAN = 6;

/**
 * The hero card: this month's payments on a line. The line only runs as far
 * as it needs to: up to the last scheduled day when that's within the first
 * half of the month, otherwise split into 1–15 and 16–end with one half
 * open and the other folded to a small tab (tap it to swap). Handled bills
 * are filled ember, ones still to pay are outlined, income is neutral, a
 * day with several entries shows its count in the dot, and a white tick
 * marks today.
 */
function ScheduleCard({
  schedule,
  bounds,
  now,
  bills,
  income,
  nextUp,
}: {
  schedule: ScheduleItem[];
  bounds: { start: number; end: number; days: number };
  now: number;
  bills: number;
  income: number;
  /** The next occurrence of any active rule, for when this month is empty. */
  nextUp: RecurringOccurrence | null;
}) {
  const today = new Date(now).getDate();
  const monthShort = new Date(now).toLocaleDateString("en-US", { month: "short" });

  const byDay = React.useMemo(() => {
    const map = new Map<number, ScheduleItem[]>();
    for (const occurrence of schedule) {
      const day = new Date(occurrence.dueDate).getDate();
      map.set(day, [...(map.get(day) ?? []), occurrence]);
    }
    return map;
  }, [schedule]);

  const lastDay = Math.max(today, ...byDay.keys());
  const split = lastDay > HALF;
  const ranges: [number, number][] = split
    ? [
        [1, HALF],
        [HALF + 1, Math.min(bounds.days, Math.max(lastDay, HALF + MIN_SPAN))],
      ]
    : [[1, Math.min(bounds.days, Math.max(lastDay, MIN_SPAN))]];

  // Open the half with what's still to pay; today's half if it's all done.
  const pendingDays = [...byDay.entries()].filter(([, items]) => items.some((o) => !o.handled)).map(([d]) => d);
  const firstPending = pendingDays.filter((d) => d >= today).sort((a, b) => a - b)[0];
  const defaultHalf = (firstPending ?? today) > HALF ? 1 : 0;
  const [picked, setPicked] = React.useState<number | null>(null);
  const open = split ? (picked ?? defaultHalf) : 0;

  return (
    <HeroCard>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[10.5px] tracking-[0.04em] text-white/60 uppercase">This month</p>
        <p className="truncate text-[12.5px] text-white">
          Bills ৳{formatCompactNumber(Math.round(bills))}
          {income > 0 && ` · Income ৳${formatCompactNumber(Math.round(income))}`}
        </p>
      </div>
      {byDay.size === 0 ? (
        <p className="mt-4 mb-2 truncate text-center text-[11px] text-white/55">
          Nothing scheduled this month
          {nextUp &&
            ` · next: ${nextUp.category} on ${new Date(nextUp.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
        </p>
      ) : (
        <div className="mt-3 flex gap-2" role="list" aria-label="This month's schedule">
          {ranges.map((range, index) =>
            index === open ? (
              <TimelineRange
                key={index}
                range={range}
                byDay={byDay}
                today={today}
                monthShort={monthShort}
              />
            ) : (
              <FoldedRange
                key={index}
                range={range}
                byDay={byDay}
                today={today}
                monthShort={monthShort}
                onOpen={() => setPicked(index)}
              />
            ),
          )}
        </div>
      )}
    </HeroCard>
  );
}

/** One stretch of days, drawn full width with a label and dot per day. */
function TimelineRange({
  range: [from, to],
  byDay,
  today,
  monthShort,
}: {
  range: [number, number];
  byDay: Map<number, ScheduleItem[]>;
  today: number;
  monthShort: string;
}) {
  const position = (day: number) => 5 + ((day - from) / Math.max(1, to - from)) * 90;
  const fill = today < from ? 0 : today > to ? 100 : position(today);
  const days = [...byDay.entries()].filter(([day]) => day >= from && day <= to);

  return (
    <div className="min-w-0 flex-1">
      <div className="relative h-12">
        <span className="absolute inset-x-0 top-[2.05rem] h-0.5 rounded-full bg-white/12">
          <i
            className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-[#6e1f08] to-[#f07a3a]"
            style={{ width: `${fill}%` }}
          />
        </span>
        {today >= from && today <= to && (
          <span
            aria-hidden="true"
            className="absolute top-[1.6rem] h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-white"
            style={{ left: `${position(today)}%` }}
          />
        )}
        {days.map(([day, items]) => {
          const income = items.every((o) => o.type === "income");
          const paid = items.every((o) => o.handled);
          return (
            <span
              key={day}
              role="listitem"
              aria-label={`${day} ${monthShort}: ${items.map((o) => o.category).join(", ")}${paid ? ", done" : ""}`}
              className="absolute top-0 flex h-12 -translate-x-1/2 flex-col items-center"
              style={{ left: `${position(day)}%` }}
            >
              <span className="text-[10px] leading-none tabular-nums text-white/65">{day}</span>
              <i
                className={cn(
                  "absolute top-[2.1rem] flex -translate-y-1/2 items-center justify-center rounded-full text-[8.5px] font-medium not-italic tabular-nums shadow-[0_0_0_3px_rgba(16,6,3,0.7)]",
                  items.length > 1 ? "size-4" : "size-2.5",
                  income
                    ? paid
                      ? "bg-white/70 text-[#170905]"
                      : "bg-[#170905] text-white/80 ring-[1.5px] ring-white/70 ring-inset"
                    : paid
                      ? "bg-[#f07a3a] text-[#170905]"
                      : "bg-[#170905] text-[#f9b48c] ring-[1.5px] ring-[#f5a37a] ring-inset",
                )}
              >
                {items.length > 1 && items.length}
              </i>
            </span>
          );
        })}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-white/45" aria-hidden="true">
        <span>
          {from} {monthShort}
        </span>
        <span>
          {to} {monthShort}
        </span>
      </div>
    </div>
  );
}

/** The other half, folded to a small tab with a mini line; tap to open it. */
function FoldedRange({
  range: [from, to],
  byDay,
  today,
  monthShort,
  onOpen,
}: {
  range: [number, number];
  byDay: Map<number, ScheduleItem[]>;
  today: number;
  monthShort: string;
  onOpen: () => void;
}) {
  const position = (day: number) => 10 + ((day - from) / Math.max(1, to - from)) * 80;
  const days = [...byDay.entries()].filter(([day]) => day >= from && day <= to);
  const count = days.reduce((sum, [, items]) => sum + items.length, 0);
  const done = today > to;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Show ${from}–${to} ${monthShort}, ${count} ${count === 1 ? "entry" : "entries"}`}
      className="press [--press-to:0.96] flex w-[4.25rem] shrink-0 flex-col items-center justify-between rounded-2xl bg-white/6 px-2 py-2 ring-1 ring-white/8 ring-inset"
    >
      <span className="text-[10px] leading-none tabular-nums text-white/65">
        {from}–{to}
      </span>
      <span className="relative my-2 h-2 w-full">
        <span className={cn("absolute inset-x-0 top-1/2 h-px -translate-y-1/2", done ? "bg-[#f07a3a]/60" : "bg-white/15")} />
        {days.map(([day, items]) => (
          <i
            key={day}
            className={cn(
              "absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
              items.every((o) => o.handled)
                ? items.every((o) => o.type === "income") ? "bg-white/70" : "bg-[#f07a3a]"
                : "bg-[#170905] ring-1 ring-[#f5a37a]",
            )}
            style={{ left: `${position(day)}%` }}
          />
        ))}
      </span>
      <span className="text-[10px] leading-none text-white/45">
        {count} {count === 1 ? "item" : "items"}
      </span>
    </button>
  );
}

function EmptyRecurring({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="glass-card flex flex-col items-center gap-2 px-6 py-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-[0.85rem] bg-[#d9531a]/14 text-[#f9b48c]">
        <Repeat className="size-5" />
      </span>
      <p className="mt-1 text-[15px] text-white">No recurring entries yet</p>
      <p className="max-w-xs text-xs text-white/50">
        Add rent, salary or a subscription once, then confirm it with a tap each time it comes round.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="press mt-2 flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#170905]"
      >
        <Repeat className="size-3.5" />
        Add recurring
      </button>
    </div>
  );
}
