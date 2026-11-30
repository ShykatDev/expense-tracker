"use client";

import { LogIn, LogOut } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { SheetSection } from "@/components/layout/app-shell";
import { GoogleLogo } from "@/components/auth/google-logo";
import { clearQueryCache } from "@/components/providers/query-provider";
import { signOut, useSession } from "@/lib/auth-client";
import { clearOutbox, pendingCount } from "@/lib/offline/sync";

/**
 * The "Sign-in & sync" block in Settings (not "Account", which would read
 * like the money Accounts block below it). Always shown:
 * - signed in: the Google account, with sign out;
 * - signed out (a guest who skipped sign-in): a button to sign in;
 * - sign-in not configured on this server yet: the same row, with the
 *   button disabled, and no session request (there is no auth backend).
 */
export function AccountCard({ authEnabled }: { authEnabled: boolean }) {
  return authEnabled ? <SessionAccountCard /> : <UnavailableAccountCard />;
}

function SessionAccountCard() {
  const { data, isPending } = useSession();
  const [signingOut, setSigningOut] = React.useState(false);
  const user = data?.user;

  async function handleSignOut() {
    // Changes made offline that haven't reached the server yet would be lost.
    const waiting = pendingCount();
    if (
      waiting > 0 &&
      !window.confirm(
        `${waiting} ${waiting === 1 ? "change hasn’t" : "changes haven’t"} synced yet (you may be offline). Signing out now discards ${waiting === 1 ? "it" : "them"}. Sign out anyway?`,
      )
    ) {
      return;
    }
    setSigningOut(true);
    try {
      await signOut();
      // The next account on this device starts clean.
      clearOutbox();
      clearQueryCache();
      // A full load drops every in-memory provider and lands on /sign-in.
      window.location.replace("/sign-in");
    } catch {
      toast.error("Couldn’t sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <AccountRow
      avatar={
        isPending ? (
          <span className="block size-12 animate-pulse rounded-full bg-white/8" />
        ) : user?.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- Google avatar URL
          <img
            src={user.image}
            alt=""
            referrerPolicy="no-referrer"
            className="block size-12 rounded-full object-cover ring-2 ring-white/10"
          />
        ) : (
          <InitialAvatar letter={user?.name?.[0]?.toUpperCase() ?? "?"} />
        )
      }
      showGoogleBadge={Boolean(user)}
      title={isPending ? "Loading…" : (user?.name ?? "Not signed in")}
      subtitle={user?.email ?? (isPending ? "" : "Sign in to sync your data across devices")}
      action={
        user ? (
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-label="Sign out"
            className="press flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/6 px-3 text-xs text-white/75 ring-1 ring-white/10 ring-inset hover:bg-white/10 hover:text-white disabled:opacity-60"
          >
            <LogOut className="size-3.5" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        ) : isPending ? null : (
          <Link href="/sign-in" className={SIGN_IN_CLASS}>
            <LogIn className="size-3.5" />
            Sign in
          </Link>
        )
      }
    />
  );
}

function UnavailableAccountCard() {
  return (
    <AccountRow
      avatar={<InitialAvatar letter="?" />}
      showGoogleBadge={false}
      title="Not signed in"
      subtitle="Sign-in isn’t set up on this server yet"
      action={
        <button type="button" disabled className={SIGN_IN_CLASS}>
          <LogIn className="size-3.5" />
          Sign in
        </button>
      }
    />
  );
}

const SIGN_IN_CLASS =
  "press flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-neutral-900 disabled:pointer-events-none disabled:opacity-40";

function InitialAvatar({ letter }: { letter: string }) {
  return (
    <span className="flex size-12 items-center justify-center rounded-full bg-[#ffc2a3]/15 text-lg font-medium text-[#ffe4d6] ring-2 ring-white/10">
      {letter}
    </span>
  );
}

function AccountRow({
  avatar,
  showGoogleBadge,
  title,
  subtitle,
  action,
}: {
  avatar: React.ReactNode;
  showGoogleBadge: boolean;
  title: string;
  subtitle: string;
  action: React.ReactNode;
}) {
  return (
    <SheetSection title="Sign-in & sync">
      {/* Not the shared Card: it treats a leading <img> as a cover photo
          (no top padding, square corners), which squashed the avatar. */}
      <div className="glass-card flex items-center gap-3.5 p-4">
        <span className="relative shrink-0">
          {avatar}
          {/* Which provider this account is signed in with. */}
          {showGoogleBadge && (
            <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-white ring-2 ring-[#141518]">
              <GoogleLogo className="size-3" />
            </span>
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-white">{title}</span>
          <span className="block truncate text-xs text-white/50">{subtitle}</span>
        </span>

        {action}
      </div>
    </SheetSection>
  );
}

/**
 * Settings' hero: the person's avatar (photo, or initial in ember), name and
 * whether their data syncs. Guests and servers without sign-in get a quiet
 * "This device" version.
 */
export function ProfileHeroBody({ authEnabled, synced }: { authEnabled: boolean; synced: boolean }) {
  return authEnabled ? <SessionProfile synced={synced} /> : <Profile name="This device" synced={false} />;
}

function SessionProfile({ synced }: { synced: boolean }) {
  const { data, isPending } = useSession();
  const user = data?.user;
  return (
    <Profile
      name={isPending ? "" : (user?.name ?? "Guest")}
      image={user?.image ?? undefined}
      synced={synced && Boolean(user)}
      pending={isPending}
    />
  );
}

function Profile({
  name,
  image,
  synced,
  pending = false,
}: {
  name: string;
  image?: string;
  synced: boolean;
  pending?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      {pending ? (
        <span className="block size-16 animate-pulse rounded-full bg-white/10" />
      ) : image ? (
        // eslint-disable-next-line @next/next/no-img-element -- Google avatar URL
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className="size-16 rounded-full object-cover shadow-[0_0_0_4px_rgba(255,255,255,0.08),0_14px_30px_-12px_rgba(217,83,26,0.8)]"
        />
      ) : (
        <span className="flex size-16 items-center justify-center rounded-full bg-linear-to-br from-[#f08a4c] to-[#8f2a10] text-2xl font-light text-white shadow-[inset_0_1px_0_rgba(255,230,210,0.45),0_0_0_4px_rgba(255,255,255,0.08),0_14px_30px_-12px_rgba(217,83,26,0.8)]">
          {name.trim()[0]?.toUpperCase() ?? "?"}
        </span>
      )}
      <p className="text-xl font-light text-white">{name || "\u00a0"}</p>
      <p className="flex items-center gap-1.5 text-xs text-white/70">
        <i
          className={
            synced
              ? "size-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.7)]"
              : "size-1.5 rounded-full bg-white/50"
          }
        />
        {synced ? "Synced to your account" : "Saved on this device"}
      </p>
    </div>
  );
}
