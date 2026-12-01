"use client";

import { Check, ChevronRight } from "lucide-react";
import * as React from "react";

import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/*
 * The pieces every add/edit form sheet is built from (inside
 * `<DialogContent glass>`): a header with the form's icon and title, the
 * amount on its own, settings-style grouped rows, and one wide submit.
 */

/** Icon tile, title and a one-line hint; leaves room for the close button. */
export function FormHeader({
  icon,
  title,
  hint,
  tileClassName,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: React.ReactNode;
  /** Overrides the tile's look, e.g. a bank's own colour. */
  tileClassName?: string;
}) {
  return (
    <div className="flex items-center gap-3 pr-12 pl-1">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-[0.8rem] bg-[#d9531a]/16 text-[#ffd0b8] ring-1 ring-[#f0956a]/28 ring-inset [&_svg]:size-[1.1rem]",
          tileClassName,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <DialogTitle className="truncate text-[17px] font-medium">{title}</DialogTitle>
        {hint && (
          <DialogDescription className="truncate text-xs text-white/55">{hint}</DialogDescription>
        )}
      </div>
    </div>
  );
}

/** The amount, large and centred, with one quiet line under it. */
export function FormAmount({ children, caption }: { children: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 py-1">
      {children}
      {caption && <p className="text-center text-xs text-white/55">{caption}</p>}
    </div>
  );
}

/** A rounded group of rows with hairlines between them. */
export function FormGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col divide-y divide-white/7 rounded-[1.25rem] bg-white/6 ring-1 ring-white/7 ring-inset",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One row: the label on the left, the value (text, a control or an input)
 * on the right. A row with `onClick` is a button with a chevron. `below`
 * holds an inline picker under the row. The row being typed in gets a
 * thin ember marker on its left edge.
 */
export function FormRow({
  label,
  children,
  onClick,
  below,
  placeholder = false,
  htmlFor,
}: {
  label: string;
  children?: React.ReactNode;
  onClick?: () => void;
  below?: React.ReactNode;
  /** Dims the value: nothing chosen yet. */
  placeholder?: boolean;
  /** Ties the label to an input in the row. */
  htmlFor?: string;
}) {
  const value = (
    <span
      className={cn(
        "ml-auto flex min-w-0 items-center justify-end gap-1.5 text-right text-sm",
        placeholder ? "text-white/40" : "text-white",
      )}
    >
      {children}
      {onClick && <ChevronRight className="size-4 shrink-0 text-white/35" />}
    </span>
  );
  const rowClass =
    "flex min-h-[3.1rem] w-full items-center gap-3 px-3.5 text-left";
  const labelEl = htmlFor ? (
    <label htmlFor={htmlFor} className="shrink-0 text-sm text-white/60">
      {label}
    </label>
  ) : (
    <span className="shrink-0 text-sm text-white/60">{label}</span>
  );
  // The focus marker sits on the wrapper, which takes the group's corner
  // radius when it's the first or last row, so the marker curves with it.
  return (
    <div className="first:rounded-t-[1.25rem] last:rounded-b-[1.25rem] focus-within:shadow-[inset_1.5px_0_0_rgba(240,122,58,0.85)]">
      {onClick ? (
        <button type="button" onClick={onClick} className={cn("press [--press-to:0.99]", rowClass)}>
          {labelEl}
          {value}
        </button>
      ) : (
        <div className={rowClass}>
          {labelEl}
          {value}
        </div>
      )}
      {below && <div className="px-3.5 pb-3.5">{below}</div>}
    </div>
  );
}

/**
 * A text input that sits on the right of a `FormRow`. The small right padding
 * keeps the caret off the last character: right-aligned text otherwise sits
 * flush against the edge and iOS draws the caret on top of it. Autofill is
 * off by default so a "Name" row doesn't offer your contact card.
 */
export const FormRowInput = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  function FormRowInput({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        autoComplete="off"
        className={cn(
          "w-full min-w-0 bg-transparent pr-1 text-right text-sm text-white outline-none placeholder:text-white/35",
          className,
        )}
        {...props}
      />
    );
  },
);

/** A small segmented switch for a row (Monthly / Weekly / Yearly, …). */
export function FormSegment<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <span role="group" aria-label={label} className="inline-flex rounded-full bg-black/25 p-[3px]">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "press rounded-full px-3 py-2 text-xs capitalize transition-colors duration-200",
              on ? "toggle-on" : "text-white/60 hover:text-white",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </span>
  );
}

/** The one wide white action at the bottom of a form. */
export function FormSubmit({
  children,
  className,
  icon = true,
  ...props
}: React.ComponentProps<"button"> & { icon?: boolean }) {
  return (
    <button
      type="submit"
      className={cn(
        "press [--press-to:0.98] mt-1 flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-medium text-[#170905] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.9)] disabled:bg-white/12 disabled:text-white/40 disabled:shadow-none",
        className,
      )}
      {...props}
    >
      {icon && <Check className="size-4" strokeWidth={2.5} />}
      {children}
    </button>
  );
}
