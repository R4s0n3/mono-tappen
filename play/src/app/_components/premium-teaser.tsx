"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import {
  acquireTeaserStorage,
  dismissPremiumTeaser,
  premiumTeaserCopy,
  premiumTeaserMessage,
  premiumTeaserVisible,
  readDismissedTeasers,
  type PremiumTeaserSpot,
  type TeaserStorage,
} from "@/shared/premium-teaser";

function memoryTeaserStorage(): TeaserStorage {
  let raw: string | null = null;
  return {
    getItem() {
      return raw;
    },
    setItem(_key, value) {
      raw = value;
    },
  };
}

/** Used only when the browser refuses to open session storage. */
const blockedSessionStorage = memoryTeaserStorage();

function teaserStorage(): TeaserStorage {
  return acquireTeaserStorage(() => window.sessionStorage, blockedSessionStorage);
}

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-tappen-sunset-500 px-4 text-sm font-bold text-tappen-blue-900 transition hover:bg-tappen-sunset-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tappen-sunset-200 disabled:cursor-not-allowed disabled:opacity-40";
const dismissClass =
  "inline-flex min-h-11 items-center justify-center px-2 text-sm font-semibold text-tappen-blue-200";

export function usePremiumTeaserSession() {
  const [dismissed, setDismissed] = useState<readonly PremiumTeaserSpot[] | null>(null);
  const dismissedRef = useRef<readonly PremiumTeaserSpot[]>([]);

  useEffect(() => {
    const initial = readDismissedTeasers(teaserStorage());
    dismissedRef.current = initial;
    setDismissed(initial);
  }, []);

  const dismiss = useCallback((spot: PremiumTeaserSpot) => {
    const next = dismissPremiumTeaser(teaserStorage(), spot, dismissedRef.current);
    dismissedRef.current = next;
    setDismissed(next);
  }, []);

  return {
    ready: dismissed !== null,
    dismissed: dismissed ?? [],
    dismiss,
  };
}

function ActionLink({ href, className, children }: { href: string; className: string; children: string }) {
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function PremiumTeaser({
  spot,
  message,
  actionLabel = premiumTeaserCopy.action,
  dismissLabel = premiumTeaserCopy.dismiss,
  actionHref,
  onAction,
  onDismiss,
  disabled = false,
  className = "",
}: {
  spot: PremiumTeaserSpot;
  message: string;
  actionLabel?: string;
  dismissLabel?: string;
  actionHref?: string | null;
  onAction?: () => void | Promise<void>;
  onDismiss: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act() {
    if (!onAction || disabled || pending) return;
    setPending(true);
    setError(null);
    try {
      await onAction();
    } catch {
      setError(premiumTeaserCopy.unavailable);
    } finally {
      setPending(false);
    }
  }

  const showButton = Boolean(onAction);
  const showLink = !showButton && Boolean(actionHref);

  return (
    <aside
      data-premium-teaser={spot}
      aria-label="Premium"
      className={`flex w-full max-w-sm flex-col items-start gap-2 rounded-2xl border border-tappen-sunset-300/60 bg-tappen-blue-800/70 px-4 py-3 text-left font-sans ${className}`}
    >
      <p className="text-sm leading-6 text-tappen-blue-50">{message}</p>
      <div className="flex flex-wrap items-center gap-2">
        {showButton ? (
          <button type="button" className={actionClass} disabled={disabled || pending} onClick={() => void act()}>
            {actionLabel}
          </button>
        ) : null}
        {showLink && actionHref ? (
          <ActionLink href={actionHref} className={actionClass}>
            {actionLabel}
          </ActionLink>
        ) : null}
        <button type="button" className={dismissClass} onClick={onDismiss}>
          {dismissLabel}
        </button>
      </div>
      {error ? <p className="text-sm leading-6 text-tappen-sunset-200">{error}</p> : null}
    </aside>
  );
}

export function AccountPremiumNote({
  premium,
  ownsPremiumSkin = false,
  actionHref,
  onAction,
  disabled = false,
  spot = "account",
}: {
  premium: boolean | null;
  ownsPremiumSkin?: boolean;
  actionHref?: string | null;
  onAction?: () => void | Promise<void>;
  disabled?: boolean;
  spot?: PremiumTeaserSpot;
}) {
  const teasers = usePremiumTeaserSession();
  if (premium === true || !teasers.ready) return null;
  if (!premiumTeaserVisible({ premium, dismissed: teasers.dismissed, spot })) return null;
  return (
    <PremiumTeaser
      spot={spot}
      message={premiumTeaserMessage(spot, ownsPremiumSkin)}
      actionHref={onAction ? null : actionHref}
      onAction={onAction}
      disabled={disabled}
      onDismiss={() => teasers.dismiss(spot)}
    />
  );
}
