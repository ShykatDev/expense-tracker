"use client";

import { PenLine, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { ProviderLogo } from "@/components/accounts/account-icon";
import { AmountInput } from "@/components/ui/amount-input";
import {
  FormAmount,
  FormGroup,
  FormHeader,
  FormRow,
  FormRowInput,
  FormSubmit,
} from "@/components/ui/form-sheet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AccountInput } from "@/hooks/use-accounts";
import {
  ACCOUNT_KINDS,
  ACCOUNT_PROVIDERS,
  getAccountProvider,
  type AccountProviderId,
  DEFAULT_ACCOUNT_ID,
  getAccountIcon,
  MAX_ACCOUNT_NAME_LENGTH,
  type Account,
  type AccountKind,
} from "@/lib/accounts";
import { cn } from "@/lib/utils";

/**
 * Add or edit an account: a name, what kind it is (only sets the icon) and
 * the money already in it. Editing also offers delete, which explains that
 * the account's entries move to Cash rather than vanish.
 */
export function AccountDialog({
  open,
  onOpenChange,
  initial,
  entryCount = 0,
  transferCount = 0,
  existingNames,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The account being edited; omit to create one. */
  initial?: Account;
  /** How many transactions / transfers use the edited account. */
  entryCount?: number;
  transferCount?: number;
  /** Lower-cased names of the other accounts, to prevent duplicates. */
  existingNames: string[];
  onSubmit: (input: AccountInput) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [kind, setKind] = React.useState<AccountKind>(initial?.kind ?? "mobile");
  /** The picked provider; undefined means a custom account with a kind icon. */
  const [provider, setProvider] = React.useState<AccountProviderId | undefined>(() =>
    initial ? getAccountProvider(initial)?.id : undefined,
  );

  function pickProvider(next: AccountProviderId | undefined) {
    const previous = ACCOUNT_PROVIDERS.find((p) => p.id === provider);
    const chosen = ACCOUNT_PROVIDERS.find((p) => p.id === next);
    setProvider(next);
    if (chosen) setKind(chosen.kind);
    // Fill the name from the provider unless the user typed their own
    // (e.g. "bKash personal"), which is kept.
    if (chosen && (!name.trim() || name.trim() === previous?.name)) setName(chosen.name);
    if (!chosen && previous && name.trim() === previous.name) setName("");
  }
  const [opening, setOpening] = React.useState(
    initial?.openingBalance ? String(initial.openingBalance) : "",
  );
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);

  const isCash = initial?.id === DEFAULT_ACCOUNT_ID;

  function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Enter an account name");
      return;
    }
    if (existingNames.includes(trimmed.toLowerCase())) {
      toast.error(`You already have “${trimmed}”`);
      return;
    }
    const value = opening.trim() === "" ? 0 : Number(opening);
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Enter a valid opening balance");
      return;
    }
    onSubmit({ name: trimmed, kind, provider, openingBalance: value });
    onOpenChange(false);
  }

  if (confirmingDelete && initial) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {initial.name}?</DialogTitle>
            <DialogDescription>
              {entryCount > 0
                ? `Its ${entryCount} ${entryCount === 1 ? "entry moves" : "entries move"} to Cash, so your income and spending totals stay the same.`
                : "It has no entries."}
              {transferCount > 0 &&
                ` ${transferCount} ${transferCount === 1 ? "transfer" : "transfers"} to or from it will be removed.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row-reverse">
            <Button
              variant="destructive"
              size="lg"
              onClick={() => {
                onDelete?.();
                onOpenChange(false);
              }}
            >
              <Trash2 />
              Delete account
            </Button>
            <Button variant="outline" size="lg" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const chosen = ACCOUNT_PROVIDERS.find((p) => p.id === provider);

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
          {/* The header previews the account: its logo (or kind icon) and name. */}
          <FormHeader
            icon={chosen ? <ProviderLogo provider={chosen} className="size-10" /> : React.createElement(getAccountIcon(kind))}
            tileClassName={chosen ? "bg-transparent ring-0 overflow-hidden" : undefined}
            title={initial ? "Edit account" : name.trim() || "New account"}
            hint="Somewhere your money sits, like bKash or a bank"
          />

          <FormAmount caption="Opening balance · what was in it before you started tracking">
            <AmountInput
              variant="ember"
              value={opening}
              onChange={setOpening}
              onSubmit={handleSubmit}
              label="Opening balance"
              autoFocus={!initial}
              className="text-[3rem]/none font-light tracking-[-0.035em]"
            />
          </FormAmount>

          <FormGroup>
            {/* Known providers show their real logo; "Custom" falls back to
                a kind icon. The Cash account keeps its own icon. */}
            {!isCash && (
              <FormRow
                label="Provider"
                below={
                  <div role="radiogroup" aria-label="Provider" className="grid grid-cols-5 gap-x-1 gap-y-3">
                    {ACCOUNT_PROVIDERS.map((option) => {
                      const selected = provider === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={option.name}
                          onClick={() => pickProvider(option.id)}
                          className="press flex min-w-0 flex-col items-center gap-1.5"
                        >
                          <ProviderLogo
                            provider={option}
                            className={cn(
                              "size-10 ring-offset-2 ring-offset-[#140b08] transition-shadow",
                              selected ? "ring-2 ring-[#f5a37a]" : "ring-0",
                            )}
                          />
                          <span className={cn("w-full truncate text-center text-[10px] leading-tight", selected ? "text-white" : "text-white/50")}>
                            {option.name}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={provider === undefined}
                      aria-label="Custom account"
                      onClick={() => pickProvider(undefined)}
                      className="press flex min-w-0 flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          "flex size-10 items-center justify-center rounded-full bg-white/8 text-white/80 ring-offset-2 ring-offset-[#140b08] transition-shadow",
                          provider === undefined ? "ring-2 ring-[#f5a37a]" : "ring-0",
                        )}
                      >
                        <PenLine className="size-4" />
                      </span>
                      <span className={cn("w-full truncate text-center text-[10px] leading-tight", provider === undefined ? "text-white" : "text-white/50")}>
                        Custom
                      </span>
                    </button>
                  </div>
                }
              >
                {chosen?.name ?? "Custom"}
              </FormRow>
            )}
            <FormRow label="Name" htmlFor="account-name">
              <FormRowInput
                id="account-name"
                value={name}
                maxLength={MAX_ACCOUNT_NAME_LENGTH}
                placeholder="e.g. bKash"
                onChange={(event) => setName(event.target.value)}
              />
            </FormRow>
            {/* Kind only picks the icon, so it's only asked for custom accounts. */}
            {!isCash && provider === undefined && (
              <FormRow
                label="Type"
                below={
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Account type">
                    {ACCOUNT_KINDS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setKind(option.value)}
                        aria-pressed={kind === option.value}
                        className={cn(
                          "press flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px]",
                          kind === option.value ? "toggle-on" : "bg-white/7 text-white/75 hover:text-white",
                        )}
                      >
                        <option.icon className="size-3.5" />
                        {option.label}
                      </button>
                    ))}
                  </div>
                }
              >
                {ACCOUNT_KINDS.find((option) => option.value === kind)?.label}
              </FormRow>
            )}
          </FormGroup>

          <FormSubmit>{initial ? "Save changes" : "Add account"}</FormSubmit>
          {initial && !isCash && onDelete && (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="press -mt-1 flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] text-[#f58cb4]"
            >
              <Trash2 className="size-4" />
              Delete account
            </button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
