// @ts-nocheck
/**
 * Room state snapshots, computed server-side.
 * Stage and controllers receive the same card face (full text, skin, flags).
 * The host's drag / flip / swipe is not in this snapshot builder — the hub
 * attaches the latest in-memory `cardTransform` at send time.
 * Anonymous-queue fields (`queuedById` and anything like it) are never copied
 * onto a snapshot.
 *
 * This file is plain JS because it is loaded both by the Next.js app
 * (via the tRPC router) and by the custom server (server.js) that runs
 * the WebSocket transport in the same process.
 */
import { PrismaClient } from "@prisma/client";
import {
  hostOwnsDeck,
  pickRoomPlaySkin,
  playableDeckCardWhere,
  TAPPEN_AUTHOR_EMAIL,
  TAPPEN_AUTHOR_NAME,
} from "../../shared/decks.js";
import { renderStoredOwnSkin } from "../../shared/own-skin.js";

/**
 * The custom server and the Next.js app are one process but two module
 * graphs (Node native vs webpack-compiled). Share the client through
 * globalThis so both graphs touch the same instance.
 */
const g = globalThis;
export const prisma =
  g.__tappenPrisma ?? (g.__tappenPrisma = new PrismaClient());

/**
 * Built in Tappen pool only. Custom decks use playableDeckCardWhere, which
 * keeps the owner's private cards and adult cards in that deck.
 */
export const playableCardWhere = {
  nsfw: false,
  visible: "PUBLIC",
  moderation: { not: "REMOVED" },
};

export function playerPublic(p) {
  return {
    id: p.id,
    displayName: p.displayName,
    role: p.role,
    isConnected: p.isConnected,
  };
}

function turnState(turn, deckName, playSkin) {
  if (!turn) return null;
  return {
    sequence: turn.sequence,
    deckName,
    cardId: turn.card.cardId,
    content: turn.card.content,
    skinId: turn.card.skinId,
    // Deck look, then the host's equipped look, then the card's shop skin.
    // Same object for stage and controllers.
    playSkin: playSkin ?? null,
    nsfw: turn.card.nsfw,
    targetId: turn.targetId,
  };
}

/**
 * The host's equipped own skin, already checked against the allowlist.
 * No Premium check: a saved look keeps rendering.
 * Returns null when the host has no account or no equipped skin.
 */
async function hostPlaySkin(hostPlayerId) {
  if (!hostPlayerId) return null;
  const host = await prisma.player.findUnique({
    where: { id: hostPlayerId },
    select: { userId: true },
  });
  if (!host?.userId) return null;
  const equipped = await prisma.ownSkinEquip.findUnique({
    where: { userId: host.userId },
    include: { skin: true },
  });
  if (!equipped?.skin) return null;
  const rendered = renderStoredOwnSkin(equipped.skin);
  return rendered ? rendered.playSkin : null;
}

/**
 * Full snapshot for a room. Stage and controllers see the same card.
 * `role` stays in the signature so callers stay explicit about who asked.
 * Returns null when the room does not exist.
 */
export async function buildRoomState(roomId, role) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      deck: {
        select: {
          name: true,
          id: true,
          ownSkin: { select: { id: true, configVersion: true, config: true } },
        },
      },
      players: {
        orderBy: { joinedAt: "asc" },
        select: { id: true, displayName: true, role: true, isConnected: true },
      },
      turns: {
        orderBy: { sequence: "desc" },
        take: 1,
        include: {
          card: { select: { cardId: true, content: true, skinId: true, nsfw: true } },
        },
      },
    },
  });

  if (!room) return null;

  const currentTurn = room.turns[0] ?? null;
  const deckName = room.deck?.name ?? "Tappen";
  void role;
  const deckRendered = room.deck?.ownSkin ? renderStoredOwnSkin(room.deck.ownSkin) : null;
  const hostSkin =
    currentTurn && !deckRendered?.playSkin ? await hostPlaySkin(room.hostId) : null;
  const playSkin = currentTurn
    ? pickRoomPlaySkin(deckRendered?.playSkin ?? null, hostSkin)
    : null;

  return {
    roomId: room.id,
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    deckId: room.deck?.id ?? null,
    deckName,
    players: room.players.map(playerPublic),
    turn: turnState(currentTurn, deckName, playSkin),
  };
}

/**
 * Cards a room draws from. A custom deck includes the owner's own cards and
 * adult cards in that deck. Hidden and removed cards stay out. With no deck,
 * the built in Tappen pool is public, has no adult cards, and needs health
 * of at least 700000.
 */
export async function getRoomCardPool(roomId) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    select: { deckId: true, host: { select: { userId: true } } },
  });
  if (!room) return [];

  if (room.deckId) {
    const deck = await prisma.deck.findUnique({
      where: { id: room.deckId },
      select: { creatorId: true, deletedAt: true },
    });
    if (!deck || deck.deletedAt) return [];
    // Rooms saved before decks were private can point at someone else's deck.
    // Those nights keep the old public pool. The owner's own nights draw private cards.
    const owned = hostOwnsDeck(room.host?.userId, deck.creatorId);
    const cards = await prisma.card.findMany({
      where: {
        decks: { some: { id: room.deckId } },
        ...(owned ? playableDeckCardWhere(deck.creatorId) : playableCardWhere),
      },
      select: { cardId: true },
    });
    return cards.map((c) => c.cardId);
  }

  const cards = await prisma.card.findMany({
    where: {
      author: {
        name: { equals: TAPPEN_AUTHOR_NAME, mode: "insensitive" },
        email: { equals: TAPPEN_AUTHOR_EMAIL, mode: "insensitive" },
        emailVerified: { not: null },
      },
      ...playableCardWhere,
      health: { gte: 700000 },
    },
    select: { cardId: true },
  });
  return cards.map((c) => c.cardId);
}
