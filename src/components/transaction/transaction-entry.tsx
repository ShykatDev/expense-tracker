"use client";

import { Check, Plus, RotateCcw, StickyNote, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { useAccounts } from "@/components/accounts/accounts-provider";
import { useCategories } from "@/components/categories/categories-provider";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { useTargets } from "@/components/targets/targets-provider";
import { AccountSheet } from "@/components/transaction/account-sheet";
import { CategorySheet } from "@/components/transaction/category-sheet";
import { DateStrip } from "@/components/transaction/date-strip";
import { AmountInput, formatAmount, sanitizeAmount } from "@/components/ui/amount-input";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";
import {
  applySavedTransaction,
  findBudgetCrossings,
  formatBudgetCrossing,
} from "@/lib/budget-alerts";
import { AccountIcon } from "@/components/accounts/account-icon";
import { DEFAULT_ACCOUNT_ID, MAX_NOTE_LENGTH } from "@/lib/accounts";
import { resolveCategories } from "@/lib/categories";
import { getCategoryIconByKey } from "@/lib/category-icons";
import {
  formatCurrency,
  OTHER_CATEGORY_LABEL,
  type Transaction,
  type TransactionType,
} from "@/lib/transactions";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** How many "add again" chips to offer. */
const QUICK_PICK_COUNT = 4;

/** The small secondary chips under the category (account, note, quick picks). */
const SMALL_CHIP_CLASS =
  "press flex h-8 max-w-full min-w-0 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px]";

/** Shown for a custom category name that has no icon of its own. */
const FallbackIcon = getCategoryIconByKey(null);

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
];

function startOfDay(time: number) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** How far ahead a `?date=` may be; matches the date strip's two days. */
const MAX_DAYS_AHEAD = 2;

/**
 * A `?date=YYYY-MM-DD` (local) from the spending calendar, as the start of
 * that day. Null when missing, malformed, or too far in the future.
 */
function parseDateParam(value: string | null) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime()) || date.getDate() !== Number(match[3])) return null;
  const latest = startOfDay(Date.now()) + MAX_DAYS_AHEAD * 86_400_000;
  return date.getTime() > latest ? null : date.getTime();
}

/** Puts the time of day from `timeSource` onto the calendar day of `day`. */
function withTimeOf(day: number, timeSource: number) {
  return day + (timeSource - startOfDay(timeSource));
}


/**
 * The most recent distinct category + amount pairs of one type, newest first.
 * The list is kept in insertion order (new entries are prepended), so this
 * follows what was *entered* recently, not backdated dates.
 */
function getQuickPicks(transactions: Transaction[], type: TransactionType) {
  const seen = new Set<string>();
  const picks: Transaction[] = [];
  for (const t of transactions) {
    if (t.type !== type) continue;
    const key = `${t.category}\u0000${t.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push(t);
    if (picks.length === QUICK_PICK_COUNT) break;
  }
  return picks;
}

/**
 * The transaction entry screen: a white, keypad-first page.
 *
 * The amount is the focus. The category is shown as a pair of black chips
 * (icon + name) beneath it, and tapping them opens a picker sheet. Smaller
 * chips below add a note and, for people with more than one account, pick
 * the account. The tick on the keypad saves the entry and returns to the
 * dashboard.
 */
export function TransactionEntry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { categories, hidden } = useCategories();
  const { targets } = useTargets();
  const { transactions, addTransactions, updateTransaction } = useTransactions();
  const {
    accounts,
    balances,
    hasMultipleAccounts,
    getAccount,
    defaultEntryAccountId,
    setLastAccountId,
  } = useAccounts();

  const editId = searchParams.get("edit");
  const initialType: TransactionType =
    searchParams.get("type") === "income" ? "income" : "expense";

  const editing = React.useMemo(
    () => (editId ? (transactions.find((t) => t.id === editId) ?? null) : null),
    [transactions, editId],
  );

  const [type, setType] = React.useState<TransactionType>(initialType);
  // A new entry can arrive prefilled: `date` from the spending calendar,
  // `amount` and `category` from "Can I afford it?".
  const [amount, setAmount] = React.useState(() =>
    editId ? "" : sanitizeAmount(searchParams.get("amount") ?? ""),
  );
  const [categoryLabel, setCategoryLabel] = React.useState<string | null>(() =>
    editId ? null : searchParams.get("category")?.trim() || null,
  );
  const [date, setDate] = React.useState(
    () => (editId ? null : parseDateParam(searchParams.get("date"))) ?? startOfDay(Date.now()),
  );
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [noteOpen, setNoteOpen] = React.useState(false);
  /** Null until the user (or the edited entry) picks one; then the default applies. */
  const [accountChoice, setAccountChoice] = React.useState<string | null>(null);
  const [accountSheetOpen, setAccountSheetOpen] = React.useState(false);

  // Accounts load from storage after hydration, so the default is resolved
  // at render time rather than copied into state once.
  const accountId =
    accountChoice && accounts.some((a) => a.id === accountChoice)
      ? accountChoice
      : defaultEntryAccountId;
  const account = getAccount(accountId);

  // Transactions load from storage after the first render, so the edited
  // entry's values are copied in once it appears rather than at mount.
  const [loadedEditId, setLoadedEditId] = React.useState<string | null>(null);
  if (editing && loadedEditId !== editing.id) {
    setLoadedEditId(editing.id);
    setType(editing.type);
    setAmount(String(editing.amount));
    setCategoryLabel(editing.category);
    setDate(startOfDay(editing.createdAt));
    setNote(editing.note ?? "");
    setAccountChoice(editing.accountId ?? DEFAULT_ACCOUNT_ID);
  }

  // Re-adding is for new entries only; while an edit loads, show nothing.
  const quickPicks = React.useMemo(
    () => (editId ? [] : getQuickPicks(transactions, type)),
    [editId, transactions, type],
  );

  /** Fills the form from a past entry; the user still confirms with ✓. */
  function applyQuickPick(pick: Transaction) {
    setAmount(String(pick.amount));
    setCategoryLabel(pick.category);
    if (pick.accountId && accounts.some((a) => a.id === pick.accountId)) {
      setAccountChoice(pick.accountId);
    } else if (!pick.accountId) {
      setAccountChoice(DEFAULT_ACCOUNT_ID);
    }
  }

  const visibleCategories = React.useMemo(
    () =>
      resolveCategories(type, categories[type]).filter(
        (c) => !hidden[type].includes(c.key),
      ),
    [categories, hidden, type],
  );

  // The selection is stored as a label (that is what a transaction keeps), so
  // a custom name with no matching chip still gets a generic icon.
  const selectedCategory = visibleCategories.find((c) => c.label === categoryLabel);
  const CategoryIcon = selectedCategory?.icon ?? FallbackIcon;

  const numericAmount = Number(amount);
  const amountValid = amount !== "" && Number.isFinite(numericAmount) && numericAmount > 0;

  function handleTypeChange(next: TransactionType) {
    if (next === type) return;
    // Categories are type specific, so the current pick no longer applies.
    setType(next);
    setCategoryLabel(null);
  }

  function handleConfirm() {
    if (!amountValid) {
      toast.error("Enter an amount");
      return;
    }

    const category = categoryLabel ?? OTHER_CATEGORY_LABEL;

    let saved: Transaction | undefined;
    if (editing) {
      const patch = {
        type,
        category,
        amount: numericAmount,
        createdAt: withTimeOf(date, editing.createdAt),
        note,
        accountId,
      };
      updateTransaction(editing.id, patch);
      saved = { ...editing, ...patch };
      toast.success("Entry updated");
    } else {
      [saved] = addTransactions([
        {
          type,
          category,
          amount: numericAmount,
          createdAt: withTimeOf(date, Date.now()),
          note,
          accountId,
        },
      ]);
      // The next entry starts on the same account, which is usually right.
      if (hasMultipleAccounts) setLastAccountId(accountId);
      toast.success(`Added ${type === "income" ? "income" : "expense"}`);
    }

    // Warn when this save pushed a category past 80% or 100% of its
    // monthly target. `transactions` is still the list from before the save.
    if (saved) {
      const crossings = findBudgetCrossings({
        before: transactions,
        after: applySavedTransaction(transactions, saved),
        targets,
        customCategories: [...categories.income, ...categories.expense],
      });
      haptic(crossings.length > 0 ? "warning" : "success");
      for (const crossing of crossings) {
        const show = crossing.threshold === 100 ? toast.error : toast.warning;
        // Error toasts stay until dismissed by default; let this one go.
        show(formatBudgetCrossing(crossing), { duration: 6000 });
      }
    }

    router.push("/");
  }

  const keyboardInset = useKeyboardInset();

  /** Characters on screen, commas included, to shrink long amounts. */
  const amountLength = formatAmount(amount).length;
  const saveLabel = editing ? "Save changes" : type === "income" ? "Add income" : "Add expense";

  return (
    <div
      data-transaction-entry
      // Calm on purpose: no moving backdrop here, just a near-black ground
      // with one faint ember glow at the top, so the amount leads.
      className="reveal-target mx-auto flex h-full min-h-0 w-full flex-col overflow-y-auto overscroll-contain bg-[radial-gradient(120%_40%_at_50%_0%,rgba(217,83,26,0.16),transparent_70%),linear-gradient(#070505,#070505)] text-white md:max-w-[430px] md:border-x md:border-white/6"
    >
      {/* Type toggle, with a quiet way out on the left. */}
      <header className="relative flex items-center justify-center px-5 pt-[max(1.75rem,calc(env(safe-area-inset-top)+1.25rem))]">
        <button
          type="button"
          aria-label="Close"
          onClick={() => router.push("/")}
          className="press press-icon absolute left-4 flex size-10 items-center justify-center rounded-full text-white/50 hover:bg-white/8 hover:text-white"
        >
          <X className="size-5" strokeWidth={1.75} />
        </button>

        <div
          role="group"
          aria-label="Transaction type"
          className="grid w-48 grid-cols-2 rounded-full bg-white/5 p-[3px] ring-1 ring-white/10 ring-inset"
        >
          {TYPE_OPTIONS.map((option) => {
            const on = option.value === type;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                onClick={() => handleTypeChange(option.value)}
                className={cn(
                  "press h-9 rounded-full text-[13px] transition-colors duration-200",
                  on ? "toggle-on" : "text-white/60 hover:text-white",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className="px-3 pt-6">
        <DateStrip value={date} onChange={setDate} />
      </div>

      {/* Amount and category */}
      {/* Amount, category and note, one even gap apart. */}
      <section className="flex flex-col items-center gap-4 px-6 pt-10 pb-5">
        {/* Typed with the phone's own number pad. */}
        <AmountInput
          variant="ember"
          value={amount}
          onChange={setAmount}
          onSubmit={handleConfirm}
          autoFocus
          label="Amount"
          className={cn(
            "font-light tracking-[-0.035em] transition-[font-size] duration-150",
            // "/none" sets line-height 1 with the size: the big type's default
            // line height added space above and below, making gaps uneven.
            amountLength > 10
              ? "text-4xl/none"
              : amountLength > 7
                ? "text-5xl/none"
                : "text-[3.25rem]/none",
          )}
        />

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="press flex items-center gap-1.5"
          aria-label={
            categoryLabel ? `Category: ${categoryLabel}. Change` : "Choose a category"
          }
        >
          <span
            className={cn(
              "flex size-10 items-center justify-center rounded-full",
              categoryLabel
                ? "bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white shadow-[inset_0_1px_0_rgba(255,230,210,0.45)]"
                : "bg-white/6 text-white/55",
            )}
          >
            {categoryLabel ? (
              <CategoryIcon className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
          </span>
          <span
            className={cn(
              "flex h-10 max-w-60 items-center truncate rounded-full px-4 text-[15px]",
              categoryLabel
                ? "bg-[#d9531a]/14 text-[#ffe2d1] ring-1 ring-[#f0956a]/30 ring-inset"
                : "bg-white/6 text-white/55",
            )}
          >
            {categoryLabel ?? (type === "expense" ? "category" : "source")}
          </span>
        </button>

        {/* Account and note: quiet chips, so the keypad stays the focus. */}
        {noteOpen ? (
          <form
            className="flex w-full max-w-xs items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              setNoteOpen(false);
            }}
          >
            <input
              autoFocus
              value={note}
              maxLength={MAX_NOTE_LENGTH}
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => setNoteOpen(false)}
              placeholder="add a note"
              aria-label="Note"
              enterKeyHint="done"
              className="h-9 min-w-0 flex-1 rounded-full bg-white/5 px-4 text-sm text-white ring-1 ring-white/8 outline-none ring-inset placeholder:text-white/40 focus:ring-[#f0956a]/40"
            />
            <button
              type="submit"
              aria-label="Done"
              // Keep focus so the tap lands before the blur closes the field.
              onMouseDown={(event) => event.preventDefault()}
              className="press press-icon flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#170905]"
            >
              <Check className="size-4" />
            </button>
          </form>
        ) : (
          <div className="flex max-w-full items-center justify-center gap-2">
            {hasMultipleAccounts && (
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                aria-label={`Account: ${account.name}. Change`}
                className={cn(SMALL_CHIP_CLASS, "bg-white/5 text-white/80 ring-1 ring-white/8 ring-inset hover:bg-white/8")}
              >
                <AccountIcon account={account} className="size-5" iconClassName="size-3.5 shrink-0" />
                <span className="truncate">{account.name}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              aria-label={note.trim() ? `Note: ${note.trim()}. Edit` : "Add a note"}
              className={cn(
                SMALL_CHIP_CLASS,
                note.trim()
                  ? "bg-white/5 text-white/85 ring-1 ring-white/8 ring-inset hover:bg-white/8"
                  : "text-white/45 ring-1 ring-white/8 ring-inset hover:bg-white/5 hover:text-white/75",
              )}
            >
              <StickyNote className="size-3.5 shrink-0" />
              <span className="max-w-44 truncate">{note.trim() || "add note"}</span>
            </button>
          </div>
        )}
      </section>

      {/* Recent category + amount pairs: one tap fills the form. */}
      {quickPicks.length > 0 && (
        <div
          className="overflow-x-auto px-5 pb-3.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Add again"
        >
          <div className="mx-auto flex w-max gap-2">
            {quickPicks.map((pick) => {
              const active =
                pick.category === categoryLabel && String(pick.amount) === amount;
              return (
                <button
                  key={pick.id}
                  type="button"
                  onClick={() => applyQuickPick(pick)}
                  aria-pressed={active}
                  aria-label={`Fill in ${pick.category} ${formatCurrency(pick.amount)}`}
                  className={cn(
                    SMALL_CHIP_CLASS,
                    active
                      ? "bg-[#d9531a]/20 text-white ring-1 ring-[#f0956a]/45 ring-inset"
                      : "bg-[#d9531a]/8 text-white/80 ring-1 ring-[#f0956a]/25 ring-inset hover:bg-[#d9531a]/14",
                  )}
                >
                  <RotateCcw className="size-3 shrink-0 opacity-60" />
                  <span className="max-w-28 truncate">{pick.category}</span>
                  <span className="tabular-nums text-[#ffd0b8]">{formatCurrency(pick.amount)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Save is pinned to the bottom of the screen. While the phone keyboard
          is open it rides just above it (iPhone's number pad has no return
          key, so this is the way to save). */}
      <div
        className="sticky bottom-0 z-10 mt-auto bg-linear-to-b from-transparent to-[#070505] to-30% px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        style={keyboardInset ? { transform: `translateY(-${keyboardInset}px)`, paddingBottom: "0.75rem" } : undefined}
      >
        <button
          type="button"
          onClick={handleConfirm}
          className={cn(
            "press [--press-to:0.98] flex h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium",
            amountValid
              ? "bg-white text-[#170905] shadow-[0_12px_26px_-12px_rgba(0,0,0,0.9)]"
              : "bg-white/10 text-white/40",
          )}
        >
          <Check className="size-5" strokeWidth={2.25} />
          {saveLabel}
        </button>
      </div>

      <CategorySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={type === "expense" ? "category" : "source"}
        categories={visibleCategories}
        selectedLabel={categoryLabel}
        onSelect={(label) => {
          setCategoryLabel(label);
          setSheetOpen(false);
        }}
      />

      {hasMultipleAccounts && (
        <AccountSheet
          open={accountSheetOpen}
          onOpenChange={setAccountSheetOpen}
          accounts={accounts}
          balances={balances}
          selectedId={accountId}
          onSelect={(id) => {
            setAccountChoice(id);
            setAccountSheetOpen(false);
          }}
        />
      )}
    </div>
  );
}
