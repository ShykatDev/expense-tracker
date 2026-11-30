"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, Shapes } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { useCategories } from "@/components/categories/categories-provider";
import { formatTyped, parseTypedAmount } from "@/components/recurring/recurring-shared";
import { AmountInput } from "@/components/ui/amount-input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  FormAmount,
  FormGroup,
  FormHeader,
  FormRow,
  FormRowInput,
  FormSegment,
  FormSubmit,
} from "@/components/ui/form-sheet";
import type { RecurringRuleInput } from "@/hooks/use-recurring";
import { resolveCategories, resolveCategoryIcon } from "@/lib/categories";
import {
  clampDayOfMonth,
  describeSchedule,
  ordinal,
  type RecurringFrequency,
  type RecurringRule,
} from "@/lib/recurring";
import type { TransactionType } from "@/lib/transactions";
import { cn } from "@/lib/utils";

const MAX_NOTE_LENGTH = 60;
/**
 * The form asks one question per step, so it's always clear what the
 * current screen is for: what it is, how much, and when it repeats.
 */
const STEPS = ["what", "amount", "when"] as const;
type Step = (typeof STEPS)[number];
const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
];
const FREQUENCY_OPTIONS: { value: RecurringFrequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "yearly", label: "Yearly" },
];

/** A date as "YYYY-MM-DD" in local time (toISOString would use UTC). */
function toLocalDateInput(time: number) {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "YYYY-MM-DD" → local midnight, so the saved day never shifts by timezone. */
function fromLocalDateInput(value: string) {
  return new Date(`${value}T00:00:00`).getTime();
}

/**
 * Add or edit a recurring rule in three steps: 1) expense or income and the
 * category, 2) the amount on the keypad, 3) how often, which day, from when,
 * and an optional note — ending on a plain-language summary. Editing opens
 * on the last step (the summary) and the step dots jump back to any step.
 * Mount with a `key` per rule so the fields start from `initial`.
 */
export function RecurringRuleDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: RecurringRule;
  onSubmit: (input: RecurringRuleInput) => void;
}) {
  const { categories, hidden } = useCategories();

  const [type, setType] = React.useState<TransactionType>(initial?.type ?? "expense");
  const [category, setCategory] = React.useState(initial?.category ?? "");
  const [amount, setAmount] = React.useState(initial ? String(initial.amount) : "");
  const [frequency, setFrequency] = React.useState<RecurringFrequency>(
    initial?.frequency ?? "monthly",
  );
  const [dayOfMonth, setDayOfMonth] = React.useState(initial?.dayOfMonth ?? 1);
  const [startDate, setStartDate] = React.useState(() =>
    toLocalDateInput(initial?.startDate ?? Date.now()),
  );
  const [note, setNote] = React.useState(initial?.note ?? "");
  const [step, setStep] = React.useState<Step>(initial ? "when" : "what");
  const stepIndex = STEPS.indexOf(step);
  const [customCategory, setCustomCategory] = React.useState("");
  const dateInputRef = React.useRef<HTMLInputElement>(null);

  // The same visible categories the entry screen offers for this type.
  const options = React.useMemo(
    () =>
      resolveCategories(type, categories[type]).filter(
        (option) => !hidden[type].includes(option.key),
      ),
    [categories, hidden, type],
  );
  // Looked up, not created: rendered via createElement below.
  const categoryIcon = category
    ? resolveCategoryIcon(type, category, categories[type])
    : Shapes;

  const schedule = describeSchedule({
    frequency,
    dayOfMonth,
    startDate: fromLocalDateInput(startDate),
  });
  /** Today as "YYYY-MM-DD", captured once so render stays pure. */
  const [today] = React.useState(() => toLocalDateInput(Date.now()));
  const startLabel =
    startDate === today
      ? "Today"
      : new Date(fromLocalDateInput(startDate)).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
  const amountValue = parseTypedAmount(amount);
  const weekday = new Date(fromLocalDateInput(startDate)).toLocaleDateString("en-US", {
    weekday: "long",
  });

  function changeType(next: TransactionType) {
    setType(next);
    // Salary isn't an expense: drop a category that belongs to the other side.
    const stillValid = resolveCategories(next, categories[next]).some(
      (option) => option.label === category,
    );
    if (!stillValid) setCategory("");
  }

  function openDatePicker() {
    const input = dateInputRef.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  }

  function pickCategory(label: string) {
    setCategory(label);
    // The next question follows straight away, titled with the category.
    setStep("amount");
  }

  function goNext() {
    if (step === "what") {
      if (!category.trim()) return toast.error("Pick a category");
      setStep("amount");
    } else if (step === "amount") {
      if (amountValue === null) return toast.error("Enter an amount");
      setStep("when");
    }
  }

  function handleSubmit() {
    if (!category.trim()) {
      toast.error("Pick a category");
      setStep("what");
      return;
    }
    const value = amountValue;
    if (value === null) {
      toast.error("Enter an amount");
      setStep("amount");
      return;
    }
    onSubmit({
      type,
      category: category.trim(),
      amount: value,
      frequency,
      dayOfMonth: clampDayOfMonth(dayOfMonth),
      startDate: startDate ? fromLocalDateInput(startDate) : Date.now(),
      note: note.trim() || undefined,
    });
    onOpenChange(false);
  }

  const title =
    step === "what"
      ? type === "income"
        ? "What income repeats?"
        : "What do you pay regularly?"
      : step === "amount"
        ? `How much is ${category || "it"}?`
        : `When is ${category || "it"} due?`;
  const hint =
    step === "what"
      ? "Pick a category, like rent, salary or a subscription."
      : step === "amount"
        ? frequency === "monthly"
          ? "The usual amount each month. You can change it when you confirm."
          : "The usual amount each time. You can change it when you confirm."
        : "It shows up as due on this schedule, and you confirm each one.";

  function applyCustom() {
    const label = customCategory.trim();
    if (!label) return;
    setCustomCategory("");
    pickCategory(label);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent glass>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (step === "when") handleSubmit();
            else goNext();
          }}
        >
          <FormHeader
            icon={React.createElement(categoryIcon)}
            title={title}
            hint={`${initial ? "Edit recurring" : "New recurring"} · Step ${stepIndex + 1} of ${STEPS.length}`}
          />

          {/* Step bars: done steps can be revisited; editing can reach all. */}
          <div className="flex items-center gap-1.5 px-1" aria-label="Steps">
            {STEPS.map((id, index) => {
              const reachable =
                Boolean(initial) ||
                index <= stepIndex ||
                (index === 1 && Boolean(category)) ||
                (index === 2 && Boolean(category) && amountValue !== null);
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!reachable}
                  onClick={() => setStep(id)}
                  aria-label={`Step ${index + 1}`}
                  aria-current={id === step ? "step" : undefined}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors disabled:cursor-default",
                    index <= stepIndex ? "bg-white" : "bg-white/15",
                  )}
                />
              );
            })}
          </div>

          {step === "what" && (
            <FormGroup>
              <FormRow label="Type">
                <FormSegment label="Type" value={type} options={TYPE_OPTIONS} onChange={changeType} />
              </FormRow>
              <FormRow
                label={type === "income" ? "Source" : "Category"}
                placeholder={!category}
                below={
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {options.map((option) => {
                        const selected = option.label === category;
                        const Icon = option.icon;
                        return (
                          <button
                            key={option.key}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => pickCategory(option.label)}
                            className={cn(
                              "press flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px]",
                              selected ? "bg-white text-[#170905]" : "bg-white/7 text-white/75 hover:text-white",
                            )}
                          >
                            <Icon className="size-3.5" />
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        value={customCategory}
                        onChange={(event) => setCustomCategory(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            applyCustom();
                          }
                        }}
                        placeholder="Something else? e.g. Netflix"
                        aria-label="Custom category name"
                        className="h-10 min-w-0 flex-1 rounded-[0.8rem] bg-black/25 px-3 text-sm text-white outline-none ring-1 ring-white/8 ring-inset placeholder:text-white/35 focus:ring-[#f0956a]/45"
                      />
                      <button
                        type="button"
                        onClick={applyCustom}
                        disabled={!customCategory.trim()}
                        aria-label="Use this name"
                        className="press press-icon flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-[#170905] disabled:opacity-30"
                      >
                        <Check className="size-4" />
                      </button>
                    </div>
                  </div>
                }
              >
                {category || "Choose one"}
              </FormRow>
            </FormGroup>
          )}

          {step === "amount" && (
            <FormAmount caption={hint}>
              <button
                type="button"
                onClick={() => setStep("what")}
                className="press mb-1 flex h-7 items-center gap-1.5 rounded-full bg-white/8 pr-3 pl-1 text-xs text-white/80"
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-[#d9531a]/25 text-[#ffd0b8]">
                  {React.createElement(categoryIcon, { className: "size-3" })}
                </span>
                {category} · {type}
              </button>
              {/* The phone's number pad opens straight away on this step. */}
              <AmountInput
                variant="ember"
                value={amount}
                onChange={setAmount}
                onSubmit={goNext}
                autoFocus
                className="text-[3rem]/none font-light tracking-[-0.035em]"
              />
            </FormAmount>
          )}

          {step === "when" && (
            <>
              {/* Everything in one sentence, so it can be checked at a glance. */}
              <p className="px-1 text-center text-[13px] leading-snug text-white/70">
                <span className="text-[#ffe9dc] tabular-nums">৳{formatTyped(amount)}</span> {category}{" "}
                {type === "income" ? "comes in" : "is due"} {schedule.toLowerCase()}, starting{" "}
                {startLabel === "Today" ? "today" : startLabel}.
              </p>

              <FormGroup>
                <FormRow label="Repeats">
                  <FormSegment label="How often" value={frequency} options={FREQUENCY_OPTIONS} onChange={setFrequency} />
                </FormRow>
                {frequency === "monthly" && (
                  <FormRow
                    label="Day of the month"
                    below={
                      <>
                        <div className="grid grid-cols-7 gap-1">
                          {DAYS.map((day) => (
                            <button
                              key={day}
                              type="button"
                              aria-pressed={day === dayOfMonth}
                              aria-label={`Day ${day}`}
                              onClick={() => setDayOfMonth(day)}
                              className={cn(
                                "flex h-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors",
                                day === dayOfMonth ? "bg-white text-[#170905]" : "text-white/75 hover:bg-white/8",
                              )}
                            >
                              {day}
                            </button>
                          ))}
                        </div>
                        {dayOfMonth > 28 && (
                          <p className="mt-1.5 text-[11px] text-white/45">Shorter months use their last day.</p>
                        )}
                      </>
                    }
                  >
                    {ordinal(dayOfMonth)}
                  </FormRow>
                )}
              </FormGroup>

              <FormGroup>
                {/* The real date input sits invisibly over the row so a tap
                    on a phone reaches it. */}
                <FormRow label="Starts">
                  <span className="relative flex items-center gap-1.5">
                    <CalendarDays className="size-4 text-white/40" />
                    {startLabel}
                    <span className="text-xs text-white/40">
                      {frequency === "weekly" ? `· every ${weekday}` : ""}
                    </span>
                    <input
                      ref={dateInputRef}
                      type="date"
                      value={startDate}
                      required
                      aria-label="Starting from"
                      onClick={(event) => {
                        event.preventDefault();
                        openDatePicker();
                      }}
                      onChange={(event) => {
                        if (event.target.value) setStartDate(event.target.value);
                      }}
                      className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [color-scheme:dark]"
                    />
                  </span>
                </FormRow>
                <FormRow label="Note" htmlFor="recurring-note">
                  <FormRowInput
                    id="recurring-note"
                    value={note}
                    maxLength={MAX_NOTE_LENGTH}
                    placeholder="Optional, e.g. Flat 4B"
                    onChange={(event) => setNote(event.target.value)}
                  />
                </FormRow>
              </FormGroup>
            </>
          )}

          {/* Back as a round button, the step's action filling the rest. */}
          {step !== "what" || category ? (
            <div className="flex items-center gap-2">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setStep(STEPS[stepIndex - 1])}
                  aria-label="Back"
                  className="press press-icon mt-1 flex size-[3.25rem] shrink-0 items-center justify-center rounded-full bg-white/8 text-white ring-1 ring-white/10 ring-inset"
                >
                  <ChevronLeft className="size-5" />
                </button>
              )}
              <FormSubmit
                className="flex-1"
                icon={step === "when"}
                disabled={step === "amount" && amountValue === null}
              >
                {step === "when" ? (initial ? "Save changes" : "Add recurring") : "Next"}
                {step !== "when" && <ChevronRight className="size-4" />}
              </FormSubmit>
            </div>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}

