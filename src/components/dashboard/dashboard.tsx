"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { useCategories } from "@/components/categories/categories-provider";
import { useTargets } from "@/components/targets/targets-provider";
import {
  computeTotals,
  formatCurrency,
  isWithinDateRange,
  type DateRangeFilter,
  type Transaction,
} from "@/lib/transactions";
import { SheetLink, SheetSection } from "@/components/layout/app-shell";
import { buildMonthPlan } from "@/lib/month-plan";
import { monthKey } from "@/lib/targets";

import { usePublishBalance } from "./balance-summary-store";
import { AccountBalances } from "./account-balances";
import { useTransactionActions } from "./use-transaction-actions";
import { DashboardHero } from "./dashboard-hero";
import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import { MonthlyRecap } from "./monthly-recap";
import { RecurringDueCard } from "@/components/recurring/recurring-due-card";
import { useRecurring } from "@/components/recurring/recurring-provider";
import { DaysLeftCard } from "./days-left-card";
import { useMonthNav } from "./navbar";
import { SpendingCalendar } from "./spending-calendar";
import { StreakCelebration } from "./streak-celebration";
import { TargetsList } from "./targets-list";
import { TransactionHistory } from "./transaction-history";
import { useTransactions } from "./transactions-provider";


function startOfMonth(monthOffset: number) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
}

export function Dashboard() {
  const { transactions } = useTransactions();
  const { monthAnchor } = useMonthNav();
  const [filter, setFilter] = React.useState<DateRangeFilter>("month");

  const monthOffset = React.useMemo(() => {
    const now = new Date();
    return (
      (monthAnchor.getFullYear() - now.getFullYear()) * 12 +
      (monthAnchor.getMonth() - now.getMonth())
    );
  }, [monthAnchor]);

  // Picking a month in the navbar always scopes the dashboard to that month.
  const isFirstMonthRender = React.useRef(true);
  React.useEffect(() => {
    if (isFirstMonthRender.current) {
      isFirstMonthRender.current = false;
      return;
    }
    setFilter("month");
  }, [monthAnchor]);

  const filteredTransactions = React.useMemo(
    () =>
      transactions.filter((t) =>
        isWithinDateRange(t.createdAt, filter, monthAnchor),
      ),
    [transactions, filter, monthAnchor],
  );

  const totals = React.useMemo(
    () => computeTotals(filteredTransactions),
    [filteredTransactions],
  );

  // Targets are monthly caps, so they are always measured against the
  // navbar's month regardless of which date chip the user picked.
  const monthTransactions = React.useMemo(
    () =>
      transactions.filter((t) =>
        isWithinDateRange(t.createdAt, "month", monthAnchor),
      ),
    [transactions, monthAnchor],
  );

  const spentByCategoryLabel = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const transaction of monthTransactions) {
      if (transaction.type !== "expense") continue;
      map[transaction.category] =
        (map[transaction.category] ?? 0) + transaction.amount;
    }
    return map;
  }, [monthTransactions]);

  const previousMonthAnchor = React.useMemo(
    () => startOfMonth(monthOffset - 1),
    [monthOffset],
  );

  const previousTransactions = React.useMemo(() => {
    if (filter === "all") return [];

    if (filter === "month") {
      return transactions.filter((t) =>
        isWithinDateRange(t.createdAt, "month", previousMonthAnchor),
      );
    }

    const now = new Date();

    if (filter === "today") {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      return transactions.filter(
        (t) =>
          new Date(t.createdAt).toDateString() === yesterday.toDateString(),
      );
    }

    const currentWeekStart = new Date(now);
    currentWeekStart.setHours(0, 0, 0, 0);
    currentWeekStart.setDate(currentWeekStart.getDate() - 6);
    const previousWeekEnd = new Date(currentWeekStart.getTime() - 1);
    const previousWeekStart = new Date(previousWeekEnd);
    previousWeekStart.setHours(0, 0, 0, 0);
    previousWeekStart.setDate(previousWeekStart.getDate() - 6);
    return transactions.filter(
      (t) =>
        t.createdAt >= previousWeekStart.getTime() &&
        t.createdAt <= previousWeekEnd.getTime(),
    );
  }, [transactions, filter, previousMonthAnchor]);

  const previousTotals = React.useMemo(
    () => computeTotals(previousTransactions),
    [previousTransactions],
  );

  // The verdict compares this month with the one before it, when there is
  // anything logged for that month.
  const previousMonthSavings = React.useMemo(() => {
    const previous = transactions.filter((t) =>
      isWithinDateRange(t.createdAt, "month", previousMonthAnchor),
    );
    return previous.length > 0 ? computeTotals(previous).balance : null;
  }, [transactions, previousMonthAnchor]);

  const previousMonthExpense = React.useMemo(() => {
    const previous = transactions.filter((t) =>
      isWithinDateRange(t.createdAt, "month", previousMonthAnchor),
    );
    return previous.length > 0 ? computeTotals(previous).expense : null;
  }, [transactions, previousMonthAnchor]);

  // Savings is a monthly figure, so it is always measured against the
  // navbar's month rather than the date chip.
  const monthTotals = React.useMemo(
    () => computeTotals(monthTransactions),
    [monthTransactions],
  );

  const balanceChangePercent = React.useMemo(() => {
    if (filter === "all") return null;
    const diff = totals.balance - previousTotals.balance;
    if (previousTotals.balance !== 0)
      return (diff / Math.abs(previousTotals.balance)) * 100;
    return totals.balance === 0 ? 0 : 100;
  }, [filter, totals.balance, previousTotals.balance]);

  const balanceSummary = React.useMemo(
    () => ({
      balance: totals.balance,
      changePercent: balanceChangePercent,
    }),
    [totals.balance, balanceChangePercent],
  );

  usePublishBalance(balanceSummary);

  return (
    <DashboardContent
      allTransactions={transactions}
      monthTotals={monthTotals}
      monthTransactions={monthTransactions}
      previousMonthSavings={previousMonthSavings}
      previousMonthExpense={previousMonthExpense}
      spentByCategoryLabel={spentByCategoryLabel}
      monthAnchor={monthAnchor}
      monthKey={monthKey(monthAnchor)}
    />
  );
}

function DashboardContent({
  allTransactions,
  monthTransactions,
  previousMonthSavings,
  previousMonthExpense,
  spentByCategoryLabel,
  monthAnchor,
  monthKey: currentMonthKey,
}: {
  allTransactions: Transaction[];
  monthTotals: { income: number; expense: number; balance: number };
  monthTransactions: Transaction[];
  previousMonthSavings: number | null;
  previousMonthExpense: number | null;
  spentByCategoryLabel: Record<string, number>;
  monthAnchor: Date;
  monthKey: string;
}) {
  const router = useRouter();
  const { categories } = useCategories();
  const { targets } = useTargets();
  const { rules, now } = useRecurring();
  const transactionActions = useTransactionActions();

  const allCustomCategories = React.useMemo(
    () => [...categories.income, ...categories.expense],
    [categories.income, categories.expense],
  );

  // Day by day: the month card in the hero and the days-left card share it.
  const plan = React.useMemo(
    () => buildMonthPlan({ monthAnchor, transactions: monthTransactions, rules, now }),
    [monthAnchor, monthTransactions, rules, now],
  );

  // Home lists only today's entries, newest first; History has the rest.
  const todayTransactions = React.useMemo(
    () =>
      allTransactions
        .filter((t) => isWithinDateRange(t.createdAt, "today", monthAnchor))
        .sort((a, b) => b.createdAt - a.createdAt),
    [allTransactions, monthAnchor],
  );
  const todaySpent = todayTransactions.reduce(
    (sum, t) => (t.type === "expense" ? sum + t.amount : sum),
    0,
  );

  return (
    <>
    <StreakCelebration />
    <ExpandableSheet
      hero={
        <DashboardHero
          plan={plan}
          monthAnchor={monthAnchor}
          previousMonthSavings={previousMonthSavings}
          previousMonthExpense={previousMonthExpense}
        />
      }
      peek={() => <DaysLeftCard plan={plan} monthAnchor={monthAnchor} />}
      details={
        <>
          {/* Time-sensitive first: recurring entries waiting to be
              confirmed, then last month's recap. Each renders nothing when
              it has nothing to say. Budget warnings live in the Budgets
              card itself (ember bars, "over" / "left" lines). */}
          <RecurringDueCard compact />

          <MonthlyRecap transactions={allTransactions} />

          <TargetsList
            monthKey={currentMonthKey}
            spentByCategoryLabel={spentByCategoryLabel}
            targets={targets}
            customCategories={allCustomCategories}
          />

          {/* Balance per account; hidden while Cash is the only one. */}
          <AccountBalances />

          <SpendingCalendar transactions={monthTransactions} monthAnchor={monthAnchor} />

          <SheetSection
            title="Today"
            subtitle={
              todayTransactions.length > 0
                ? `${todayTransactions.length} ${todayTransactions.length === 1 ? "entry" : "entries"}${todaySpent > 0 ? ` · ${formatCurrency(todaySpent)} spent` : ""}`
                : "What you’ve added today"
            }
            action={
              <SheetLink onClick={() => router.push("/history")}>View all</SheetLink>
            }
          >
            <TransactionHistory
              transactions={todayTransactions}
              showDayHeaders={false}
              customCategories={allCustomCategories}
              {...transactionActions}
              emptyMessage="Nothing added today yet."
            />
          </SheetSection>
        </>
      }
    />
    </>
  );
}
