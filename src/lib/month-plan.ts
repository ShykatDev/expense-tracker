import { daysInMonth, nextOccurrence, type RecurringRule } from "@/lib/recurring";
import type { Transaction } from "@/lib/transactions";

/** A stretch of consecutive heavy-spending days, 1-based and inclusive. */
export interface HeavyRun {
  start: number;
  end: number;
}

export interface UpcomingBill {
  day: number;
  category: string;
  amount: number;
}

/**
 * Where a month stands, day by day: what Home's month card and days-left
 * card draw from.
 */
export interface MonthPlan {
  /** Days in the month. */
  days: number;
  /** Today's day of the month when viewing the current month, else null. */
  today: number | null;
  /** Days after today still to come (0 for a past month). */
  daysLeft: number;
  /** Days already behind (today counts once it's over; a past month = all). */
  daysGone: number;
  /** Expense total per day, index 0 = the 1st. */
  daily: number[];
  /** The longest run of heavy days so far, if any. */
  heavyRun: HeavyRun | null;
  /** Days flagged heavy (1-based). */
  heavyDays: Set<number>;
  /** Recurring expenses still to pay this month, soonest first. */
  bills: UpcomingBill[];
  income: number;
  expense: number;
  /** Income − expense − bills still due this month. */
  left: number;
  /** `left` spread over the days left (today included). */
  perDay: number;
}

/** A day counts as heavy at 1.6× the month's average spend per day so far. */
const HEAVY_FACTOR = 1.6;

export function buildMonthPlan({
  monthAnchor,
  transactions,
  rules,
  now,
}: {
  /** Any moment in the month (the dashboard's month anchor). */
  monthAnchor: Date;
  /** This month's transactions. */
  transactions: Transaction[];
  rules: RecurringRule[];
  now: number;
}): MonthPlan {
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const days = daysInMonth(year, month);
  const monthStart = new Date(year, month, 1).getTime();
  const monthEnd = new Date(year, month + 1, 1).getTime();
  const isCurrent = now >= monthStart && now < monthEnd;
  const isPast = now >= monthEnd;
  const today = isCurrent ? new Date(now).getDate() : null;

  const daily = new Array<number>(days).fill(0);
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === "income") {
      income += t.amount;
      continue;
    }
    expense += t.amount;
    const day = new Date(t.createdAt).getDate();
    if (day >= 1 && day <= days) daily[day - 1] += t.amount;
  }

  // Heavy days: only among days already lived, against their average.
  const lived = today ?? (isPast ? days : 0);
  const livedSpend = daily.slice(0, lived).reduce((sum, v) => sum + v, 0);
  const average = lived > 0 ? livedSpend / lived : 0;
  const heavyDays = new Set<number>();
  for (let d = 1; d <= lived; d++) {
    if (average > 0 && daily[d - 1] >= average * HEAVY_FACTOR) heavyDays.add(d);
  }
  let heavyRun: HeavyRun | null = null;
  for (let d = 1; d <= lived; d++) {
    if (!heavyDays.has(d) || heavyDays.has(d - 1)) continue;
    let end = d;
    while (heavyDays.has(end + 1)) end++;
    if (!heavyRun || end - d > heavyRun.end - heavyRun.start) heavyRun = { start: d, end };
  }

  // Recurring expenses not yet paid that fall in this month (weekly rules
  // can land more than once). Overdue ones from earlier days still count:
  // they're money already committed.
  const bills: UpcomingBill[] = [];
  if (!isPast) {
    for (const rule of rules) {
      if (rule.type !== "expense") continue;
      const next = nextOccurrence(rule);
      if (!next) continue;
      let due = next.dueDate;
      while (due < monthEnd) {
        if (due >= monthStart) {
          bills.push({ day: new Date(due).getDate(), category: rule.category, amount: rule.amount });
        }
        if (rule.frequency !== "weekly") break;
        due += 7 * 24 * 60 * 60 * 1000;
      }
    }
    bills.sort((a, b) => a.day - b.day);
  }

  const daysLeft = isCurrent ? days - (today ?? 0) : isPast ? 0 : days;
  const daysGone = isPast ? days : isCurrent ? Math.max(0, (today ?? 1) - 1) : 0;
  const billTotal = bills.reduce((sum, b) => sum + b.amount, 0);
  const left = income - expense - billTotal;
  const spreadOver = daysLeft + (isCurrent ? 1 : 0);
  const perDay = spreadOver > 0 ? left / spreadOver : left;

  return { days, today, daysLeft, daysGone, daily, heavyRun, heavyDays, bills, income, expense, left, perDay };
}
