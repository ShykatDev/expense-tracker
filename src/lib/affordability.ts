import type { BudgetStanding } from "@/lib/budget-alerts";
import {
  estimateGoalDates,
  type Goal,
  type GoalEstimate,
  type SavingsPace,
} from "@/lib/goals";

/**
 * "Can I afford it?": what buying something for `price` right now would do
 * to this month's savings, the goals (in priority order) and, when a
 * category with a budget is picked, that budget.
 *
 * It reuses the goal estimates the Goals page shows, run twice — once with
 * today's savings and once with the price taken out — so the answer always
 * agrees with the goal cards.
 */

const DAY_MS = 86_400_000;

/**
 * Below this, a goal's date slipping is listed but doesn't change the
 * verdict: almost any purchase moves an unfunded goal back a day or two,
 * and calling a coffee "your goals wait" would just be noise.
 */
export const NOTABLE_DELAY_DAYS = 7;

/** A goal impact big enough to change the verdict. */
export function isNotableImpact(impact: GoalImpact) {
  return impact.lostReady || (impact.delayDays ?? 0) >= NOTABLE_DELAY_DAYS;
}

export interface GoalImpact {
  goal: Pick<Goal, "id" | "label">;
  /** Savings covered it before, and won't after. */
  lostReady: boolean;
  /** Days later its estimated date lands, when both dates are known. */
  delayDays: number | null;
  /** Estimated date after buying, when known. */
  newDate: number | null;
}

export interface BudgetImpact {
  categoryLabel: string;
  cap: number;
  spentAfter: number;
  /** Rounded share of the cap after buying. */
  percentAfter: number;
  /** What's left of the cap after buying; negative when over. */
  leftAfter: number;
}

export type AffordVerdict =
  /** Nothing gets pushed back and no budget runs out. */
  | "comfortable"
  /** It fits, but a budget ends up at 80%+ of its cap. */
  | "tight"
  /** It fits in savings, but a goal loses its cover or slips a week+. */
  | "delays-goals"
  /** It busts the picked category's budget. */
  | "over-budget"
  /** It costs more than this month's savings. */
  | "short";

export interface Affordability {
  verdict: AffordVerdict;
  savingsBefore: number;
  savingsAfter: number;
  /** Goals that move, most affected (highest priority) first. */
  goalImpacts: GoalImpact[];
  budget: BudgetImpact | null;
}

function etaDate(estimate: GoalEstimate | undefined) {
  return estimate?.kind === "eta" ? estimate.date : null;
}

export function checkAffordability({
  price,
  savings,
  goalsInPriorityOrder,
  pace,
  budget,
  now = Date.now(),
}: {
  price: number;
  /** This month's savings (income − expense), as goals measure it. */
  savings: number;
  /** Active goals only, highest priority first. */
  goalsInPriorityOrder: Pick<Goal, "id" | "label" | "status" | "targetAmount">[];
  pace: SavingsPace | null;
  /** The picked category's standing this month, if it has a budget. */
  budget?: BudgetStanding | null;
  now?: number;
}): Affordability {
  const savingsAfter = savings - price;

  const before = estimateGoalDates(goalsInPriorityOrder, savings, pace, now);
  const after = estimateGoalDates(goalsInPriorityOrder, savingsAfter, pace, now);

  const goalImpacts: GoalImpact[] = [];
  for (const goal of goalsInPriorityOrder) {
    const was = before.get(goal.id);
    const will = after.get(goal.id);
    const lostReady = was?.kind === "ready" && will?.kind !== "ready";
    const wasDate = etaDate(was);
    const newDate = etaDate(will);
    const delayDays =
      wasDate !== null && newDate !== null
        ? Math.round((newDate - wasDate) / DAY_MS)
        : null;
    // A goal that was never ready and has no dates (no saving pace yet) still
    // moves further away, but there's nothing concrete to say about it.
    if (lostReady || (delayDays !== null && delayDays > 0)) {
      goalImpacts.push({ goal, lostReady, delayDays, newDate });
    }
  }

  let budgetImpact: BudgetImpact | null = null;
  if (budget && budget.cap > 0) {
    const spentAfter = budget.spent + price;
    budgetImpact = {
      categoryLabel: budget.categoryLabel,
      cap: budget.cap,
      spentAfter,
      percentAfter: Math.round((spentAfter / budget.cap) * 100),
      leftAfter: budget.cap - spentAfter,
    };
  }

  let verdict: AffordVerdict = "comfortable";
  if (price > 0 && savingsAfter < 0) verdict = "short";
  else if (budgetImpact && budgetImpact.leftAfter < 0) verdict = "over-budget";
  else if (goalImpacts.some(isNotableImpact)) verdict = "delays-goals";
  else if (budgetImpact && budgetImpact.percentAfter >= 80) verdict = "tight";

  return {
    verdict,
    savingsBefore: savings,
    savingsAfter,
    goalImpacts,
    budget: budgetImpact,
  };
}

/** "~9 days", "~3 weeks", "~2 months". */
export function formatDelay(days: number) {
  if (days < 14) return `~${days} ${days === 1 ? "day" : "days"}`;
  if (days < 60) return `~${Math.round(days / 7)} weeks`;
  const months = Math.round(days / 30);
  return `~${months} ${months === 1 ? "month" : "months"}`;
}
