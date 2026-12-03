"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { CategoryDialog } from "@/components/categories/category-dialog";
import { useCategories } from "@/components/categories/categories-provider";
import { useMonthNav } from "@/components/dashboard/navbar";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { TargetsSection } from "@/components/targets/targets-section";
import { useTargets } from "@/components/targets/targets-provider";
import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import {
  AppHero,
  HeroAmount,
  HeroCard,
  HeroFigure,
  RowIconButton,
  SheetSection,
} from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { VisibilityToggle } from "@/components/categories/visibility-toggle";
import { resolveCategories } from "@/lib/categories";
import {
  formatCompactNumber,
  formatCurrency,
  isWithinDateRange,
  type CustomCategory,
  type TransactionType,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Expenses" },
  { value: "income", label: "Income" },
];

export function CategoriesView() {
  const {
    categories,
    addCategory,
    updateCategory,
    removeCategory,
    isLoaded,
    hidden,
    toggleCategory,
  } = useCategories();
  const { transactions, renameTransactionCategory } = useTransactions();
  const { monthAnchor } = useMonthNav();
  const { renameTargetLabel } = useTargets();

  const [type, setType] = React.useState<TransactionType>("expense");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  /**
   * Bumped every time the form opens, so it remounts empty: nothing from
   * the last submission (or a cancelled draft) is left in it.
   */
  const [formKey, setFormKey] = React.useState(0);
  const [editing, setEditing] = React.useState<CustomCategory | null>(null);
  const [deleting, setDeleting] = React.useState<CustomCategory | null>(null);

  const resolved = React.useMemo(
    () => resolveCategories(type, categories[type]),
    [type, categories],
  );

  const customCategories = categories[type];
  const visibleCount = resolved.filter(
    (category) => !hidden[type].includes(category.key),
  ).length;

  // This month's total per category, for the hero and each row.
  const monthByLabel = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of transactions) {
      if (t.type !== type || !isWithinDateRange(t.createdAt, "month", monthAnchor)) continue;
      map[t.category] = (map[t.category] ?? 0) + t.amount;
    }
    return map;
  }, [transactions, type, monthAnchor]);
  const monthTotal = Object.values(monthByLabel).reduce((sum, v) => sum + v, 0);
  const monthName = monthAnchor.toLocaleDateString("en-US", { month: "long" });

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
    setFormKey((key) => key + 1);
  }

  const existingLabels = React.useMemo(
    () => resolved.map((category) => category.label),
    [resolved],
  );

  function handleSubmit(input: {
    label: string;
    iconKey: string;
    type: TransactionType;
  }) {
    if (editing) {
      const previousLabel = editing.label;

      updateCategory(editing.id, {
        label: input.label,
        iconKey: input.iconKey,
        type: input.type,
      });

      // A rename has to reach the history rows and any spending target, or
      // they would keep pointing at a label that no longer exists.
      if (previousLabel !== input.label) {
        renameTransactionCategory(editing.type, previousLabel, input.label);
        renameTargetLabel(editing.key, input.label);
      }

      toast.success(`Updated ${input.label}`);
      return;
    }

    addCategory(input);
    toast.success(`Added ${input.label}`);
  }

  function handleDelete() {
    if (!deleting) return;
    removeCategory(deleting.id);
    toast.success(`Deleted ${deleting.label}`);
    setDeleting(null);
  }

  return (
    <>
      <ExpandableSheet
        hint="Swipe up for all categories"
        hero={
          <AppHero
            eyebrow="Categories"
            title={type === "expense" ? "Expenses" : "Income"}
            action={{ label: "Add category", onClick: openCreate }}
            body={
              <div className="flex flex-col items-center">
                <p className="text-[13px] text-white/70">
                  {type === "expense" ? "Spent" : "Earned"} in {monthName}
                </p>
                <HeroFigure className="mt-0.5">
                  <HeroAmount value={monthTotal} />
                </HeroFigure>
                <p className="mt-1 text-[13px] text-white/60">
                  Across {resolved.length} {type === "expense" ? "categories" : "sources"}
                  {resolved.length - visibleCount > 0 && ` · ${resolved.length - visibleCount} hidden`}
                </p>
                <TypeSwitch value={type} onChange={setType} />
              </div>
            }
          >
            <ShareCard byLabel={monthByLabel} total={monthTotal} type={type} />
          </AppHero>
        }
        peek={() =>
          type === "expense" ? (
            <TargetsSection />
          ) : (
            <p className="glass-card px-5 py-4 text-center text-xs text-white/50">
              Budgets apply to expense categories. Switch to Expenses to set one.
            </p>
          )
        }
        details={
          <SheetSection
            title={type === "expense" ? "All categories" : "All sources"}
            subtitle="Turn off the ones you don’t use when adding"
          >
            {!isLoaded ? (
              <div className="glass-card flex flex-col gap-2 p-4">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="h-10 animate-pulse rounded-2xl bg-white/5" />
                ))}
              </div>
            ) : (
              <>
                <div className="glass-card flex flex-col py-1">
                  {resolved.map((category, index) => {
                    const isVisible = !hidden[type].includes(category.key);
                    const isCustom = category.source === "custom";
                    const custom = isCustom
                      ? customCategories.find((c) => c.id === category.id) ?? null
                      : null;
                    const amount = monthByLabel[category.label] ?? 0;
                    return (
                      <div
                        key={category.key}
                        className={cn(
                          "flex items-center gap-3 px-3.5 py-2.5",
                          index !== resolved.length - 1 && "border-b border-white/5",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/6 text-[#ffd0b8] transition-opacity",
                            !isVisible && "opacity-40",
                          )}
                        >
                          <category.icon className="size-4" />
                        </span>
                        <div className={cn("min-w-0 flex-1 transition-opacity", !isVisible && "opacity-40")}>
                          <p className="flex items-center gap-1.5 text-[13.5px] text-white">
                            <span className="truncate">{category.label}</span>
                            {isCustom && (
                              <span className="shrink-0 rounded-full bg-[#d9531a]/14 px-1.5 py-px text-[10px] text-[#f9b48c]">
                                Custom
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs tabular-nums text-white/45">
                            {isVisible
                              ? `${formatCurrency(amount)} this month`
                              : "Hidden from the add screen"}
                          </p>
                        </div>
                        {custom && (
                          <div className="flex shrink-0">
                            <RowIconButton
                              aria-label={`Edit ${category.label}`}
                              onClick={() => {
                                setEditing(custom);
                                setDialogOpen(true);
                                setFormKey((key) => key + 1);
                              }}
                            >
                              <Pencil />
                            </RowIconButton>
                            <RowIconButton
                              aria-label={`Delete ${category.label}`}
                              onClick={() => setDeleting(custom)}
                            >
                              <Trash2 />
                            </RowIconButton>
                          </div>
                        )}
                        <VisibilityToggle
                          checked={isVisible}
                          onCheckedChange={() => toggleCategory(type, category.key)}
                          label={`Show ${category.label} when adding a transaction`}
                        />
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={openCreate}
                  className="press [--press-to:0.98] flex h-12 items-center justify-center gap-1.5 rounded-[1.15rem] text-[13px] text-[#f9b48c] ring-1 ring-[#f0956a]/30 ring-inset [background-image:repeating-linear-gradient(135deg,rgba(240,149,106,0.05)_0_6px,transparent_6px_12px)]"
                >
                  <Plus className="size-4" />
                  Add {type === "expense" ? "category" : "source"}
                </button>
              </>
            )}
          </SheetSection>
        }
      />

      <CategoryDialog
        key={`${editing?.id ?? "create"}-${formKey}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={editing ? "edit" : "create"}
        type={type}
        initial={editing ?? undefined}
        existingLabels={existingLabels.filter(
          (label) => label.toLowerCase() !== (editing?.label ?? "").toLowerCase(),
        )}
        onSubmit={handleSubmit}
      />

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete category?</DialogTitle>
            <DialogDescription>
              {deleting
                ? `"${deleting.label}" will be removed from the drawers. Existing entries keep their original name.`
                : "This category will be removed from the drawers."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row-reverse">
            <Button variant="destructive" size="lg" onClick={handleDelete}>
              <Trash2 className="size-4" />
              Delete
            </Button>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Cancel
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Expenses / Income under the hero figure: a soft frosted pill on dark glass. */
function TypeSwitch({
  value,
  onChange,
}: {
  value: TransactionType;
  onChange: (value: TransactionType) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Category type"
      className="mt-3 grid w-56 grid-cols-2 rounded-full bg-black/25 p-1 ring-1 ring-white/10 ring-inset"
    >
      {TYPE_OPTIONS.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "press h-9 rounded-full text-[13px] transition-colors duration-200",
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

/** Ember shades for the top categories; everything else is neutral. */
const SHARE_SHADES = ["#f07a3a", "#c9481a", "#8f2a10", "#5a1a0a"];
/** The same four shades as dark-to-light gradients, for the bar's segments. */
const SHARE_GRADIENTS = [
  "linear-gradient(90deg, #b8400f, #ffa36c)",
  "linear-gradient(90deg, #8a2a0f, #e2622c)",
  "linear-gradient(90deg, #5c1b09, #b4461b)",
  "linear-gradient(90deg, #3d1206, #82301a)",
];

/**
 * The hero card: where the month went (or came from), as one bar of the
 * top four categories in ember shades plus "Others" in neutral, with a
 * legend of amounts.
 */
function ShareCard({
  byLabel,
  total,
  type,
}: {
  byLabel: Record<string, number>;
  total: number;
  type: TransactionType;
}) {
  const ranked = Object.entries(byLabel)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 4);
  const others = ranked.slice(4).reduce((sum, [, v]) => sum + v, 0);
  const topShare = total > 0 ? Math.round((top.reduce((sum, [, v]) => sum + v, 0) / total) * 100) : 0;
  const legend = [
    ...top.map(([label, value], i) => ({ label, value, color: SHARE_SHADES[i], fill: SHARE_GRADIENTS[i] })),
    ...(others > 0
      ? [{ label: "Others", value: others, color: "rgba(255,255,255,0.35)", fill: "linear-gradient(90deg, rgba(255,255,255,0.22), rgba(255,255,255,0.4))" }]
      : []),
  ];

  return (
    <HeroCard>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[10.5px] tracking-[0.04em] text-white/60 uppercase">
          {type === "expense" ? "Where it went" : "Where it came from"}
        </p>
        {top.length > 0 && (
          <p className="text-[12.5px] text-white">
            Top {top.length} · {topShare}%
          </p>
        )}
      </div>
      {legend.length === 0 ? (
        <p className="mt-3 text-xs text-white/50">
          Nothing {type === "expense" ? "spent" : "earned"} this month yet.
        </p>
      ) : (
        <>
          <div className="mt-3 flex h-1.5 gap-[3px]" aria-hidden="true">
            {legend.map((item) => (
              <i key={item.label} className="rounded-full" style={{ flex: item.value, background: item.fill }} />
            ))}
          </div>
          <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-white/65">
            {legend.map((item) => (
              <li key={item.label} className="flex min-w-0 items-center gap-1.5">
                <i className="size-2 shrink-0 rounded-[3px]" style={{ background: item.color }} />
                <span className="truncate">{item.label}</span>
                <span className="ml-auto shrink-0 text-white tabular-nums">৳{formatCompactNumber(item.value)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </HeroCard>
  );
}
