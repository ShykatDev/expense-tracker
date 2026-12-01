"use client";

import { Check, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { useAccounts } from "@/components/accounts/accounts-provider";
import { useCategories } from "@/components/categories/categories-provider";
import { useTransactionActions } from "@/components/dashboard/use-transaction-actions";
import { AccountIcon, hasAccountLogo } from "@/components/accounts/account-icon";
import { useMonthNav } from "@/components/dashboard/navbar";
import { TransactionHistory } from "@/components/dashboard/transaction-history";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import {
  AppHero,
  HeroAmount,
  HeroCard,
  HeroFigure,
  SheetLink,
} from "@/components/layout/app-shell";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormGroup, FormHeader, FormRow, FormRowInput, FormSubmit } from "@/components/ui/form-sheet";
import {
  computeTotals,
  formatCompactNumber,
  isWithinDateRange,
  type DateRangeFilter,
  type TransactionType,
} from "@/lib/transactions";
import { formatAmount, sanitizeAmount } from "@/components/ui/amount-input";
import { resolveAccountId, type Account } from "@/lib/accounts";
import { cn } from "@/lib/utils";

type TypeFilter = "all" | TransactionType;

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expenses" },
  { value: "income", label: "Income" },
];

/** Rows rendered per "Show more" step, so years of history stay fast. */
const PAGE_SIZE = 50;

/**
 * Every transaction ever recorded, searchable and filterable. The hero
 * totals follow the filters, so it doubles as a quick "how much did I spend
 * on X" calculator.
 */
export function HistoryView() {
  const router = useRouter();
  const { transactions } = useTransactions();
  const transactionActions = useTransactionActions();
  const { categories } = useCategories();
  const { monthAnchor } = useMonthNav();

  const [query, setQuery] = React.useState("");
  const [type, setType] = React.useState<TypeFilter>("all");
  const [period, setPeriod] = React.useState<DateRangeFilter>("all");
  const [visible, setVisible] = React.useState(PAGE_SIZE);
  const { accounts, hasMultipleAccounts } = useAccounts();
  /** The extra filters, behind the Filters button. */
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [accountId, setAccountId] = React.useState<string | null>(null);
  const [category, setCategory] = React.useState<string | null>(null);
  const [minAmount, setMinAmount] = React.useState("");
  const [maxAmount, setMaxAmount] = React.useState("");

  const customCategories = React.useMemo(
    () => [...categories.income, ...categories.expense],
    [categories.income, categories.expense],
  );

  // Categories that actually have entries (of the chosen type), for the chips.
  const categoryOptions = React.useMemo(
    () =>
      [
        ...new Set(
          transactions
            .filter((t) => type === "all" || t.type === type)
            .map((t) => t.category),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [transactions, type],
  );

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    // "1,200" or "350" also finds amounts.
    const amountNeedle = needle.replace(/[,৳\s]/g, "");
    const searchesAmount = /^\d+(\.\d*)?$/.test(amountNeedle);
    const min = minAmount ? Number(minAmount) : null;
    const max = maxAmount ? Number(maxAmount) : null;
    return transactions
      .filter((t) => type === "all" || t.type === type)
      .filter((t) => isWithinDateRange(t.createdAt, period, monthAnchor))
      .filter((t) => !accountId || resolveAccountId(t.accountId) === accountId)
      .filter((t) => !category || t.category === category)
      .filter(
        (t) =>
          (min === null || t.amount >= min) &&
          (max === null || t.amount <= max),
      )
      .filter(
        (t) =>
          !needle ||
          t.category.toLowerCase().includes(needle) ||
          (t.note?.toLowerCase().includes(needle) ?? false) ||
          (searchesAmount && String(t.amount).includes(amountNeedle)),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [
    transactions,
    type,
    period,
    monthAnchor,
    query,
    accountId,
    category,
    minAmount,
    maxAmount,
  ]);

  /** How many of the extra filters are on, for the badge. */
  const extraFilters =
    (accountId ? 1 : 0) + (category ? 1 : 0) + (minAmount || maxAmount ? 1 : 0);

  function clearExtraFilters() {
    setAccountId(null);
    setCategory(null);
    setMinAmount("");
    setMaxAmount("");
    resetPaging();
  }

  const totals = React.useMemo(() => computeTotals(filtered), [filtered]);
  const shown = filtered.slice(0, visible);
  const isFiltered =
    query.trim() !== "" ||
    type !== "all" ||
    period !== "all" ||
    extraFilters > 0;

  function resetPaging() {
    setVisible(PAGE_SIZE);
  }

  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "All time";
  const oldest = filtered.length > 0 ? filtered[filtered.length - 1].createdAt : null;
  // Days the view spans, for the average spend per day.
  const spanDays = (() => {
    if (period === "today") return 1;
    if (period === "week") return 7;
    if (period === "month") {
      const now = new Date();
      const sameMonth =
        now.getFullYear() === monthAnchor.getFullYear() && now.getMonth() === monthAnchor.getMonth();
      return sameMonth
        ? now.getDate()
        : new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() + 1, 0).getDate();
    }
    return oldest ? Math.max(1, Math.ceil((Date.now() - oldest) / 86_400_000)) : 1;
  })();
  const perDay = totals.expense / spanDays;

  const activeChips: { key: string; label: string; clear: () => void }[] = [
    ...(accountId
      ? [
          {
            key: "account",
            label: accounts.find((a) => a.id === accountId)?.name ?? "Account",
            clear: () => setAccountId(null),
          },
        ]
      : []),
    ...(category ? [{ key: "category", label: category, clear: () => setCategory(null) }] : []),
    ...(minAmount || maxAmount
      ? [
          {
            key: "amount",
            label:
              minAmount && maxAmount
                ? `৳${formatAmount(minAmount)}–৳${formatAmount(maxAmount)}`
                : minAmount
                  ? `Over ৳${formatAmount(minAmount)}`
                  : `Under ৳${formatAmount(maxAmount)}`,
            clear: () => {
              setMinAmount("");
              setMaxAmount("");
            },
          },
        ]
      : []),
  ];

  return (
    <>
      <ExpandableSheet
        hint="Swipe up for all transactions"
        hero={
          <AppHero
            eyebrow="History"
            title={periodLabel}
            action={{
              label: "Add transaction",
              onClick: () => router.push("/transaction"),
            }}
            body={
              <div className="flex flex-col items-center">
                <p className="text-[13px] text-white/70">
                  {isFiltered ? "Net for this view" : "All-time balance"}
                </p>
                <HeroFigure className="mt-0.5">
                  <HeroAmount value={totals.balance} />
                </HeroFigure>
                <p className="mt-1 text-[13px] text-white/60">
                  {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
                  {oldest &&
                    ` since ${new Date(oldest).toLocaleDateString("en-US", { month: "long", year: "numeric" })}`}
                </p>
              </div>
            }
          >
            <InOutCard income={totals.income} expense={totals.expense} perDay={perDay} />
          </AppHero>
        }
        peek={() => (
          <section aria-label="Search and filter" className="glass-card flex flex-col gap-3 p-3.5">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45" />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    resetPaging();
                  }}
                  placeholder="Search transactions"
                  aria-label="Search by category, note or amount"
                  className="h-11 w-full rounded-[0.9rem] bg-white/5 pr-10 pl-10 text-sm text-white ring-1 ring-white/7 outline-none ring-inset placeholder:text-white/40 focus:ring-[#f0956a]/40"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      resetPaging();
                    }}
                    className="press press-icon absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-label={extraFilters ? `Filters (${extraFilters} on)` : "Filters"}
                className="press press-icon relative flex size-11 shrink-0 items-center justify-center rounded-[0.9rem] bg-[#d9531a]/12 text-[#ffd0b8] ring-1 ring-[#f0956a]/25 ring-inset"
              >
                <SlidersHorizontal className="size-[1.05rem]" />
                {extraFilters > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex size-[18px] items-center justify-center rounded-full bg-[#f07a3a] text-[10px] font-medium text-[#1a0803] ring-2 ring-[#120d0b]">
                    {extraFilters}
                  </span>
                )}
              </button>
            </div>

            {/* Type and period share one row: the type as a track, the
                period as a compact dropdown. */}
            <div className="flex items-center gap-2">
              <Segmented
                label="Transaction type"
                value={type}
                options={TYPE_OPTIONS}
                onChange={(next) => {
                  setType(next);
                  resetPaging();
                }}
              />
              <PeriodMenu
                value={period}
                onChange={(next) => {
                  setPeriod(next);
                  resetPaging();
                }}
              />
            </div>
          </section>
        )}
        details={
          <>
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => {
                      chip.clear();
                      resetPaging();
                    }}
                    aria-label={`Remove filter: ${chip.label}`}
                    className="press flex h-7 max-w-48 items-center gap-1 rounded-full bg-[#d9531a]/12 pr-2 pl-3 text-xs text-[#ffe2d1] ring-1 ring-[#f0956a]/22 ring-inset"
                  >
                    <span className="truncate">{chip.label}</span>
                    <X className="size-3 shrink-0 text-[#f9b48c]" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearExtraFilters}
                  className="press ml-1 text-xs text-white/50 hover:text-white"
                >
                  Clear all
                </button>
              </div>
            )}

            <TransactionHistory
              transactions={shown}
              customCategories={customCategories}
              {...transactionActions}
              emptyMessage={
                transactions.length === 0
                  ? "No transactions yet. Tap + to add your first one."
                  : "Nothing matches these filters."
              }
            />

            {filtered.length > visible && (
              <SheetLink
                className="self-center"
                onClick={() => setVisible((count) => count + PAGE_SIZE)}
              >
                Show more · {filtered.length - visible} left
              </SheetLink>
            )}
          </>
        }
      />

      <FiltersDialog
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        accounts={hasMultipleAccounts ? accounts : []}
        accountId={accountId}
        onAccount={(id) => {
          setAccountId(id);
          resetPaging();
        }}
        categories={categoryOptions}
        category={category}
        onCategory={(label) => {
          setCategory(label);
          resetPaging();
        }}
        minAmount={minAmount}
        maxAmount={maxAmount}
        onMin={(v) => {
          setMinAmount(v);
          resetPaging();
        }}
        onMax={(v) => {
          setMaxAmount(v);
          resetPaging();
        }}
        onClear={clearExtraFilters}
        resultCount={filtered.length}
      />
    </>
  );
}

const PERIODS: { value: DateRangeFilter; label: string; long: string }[] = [
  { value: "today", label: "Today", long: "Today" },
  { value: "week", label: "Week", long: "This week" },
  { value: "month", label: "Month", long: "This month" },
  { value: "all", label: "All time", long: "All time" },
];

/** The period as a small pill that opens a menu, beside the type track. */
function PeriodMenu({ value, onChange }: { value: DateRangeFilter; onChange: (next: DateRangeFilter) => void }) {
  const current = PERIODS.find((option) => option.value === value) ?? PERIODS[3];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Period: ${current.long}`}
        className={cn(
          "press flex h-11 shrink-0 items-center gap-1 rounded-full pr-2.5 pl-3.5 text-[12.5px] whitespace-nowrap",
          // Narrowed from "All time": tinted so it reads as a filter that's on.
          value === "all"
            ? "bg-white/5 text-white/75 ring-1 ring-white/7 ring-inset"
            : "toggle-on",
        )}
      >
        {current.label}
        <ChevronDown className="size-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {PERIODS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => onChange(option.value)}
            className="gap-2.5 rounded-xl px-3 py-2.5 text-[13px] text-white/85 focus:bg-white/8"
          >
            <span className="flex-1">{option.long}</span>
            {option.value === value && <Check className="size-4 text-[#f9b48c]" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The hero's frosted card for the current view: income, spent and spend
 * per day, over a split bar of how much of the income went out (ember) and
 * how much stayed (neutral).
 */
function InOutCard({ income, expense, perDay }: { income: number; expense: number; perDay: number }) {
  const spentShare = income > 0 ? Math.min(1, expense / income) : expense > 0 ? 1 : 0;
  const keptShare = 1 - spentShare;
  return (
    <HeroCard>

      <dl className="grid grid-cols-3">
        <InOutStat label="In" dot="bg-emerald-300" value={income} first />
        <InOutStat label="Out" dot="bg-rose-300" value={expense} />
        <InOutStat label="Per day" value={perDay} />
      </dl>

      {(income > 0 || expense > 0) && (
        <>
          <div className="mt-3.5 flex h-1.5 gap-[3px]" aria-hidden="true">
            {spentShare > 0 && (
              <i className="accent-gradient-x rounded-full" style={{ flex: spentShare }} />
            )}
            {keptShare > 0 && <i className="rounded-full bg-white/45" style={{ flex: keptShare }} />}
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] text-white/55">
            <span>
              {income > 0 ? `${Math.round((expense / income) * 100)}% of income spent` : "No income in this view"}
            </span>
            {income > 0 && keptShare > 0 && <span>{Math.round(keptShare * 100)}% kept</span>}
          </div>
        </>
      )}
    </HeroCard>
  );
}

function InOutStat({
  label,
  dot,
  value,
  first = false,
}: {
  label: string;
  dot?: string;
  value: number;
  first?: boolean;
}) {
  return (
    <div className={cn("min-w-0 px-2.5", first ? "pl-0.5" : "border-l border-white/12")}>
      <dt className="flex items-center gap-1.5 text-[10.5px] tracking-[0.04em] text-white/60 uppercase">
        {dot && <i className={cn("size-1.5 rounded-full", dot)} />}
        {label}
      </dt>
      <dd className="hero-figure mt-0.5 text-[1.25rem]" style={{ fontWeight: 400 }}>
        <span className="hero-figure-sign">৳</span>
        <span>
          {value >= 100_000 ? formatCompactNumber(Math.round(value)) : Math.round(value).toLocaleString("en-US")}
        </span>
      </dd>
    </div>
  );
}

/** All / Expenses / Income as one pill track; the chosen one is soft glass. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid min-w-0 flex-1 rounded-full bg-white/5 p-1 ring-1 ring-white/6 ring-inset"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "press h-9 min-w-0 truncate rounded-full px-1 text-[12.5px] capitalize transition-colors duration-200",
              on ? "toggle-on" : "text-white/55 hover:text-white",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The extra filters, in the same glass sheet as the add/edit forms: account
 * and category chips in their own groups, the amount range as two rows, and
 * one wide "Show N results" that closes it (Clear sits beside it).
 */
function FiltersDialog({
  open,
  onOpenChange,
  accounts,
  accountId,
  onAccount,
  categories,
  category,
  onCategory,
  minAmount,
  maxAmount,
  onMin,
  onMax,
  onClear,
  resultCount,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  accountId: string | null;
  onAccount: (id: string | null) => void;
  categories: string[];
  category: string | null;
  onCategory: (label: string | null) => void;
  minAmount: string;
  maxAmount: string;
  onMin: (raw: string) => void;
  onMax: (raw: string) => void;
  onClear: () => void;
  resultCount: number;
}) {
  const anyOn = accountId !== null || category !== null || Boolean(minAmount) || Boolean(maxAmount);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Grid children default to min-width: auto; a long chip row would
          widen the whole sheet past the screen. */}
      <DialogContent glass className="[&>*]:min-w-0">
        <FormHeader
          icon={<SlidersHorizontal />}
          title="Filters"
          hint={`${resultCount} ${resultCount === 1 ? "entry matches" : "entries match"}`}
        />

        {accounts.length > 0 && (
          <FilterGroup label="Account">
            <FilterChip active={accountId === null} onClick={() => onAccount(null)}>
              All
            </FilterChip>
            {accounts.map((account) => (
              <FilterChip
                key={account.id}
                active={accountId === account.id}
                onClick={() => onAccount(account.id)}
              >
                {hasAccountLogo(account) ? (
                  <AccountIcon account={account} className="size-4.5 rounded-[5px]" />
                ) : (
                  <AccountIcon account={account} className="size-3.5 opacity-70" />
                )}
                <span>{account.name}</span>
              </FilterChip>
            ))}
          </FilterGroup>
        )}

        {categories.length > 0 && (
          <FilterGroup label="Category" wrap>
            <FilterChip active={category === null} onClick={() => onCategory(null)}>
              Any
            </FilterChip>
            {categories.map((label) => (
              <FilterChip key={label} active={category === label} onClick={() => onCategory(label)}>
                <span>{label}</span>
              </FilterChip>
            ))}
          </FilterGroup>
        )}

        <FormGroup>
          <FormRow label="At least" htmlFor="filter-min" placeholder={!minAmount}>
            <AmountField id="filter-min" placeholder="Any" value={minAmount} onChange={onMin} />
          </FormRow>
          <FormRow label="At most" htmlFor="filter-max" placeholder={!maxAmount}>
            <AmountField id="filter-max" placeholder="Any" value={maxAmount} onChange={onMax} />
          </FormRow>
        </FormGroup>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            disabled={!anyOn}
            className="press mt-1 h-[3.25rem] shrink-0 rounded-full px-5 text-sm text-white/70 ring-1 ring-white/12 ring-inset hover:text-white disabled:opacity-40"
          >
            Clear
          </button>
          <FormSubmit type="button" icon={false} className="flex-1" onClick={() => onOpenChange(false)}>
            Show {resultCount} {resultCount === 1 ? "result" : "results"}
          </FormSubmit>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A labelled group of filter chips in a glass panel: one sideways row, or
 * wrapping (with its own scroll when long).
 */
function FilterGroup({
  label,
  wrap = false,
  children,
}: {
  label: string;
  wrap?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[1.25rem] bg-white/6 py-3 ring-1 ring-white/7 ring-inset">
      <p className="px-3.5 text-sm text-white/60">{label}</p>
      {wrap ? (
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto px-3.5">{children}</div>
      ) : (
        <div className="overflow-x-auto px-3.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-1.5">{children}</div>
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "press flex h-8 max-w-52 items-center gap-1.5 rounded-full px-3 text-[12.5px] [&>span:last-child]:truncate",
        active
          ? "toggle-on"
          : "bg-black/20 text-white/70 ring-1 ring-white/7 ring-inset hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

/** A ৳ amount on the right of a filter row, with the phone's number pad. */
function AmountField({
  id,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  placeholder: string;
  value: string;
  onChange: (raw: string) => void;
}) {
  return (
    <span className="flex min-w-0 items-center justify-end gap-1 tabular-nums">
      {value && <span className="text-white/40">৳</span>}
      <FormRowInput
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        value={formatAmount(value)}
        onChange={(event) => onChange(sanitizeAmount(event.target.value))}
        className="w-28"
      />
    </span>
  );
}
