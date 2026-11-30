"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * One row in a Settings glass list: an icon tile, the label (with an
 * optional description) and, on the right, a value, a control or a chevron.
 * A row with `onClick` is a button; `danger` turns it pink.
 */
export function SettingsRow({
  icon: Icon,
  label,
  description,
  trailing,
  onClick,
  danger = false,
  disabled = false,
  spinning = false,
}: {
  icon: LucideIcon;
  label: string;
  description?: React.ReactNode;
  /** A value, badge or control; a chevron is shown for buttons without one. */
  trailing?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Spins the icon (e.g. while reloading). */
  spinning?: boolean;
}) {
  const body = (
    <>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-[0.7rem]",
          danger ? "bg-[#f58cb4]/10 text-[#f58cb4]" : "bg-white/6 text-[#ffd0b8]",
        )}
      >
        <Icon className={cn("size-4", spinning && "animate-spin")} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[13.5px]", danger ? "text-[#f58cb4]" : "text-white")}>{label}</span>
        {description && <span className="block truncate text-xs text-white/45">{description}</span>}
      </span>
      {trailing}
      {onClick && trailing === undefined && <ChevronRight className="size-4 shrink-0 text-white/35" />}
    </>
  );
  const className = "flex w-full items-center gap-3 px-3.5 py-3 text-left";
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn("press [--press-to:0.98] disabled:opacity-60", className)}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** A glass card holding Settings rows, with hairlines between them. */
export function SettingsList({ children }: { children: React.ReactNode }) {
  return <div className="glass-card flex flex-col divide-y divide-white/5 py-0.5">{children}</div>;
}
