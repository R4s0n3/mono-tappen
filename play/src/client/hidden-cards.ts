const HIDDEN_KEY = "tappen.hiddenCards";
const DEVICE_KEY = "tappen.reportDevice";
const DEVICE_ID = /^[A-Za-z0-9_-]{8,64}$/;

export const HIDDEN_EVENT = "tappen-card-hidden";

type Kv = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function browserStorage(): Kv | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readHiddenCardIds(storage: Kv): string[] {
  try {
    const raw = storage.getItem(HIDDEN_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0).slice(-500);
  } catch {
    return [];
  }
}

export function hideCardLocally(storage: Kv, cardId: string): string[] {
  const next = readHiddenCardIds(storage).filter((id) => id !== cardId);
  if (cardId) next.push(cardId);
  const capped = next.slice(-500);
  storage.setItem(HIDDEN_KEY, JSON.stringify(capped));
  return capped;
}

export function readOrCreateDeviceId(storage: Kv, createId: () => string): string {
  const existing = storage.getItem(DEVICE_KEY)?.trim() ?? "";
  if (DEVICE_ID.test(existing)) return existing;
  const created = createId();
  const safe = DEVICE_ID.test(created) ? created : `device${created.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32)}`;
  storage.setItem(DEVICE_KEY, safe);
  return safe;
}

export function hiddenCardIdsOnThisDevice(): string[] {
  const storage = browserStorage();
  if (!storage) return [];
  try {
    return readHiddenCardIds(storage);
  } catch {
    return [];
  }
}

export function hideCardOnThisDevice(cardId: string): void {
  const storage = browserStorage();
  if (!storage || !cardId) return;
  try {
    hideCardLocally(storage, cardId);
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent(HIDDEN_EVENT, { detail: cardId }));
}

export function reportDeviceId(): string | undefined {
  const storage = browserStorage();
  if (!storage) return undefined;
  try {
    return readOrCreateDeviceId(storage, () => crypto.randomUUID());
  } catch {
    return undefined;
  }
}
