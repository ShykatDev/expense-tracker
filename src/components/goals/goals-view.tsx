"use client";

import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Check,
  ExternalLink,
  Gift,
  Hourglass,
  MoreHorizontal,
  Pencil,
  PiggyBank,
  RotateCcw,
  Target,
  Trash2,
} from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { useMonthNav } from "@/components/dashboard/navbar";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { GoalCompleteDialog } from "@/components/goals/goal-complete-dialog";
import { GoalDialog, type GoalDialogInput } from "@/components/goals/goal-dialog";
import { GoalReorderList } from "@/components/goals/goal-reorder-list";
import { SparkleBurst } from "@/components/goals/sparkle-burst";
import { useGoals } from "@/components/goals/goals-provider";
import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import {
  AppHero,
  HeroAmount,
  HeroFigure,
  SheetLink,
  SheetSection,
} from "@/components/layout/app-shell";
import { FrostPanel } from "@/components/layout/hero-backdrop";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGoalImage } from "@/hooks/use-goal-image";
import { getCategoryIconByKey } from "@/lib/category-icons";
import { deleteGoalImage, saveGoalImage } from "@/lib/goal-images";
import { createId } from "@/lib/id";
import {
  goalLinkLabel,
  computeGoalProgress,
  computeGoalRemaining,
  computeSavingsPace,
  daysUntil,
  estimateGoalDates,
  formatEstimateDuration,
  goalHorizon,
  goalPriceDelta,
  GOAL_HORIZONS,
  goalPriceTimeline,
  isGoalFunded,
  sortGoalsByPriority,
  type Goal,
  type GoalCompletion,
  type GoalCompletionSource,
  type GoalEstimate,
  type GoalHorizon,
  type SavingsPace,
} from "@/lib/goals";
import { computeSavings } from "@/lib/savings";
import { undoToast } from "@/lib/undo-toast";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { formatCompactNumber, formatCurrency, isWithinDateRange } from "@/lib/transactions";

export function GoalsView() {
  const {
    goals,
    completions,
    addGoal,
    updateGoal,
    reorderGoals,
    removeGoal,
    restoreGoal,
    completeGoal,
    reopenGoal,
    isLoaded,
  } = useGoals();
  const { transactions, addTransactions } = useTransactions();
  const { monthAnchor } = useMonthNav();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  /**
   * Bumped every time the form opens, so it remounts empty: nothing from
   * the last submission (or a cancelled draft) is left in it.
   */
  const [formKey, setFormKey] = React.useState(0);
  const [editing, setEditing] = React.useState<Goal | null>(null);
  const [completing, setCompleting] = React.useState<Goal | null>(null);
  /** The completed goal whose details are open. */
  const [viewing, setViewing] = React.useState<Goal | null>(null);
  /** Bumped on each completion to play the sparkle burst. */
  const [sparkle, setSparkle] = React.useState(0);
  /** Active goals shown as draggable rows to set their priority. */
  const [reordering, setReordering] = React.useState(false);
  /** Which goals the list shows: everything, one horizon, or completed. */
  const [filter, setFilter] = React.useState<GoalFilter>("all");

  // Savings is measured against the navbar's month, so the goals page and
  // the dashboard always show the same figure.
  const savings = React.useMemo(
    () =>
      computeSavings(
        transactions.filter((t) =>
          isWithinDateRange(t.createdAt, "month", monthAnchor),
        ),
      ),
    [transactions, monthAnchor],
  );

  const rows = React.useMemo(
    () =>
      goals.map((goal) => {
        const funded = isGoalFunded(goal, savings);
        return {
          goal,
          funded,
          progress: computeGoalProgress(savings, goal.targetAmount),
          remaining: computeGoalRemaining(savings, goal.targetAmount),
        };
      }),
    [goals, savings],
  );

  // Active goals in the user's priority order: the top one is bought first.
  const activeRows = React.useMemo(() => {
    const byId = new Map(rows.map((row) => [row.goal.id, row]));
    return sortGoalsByPriority(
      rows.filter((row) => row.goal.status === "active").map((row) => row.goal),
    ).map((goal) => byId.get(goal.id)!);
  }, [rows]);
  const doneRows = rows.filter((row) => row.goal.status !== "active");
  const activeCount = activeRows.length;
  const fundedCount = activeRows.filter((row) => row.funded).length;
  const canReorder = activeCount > 1;
  const showReorder = reordering && canReorder;

  // How much a typical recent month saves, from the full ledger (not just
  // the navbar month), to project when each goal becomes affordable.
  const pace = React.useMemo(() => computeSavingsPace(transactions), [transactions]);
  const estimates = React.useMemo(
    () => estimateGoalDates(activeRows.map((row) => row.goal), savings, pace),
    [activeRows, savings, pace],
  );

  // Active goals grouped by how far off their estimated date is, keeping
  // priority order inside each group.
  const horizonGroups = React.useMemo(
    () =>
      GOAL_HORIZONS.map((horizon) => ({
        ...horizon,
        rows: activeRows.filter(
          (row) => goalHorizon(estimates.get(row.goal.id)) === horizon.value,
        ),
      })).filter((group) => group.rows.length > 0),
    [activeRows, estimates],
  );

  // Every horizon is always offered, so the filters read the same however the
  // goals fall; "no estimate" goals stay reachable under "all".
  const filterOptions: { value: GoalFilter; label: string }[] = [
    { value: "all", label: "all" },
    ...GOAL_HORIZONS.flatMap((horizon) =>
      horizon.value === "unknown" ? [] : [{ value: horizon.value, label: horizon.short }],
    ),
    ...(doneRows.length > 0 ? [{ value: "done" as const, label: "done" }] : []),
  ];
  // A filter emptied by completing or deleting its last goal falls back to all.
  const activeFilter = filterOptions.some((option) => option.value === filter)
    ? filter
    : "all";
  const visibleGroups =
    activeFilter === "all"
      ? horizonGroups
      : horizonGroups.filter((group) => group.value === activeFilter);
  const showDone = activeFilter === "all" || activeFilter === "done";

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
    setFormKey((key) => key + 1);
  }

  async function handleSubmit({ image, ...input }: GoalDialogInput) {
    // The photo goes to IndexedDB first; the goal only stores its id.
    const previousImageId = editing?.imageId;
    let imageId = previousImageId;
    if (image === null) {
      imageId = undefined;
    } else if (image) {
      const nextId = createId();
      try {
        await saveGoalImage(nextId, image);
        imageId = nextId;
      } catch {
        toast.error("Couldn’t save the photo — storage may be full");
      }
    }
    if (previousImageId && previousImageId !== imageId) {
      deleteGoalImage(previousImageId).catch(() => {});
    }

    const fields = { ...input, links: input.links.length ? input.links : undefined, imageId };
    if (editing) {
      updateGoal(editing.id, fields);
      toast.success(`Updated ${input.label}`);
      return;
    }

    addGoal(fields);
    toast.success(`Added ${input.label}`);
  }

  /**
   * Deletes at once, with Undo in the toast instead of a confirm dialog. The
   * goal's photo is only removed once the chance to undo has passed.
   */
  function handleDelete(goal: Goal) {
    const goalCompletions = completions.filter((entry) => entry.goalId === goal.id);
    removeGoal(goal.id);
    undoToast(`Deleted ${goal.label}`, () => restoreGoal(goal, goalCompletions), {
      onExpire: () => {
        if (goal.imageId) deleteGoalImage(goal.imageId).catch(() => {});
      },
    });
  }

  function handleComplete(source: GoalCompletionSource) {
    if (!completing) return;

    if (source === "savings") {
      // Buying the thing with your own savings is a real expense, so it is
      // written to the ledger and lands in the history.
      const [created] = addTransactions([
        {
          type: "expense",
          category: completing.label,
          amount: completing.targetAmount,
        },
      ]);
      completeGoal({
        goalId: completing.id,
        source,
        amount: completing.targetAmount,
        transactionId: created?.id,
      });
      toast.success(`${completing.label} completed — added to your history`);
    } else {
      completeGoal({
        goalId: completing.id,
        source,
        amount: completing.targetAmount,
      });
      toast.success(`${completing.label} completed`);
    }

    setSparkle((count) => count + 1);
    haptic("success");
    setCompleting(null);
  }

  const filterCounts: Record<GoalFilter, number> = {
    all: activeCount,
    short: 0,
    mid: 0,
    long: 0,
    "next-year": 0,
    done: doneRows.length,
  };
  for (const group of horizonGroups) {
    if (group.value !== "unknown") filterCounts[group.value] = group.rows.length;
  }

  return (
    <>
      <ExpandableSheet
        hint="Swipe up for all goals"
        hero={
          <AppHero
            eyebrow="Saving towards"
            title={
              activeCount === 0
                ? "Your goals"
                : `${activeCount} ${activeCount === 1 ? "goal" : "goals"}`
            }
            showMonthPicker
            action={{ label: "Add goal", onClick: openCreate }}
            body={
              <div className="flex flex-col items-center">
                <p className="text-[13px] text-white/70">Saved this month</p>
                <HeroFigure className="mt-0.5">
                  <HeroAmount value={savings} />
                </HeroFigure>
                <p className="mt-1 text-[13px] text-white/65">
                  {activeCount === 0
                    ? "No active goals yet"
                    : `${fundedCount} of ${activeCount} ${activeCount === 1 ? "goal" : "goals"} ready to buy`}
                </p>
              </div>
            }
          >
            {activeCount > 0 && (
              <GoalQueueCard rows={activeRows} estimates={estimates} pace={pace} />
            )}
          </AppHero>
        }
        peek={() => (
          <GoalSpotlight
            rows={activeRows}
            savings={savings}
            estimates={estimates}
            isLoaded={isLoaded}
            onAdd={openCreate}
            onComplete={(goal) => setCompleting(goal)}
          />
        )}
        details={
          <SheetSection
            title="Your goals"
            subtitle={
              showReorder
                ? "Drag to set priority. Top goals are bought first."
                : "In priority order · top goals are bought first"
            }
            action={
              canReorder ? (
                <SheetLink
                  onClick={() => setReordering((prev) => !prev)}
                  aria-pressed={showReorder}
                >
                  {showReorder ? "Done" : "Reorder"}
                </SheetLink>
              ) : undefined
            }
          >
            {!isLoaded ? (
              <div className="glass-card flex flex-col gap-2 p-4">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-14 animate-pulse rounded-2xl bg-white/5" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyGoals onAdd={openCreate} />
            ) : (
              <div className="flex flex-col gap-6">
                {showReorder ? (
                  <GoalReorderList
                    goals={activeRows.map((row) => row.goal)}
                    onReorder={reorderGoals}
                    renderThumb={(goal) => (
                      <GoalThumb goal={goal} className="size-full" iconClassName="size-5" />
                    )}
                  />
                ) : (
                  <>
                    {/* Filter chips with counts; empty horizons stay offered
                        so the row reads the same however goals fall. */}
                    <div
                      role="group"
                      aria-label="Filter goals"
                      className="-mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 [scrollbar-width:none] sm:-mx-7 sm:px-7 [&::-webkit-scrollbar]:hidden"
                    >
                      {filterOptions.map((option) => {
                        const on = option.value === activeFilter;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setFilter(option.value)}
                            className={cn(
                              "press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs capitalize",
                              on
                                ? "bg-white text-[#170905]"
                                : "bg-white/5 text-white/60 ring-1 ring-white/6 ring-inset hover:text-white",
                            )}
                          >
                            {option.label}
                            <span className={cn("text-[11px] tabular-nums", on ? "text-[#170905]/55" : "text-white/35")}>
                              {filterCounts[option.value]}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {activeFilter !== "all" &&
                      activeFilter !== "done" &&
                      visibleGroups.length === 0 && (
                        <div className="glass-card flex flex-col items-center gap-1 px-6 py-8 text-center">
                          <p className="text-sm text-white">
                            No {GOAL_HORIZONS.find((h) => h.value === activeFilter)?.label.toLowerCase()} goals
                          </p>
                          <p className="text-xs text-white/50">
                            Goals you can afford{" "}
                            {GOAL_HORIZONS.find((h) => h.value === activeFilter)?.hint.toLowerCase()} from
                            now show up here.
                          </p>
                        </div>
                      )}

                    {activeFilter !== "done" &&
                      visibleGroups.map((group, groupIndex) => (
                        <div
                          key={group.value}
                          className="rise flex flex-col gap-2"
                          style={{ "--i": groupIndex } as React.CSSProperties}
                        >
                          <div className="flex items-baseline gap-2 px-1 text-[11px]">
                            <h3 className="text-white/65">{group.label}</h3>
                            <span className="text-white/35">{group.hint}</span>
                            <span className="ml-auto tabular-nums text-white/40">{group.rows.length}</span>
                          </div>
                          {group.rows.map((row) => (
                            <GoalCard
                              key={row.goal.id}
                              goal={row.goal}
                              savings={savings}
                              funded={row.funded}
                              progress={row.progress}
                              estimate={estimates.get(row.goal.id)}
                              onComplete={() => setCompleting(row.goal)}
                              onEdit={() => {
                                setEditing(row.goal);
                                setDialogOpen(true);
                                setFormKey((key) => key + 1);
                              }}
                              onDelete={() => handleDelete(row.goal)}
                            />
                          ))}
                        </div>
                      ))}
                  </>
                )}

                {showDone && doneRows.length > 0 && !showReorder && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-baseline gap-2 px-1 text-[11px]">
                      <h3 className="text-white/65">Completed</h3>
                      <span className="text-white/35">Bought or received</span>
                      <span className="ml-auto tabular-nums text-white/40">{doneRows.length}</span>
                    </div>
                    <div className="glass-card flex flex-col py-1">
                      {doneRows.map((row) => {
                        const completion = completions.find((entry) => entry.goalId === row.goal.id);
                        const when = completion?.createdAt ?? row.goal.updatedAt;
                        return (
                          <button
                            key={row.goal.id}
                            type="button"
                            onClick={() => setViewing(row.goal)}
                            aria-label={`View ${row.goal.label}`}
                            className="press [--press-to:0.98] flex items-center gap-3 px-3.5 py-2.5 text-left"
                          >
                            <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[0.7rem] bg-white/6 text-white/80">
                              <GoalThumb goal={row.goal} className="size-9 rounded-[0.7rem]" iconClassName="size-4" />
                              <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-[#6fdcbf] text-[#08281f] ring-2 ring-[#110c0a]">
                                <Check className="size-2.5" strokeWidth={3} />
                              </span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] text-white">{row.goal.label}</span>
                              <span className="block truncate text-xs text-white/45">
                                {completion?.source === "gift" ? "A gift" : "Bought with savings"} ·{" "}
                                {new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                              </span>
                            </span>
                            <span className="shrink-0 text-[13px] font-medium tabular-nums text-white">
                              {formatCurrency(completion?.amount ?? row.goal.targetAmount)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </SheetSection>
        }
      />

      <SparkleBurst burst={sparkle} />

      <CompletedGoalDialog
        goal={viewing}
        completion={
          viewing ? completions.find((entry) => entry.goalId === viewing.id) : undefined
        }
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
        onReopen={(goal) => {
          reopenGoal(goal.id);
          toast.success(`Reopened ${goal.label}`);
          setViewing(null);
        }}
        onDelete={(goal) => {
          setViewing(null);
          handleDelete(goal);
        }}
      />

      <GoalDialog
        key={`${editing?.id ?? "create"}-${formKey}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={editing ? "edit" : "create"}
        initial={editing ?? undefined}
        onSubmit={handleSubmit}
      />

      <GoalCompleteDialog
        key={completing?.id ?? "complete"}
        open={completing !== null}
        onOpenChange={(open) => {
          if (!open) setCompleting(null);
        }}
        goalLabel={completing?.label ?? ""}
        goalAmount={completing?.targetAmount ?? 0}
        savings={savings}
        onConfirm={handleComplete}
      />

    </>
  );
}

type GoalFilter = "all" | Exclude<GoalHorizon, "unknown"> | "done";

/** A goal's chosen icon, rendered without creating a component per render. */
function GoalIcon({ iconKey, className }: { iconKey?: string; className?: string }) {
  return React.createElement(getCategoryIconByKey(iconKey), { className });
}

/** The goal's photo when it has one, otherwise its icon. */
function GoalThumb({
  goal,
  className,
  iconClassName,
}: {
  goal: Goal;
  className?: string;
  iconClassName?: string;
}) {
  const url = useGoalImage(goal.imageId);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- local blob URL
    return <img src={url} alt="" className={cn("object-cover", className)} />;
  }
  return <GoalIcon iconKey={goal.iconKey} className={iconClassName} />;
}

/** Bookmarked product links as compact chips showing just the site name. */
function GoalLinks({ links }: { links: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((href) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={href}
          className="press flex h-7 max-w-[11rem] items-center gap-1.5 rounded-full bg-white/8 px-3 text-xs text-white/70 hover:bg-white/12 hover:text-white"
        >
          <span className="truncate">{goalLinkLabel(href)}</span>
          <ExternalLink className="size-3 shrink-0 text-white/45" />
        </a>
      ))}
    </div>
  );
}

function formatDay(time: number) {
  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * A completed goal's details: its photo (or icon), what it cost, when and
 * how it was got, how long it took, and the saved product links — with
 * Reopen and Delete at the bottom.
 */
function CompletedGoalDialog({
  goal,
  completion,
  onOpenChange,
  onReopen,
  onDelete,
}: {
  goal: Goal | null;
  completion?: GoalCompletion;
  onOpenChange: (open: boolean) => void;
  onReopen: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}) {
  // Keep the last goal while the dialog animates closed.
  const [shown, setShown] = React.useState(goal);
  if (goal && goal !== shown) setShown(goal);
  const current = goal ?? shown;

  const completedAt = completion?.createdAt ?? current?.updatedAt;
  const daysTaken =
    current && completedAt
      ? Math.max(1, Math.round((completedAt - current.createdAt) / 86_400_000))
      : null;

  const details = current
    ? [
        completion && {
          icon: completion.source === "gift" ? Gift : PiggyBank,
          label: "How",
          value: completion.source === "gift" ? "It was a gift" : "Bought with savings",
        },
        completedAt && {
          icon: CalendarCheck,
          label: "Completed",
          value: formatDay(completedAt),
        },
        daysTaken && {
          icon: Hourglass,
          label: "Took",
          value: `${daysTaken} ${daysTaken === 1 ? "day" : "days"}`,
        },
        current.targetDate && {
          icon: CalendarDays,
          label: "Target date",
          value: completedAt
            ? `${formatDay(current.targetDate)} · ${completedAt >= current.targetDate + 86_400_000 ? "late" : "on time"}`
            : formatDay(current.targetDate),
        },
      ].filter((item): item is { icon: typeof Gift; label: string; value: string } => Boolean(item))
    : [];

  return (
    <Dialog open={goal !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {current && (
          <>
            <div className="flex flex-col items-center gap-3 pt-2 text-center">
              <span
                className={cn(
                  "relative flex items-center justify-center text-[#ffc2a3]",
                  current.imageId
                    ? "aspect-square w-40 overflow-hidden rounded-3xl bg-white/8"
                    : "size-20 rounded-3xl bg-white/6",
                )}
              >
                <GoalThumb goal={current} className="size-full" iconClassName="size-9" />
              </span>
              <span className="flex h-6 items-center gap-1.5 rounded-full bg-[#f9b48c]/15 px-2.5 text-xs font-medium text-[#ffd0b8]">
                <Check className="size-3" strokeWidth={3} />
                Completed
              </span>
            </div>

            <DialogHeader className="items-center pr-0 text-center">
              <DialogTitle className="text-xl">{current.label}</DialogTitle>
              <DialogDescription className="text-3xl font-light tracking-[-0.03em] text-white tabular-nums">
                {formatCurrency(completion?.amount ?? current.targetAmount)}
              </DialogDescription>
            </DialogHeader>

            {details.length > 0 && (
              <div className="flex flex-col rounded-3xl bg-white/6 px-4 py-1">
                {details.map((item, index) => (
                  <div
                    key={item.label}
                    className={cn(
                      "flex items-center gap-3 py-3 text-sm",
                      index !== details.length - 1 && "border-b border-white/6",
                    )}
                  >
                    <item.icon className="size-4 shrink-0 text-white/45" />
                    <span className="text-white/55">{item.label}</span>
                    <span className="ml-auto truncate text-right text-white/90 tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <PriceHistory goal={current} />

            {current.links && current.links.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="px-1 text-xs text-white/50">Links</p>
                <GoalLinks links={current.links} />
              </div>
            )}

            <DialogFooter className="flex-col sm:flex-row">
              <Button size="lg" onClick={() => onReopen(current)}>
                <RotateCcw className="size-4" />
                Reopen goal
              </Button>
              <Button variant="outline" size="lg" onClick={() => onDelete(current)}>
                <Trash2 className="size-4" />
                Delete
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * When the goal becomes affordable at the recent saving pace, or why there
 * is no estimate. Kept to one quiet line under the progress bar.
 */
function EstimateLine({ estimate }: { estimate: Exclude<GoalEstimate, { kind: "ready" }> }) {
  let text: React.ReactNode;
  if (estimate.kind === "eta") {
    const month = new Date(estimate.date).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
    text = (
      <>
        At this pace: <span className="text-white/80">{month}</span>
        <span className="text-white/35"> · {formatEstimateDuration(estimate.months)}</span>
      </>
    );
  } else if (estimate.kind === "no-history") {
    text = "Log a full month to see an estimate";
  } else {
    text = "Save more each month to get an estimate";
  }
  return (
    <p className="flex items-center gap-1.5 text-xs tabular-nums text-white/50">
      <CalendarClock className="size-3.5 shrink-0 text-white/40" />
      <span className="truncate">{text}</span>
    </p>
  );
}

/**
 * Every price a goal has had, newest first, with the day it was set and how
 * it compares to the price before it. Only rendered when the price changed.
 */
function PriceHistory({ goal }: { goal: Goal }) {
  if (!goal.priceHistory?.length) return null;
  const timeline = goalPriceTimeline(goal);
  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-xs text-white/50">Price history</p>
      <div className="flex flex-col rounded-3xl bg-white/6 px-4 py-1">
        {timeline
          .map((entry, index) => ({
            ...entry,
            change: index === 0 ? 0 : entry.amount - timeline[index - 1].amount,
            current: index === timeline.length - 1,
          }))
          .reverse()
          .map((entry, index, list) => (
            <div
              key={`${entry.since}-${index}`}
              className={cn(
                "flex items-center gap-3 py-2.5 text-sm tabular-nums",
                index !== list.length - 1 && "border-b border-white/6",
              )}
            >
              <span className="text-white/55">{formatDay(entry.since)}</span>
              {entry.change !== 0 && (
                <span
                  className={cn(
                    "text-xs",
                    entry.change < 0 ? "text-emerald-300/85" : "text-rose-300/80",
                  )}
                >
                  {entry.change < 0 ? "↓" : "↑"} {formatCurrency(entry.change)}
                </span>
              )}
              <span className={cn("ml-auto", entry.current ? "text-white/90" : "text-white/60")}>
                {formatCurrency(entry.amount)}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

/**
 * One active goal on glass: the photo or icon tile (ember once it's ready),
 * the name with chips for price, deadline, price change and links, then the
 * progress as a thin figure and a thin bar (white while saving, ember once
 * ready) with the estimate line. Ready goals get the white "Got …" button;
 * the "⋯" menu holds edit, delete and getting it early (a gift, or a stretch).
 */
function GoalCard({
  goal,
  savings,
  funded,
  progress,
  estimate,
  onComplete,
  onEdit,
  onDelete,
}: {
  goal: Goal;
  savings: number;
  funded: boolean;
  progress: number;
  estimate?: GoalEstimate;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const daysLeft = goal.targetDate ? daysUntil(goal.targetDate) : null;
  const overdue = daysLeft !== null && daysLeft < 0;
  const percent = Math.round(progress * 100);
  const saved = Math.min(Math.max(savings, 0), goal.targetAmount);
  const delta = goalPriceDelta(goal);

  return (
    <div className="glass-card flex flex-col gap-3 p-3.5">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[0.85rem]",
            funded
              ? "bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white shadow-[inset_0_1px_0_rgba(255,230,210,0.45),0_10px_22px_-10px_rgba(217,83,26,0.9)]"
              : "bg-white/6 text-[#ffd0b8] ring-1 ring-white/8 ring-inset",
          )}
        >
          <GoalThumb goal={goal} className="size-full" iconClassName="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] text-white">{goal.label}</p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[10.5px] tabular-nums">
            <span className="rounded-full bg-white/7 px-2 py-0.5 text-white/65">
              {formatCurrency(goal.targetAmount)}
            </span>
            {daysLeft !== null && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5",
                  overdue ? "bg-[#f58cb4]/12 text-[#f58cb4]" : "bg-white/7 text-white/60",
                )}
              >
                {overdue
                  ? `${Math.abs(daysLeft)}d late`
                  : daysLeft === 0
                    ? "Due today"
                    : `${daysLeft}d left`}
              </span>
            )}
            {delta !== 0 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5",
                  delta < 0 ? "bg-[#6fdcbf]/10 text-[#6fdcbf]" : "bg-[#f58cb4]/12 text-[#f58cb4]",
                )}
                title={delta < 0 ? "Cheaper than when you added it" : "Pricier than when you added it"}
              >
                {formatCurrency(delta)} {delta < 0 ? "cheaper" : "pricier"}
              </span>
            )}
          </div>
        </div>
        <GoalMenu label={goal.label} funded={funded} onEdit={onEdit} onDelete={onDelete} onComplete={onComplete} />
      </div>

      {goal.links && goal.links.length > 0 && <GoalLinks links={goal.links} />}

      <div className="flex flex-col gap-2" aria-label={`${percent}% saved towards ${goal.label}`}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="hero-figure text-[1.75rem]">
            <span>{percent}</span>
            <span className="hero-figure-sign ml-0.5">%</span>
          </span>
          <span className="text-xs tabular-nums text-white/50">
            {funded ? "Ready to buy" : `${formatCurrency(goal.targetAmount - saved)} to go`}
          </span>
        </div>
        <span className="h-1 overflow-hidden rounded-full bg-white/7">
          <i
            className={cn("block h-full rounded-full", funded ? "accent-gradient-x" : "bg-white/60")}
            style={{ width: `${Math.max(2, Math.min(percent, 100))}%` }}
          />
        </span>
        {estimate && estimate.kind !== "ready" && <EstimateLine estimate={estimate} />}
      </div>

      {funded && (
        <button
          type="button"
          onClick={onComplete}
          className="press [--press-to:0.98] relative flex h-10 w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-white text-[13px] font-medium text-[#170905] shadow-[0_8px_18px_-8px_rgba(0,0,0,0.9)]"
        >
          {/* Ready to claim: a light streak sweeps across every few seconds. */}
          <span
            aria-hidden="true"
            className="claim-shine pointer-events-none absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-transparent via-[#f0915f]/35 to-transparent"
          />
          <Check className="relative size-3.5" strokeWidth={2.5} />
          <span className="relative truncate">Got {goal.label}</span>
        </button>
      )}
    </div>
  );
}

/** Edit, delete and (before it's affordable) "Got it anyway" for a goal. */
function GoalMenu({
  label,
  funded,
  onEdit,
  onDelete,
  onComplete,
}: {
  label: string;
  funded: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onComplete: () => void;
}) {
  const item = "gap-2.5 rounded-xl px-3 py-2.5 text-[13px] text-white/85 focus:bg-white/8 [&_svg]:size-4 [&_svg]:text-white/50";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More for ${label}`}
        className="press press-icon flex size-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-white/55 hover:bg-white/10 hover:text-white"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem className={item} onClick={onEdit}>
          <Pencil />
          Edit goal
        </DropdownMenuItem>
        {!funded && (
          <DropdownMenuItem className={item} onClick={onComplete}>
            <Gift />
            Got it anyway
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          className={cn(item, "text-[#f58cb4] [&_svg]:text-[#f58cb4]/80")}
          onClick={onDelete}
        >
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type GoalRow = { goal: Goal; funded: boolean; progress: number };

/**
 * The hero's frosted card: active goals lined up on a timeline by when
 * they're affordable (in priority order, at the recent saving pace), with
 * the pace and the next goal's date above the track.
 */
function GoalQueueCard({
  rows,
  estimates,
  pace,
}: {
  rows: GoalRow[];
  estimates: Map<string, GoalEstimate>;
  pace: SavingsPace | null;
}) {
  const placed = rows.flatMap((row) => {
    const estimate = estimates.get(row.goal.id);
    if (estimate?.kind === "ready") return [{ row, months: 0 }];
    if (estimate?.kind === "eta") return [{ row, months: estimate.months }];
    return [];
  });
  const unplaced = rows.length - placed.length;
  // The track spans the furthest goal, at least 3 months and at most 2 years.
  const span = Math.min(24, Math.max(3, Math.ceil(Math.max(0, ...placed.map((p) => p.months)) + 0.5)));
  const now = new Date();
  // Five evenly spaced labels; a month already shown leaves its slot empty.
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f, i, all) => {
    if (f === 0) return "Now";
    const offset = Math.round(span * f);
    const prev = i > 1 ? Math.round(span * all[i - 1]) : 0;
    if (offset === prev) return "";
    return new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString("en-US", {
      month: "short",
    });
  });
  const next = placed.find((p) => p.months > 0);
  const position = (months: number) => 4 + (months / span) * 92;
  const readyEdge = Math.max(0, ...placed.filter((p) => p.months === 0).map(() => position(0)));

  return (
    <div className="glass-edge relative isolate mt-6 w-full overflow-hidden rounded-[1.6rem] px-3.5 pt-3.5 pb-3 text-left shadow-[0_24px_44px_-22px_rgba(0,0,0,0.85)] [@media(max-height:760px)]:mt-4">
      <FrostPanel />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(90% 70% at 100% 0%, rgba(255,140,80,0.18), transparent 65%), " +
            "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.02) 45%, rgba(0,0,0,0.12) 100%), " +
            "rgba(16,6,3,0.44)",
        }}
      />
      <div aria-hidden="true" className="film-grain pointer-events-none absolute inset-0 -z-10" />
      <div aria-hidden="true" className="edge-light" />

      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[10.5px] tracking-[0.04em] text-white/60 uppercase">Goal queue</p>
        <p className="truncate text-[12.5px] text-white">
          {pace && pace.average > 0
            ? `Pace ৳${formatCompactNumber(pace.average)} / month`
            : next
              ? ""
              : "Log a full month for estimates"}
        </p>
      </div>

      <div className="relative mt-3 h-[3.6rem]" role="list" aria-label="Goals by when they're affordable">
        <span className="absolute inset-x-0 top-[2.55rem] h-0.5 rounded-full bg-white/12">
          <i
            className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-[#6e1f08] to-[#f07a3a]"
            style={{ width: `${readyEdge}%` }}
          />
        </span>
        {placed.map(({ row, months }) => (
          <span
            key={row.goal.id}
            role="listitem"
            aria-label={`${row.goal.label}: ${months === 0 ? "ready now" : formatEstimateDuration(months)}`}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-1.5"
            style={{ left: `${position(months)}%` }}
          >
            <span
              className={cn(
                "flex size-7 items-center justify-center overflow-hidden rounded-[0.6rem]",
                months === 0
                  ? "bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white shadow-[inset_0_1px_0_rgba(255,230,210,0.45),0_6px_14px_-6px_rgba(217,83,26,0.9)]"
                  : "bg-white/10 text-white/85 ring-1 ring-white/14 ring-inset",
              )}
            >
              <GoalThumb goal={row.goal} className="size-full" iconClassName="size-3.5" />
            </span>
            <span
              className={cn(
                "size-[7px] rounded-full shadow-[0_0_0_3px_rgba(16,6,3,0.7)]",
                months === 0 ? "bg-[#f5a37a]" : "bg-white/60",
              )}
            />
          </span>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-white/45" aria-hidden="true">
        {ticks.map((tick, index) => (
          <span key={index}>{tick}</span>
        ))}
      </div>
      {unplaced > 0 && (
        <p className="mt-1.5 text-[10.5px] text-white/45">
          {unplaced} {unplaced === 1 ? "goal has" : "goals have"} no estimate yet
        </p>
      )}
    </div>
  );
}

/**
 * The collapsed sheet's one card: a goal that's ready to buy (with "Got
 * it"), and under it the next goal in line. With nothing ready, the next
 * goal leads; with no goals, an invitation to add one.
 */
function GoalSpotlight({
  rows,
  savings,
  estimates,
  isLoaded,
  onAdd,
  onComplete,
}: {
  rows: GoalRow[];
  savings: number;
  estimates: Map<string, GoalEstimate>;
  isLoaded: boolean;
  onAdd: () => void;
  onComplete: (goal: Goal) => void;
}) {
  if (!isLoaded) return <div className="glass-card h-36 animate-pulse" />;
  if (rows.length === 0) return <EmptyGoals onAdd={onAdd} />;

  const ready = rows.find((row) => row.funded);
  const next = rows.find((row) => !row.funded);
  const moreReady = rows.filter((row) => row.funded).length - 1;
  const nextEstimate = next ? estimates.get(next.goal.id) : undefined;

  return (
    <section aria-label="Goal spotlight" className="glass-card flex flex-col gap-3.5 p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(70%_80%_at_100%_0%,rgba(232,96,36,0.14),transparent_70%)]"
      />
      {ready ? (
        <div className="flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[0.95rem] bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white shadow-[inset_0_1px_0_rgba(255,230,210,0.45),0_10px_22px_-10px_rgba(217,83,26,0.9)]">
            <GoalThumb goal={ready.goal} className="size-full" iconClassName="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10.5px] tracking-[0.06em] text-[#f9b48c] uppercase">
              Ready to buy{moreReady > 0 && ` · +${moreReady} more`}
            </span>
            <span className="block truncate text-base text-white">{ready.goal.label}</span>
            <span className="block truncate text-xs text-white/50">
              {formatCurrency(ready.goal.targetAmount)} · covered this month
            </span>
          </span>
          <button
            type="button"
            onClick={() => onComplete(ready.goal)}
            className="press flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-3 text-[13px] font-medium text-[#170905] shadow-[0_8px_18px_-8px_rgba(0,0,0,0.9)]"
          >
            <Check className="size-3.5" strokeWidth={2.5} />
            Got it
          </button>
        </div>
      ) : (
        next && (
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[0.95rem] bg-white/6 text-[#ffd0b8] ring-1 ring-white/8 ring-inset">
              <GoalThumb goal={next.goal} className="size-full" iconClassName="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10.5px] tracking-[0.06em] text-[#f9b48c] uppercase">Up next</span>
              <span className="block truncate text-base text-white">{next.goal.label}</span>
              <span className="block truncate text-xs text-white/50">
                {formatCurrency(next.goal.targetAmount - Math.max(0, Math.min(savings, next.goal.targetAmount)))} to go
              </span>
            </span>
            <span className="hero-figure shrink-0 text-[1.75rem]">
              <span>{Math.round(next.progress * 100)}</span>
              <span className="hero-figure-sign ml-0.5">%</span>
            </span>
          </div>
        )
      )}

      {ready && next && (
        <div className="flex items-center gap-2.5 border-t border-white/6 pt-3">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-[0.65rem] bg-white/6 text-[#ffd0b8]">
            <GoalThumb goal={next.goal} className="size-full" iconClassName="size-3.5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex justify-between gap-2 text-[12.5px]">
              <span className="truncate text-white/85">Up next · {next.goal.label}</span>
              <span className="shrink-0 tabular-nums text-white/50">{Math.round(next.progress * 100)}%</span>
            </span>
            <span className="h-1 overflow-hidden rounded-full bg-white/7">
              <i className="block h-full rounded-full bg-white/60" style={{ width: `${Math.max(2, next.progress * 100)}%` }} />
            </span>
          </span>
        </div>
      )}
      {!ready && next && (
        <>
          <span className="h-1 overflow-hidden rounded-full bg-white/7">
            <i className="block h-full rounded-full bg-white/60" style={{ width: `${Math.max(2, next.progress * 100)}%` }} />
          </span>
          {nextEstimate && nextEstimate.kind !== "ready" && <EstimateLine estimate={nextEstimate} />}
        </>
      )}
    </section>
  );
}

/** No goals yet: what goals are for, and the way to add one. */
function EmptyGoals({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="glass-card flex flex-col items-center gap-2 px-6 py-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-[0.85rem] bg-[#d9531a]/14 text-[#f9b48c]">
        <Target className="size-5" />
      </span>
      <p className="mt-1 text-[15px] text-white">No goals yet</p>
      <p className="max-w-xs text-xs text-white/50">
        Add something you’re saving for and see how close this month’s savings get you.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="press mt-2 flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#170905]"
      >
        <Target className="size-3.5" />
        Add a goal
      </button>
    </div>
  );
}
