"use client";

import * as React from "react";

import { useCategories } from "@/components/categories/categories-provider";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { useRecurring } from "@/components/recurring/recurring-provider";
import { useTargets } from "@/components/targets/targets-provider";
import { retiredCategoriesInUse } from "@/lib/categories";

/** Set once this device has run the migration, so it never runs twice here. */
const MIGRATED_STORAGE_KEY = "expense-tracker:retired-categories-migrated";

/**
 * Brings back retired built-in categories (see RETIRED_CATEGORIES) that this
 * person still uses, as custom categories with the same key, label and icon.
 * Their entries and recurring rules match by label, and budgets and hidden
 * flags by key, so everything keeps pointing at the same category.
 *
 * It waits until categories, entries, recurring rules and budgets have all
 * loaded, runs once, and renders nothing. A category that's already back
 * (from another device, or an earlier run) is skipped by key or label.
 */
export function RetiredCategoryMigration() {
  const { categories, addCategory, isLoaded: categoriesLoaded } = useCategories();
  const { transactions, isLoaded: transactionsLoaded } = useTransactions();
  const { rules, isLoaded: rulesLoaded } = useRecurring();
  const { targets, isLoaded: targetsLoaded } = useTargets();
  const ranRef = React.useRef(false);

  React.useEffect(() => {
    if (ranRef.current) return;
    if (!categoriesLoaded || !transactionsLoaded || !rulesLoaded || !targetsLoaded) return;
    ranRef.current = true;

    try {
      if (window.localStorage.getItem(MIGRATED_STORAGE_KEY) === "1") return;
    } catch {
      // Storage blocked: the key/label check below still prevents duplicates.
    }

    const missing = retiredCategoriesInUse({
      transactions,
      rules,
      targetKeys: targets.map((target) => target.categoryKey),
      customCategories: categories,
    });
    for (const retired of missing) {
      addCategory({
        type: retired.type,
        label: retired.label,
        iconKey: retired.iconKey,
        key: retired.key,
      });
    }

    try {
      window.localStorage.setItem(MIGRATED_STORAGE_KEY, "1");
    } catch {
      // Ignore: see above.
    }
  }, [
    categories,
    addCategory,
    categoriesLoaded,
    transactions,
    transactionsLoaded,
    rules,
    rulesLoaded,
    targets,
    targetsLoaded,
  ]);

  return null;
}
