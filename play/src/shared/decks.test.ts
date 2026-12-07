/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { isPremiumStatus as ownSkinPremium } from "./own-skin.js";
import {
  cardLimit,
  deckCopy,
  deckShowsAdult,
  FREE_DECK_CARDS,
  FREE_DECK_LIMIT,
  isAddableDeckCard,
  isOfficialAuthor,
  isPlayableDeckCard,
  isPremiumStatus,
  normalizeCardText,
  normalizeDeckName,
  pickRoomPlaySkin,
  planDeckWrite,
  hostOwnsDeck,
  playableDeckCardWhere,
  PREMIUM_DECK_CARDS,
  uniqueCardIds,
  viewerCanReadCard,
} from "./decks.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dash = /[\u2010-\u2015\u2212-]/;

const owner = "owner";
const other = "other";

function card(overrides: Record<string, unknown> = {}) {
  return {
    authorId: other,
    visible: "PUBLIC",
    moderation: "CLEAR",
    nsfw: false,
    starred: false,
    official: false,
    ...overrides,
  };
}

describe("deck limits", () => {
  it("matches the Premium flag used by own skins", () => {
    for (const status of ["active", "canceled", "trialing", "", null, undefined]) {
      assert.equal(isPremiumStatus(status), ownSkinPremium(status));
    }
  });

  it("gives a free account one deck of 20 cards and Premium 99", () => {
    assert.equal(FREE_DECK_LIMIT, 1);
    assert.equal(cardLimit(false), FREE_DECK_CARDS);
    assert.equal(cardLimit(true), PREMIUM_DECK_CARDS);
    assert.equal(FREE_DECK_CARDS, 20);
    assert.equal(PREMIUM_DECK_CARDS, 99);
  });

  it("blocks a second free deck and counts only the cards being saved", () => {
    const second = planDeckWrite({ premium: false, activeDeckCount: 1, cardCount: 1, isUpdate: false });
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.equal(second.code, "deck-limit");
      assert.equal(second.trpc, "FORBIDDEN");
    }
    const editing = planDeckWrite({ premium: false, activeDeckCount: 1, cardCount: 20, isUpdate: true });
    assert.equal(editing.ok, true);
    const over = planDeckWrite({ premium: false, activeDeckCount: 0, cardCount: 21, isUpdate: false });
    assert.equal(over.ok, false);
    if (!over.ok) assert.equal(over.message, deckCopy.premiumCards);
  });

  it("lets Premium keep many decks and stops at 99 cards", () => {
    assert.equal(planDeckWrite({ premium: true, activeDeckCount: 8, cardCount: 99, isUpdate: false }).ok, true);
    const over = planDeckWrite({ premium: true, activeDeckCount: 0, cardCount: 100, isUpdate: true });
    assert.equal(over.ok, false);
    if (!over.ok) {
      assert.equal(over.code, "card-cap");
      assert.equal(over.trpc, "BAD_REQUEST");
    }
  });

  it("keeps player facing lines free of dashes", () => {
    for (const line of Object.values(deckCopy)) {
      assert.equal(dash.test(line), false, line);
    }
  });
});

describe("deck cards", () => {
  it("plays the owner's private and adult cards, and public adult cards", () => {
    assert.equal(isPlayableDeckCard(card({ authorId: owner, visible: "PRIVATE", nsfw: true }), owner), true);
    assert.equal(isPlayableDeckCard(card({ authorId: owner, visible: "SHARED" }), owner), true);
    assert.equal(isPlayableDeckCard(card({ nsfw: true, official: true }), owner), true);
    assert.equal(isPlayableDeckCard(card({ visible: "PRIVATE" }), owner), false);
    assert.equal(isPlayableDeckCard(card({ authorId: owner, moderation: "HIDDEN" }), owner), false);
    assert.equal(isPlayableDeckCard(card({ authorId: owner, moderation: "REMOVED" }), owner), false);
    assert.equal(isPlayableDeckCard(card({ moderation: "REMOVED", nsfw: true }), owner), false);
  });

  it("builds the same rule as a database filter", () => {
    const where = playableDeckCardWhere(owner);
    assert.deepEqual(where, {
      moderation: "CLEAR",
      OR: [{ visible: "PUBLIC" }, { authorId: owner }],
    });
  });

  it("draws private cards only when the host owns the deck", () => {
    assert.equal(hostOwnsDeck(owner, owner), true);
    assert.equal(hostOwnsDeck(other, owner), false);
    assert.equal(hostOwnsDeck(null, owner), false);
    assert.equal(hostOwnsDeck(undefined, owner), false);
    assert.equal(hostOwnsDeck("", owner), false);
  });

  it("hides another person's private or moderated card text", () => {
    assert.equal(viewerCanReadCard(card({ authorId: owner, visible: "PRIVATE" }), owner), true);
    assert.equal(viewerCanReadCard(card({ visible: "PUBLIC" }), owner), true);
    assert.equal(viewerCanReadCard(card({ visible: "PRIVATE" }), owner), false);
    assert.equal(viewerCanReadCard(card({ visible: "PUBLIC", moderation: "HIDDEN" }), owner), false);
    assert.equal(viewerCanReadCard(card({ visible: "PUBLIC", moderation: "REMOVED" }), owner), false);
  });

  it("allows own cards, starred public cards, and official Tappen cards", () => {
    assert.equal(isAddableDeckCard(card({ authorId: owner, visible: "PRIVATE", nsfw: true }), owner), true);
    assert.equal(isAddableDeckCard(card({ starred: true, nsfw: true }), owner), true);
    assert.equal(isAddableDeckCard(card({ official: true, nsfw: true }), owner), true);
    assert.equal(isAddableDeckCard(card({ official: true, visible: "PRIVATE" }), owner), false);
    assert.equal(isAddableDeckCard(card({ starred: true, visible: "PRIVATE" }), owner), false);
    assert.equal(isAddableDeckCard(card(), owner), false);
    assert.equal(isAddableDeckCard(card({ authorId: owner, moderation: "HIDDEN" }), owner), false);
  });

  it("recognises the official Tappen author", () => {
    assert.equal(
      isOfficialAuthor({ name: "Tappen", email: "admio@tappen.app", emailVerified: new Date() }),
      true,
    );
    assert.equal(isOfficialAuthor({ name: "Tappen", email: "admio@tappen.app", emailVerified: null }), false);
    assert.equal(isOfficialAuthor({ name: "Ada", email: "admio@tappen.app", emailVerified: new Date() }), false);
  });

  it("flags a deck when an adult card can be drawn", () => {
    assert.equal(deckShowsAdult([card({ nsfw: true })], owner), true);
    assert.equal(deckShowsAdult([card({ authorId: owner, visible: "PRIVATE", nsfw: true })], owner), true);
    assert.equal(deckShowsAdult([card({ nsfw: true, moderation: "REMOVED" })], owner), false);
    assert.equal(deckShowsAdult([card({ visible: "PRIVATE", nsfw: true })], owner), false);
  });

  it("normalises names, questions, and card ids", () => {
    assert.equal(normalizeDeckName("  Friday  table "), "Friday table");
    assert.equal(normalizeDeckName("   "), null);
    assert.equal(normalizeDeckName("a".repeat(41)), null);
    assert.equal(normalizeCardText("  Tell  the truth. "), "Tell the truth.");
    assert.equal(normalizeCardText(""), null);
    assert.deepEqual(uniqueCardIds(["a", "a", "b"]), ["a", "b"]);
    assert.equal(uniqueCardIds(["ok", ""]), null);
    assert.equal(uniqueCardIds("nope"), null);
  });
});

describe("room look order", () => {
  it("uses the deck look, then the host look", () => {
    const deckLook = { kind: "deck" };
    const hostLook = { kind: "host" };
    assert.equal(pickRoomPlaySkin(deckLook, hostLook), deckLook);
    assert.equal(pickRoomPlaySkin(null, hostLook), hostLook);
    assert.equal(pickRoomPlaySkin(null, null), null);
  });
});

describe("shared deck module", () => {
  it("stays identical in hub", () => {
    const play = fs.readFileSync(path.join(here, "decks.js"), "utf8");
    const hub = fs.readFileSync(path.join(here, "../../../hub/src/shared/decks.js"), "utf8");
    assert.equal(play, hub);
  });
});
