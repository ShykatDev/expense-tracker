import {
  Activity,
  Banknote,
  Briefcase,
  Car,
  Film,
  Flame,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type TransactionType = "income" | "expense";

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  amount: number;
  createdAt: number;
  /** Optional short free-text note, e.g. "lunch with Rafi". */
  note?: string;
  /**
   * The account the money moved through. Missing means the default Cash
   * account (see lib/accounts), which keeps pre-accounts data valid.
   */
  accountId?: string;
}

/** What a caller supplies to create an entry; everything past amount is optional. */
export interface NewTransaction {
  type: TransactionType;
  category: string;
  amount: number;
  /** Backdate the entry. Defaults to now. */
  createdAt?: number;
  note?: string;
  accountId?: string;
}

/** The fields of an existing entry that can be edited. */
export type TransactionPatch = Partial<
  Pick<Transaction, "category" | "amount" | "type" | "createdAt" | "note" | "accountId">
>;

export interface CategoryOption {
  key: string;
  label: string;
  icon: LucideIcon;
}

/**
 * A user-defined category. Persisted to localStorage, so the icon is stored
 * as a string key into CATEGORY_ICONS (icon components are not JSON
 * serializable).
 */
export interface CustomCategory {
  /** Stable uuid. Never changes, even when the label is renamed. */
  id: string;
  /**
   * Immutable key used by the category visibility system, which stores hidden
   * categories by key. Deriving it from the id keeps the hidden flag working
   * across renames.
   */
  key: string;
  type: TransactionType;
  label: string;
  iconKey: string;
  createdAt: number;
}

/** A built-in or custom category normalized into a single renderable shape. */
export interface ResolvedCategory {
  key: string;
  label: string;
  icon: LucideIcon;
  iconKey: string;
  source: "builtin" | "custom";
  /** Present only for custom categories. */
  id?: string;
}

/**
 * The built-in categories everyone starts with. Keep each key and label
 * stable once shipped: transactions and recurring rules store the label,
 * targets and the hidden list store the key. To drop one, move it to
 * RETIRED_CATEGORIES instead of deleting it, so people who used it keep it.
 */
export const EXPENSE_CATEGORIES: CategoryOption[] = [
  { key: "food", label: "Food & Dining", icon: Utensils },
  { key: "groceries", label: "Groceries", icon: ShoppingCart },
  { key: "transport", label: "Transport", icon: Car },
  { key: "house-rent", label: "House Rent", icon: Home },
  { key: "bills", label: "Bills & Utilities", icon: Receipt },
  { key: "mobile-internet", label: "Mobile & Internet", icon: Smartphone },
  { key: "shopping", label: "Shopping", icon: Shirt },
  { key: "health", label: "Health", icon: HeartPulse },
  { key: "education", label: "Education", icon: GraduationCap },
  { key: "entertainment", label: "Entertainment", icon: Film },
  { key: "travel", label: "Travel", icon: Plane },
  { key: "gifts-donations", label: "Gifts & Donations", icon: Gift },
  { key: "loan-emi", label: "Loan & EMI", icon: Landmark },
];

export const INCOME_CATEGORIES: CategoryOption[] = [
  { key: "salary", label: "Salary", icon: Banknote },
  { key: "business", label: "Business", icon: Briefcase },
  { key: "freelance", label: "Freelance", icon: Wallet },
  { key: "investment", label: "Investment", icon: TrendingUp },
  { key: "gift", label: "Gift", icon: Gift },
];

/**
 * Built-ins from before the public release. New people never see them;
 * anyone whose entries, recurring rules or budgets still use one gets it
 * back as a custom category with the same key, label and icon (see
 * RetiredCategoryMigration), so their history, budgets and hidden flags
 * keep working and they can rename or delete it like any custom category.
 */
export const RETIRED_CATEGORIES: {
  type: TransactionType;
  key: string;
  label: string;
  iconKey: string;
}[] = [
  { type: "expense", key: "emi", label: "EMI", iconKey: "landmark" },
  { type: "expense", key: "credit-card", label: "Credit Card Bill", iconKey: "credit-card" },
  { type: "expense", key: "grocery", label: "Grocery & Food", iconKey: "shopping-cart" },
  { type: "expense", key: "wifi", label: "WiFi", iconKey: "wifi" },
  { type: "expense", key: "electricity", label: "Electricity", iconKey: "zap" },
  { type: "expense", key: "bike-fuel", label: "Bike Fuel", iconKey: "fuel" },
  { type: "expense", key: "pocket-money", label: "Pocket Money", iconKey: "wallet" },
];

export const OTHER_CATEGORY_LABEL = "Other";

export const CATEGORY_VISIBILITY_STORAGE_KEY =
  "expense-tracker:hidden-categories";

export const CUSTOM_CATEGORIES_STORAGE_KEY =
  "expense-tracker:custom-categories";

export const STORAGE_KEY = "expense-tracker:transactions";

export const TARGETS_STORAGE_KEY = "expense-tracker:category-targets";

export const GOALS_STORAGE_KEY = "expense-tracker:goals";

export const GOAL_COMPLETIONS_STORAGE_KEY =
  "expense-tracker:goal-completions";

/**
 * Formats money as "৳12,345". It never shows a minus sign: a negative
 * amount is formatted by its size, and the UI marks it some other way (red
 * text and a down badge for a deficit, a red icon for an expense).
 */
export function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "BDT",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
}

export function formatCompactNumber(amount: number) {
  const abs = Math.abs(amount);
  const format = (divisor: number, suffix: string) =>
    `${Number((amount / divisor).toFixed(1))}${suffix}`;

  if (abs >= 1_000_000) return format(1_000_000, "m");
  if (abs >= 1_000) return format(1_000, "k");
  return `${amount}`;
}

export function computeTotals(transactions: Transaction[]) {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

export function computeCategoryTotals(transactions: Transaction[]) {
  const map = new Map<
    string,
    { category: string; type: TransactionType; total: number }
  >();
  for (const t of transactions) {
    const key = `${t.type}:${t.category}`;
    const existing = map.get(key);
    if (existing) existing.total += t.amount;
    else map.set(key, { category: t.category, type: t.type, total: t.amount });
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export type SpendingInsight = {
  label: string;
  icon: LucideIcon;
  tone: "positive" | "warning" | "neutral";
};

export function getSpendingInsight(
  income: number,
  expense: number,
): SpendingInsight | null {
  if (income === 0 && expense === 0) return null;

  if (expense > income) {
    return { label: "Expenses high", icon: Flame, tone: "warning" };
  }

  const ratio = income > 0 ? expense / income : 0;
  if (ratio <= 0.5) {
    return { label: "Great savings", icon: PiggyBank, tone: "positive" };
  }

  return { label: "On track", icon: Activity, tone: "neutral" };
}

export interface TransactionGroup {
  label: string;
  items: Transaction[];
}

export function groupTransactionsByDay(
  transactions: Transaction[],
): TransactionGroup[] {
  const sorted = [...transactions].sort((a, b) => b.createdAt - a.createdAt);
  const groups = new Map<string, Transaction[]>();

  for (const t of sorted) {
    const key = new Date(t.createdAt).toDateString();
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }

  const todayKey = new Date().toDateString();
  const yesterdayKey = new Date(Date.now() - 86_400_000).toDateString();

  return Array.from(groups.entries()).map(([key, items]) => {
    if (key === todayKey) return { label: "Today", items };
    if (key === yesterdayKey) return { label: "Yesterday", items };
    return {
      label: new Date(items[0].createdAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      items,
    };
  });
}

export type DateRangeFilter = "today" | "week" | "month" | "all";

export function isWithinDateRange(
  createdAt: number,
  filter: DateRangeFilter,
  monthAnchor: Date,
) {
  if (filter === "all") return true;

  const date = new Date(createdAt);
  const now = new Date();

  if (filter === "today") {
    return date.toDateString() === now.toDateString();
  }

  if (filter === "week") {
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - 6);
    return date >= weekStart && date <= now;
  }

  return (
    date.getFullYear() === monthAnchor.getFullYear() &&
    date.getMonth() === monthAnchor.getMonth()
  );
}
