"use client";

import { ArrowLeftRight, CalendarDays } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { AmountInput } from "@/components/ui/amount-input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  FormAmount,
  FormGroup,
  FormHeader,
  FormRow,
  FormRowInput,
  FormSubmit,
} from "@/components/ui/form-sheet";
import type { TransferInput } from "@/hooks/use-accounts";
import { AccountIcon } from "@/components/accounts/account-icon";
import { MAX_NOTE_LENGTH, type Account } from "@/lib/accounts";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

/** A date as "YYYY-MM-DD" in local time (toISOString would use UTC). */
function toLocalDateInput(time: number) {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The picked day at the current time of day, so same-day transfers keep their order. */
function fromLocalDateInput(value: string) {
  const day = new Date(`${value}T00:00:00`);
  const now = new Date();
  day.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  return day.getTime();
}

function AccountChips({
  label,
  accounts,
  balances,
  value,
  disabledId,
  onChange,
}: {
  label: string;
  accounts: Account[];
  balances: Record<string, number>;
  value: string;
  disabledId?: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {accounts.map((account) => {
        const selected = account.id === value;
        return (
          <button
            key={account.id}
            type="button"
            disabled={account.id === disabledId}
            onClick={() => onChange(account.id)}
            aria-pressed={selected}
            className={cn(
              "press flex h-8 items-center gap-1.5 rounded-full pr-3 pl-1 text-[12.5px] disabled:opacity-30",
              selected ? "bg-white text-[#170905]" : "bg-white/7 text-white/75 hover:text-white",
            )}
          >
            <AccountIcon account={account} className="size-6" iconClassName="size-3.5" />
            <span className="max-w-24 truncate">{account.name}</span>
            <span className={cn("text-[11px] tabular-nums", selected ? "text-[#170905]/50" : "text-white/40")}>
              {(balances[account.id] ?? 0) < 0 && "−"}
              {formatCurrency(balances[account.id] ?? 0)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Moves money between two accounts. A transfer only shifts balances; it is
 * never income or expense, so totals and savings don't move.
 */
export function TransferDialog({
  open,
  onOpenChange,
  accounts,
  balances,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  balances: Record<string, number>;
  onSubmit: (input: TransferInput) => void;
}) {
  const [fromId, setFromId] = React.useState(accounts[0]?.id ?? "");
  const [toId, setToId] = React.useState(accounts[1]?.id ?? "");
  const [amount, setAmount] = React.useState("");
  const [today] = React.useState(() => toLocalDateInput(Date.now()));
  const [date, setDate] = React.useState(today);
  const [note, setNote] = React.useState("");

  function handleFrom(id: string) {
    setFromId(id);
    // Picking the current destination as the source swaps the two.
    if (id === toId) setToId(fromId);
  }

  function handleSubmit() {
    if (!fromId || !toId || fromId === toId) {
      toast.error("Pick two different accounts");
      return;
    }
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0) {
      toast.error("Enter an amount");
      return;
    }
    onSubmit({
      fromAccountId: fromId,
      toAccountId: toId,
      amount: value,
      createdAt: date && date !== today ? fromLocalDateInput(date) : Date.now(),
      note,
    });
    onOpenChange(false);
  }

  const from = accounts.find((a) => a.id === fromId);
  const to = accounts.find((a) => a.id === toId);
  const value = Number(amount) || 0;
  const fromAfter = from ? (balances[from.id] ?? 0) - value : 0;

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
            icon={<ArrowLeftRight />}
            title="Transfer"
            hint="Moves money between accounts; not income or spending"
          />

          <FormAmount
            caption={
              from && to
                ? `${from.name} → ${to.name}${value > 0 ? ` · ${from.name} ${fromAfter < 0 ? "−" : ""}${formatCurrency(fromAfter)} after` : ""}`
                : undefined
            }
          >
            <AmountInput
              variant="ember"
              value={amount}
              onChange={setAmount}
              onSubmit={handleSubmit}
              label="Amount"
              autoFocus
              className="text-[3rem]/none font-light tracking-[-0.035em]"
            />
          </FormAmount>

          <FormGroup>
            <FormRow
              label="From"
              below={<AccountChips label="From" accounts={accounts} balances={balances} value={fromId} onChange={handleFrom} />}
            >
              {from?.name}
            </FormRow>
            <FormRow
              label="To"
              below={
                <AccountChips
                  label="To"
                  accounts={accounts}
                  balances={balances}
                  value={toId}
                  disabledId={fromId}
                  onChange={setToId}
                />
              }
            >
              {to?.name}
            </FormRow>
          </FormGroup>

          <FormGroup>
            {/* A friendly label, with the real date input laid invisibly over it. */}
            <FormRow label="Date" htmlFor="transfer-date">
              <span className="relative flex items-center gap-1.5">
                <CalendarDays className="size-4 text-white/40" />
                {date === today
                  ? "Today"
                  : new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                <input
                  id="transfer-date"
                  type="date"
                  value={date}
                  max={today}
                  onChange={(event) => event.target.value && setDate(event.target.value)}
                  className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [color-scheme:dark]"
                />
              </span>
            </FormRow>
            <FormRow label="Note" htmlFor="transfer-note">
              <FormRowInput
                id="transfer-note"
                value={note}
                maxLength={MAX_NOTE_LENGTH}
                placeholder="Optional"
                onChange={(event) => setNote(event.target.value)}
              />
            </FormRow>
          </FormGroup>

          <FormSubmit>Transfer</FormSubmit>
        </form>
      </DialogContent>
    </Dialog>
  );
}
