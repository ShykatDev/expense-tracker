import type { Transaction } from "@/lib/transactions";

/**
 * The daily logging streak: how many days in a row the user has added at
 * least one entry (income or expense, on the day it is dated).
 *
 * Today only counts once something is logged. Until then a streak that ran
 * through yesterday is still alive, just "at risk": logging anything today
 * extends it, letting the day pass breaks it.
 *
 * Pure computation only; the celebration lives in components/dashboard.
 */

/** Holds the "YYYY-MM-DD" of the last day the streak celebration played. */
export const STREAK_SHOWN_STORAGE_KEY = "expense-tracker:streak-shown";

/** A local-calendar day key, "YYYY-MM-DD". */
export function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export interface StreakDay {
  key: string;
  /** Single-letter weekday, e.g. "M". */
  label: string;
  logged: boolean;
  isToday: boolean;
}

export interface Streak {
  /** Consecutive days logged, ending today (if logged) or yesterday. */
  current: number;
  loggedToday: boolean;
  /** The longest run ever, including the current one. */
  best: number;
  /** The last seven days, oldest first, ending today. */
  week: StreakDay[];
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

export function computeStreak(transactions: Transaction[], now = new Date()): Streak {
  const days = new Set<string>();
  for (const t of transactions) days.add(dayKey(new Date(t.createdAt)));

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const loggedToday = days.has(dayKey(today));

  let current = 0;
  let cursor = loggedToday ? today : addDays(today, -1);
  while (days.has(dayKey(cursor))) {
    current++;
    cursor = addDays(cursor, -1);
  }

  // Longest run: walk the sorted days once, counting consecutive neighbours.
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of [...days].sort()) {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    run = previous && dayKey(addDays(previous, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const key = dayKey(date);
    return {
      key,
      label: WEEKDAY[date.getDay()],
      logged: days.has(key),
      isToday: i === 6,
    };
  });

  return { current, loggedToday, best: Math.max(best, current), week };
}
