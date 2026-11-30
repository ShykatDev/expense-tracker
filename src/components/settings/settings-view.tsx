"use client";

import {
  Database,
  Repeat,
  RotateCw,
  Trash2,
  Smartphone,
  Vibrate,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { AccountsSection } from "@/components/accounts/accounts-section";
import { AccountCard, ProfileHeroBody } from "@/components/auth/account-card";
import { useAccounts } from "@/components/accounts/accounts-provider";
import { useCategories } from "@/components/categories/categories-provider";
import { useTransactions } from "@/components/dashboard/transactions-provider";
import { useGoals } from "@/components/goals/goals-provider";
import { useRecurring } from "@/components/recurring/recurring-provider";
import { ExpandableSheet } from "@/components/layout/expandable-sheet";
import {
  AppHero,
  HeroCard,
  HeroStat,
  SheetSection,
} from "@/components/layout/app-shell";
import { SettingsList, SettingsRow } from "@/components/settings/settings-row";
import { DeleteAccountBlock } from "@/components/settings/delete-account";
import { InstallGuideDialog } from "@/components/settings/install-guide-dialog";
import { useTargets } from "@/components/targets/targets-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HoldButton } from "@/components/ui/hold-button";
import { Switch } from "@/components/ui/switch";
import { deleteAllAccountsAction } from "@/app/actions/accounts";
import { deleteAllCategoriesAction } from "@/app/actions/categories";
import { deleteAllGoalsAction } from "@/app/actions/goals";
import { deleteAllRecurringAction } from "@/app/actions/recurring";
import { deleteAllTargetsAction } from "@/app/actions/targets";
import { deleteAllTransactionsAction } from "@/app/actions/transactions";
import { clearGoalImages } from "@/lib/goal-images";
import {
  haptic,
  hapticsEnabled,
  setHapticsEnabled,
  subscribeHapticsSetting,
} from "@/lib/haptics";

/** Every key this app writes starts with this, so a reset can find them all. */
const STORAGE_PREFIX = "expense-tracker:";


function clearAllData() {
  const keys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
  }
  for (const key of keys) window.localStorage.removeItem(key);
}

export function SettingsView({
  authEnabled = false,
  synced = false,
}: {
  /** Google sign-in is configured, so the account card can sign in. */
  authEnabled?: boolean;
  /** Data lives in Neon (signed in, not a guest who skipped sign-in). */
  synced?: boolean;
}) {
  const router = useRouter();
  const { transactions } = useTransactions();
  const { categories } = useCategories();
  const { goals } = useGoals();
  const { rules: recurringRules, due: recurringDue } = useRecurring();
  const { targets } = useTargets();
  const { accounts, transfers } = useAccounts();

  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const customCategoryCount = categories.income.length + categories.expense.length;


  const [reloading, setReloading] = React.useState(false);

  // The preference lives in this device's localStorage (on until turned off).
  const haptics = React.useSyncExternalStore(subscribeHapticsSetting, hapticsEnabled, () => true);

  function handleHapticsChange(next: boolean) {
    setHapticsEnabled(next);
    // A sample, so turning it on says what it feels like.
    if (next) haptic("success");
  }
  const [installOpen, setInstallOpen] = React.useState(false);

  // An installed web app has no browser reload button or pull-to-refresh,
  // so this is the way to pick up a new version. Data lives in
  // localStorage, so it survives the reload. It starts over on the
  // homepage, like a fresh launch.
  function handleReload() {
    setReloading(true);
    window.location.replace("/");
  }

  const [resetting, setResetting] = React.useState(false);

  async function handleReset() {
    setResetting(true);
    // Synced data lives on the server: clear it there first, and stop if that
    // fails so the local copy isn't wiped while the account still has data.
    if (synced) {
      try {
        // Goals before anything else they might reference; the rest in parallel.
        await deleteAllGoalsAction();
        await Promise.all([
          deleteAllTransactionsAction(),
          deleteAllAccountsAction(),
          deleteAllCategoriesAction(),
          deleteAllTargetsAction(),
          deleteAllRecurringAction(),
        ]);
      } catch {
        toast.error("Couldn’t reach the server, so nothing was deleted. Try again.");
        setResetting(false);
        return;
      }
    }
    clearAllData();
    // Every provider holds its data in memory and only writes on change, so a
    // full reload is what guarantees nothing old is written back. Goal photos
    // live in IndexedDB, so wait for them to be cleared first.
    clearGoalImages()
      .catch(() => {})
      .finally(() => window.location.replace("/"));
  }

  // How long you've been tracking: from the oldest entry to now.
  const trackingMonths = React.useMemo(() => {
    if (transactions.length === 0) return 0;
    const oldest = transactions.reduce((min, t) => Math.min(min, t.createdAt), Infinity);
    const from = new Date(oldest);
    const now = new Date();
    return (now.getFullYear() - from.getFullYear()) * 12 + (now.getMonth() - from.getMonth()) + 1;
  }, [transactions]);

  return (
    <>
      <ExpandableSheet
        hint="Swipe up for more settings"
        hero={
          <AppHero
            eyebrow="Settings"
            title="Pulse"
            body={
              <div className="flex flex-col items-center">
                <ProfileHeroBody authEnabled={authEnabled} synced={synced} />
                <button
                  type="button"
                  onClick={() => setInstallOpen(true)}
                  className="press mt-3 flex h-8 items-center gap-1.5 rounded-full bg-[#d9531a]/14 pr-3.5 pl-3 text-xs text-[#ffd0b8] ring-1 ring-[#f0956a]/25 ring-inset"
                >
                  <Smartphone className="size-3.5" />
                  Install app
                </button>
              </div>
            }
          >
            <HeroCard>
              <dl className="grid grid-cols-3">
                <HeroStat label="Entries" first>
                  <span>{transactions.length.toLocaleString("en-US")}</span>
                </HeroStat>
                <HeroStat label="Accounts">
                  <span>{accounts.length}</span>
                </HeroStat>
                <HeroStat label="Tracking">
                  <span>{trackingMonths}</span>
                  <span className="hero-figure-sign ml-1">{trackingMonths === 1 ? "month" : "months"}</span>
                </HeroStat>
              </dl>
            </HeroCard>
          </AppHero>
        }
        peek={() => (
          <div className="flex flex-col gap-2">
            <AccountCard authEnabled={authEnabled} />
            <p className="px-1 text-xs leading-relaxed text-white/45">
              {synced
                ? "Your data syncs across your devices. Goal photos stay on this device for now."
                : "Everything is kept in this browser only — nothing is uploaded."}
            </p>
          </div>
        )}
        details={
          <>
            <AccountsSection />

            <SheetSection title="Recurring" subtitle="Rent, salary and bills you set up once">
              <SettingsList>
                <SettingsRow
                  icon={Repeat}
                  label="Recurring transactions"
                  description={
                    recurringRules.length === 0
                      ? "Nothing set up yet"
                      : `${recurringRules.length} ${recurringRules.length === 1 ? "rule" : "rules"}${recurringDue.length ? ` · ${recurringDue.length} due` : ""}`
                  }
                  onClick={() => router.push("/recurring")}
                />
              </SettingsList>
            </SheetSection>

            <SheetSection title="App" subtitle="How Pulse feels on this device">
              <SettingsList>
                <label className="cursor-pointer">
                  <SettingsRow
                    icon={Vibrate}
                    label="Haptics"
                    description="A light tap for swipes, saves and warnings"
                    trailing={<Switch checked={haptics} onCheckedChange={handleHapticsChange} />}
                  />
                </label>
                <SettingsRow
                  icon={Smartphone}
                  label="Install app"
                  description="Add Pulse to your home screen"
                  onClick={() => setInstallOpen(true)}
                />
                <SettingsRow
                  icon={RotateCw}
                  label={reloading ? "Reloading…" : "Reload app"}
                  description="Pick up the latest version · your data stays"
                  onClick={handleReload}
                  disabled={reloading}
                  spinning={reloading}
                />
              </SettingsList>
            </SheetSection>

            <SheetSection title="Danger zone" subtitle="Both need you to hold to confirm">
              <SettingsList>
                <SettingsRow
                  icon={Database}
                  label="Reset all data"
                  description="Delete every entry and restore the defaults"
                  danger
                  onClick={() => setConfirmOpen(true)}
                />
                {/* Only for synced users: guests have no account to delete. */}
                {synced && <DeleteAccountBlock />}
              </SettingsList>
            </SheetSection>
          </>
        }
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset all data?</DialogTitle>
            <DialogDescription>
              This deletes {transactions.length}{" "}
              {transactions.length === 1 ? "transaction" : "transactions"},{" "}
              {customCategoryCount} custom{" "}
              {customCategoryCount === 1 ? "category" : "categories"},{" "}
              {targets.length} {targets.length === 1 ? "target" : "targets"},{" "}
              {goals.length} {goals.length === 1 ? "goal" : "goals"}
              {accounts.length > 1 &&
                `, ${accounts.length - 1} extra ${accounts.length === 2 ? "account" : "accounts"}`}
              {transfers.length > 0 &&
                ` and ${transfers.length} ${transfers.length === 1 ? "transfer" : "transfers"}`}
              . This can&apos;t be undone. Press and hold the button to confirm.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            {/* Hold, not a typed word: hard to trigger by accident, one gesture. */}
            <HoldButton
              tone="amber"
              onConfirm={handleReset}
              busy={resetting}
              busyLabel="Deleting…"
              icon={<Trash2 className="size-4" />}
            >
              Hold to delete everything
            </HoldButton>
            <DialogClose render={<Button variant="outline" size="lg" />}>
              Cancel
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <InstallGuideDialog open={installOpen} onOpenChange={setInstallOpen} />
    </>
  );
}
