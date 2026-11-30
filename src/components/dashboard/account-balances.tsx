"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { AccountIcon, hasAccountLogo } from "@/components/accounts/account-icon";
import { useAccounts } from "@/components/accounts/accounts-provider";
import { SheetLink, SheetSection } from "@/components/layout/app-shell";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/**
 * Where the money is right now: one glass card per account (logo and name,
 * the balance in the thin figure style, and a thin bar for its share of the
 * total) in a row that scrolls sideways, ending with "Add account". Shown
 * only once there's more than one account — with just Cash it would repeat
 * the savings figure — and leaves out accounts with a ৳0 balance. Cards
 * open Settings, where accounts and transfers are managed.
 */
export function AccountBalances() {
  const router = useRouter();
  const { accounts, balances, hasMultipleAccounts } = useAccounts();
  // Empty accounts (৳0) aren't worth a card here; they still appear where
  // they're needed (Settings, the account picker, transfers).
  const shown = accounts.filter((account) => Math.abs(balances[account.id] ?? 0) >= 0.005);
  if (!hasMultipleAccounts || shown.length === 0) return null;

  const total = shown.reduce((sum, account) => sum + (balances[account.id] ?? 0), 0);
  // Shares are of the money that's actually there (positive balances).
  const positiveTotal = shown.reduce((sum, account) => sum + Math.max(0, balances[account.id] ?? 0), 0);

  return (
    <SheetSection
      title="Accounts"
      subtitle={
        <>
          Where your money is · {total < 0 && "−"}
          {formatCurrency(total)} in total
        </>
      }
      action={<SheetLink onClick={() => router.push("/settings")}>Manage</SheetLink>}
    >
      <div
        className="-mx-3.5 overflow-x-auto px-3.5 [-ms-overflow-style:none] [scrollbar-width:none] sm:-mx-7 sm:px-7 [&::-webkit-scrollbar]:hidden"
        role="list"
        aria-label="Account balances"
      >
        <div className="flex w-max gap-2">
          {shown.map((account) => {
            const balance = balances[account.id] ?? 0;
            const negative = balance < 0;
            const share = positiveTotal > 0 && !negative ? balance / positiveTotal : 0;
            return (
              <Link
                key={account.id}
                href="/settings"
                role="listitem"
                aria-label={`${account.name}: ${negative ? "minus " : ""}${formatCurrency(balance)}`}
                className="glass-card press [--press-to:0.98] flex w-40 flex-col gap-3.5 p-3.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {hasAccountLogo(account) ? (
                    <AccountIcon account={account} className="size-7" />
                  ) : (
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-[0.55rem] bg-white/8 text-white/80">
                      <AccountIcon account={account} className="size-3.5" />
                    </span>
                  )}
                  <span className="truncate text-[13px] text-white/80">{account.name}</span>
                </span>

                <span
                  className={cn("hero-figure text-[1.45rem]", negative && "[&>span]:!bg-none [&>span]:!text-[#f58cb4]")}
                  style={{ fontWeight: 300 }}
                >
                  <span className="hero-figure-sign">{negative ? "−৳" : "৳"}</span>
                  <span>{Math.round(Math.abs(balance)).toLocaleString("en-US")}</span>
                </span>

                {negative ? (
                  <span className="text-[11px] text-[#f58cb4]/80">Overdrawn</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/8">
                      <i
                        className="accent-gradient-x block h-full rounded-full"
                        style={{ width: `${Math.max(4, share * 100)}%` }}
                      />
                    </span>
                    <span className="text-[11px] tabular-nums text-white/45">
                      {Math.round(share * 100)}%
                    </span>
                  </span>
                )}
              </Link>
            );
          })}

          <Link
            href="/settings"
            role="listitem"
            className="press [--press-to:0.98] flex w-28 flex-col items-center justify-center gap-2 rounded-3xl text-xs text-[#f9b48c] ring-1 ring-[#f0956a]/30 ring-inset [background-image:repeating-linear-gradient(135deg,rgba(240,149,106,0.05)_0_6px,transparent_6px_12px)]"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-[#d9531a]/14">
              <Plus className="size-4" />
            </span>
            Add account
          </Link>
        </div>
      </div>
    </SheetSection>
  );
}
