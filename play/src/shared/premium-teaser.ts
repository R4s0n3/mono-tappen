/**
 * Subtle Premium notes. One short line at a spot where a real Premium
 * feature is on screen. Premium owners never see them. A dismissal lasts
 * for this browser session only, and only for that spot.
 *
 * Play on the web links to the existing hub purchase page.
 * The iOS shell links to the in-app StoreKit screen, never to a shop URL.
 */

export const premiumTeaserSpots = ["skin-preview", "locked-save", "account", "account-guest"] as const;

export type PremiumTeaserSpot = (typeof premiumTeaserSpots)[number];

export const premiumTeaserCopy = {
  skinPreview: "Premium saves this look.",
  lockedSave: "Saving this look is part of Premium.",
  account: "Premium includes your own card skins and the Premium card skin.",
  accountSkins: "Premium lets you save your own card skins.",
  action: "Get Premium",
  dismiss: "Not now",
  unavailable: "Premium could not be opened just now.",
  statusUnknown: "Could not check Premium just now.",
} as const;

/** In-app StoreKit screen. No shop or checkout URL. */
export const iosPremiumPath = "/account?premium=open";

const STORAGE_KEY = "tappen.premiumTeaser.dismissed";

export type TeaserStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function premiumTeaserVisible(input: {
  premium: boolean | null;
  dismissed: readonly string[];
  spot: PremiumTeaserSpot;
}): boolean {
  if (input.premium !== false) return false;
  return !input.dismissed.includes(input.spot);
}

export function premiumTeaserMessage(spot: PremiumTeaserSpot, ownsPremiumSkin = false): string {
  if (spot === "skin-preview") return premiumTeaserCopy.skinPreview;
  if (spot === "locked-save") return premiumTeaserCopy.lockedSave;
  return ownsPremiumSkin ? premiumTeaserCopy.accountSkins : premiumTeaserCopy.account;
}

/**
 * The skin builder shows the preview note first. Tapping a locked save
 * opens the second note only after the preview note is already gone, so
 * the two never stack.
 */
export function skinBuilderTeaserSpot(input: {
  premium: boolean | null;
  dismissed: readonly string[];
  askedToSave: boolean;
}): PremiumTeaserSpot | null {
  if (input.premium !== false) return null;
  if (premiumTeaserVisible({ premium: false, dismissed: input.dismissed, spot: "skin-preview" })) {
    return "skin-preview";
  }
  if (
    input.askedToSave &&
    premiumTeaserVisible({ premium: false, dismissed: input.dismissed, spot: "locked-save" })
  ) {
    return "locked-save";
  }
  return null;
}

/**
 * The account purchase screen stays closed after "Not now".
 * Opening it from another teaser (`asked`) shows it again.
 * A Premium owner never sees it, even if they asked.
 */
export function accountOfferVisible(input: {
  premium: boolean | null;
  dismissed: readonly string[];
  asked: boolean;
  closed: boolean;
}): boolean {
  if (input.premium !== false || input.closed) return false;
  if (input.asked) return true;
  return premiumTeaserVisible({ premium: false, dismissed: input.dismissed, spot: "account" });
}

function isSpot(value: unknown): value is PremiumTeaserSpot {
  return typeof value === "string" && (premiumTeaserSpots as readonly string[]).includes(value);
}

export function readDismissedTeasers(storage: Pick<TeaserStorage, "getItem">): PremiumTeaserSpot[] {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSpot);
  } catch {
    return [];
  }
}

/**
 * Opening session storage can throw before any read or write. Callers pass
 * a fallback store so a blocked browser still keeps dismissals in memory.
 */
export function acquireTeaserStorage(open: () => TeaserStorage, fallback: TeaserStorage): TeaserStorage {
  try {
    return open();
  } catch {
    return fallback;
  }
}

export function dismissPremiumTeaser(
  storage: TeaserStorage,
  spot: PremiumTeaserSpot,
  remembered: readonly string[] = [],
): PremiumTeaserSpot[] {
  const next: PremiumTeaserSpot[] = [];
  for (const item of [...remembered, ...readDismissedTeasers(storage), spot]) {
    if (isSpot(item) && !next.includes(item)) next.push(item);
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode can refuse session storage. The caller still hides the note.
  }
  return next;
}

export function premiumTeaserText(): string {
  return Object.values(premiumTeaserCopy).join("\n");
}
