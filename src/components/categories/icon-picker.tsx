"use client";

import {
  CATEGORY_ICON_KEYS,
  getCategoryIconByKey,
} from "@/lib/category-icons";
import { cn } from "@/lib/utils";

export function IconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="grid max-h-52 grid-cols-6 gap-1.5 overflow-y-auto sm:grid-cols-8">
      {CATEGORY_ICON_KEYS.map((key) => {
        const Icon = getCategoryIconByKey(key);
        const selected = key === value;
        return (
          <button
            key={key}
            type="button"
            aria-label={key}
            aria-pressed={selected}
            onClick={() => onChange(key)}
            className={cn(
              "press press-icon flex aspect-square items-center justify-center rounded-[0.8rem]",
              selected
                ? "bg-[#d9531a]/22 text-[#ffd0b8] ring-1 ring-[#f0956a]/50 ring-inset"
                : "bg-white/5 text-white/65 hover:bg-white/8 hover:text-white",
            )}
          >
            <Icon className="size-[1.1rem]" />
          </button>
        );
      })}
    </div>
  );
}
