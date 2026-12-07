// @ts-check
// Copied in play/src/shared/decks.js and hub/src/shared/decks.js.
// Coolify builds each app from its own folder, so these copies stay identical.
/**
 * Private decks. A free account keeps one deck of 20 cards. Premium
 * (Subscription.status === "active", same flag as own skins) keeps unlimited
 * decks of 99 cards. Decks are private to the owner. A deck may mix the
 * owner's cards, starred public cards, and official Tappen cards, including
 * adult cards. Removed and hidden cards stay out of play.
 */

export const FREE_DECK_LIMIT = 1;
export const FREE_DECK_CARDS = 20;
export const PREMIUM_DECK_CARDS = 99;
export const DECK_NAME_MAX = 40;
export const CARD_TEXT_MAX = 69;

export const TAPPEN_AUTHOR_NAME = "Tappen";
export const TAPPEN_AUTHOR_EMAIL = "admio@tappen.app";

export const deckCopy = {
  deckLimit: "Premium unlocks more decks.",
  premiumCards: "Premium fits 99 cards in a deck.",
  full: "This deck is full.",
  name: "Give your deck a name.",
  missing: "That deck is not on this account.",
  cards: "One of those cards cannot go in this deck.",
  look: "That look is not on this account.",
  lookPremium: "Premium lets you put a look on a deck.",
  question: "Write a question first.",
  cardMissing: "That card is not on this account.",
  skin: "The default skin is missing.",
};

/**
 * Same check as own skins and the StoreKit grant.
 * @param {string | null | undefined} status
 */
export function isPremiumStatus(status) {
  return status === "active";
}

/**
 * @param {boolean} premium
 */
export function cardLimit(premium) {
  return premium ? PREMIUM_DECK_CARDS : FREE_DECK_CARDS;
}

/**
 * @param {{ premium: boolean, activeDeckCount: number, cardCount: number, isUpdate: boolean }} input
 * @returns {{ ok: true } | { ok: false, code: "deck-limit" | "card-limit" | "card-cap", trpc: "FORBIDDEN" | "BAD_REQUEST", message: string }}
 */
export function planDeckWrite(input) {
  if (!input.isUpdate && !input.premium && input.activeDeckCount >= FREE_DECK_LIMIT) {
    return { ok: false, code: "deck-limit", trpc: "FORBIDDEN", message: deckCopy.deckLimit };
  }
  const limit = cardLimit(input.premium);
  if (!Number.isInteger(input.cardCount) || input.cardCount < 0) {
    return { ok: false, code: "card-limit", trpc: "BAD_REQUEST", message: deckCopy.cards };
  }
  if (input.cardCount > limit) {
    if (input.premium) return { ok: false, code: "card-cap", trpc: "BAD_REQUEST", message: deckCopy.full };
    return { ok: false, code: "card-limit", trpc: "FORBIDDEN", message: deckCopy.premiumCards };
  }
  return { ok: true };
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeDeckName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > DECK_NAME_MAX) return null;
  return name;
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeCardText(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < 1 || text.length > CARD_TEXT_MAX) return null;
  return text;
}

/**
 * Drops duplicates and keeps the first occurrence. Returns null when an id is unusable.
 * @param {unknown} value
 * @returns {string[] | null}
 */
export function uniqueCardIds(value) {
  if (!Array.isArray(value)) return null;
  /** @type {string[]} */
  const ids = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== "string") return null;
    const id = item.trim();
    if (id.length < 1 || id.length > 64) return null;
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/**
 * @param {unknown} author
 */
export function isOfficialAuthor(author) {
  if (!author || typeof author !== "object") return false;
  const row = /** @type {{ name?: unknown, email?: unknown, emailVerified?: unknown }} */ (author);
  const name = typeof row.name === "string" ? row.name.trim().toLowerCase() : "";
  const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
  return name === TAPPEN_AUTHOR_NAME.toLowerCase() && email === TAPPEN_AUTHOR_EMAIL && row.emailVerified != null;
}

/**
 * Cards the owner may attach. Their own clear cards, starred public cards, and official public cards.
 * Adult cards are allowed. Hidden and removed cards are not.
 * @param {{ authorId: string, visible: string, moderation: string, nsfw?: boolean, starred: boolean, official: boolean }} card
 * @param {string} ownerId
 */
export function isAddableDeckCard(card, ownerId) {
  if (card.moderation !== "CLEAR") return false;
  if (card.authorId === ownerId) return true;
  if (card.visible !== "PUBLIC") return false;
  return card.official === true || card.starred === true;
}

/**
 * Cards a room or a solo game draws from this deck.
 * Public cards in the deck play, including adult ones.
 * The owner's own non public cards play, including adult ones.
 * Hidden and removed cards do not. Someone else's non public cards do not.
 * @param {{ authorId: string, visible: string, moderation: string, nsfw?: boolean }} card
 * @param {string} ownerId
 */
export function isPlayableDeckCard(card, ownerId) {
  if (card.moderation !== "CLEAR") return false;
  if (card.visible === "PUBLIC") return true;
  return card.authorId === ownerId;
}

/**
 * Prisma filter with the same rules as isPlayableDeckCard.
 * Adult is not filtered: a private deck may draw those cards.
 * Literal unions stay narrow so Prisma accepts the filter.
 * @param {string} ownerId
 * @returns {{ moderation: "CLEAR", OR: [{ visible: "PUBLIC" }, { authorId: string }] }}
 */
export function playableDeckCardWhere(ownerId) {
  return {
    moderation: "CLEAR",
    OR: [{ visible: "PUBLIC" }, { authorId: ownerId }],
  };
}

/**
 * Private and adult cards play only when the room host owns the deck.
 * hostUserId is the host player's account, not the player row.
 * @param {string | null | undefined} hostUserId
 * @param {string | null | undefined} creatorId
 */
export function hostOwnsDeck(hostUserId, creatorId) {
  return typeof hostUserId === "string" && hostUserId.length > 0 && hostUserId === creatorId;
}

/**
 * Deck owners can read their own cards. Everyone else can read a card only
 * while it is public and clear. Hidden, removed, and someone else's private
 * cards keep their place in the deck without their text.
 * @param {{ authorId: string, visible: string, moderation: string }} card
 * @param {string} viewerId
 */
export function viewerCanReadCard(card, viewerId) {
  if (card.authorId === viewerId) return true;
  return card.visible === "PUBLIC" && card.moderation === "CLEAR";
}

/**
 * True when a night with this deck can draw an adult card.
 * @param {readonly { authorId: string, visible: string, moderation: string, nsfw?: boolean }[]} cards
 * @param {string} ownerId
 */
export function deckShowsAdult(cards, ownerId) {
  return cards.some((card) => card.nsfw === true && isPlayableDeckCard(card, ownerId));
}

/**
 * Deck look wins. Otherwise the host's equipped look. Otherwise the card keeps its shop skin.
 * @param {unknown} deckPlaySkin
 * @param {unknown} hostPlaySkin
 */
export function pickRoomPlaySkin(deckPlaySkin, hostPlaySkin) {
  if (deckPlaySkin) return deckPlaySkin;
  if (hostPlaySkin) return hostPlaySkin;
  return null;
}
