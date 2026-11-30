"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { LightSheet } from "@/components/transaction/light-sheet";
import { AccountIcon, hasAccountLogo } from "@/components/accounts/account-icon";
import type { Account } from "@/lib/accounts";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/** Picks which account an entry on the white entry screen goes through. */
export function AccountSheet({
  open,
  onOpenChange,
  accounts,
  balances,
  selectedId,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  balances: Record<string, number>;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <LightSheet open={open} onOpenChange={onOpenChange} title="account">
      <div className="flex flex-col gap-2 overflow-y-auto px-6">
        {accounts.map((account) => {
          const isSelected = account.id === selectedId;
          const balance = balances[account.id] ?? 0;
          return (
            <button
              key={account.id}
              type="button"
              onClick={() => onSelect(account.id)}
              aria-pressed={isSelected}
              className={cn(
                "press [--press-to:0.98] flex min-w-0 items-center gap-3 rounded-full p-1.5 pr-4 text-left text-sm",
                isSelected
                  ? "bg-[radial-gradient(90%_90%_at_50%_0%,rgba(255,150,90,0.28),rgba(217,83,26,0.10)_65%),linear-gradient(rgba(46,18,9,0.75),rgba(46,18,9,0.75))] text-white ring-1 ring-[#ff965a]/35 ring-inset"
                  : "bg-white/5 text-white/85 ring-1 ring-white/7 ring-inset hover:bg-white/8",
              )}
            >
              {hasAccountLogo(account) ? (
                <AccountIcon account={account} className="size-9" />
              ) : (
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full",
                    isSelected ? "bg-linear-to-br from-[#f08a4c] to-[#b8400f] text-white" : "bg-white/8 text-[#ffd0b8]",
                  )}
                >
                  <AccountIcon account={account} className="size-4" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{account.name}</span>
              <span
                className={cn(
                  "shrink-0 text-xs tabular-nums",
                  isSelected ? "text-white/70" : balance < 0 ? "text-rose-300" : "text-white/45",
                )}
              >
                {balance < 0 && "−"}
                {formatCurrency(balance)}
              </span>
              {isSelected && <Check className="size-4 shrink-0" />}
            </button>
          );
        })}
      </div>
    </LightSheet>
  );
}
