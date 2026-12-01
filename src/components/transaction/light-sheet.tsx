"use client";

import { X } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * The bottom sheet on the entry screen (category and account pickers), in
 * the same ember glass as the app's dialogs. Hand-rolled: it slides up over
 * the keyboard-driven entry screen without the Drawer's swipe machinery.
 */
export function LightSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onOpenChange(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 transition-[visibility] duration-300",
        open ? "visible" : "invisible",
      )}
      aria-hidden={!open}
    >
      <div
        className={cn(
          "absolute inset-0 bg-[#080302]/70 transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0",
        )}
        onClick={() => onOpenChange(false)}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "absolute inset-x-0 bottom-[max(var(--keyboard-inset,0px),calc(0px-var(--app-gap,0px)))] mx-auto flex max-h-[calc(80dvh-var(--keyboard-inset,0px))] flex-col rounded-t-[2rem] md:max-w-md bg-[radial-gradient(90%_55%_at_100%_0%,rgba(217,83,26,0.20),transparent_70%),linear-gradient(180deg,#1a110d_0%,#0e0907_55%,#090605_100%)] text-white shadow-[inset_0_1px_0_0_rgba(255,200,170,0.16),0_-20px_60px_-20px_rgba(0,0,0,0.85)] outline-none",
          "pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="flex justify-center pt-3">
          <span className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between px-6 pt-3 pb-4">
          <h2 className="text-xl font-light text-white capitalize">{title}</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="press press-icon flex size-9 items-center justify-center rounded-full bg-white/8 text-white/65 ring-1 ring-[#ffc8aa]/12 hover:bg-white/14 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
