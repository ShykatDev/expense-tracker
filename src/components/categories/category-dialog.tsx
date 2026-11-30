"use client";

import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { IconPicker } from "@/components/categories/icon-picker";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  FormGroup,
  FormHeader,
  FormRow,
  FormRowInput,
  FormSegment,
  FormSubmit,
} from "@/components/ui/form-sheet";
import { DEFAULT_CATEGORY_ICON, getCategoryIconByKey } from "@/lib/category-icons";
import type { CustomCategory, TransactionType } from "@/lib/transactions";

const MAX_LABEL_LENGTH = 40;

export function CategoryDialog({
  open,
  onOpenChange,
  mode,
  type,
  initial,
  existingLabels,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  type: TransactionType;
  initial?: CustomCategory;
  existingLabels: string[];
  onSubmit: (input: {
    label: string;
    iconKey: string;
    type: TransactionType;
  }) => void;
}) {
  const [label, setLabel] = React.useState(initial?.label ?? "");
  const [iconKey, setIconKey] = React.useState(
    initial?.iconKey ?? DEFAULT_CATEGORY_ICON,
  );
  const [categoryType, setCategoryType] = React.useState<TransactionType>(
    initial?.type ?? type,
  );

  function handleSubmit() {
    const trimmed = label.trim();

    if (!trimmed) {
      toast.error("Enter a category name");
      return;
    }

    const duplicate = existingLabels.some(
      (existing) => existing.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      toast.error(`A category named "${trimmed}" already exists`);
      return;
    }

    onSubmit({ label: trimmed, iconKey, type: categoryType });
    onOpenChange(false);
  }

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
          {/* The header previews the category: its icon and name, live. */}
          <FormHeader
            icon={React.createElement(getCategoryIconByKey(iconKey))}
            title={mode === "create" ? `New ${categoryType} category` : "Edit category"}
            hint={label.trim() ? `“${label.trim()}” shows when you add ${categoryType === "income" ? "income" : "an expense"}` : "It shows up when you add a transaction"}
          />

          <FormGroup>
            <FormRow label="Name" htmlFor="category-name">
              <FormRowInput
                id="category-name"
                value={label}
                maxLength={MAX_LABEL_LENGTH}
                placeholder="e.g. Gym"
                autoFocus={mode === "create"}
                onChange={(event) => setLabel(event.target.value)}
              />
            </FormRow>
            <FormRow label="Type">
              <FormSegment
                label="Category type"
                value={categoryType}
                onChange={setCategoryType}
                options={[
                  { value: "expense", label: "Expense" },
                  { value: "income", label: "Income" },
                ]}
              />
            </FormRow>
          </FormGroup>

          <FormGroup>
            <FormRow label="Icon" below={<IconPicker value={iconKey} onChange={setIconKey} />} />
          </FormGroup>

          <FormSubmit>{mode === "create" ? "Add category" : "Save changes"}</FormSubmit>
        </form>
      </DialogContent>
    </Dialog>
  );
}
