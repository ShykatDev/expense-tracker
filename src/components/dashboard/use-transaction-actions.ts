"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@yusufceng1z/ding-react";

import { useCategories } from "@/components/categories/categories-provider";
import { useTargets } from "@/components/targets/targets-provider";
import {
  applySavedTransaction,
  findBudgetCrossings,
  formatBudgetCrossing,
} from "@/lib/budget-alerts";
import { haptic } from "@/lib/haptics";
import { formatCurrency, type Transaction } from "@/lib/transactions";
import { undoToast } from "@/lib/undo-toast";

import { useTransactions } from "./transactions-provider";
import { useDeleteTransaction } from "./use-delete-transaction";

/**
 * Copies an entry to today (same category, amount, note and account), with
 * Undo in the toast. Handy for the coffee or bus fare that repeats daily.
 * Like a save on the entry screen, it warns when the copy pushes a category
 * past 80% / 100% of its monthly budget.
 */
export function useDuplicateTransaction() {
  const { transactions, addTransactions, removeTransaction } = useTransactions();
  const { targets } = useTargets();
  const { categories } = useCategories();

  return React.useCallback(
    (source: Transaction) => {
      const [copy] = addTransactions([
        {
          type: source.type,
          category: source.category,
          amount: source.amount,
          createdAt: Date.now(),
          note: source.note,
          accountId: source.accountId,
        },
      ]);
      if (!copy) return;
      haptic("success");
      undoToast(
        `Added ${source.category} · ${formatCurrency(source.amount)} to today`,
        () => removeTransaction(copy.id),
        { restoredTitle: "Removed" },
      );

      // `transactions` is still the list from before the copy.
      const crossings = findBudgetCrossings({
        before: transactions,
        after: applySavedTransaction(transactions, copy),
        targets,
        customCategories: [...categories.income, ...categories.expense],
      });
      if (crossings.length > 0) haptic("warning");
      for (const crossing of crossings) {
        const show = crossing.threshold === 100 ? toast.error : toast.warning;
        show(formatBudgetCrossing(crossing), { duration: 6000 });
      }
    },
    [addTransactions, removeTransaction, transactions, targets, categories],
  );
}

/** Edit, delete and duplicate, wired the same way on every list of entries. */
export function useTransactionActions() {
  const router = useRouter();
  const deleteTransaction = useDeleteTransaction();
  const onDuplicate = useDuplicateTransaction();

  const onEdit = React.useCallback(
    (transaction: Transaction) => router.push(`/transaction?edit=${transaction.id}`),
    [router],
  );
  const onDelete = React.useCallback(
    (transaction: Transaction) => {
      haptic("heavy");
      deleteTransaction(transaction);
    },
    [deleteTransaction],
  );

  return { onEdit, onDelete, onDuplicate };
}
