"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { LightSheet } from "@/components/transaction/light-sheet";
import type { ResolvedCategory } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/** The light bottom sheet for picking the category on the entry screen. */
export function CategorySheet({
  open,
  onOpenChange,
  title,
  categories,
  selectedLabel,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  categories: ResolvedCategory[];
  selectedLabel: string | null;
  onSelect: (label: string) => void;
}) {
  const isBuiltinSelected = categories.some((c) => c.label === selectedLabel);
  const [custom, setCustom] = React.useState("");

  // Prefill the custom field with a label that is not one of the chips, so an
  // edited "Other"-style entry can be adjusted rather than retyped.
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setCustom(selectedLabel && !isBuiltinSelected ? selectedLabel : "");
  }

  function submitCustom(event: React.FormEvent) {
    event.preventDefault();
    const label = custom.trim();
    if (!label) return;
    onSelect(label);
  }

  return (
    <LightSheet open={open} onOpenChange={onOpenChange} title={title}>
      <div className="grid grid-cols-2 gap-2 overflow-y-auto px-6">
        {categories.map((category) => {
          const isSelected = category.label === selectedLabel;
          const Icon = category.icon;
          return (
            <button
              key={category.key}
              type="button"
              onClick={() => onSelect(category.label)}
              aria-pressed={isSelected}
              className={cn(
                "press [--press-to:0.98] flex min-w-0 items-center gap-2.5 rounded-full p-1.5 pr-4 text-left text-sm",
                isSelected
                  ? "bg-[radial-gradient(90%_90%_at_50%_0%,rgba(255,150,90,0.28),rgba(217,83,26,0.10)_65%),linear-gradient(rgba(46,18,9,0.75),rgba(46,18,9,0.75))] text-white ring-1 ring-[#ff965a]/35 ring-inset"
                  : "bg-white/5 text-white/85 ring-1 ring-white/7 ring-inset hover:bg-white/8",
              )}
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full",
                  isSelected ? "bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white" : "bg-white/8 text-[#ffd0b8]",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="truncate">{category.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submitCustom} className="flex items-center gap-2 px-6 pt-4">
        <input
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          placeholder="or type a name, e.g. burger king"
          className="h-11 min-w-0 flex-1 rounded-full bg-white/5 px-4 text-sm text-white ring-1 ring-white/8 outline-none ring-inset placeholder:text-white/40 focus:ring-[#f0956a]/40"
          aria-label="Custom category name"
        />
        <button
          type="submit"
          disabled={!custom.trim()}
          aria-label="Use custom name"
          className="press press-icon flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#170905] disabled:opacity-30"
        >
          <Check className="size-4" />
        </button>
      </form>
    </LightSheet>
  );
}
