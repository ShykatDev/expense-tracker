"use client";

import { Target } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FormAmount, FormGroup, FormHeader, FormRow, FormSubmit } from "@/components/ui/form-sheet";
import { AmountInput } from "@/components/ui/amount-input";
import type { ResolvedCategory } from "@/lib/transactions";
import { cn } from "@/lib/utils";

export function TargetDialog({
  open,
  onOpenChange,
  mode,
  categories,
  initial,
  initialMonthLabel,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  categories: ResolvedCategory[];
  /** The target being edited, with the amount that applies this month. */
  initial?: {
    categoryKey: string;
    categoryLabel: string;
    amount: number;
  };
  /** e.g. "November 2026": the month the saved value starts from. */
  initialMonthLabel: string;
  onSubmit: (input: {
    categoryKey: string;
    categoryLabel: string;
    amount: number;
  }) => void;
}) {
  const [categoryKey, setCategoryKey] = React.useState(
    initial?.categoryKey ?? "",
  );
  const [amount, setAmount] = React.useState(
    initial ? String(initial.amount) : "",
  );
  /** True while the category grid replaces the keypad. */
  const [picking, setPicking] = React.useState(false);
  const selectedCategory = categories.find((item) => item.key === categoryKey);
  const monthName = initialMonthLabel.split(" ")[0];

  function handleSubmit() {
    if (!categoryKey) {
      toast.error("Choose a category");
      return;
    }

    const category = categories.find((item) => item.key === categoryKey);
    if (!category) {
      toast.error("Choose a category");
      return;
    }

    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0) {
      toast.error("Enter a target amount");
      return;
    }

    onSubmit({
      categoryKey,
      categoryLabel: category.label,
      amount: value,
    });
    onOpenChange(false);
  }

  const showPicker = picking || !selectedCategory;
  const HeaderIcon = selectedCategory?.icon ?? Target;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent glass>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          <FormHeader
            icon={<HeaderIcon />}
            title={mode === "create" ? "New budget" : "Edit budget"}
            hint={`Saved for ${monthName}; later months keep it until you change it`}
          />

          <FormAmount caption={`per month${selectedCategory ? ` on ${selectedCategory.label}` : ""}, from ${monthName}`}>
            <AmountInput
              variant="ember"
              value={amount}
              onChange={setAmount}
              onSubmit={handleSubmit}
              label="Monthly limit"
              className="text-[3rem]/none font-light tracking-[-0.035em]"
            />
          </FormAmount>

          <FormGroup>
            <FormRow
              label="Category"
              placeholder={!selectedCategory}
              onClick={selectedCategory ? () => setPicking((prev) => !prev) : undefined}
              below={
                showPicker && (
                  <div role="radiogroup" aria-label="Category" className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {categories.length === 0 ? (
                      <p className="text-xs text-white/50">No expense categories available.</p>
                    ) : (
                      categories.map((category) => {
                        const selected = categoryKey === category.key;
                        return (
                          <button
                            key={category.key}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              setCategoryKey(category.key);
                              setPicking(false);
                            }}
                            className={cn(
                              "press flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px]",
                              selected ? "bg-white text-[#170905]" : "bg-white/7 text-white/75 hover:text-white",
                            )}
                          >
                            <category.icon className="size-3.5" />
                            {category.label}
                          </button>
                        );
                      })
                    )}
                  </div>
                )
              }
            >
              {selectedCategory?.label ?? "Choose one"}
            </FormRow>
          </FormGroup>

          <FormSubmit>{mode === "create" ? "Set budget" : "Save changes"}</FormSubmit>
        </form>
      </DialogContent>
    </Dialog>
  );
}
