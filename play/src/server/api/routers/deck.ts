import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import {
  cardLimit,
  deckCopy,
  deckShowsAdult,
  FREE_DECK_LIMIT,
  isAddableDeckCard,
  isOfficialAuthor,
  isPlayableDeckCard,
  isPremiumStatus,
  normalizeDeckName,
  planDeckWrite,
  uniqueCardIds,
  viewerCanReadCard,
} from "@/shared/decks";
import { renderStoredOwnSkin } from "@/shared/own-skin";

type Db = PrismaClient | Prisma.TransactionClient;

const deckWriteInput = z
  .object({
    name: z.string().min(1).max(80),
    cardIds: z.array(z.string()).max(99),
    ownSkinId: z.string().min(1).max(64).nullable().optional(),
  })
  .strict();

function bad(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

async function lockUser(db: Db, userId: string) {
  await db.$executeRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

async function assertAccountOpen(db: Db, userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { deletedAt: true },
  });
  if (!user || user.deletedAt) throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.missing });
}

async function premiumActive(db: Db, userId: string) {
  const row = await db.subscription.findUnique({
    where: { userId },
    select: { status: true },
  });
  return isPremiumStatus(row?.status ?? null);
}

async function assertCardsAddable(db: Db, userId: string, cardIds: string[]) {
  if (cardIds.length === 0) return;
  const rows = await db.card.findMany({
    where: { cardId: { in: cardIds } },
    select: {
      cardId: true,
      authorId: true,
      visible: true,
      moderation: true,
      nsfw: true,
      author: { select: { name: true, email: true, emailVerified: true } },
      likedBy: { where: { id: userId }, select: { id: true }, take: 1 },
    },
  });
  if (rows.length !== cardIds.length) bad(deckCopy.cards);
  for (const row of rows) {
    const allowed = isAddableDeckCard(
      {
        authorId: row.authorId,
        visible: row.visible,
        moderation: row.moderation,
        nsfw: row.nsfw,
        starred: row.likedBy.length > 0,
        official: isOfficialAuthor(row.author),
      },
      userId,
    );
    if (!allowed) bad(deckCopy.cards);
  }
}

/**
 * Undefined leaves the current look in place. Null clears it.
 * Keeping the look already on the deck does not need Premium.
 * Choosing a different look does.
 */
async function resolveOwnSkinId(
  db: Db,
  userId: string,
  premium: boolean,
  ownSkinId: string | null | undefined,
  currentId: string | null,
): Promise<string | null | undefined> {
  if (ownSkinId === undefined) return undefined;
  if (ownSkinId === null) return null;
  if (ownSkinId === currentId) return currentId;
  if (!premium) throw new TRPCError({ code: "FORBIDDEN", message: deckCopy.lookPremium });
  const skin = await db.ownSkin.findFirst({
    where: { id: ownSkinId, userId },
    select: { id: true },
  });
  if (!skin) throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.look });
  return skin.id;
}

function enforceWrite(input: { premium: boolean; activeDeckCount: number; cardCount: number; isUpdate: boolean }) {
  const plan = planDeckWrite(input);
  if (!plan.ok) throw new TRPCError({ code: plan.trpc, message: plan.message });
}

export const deckRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const premium = await premiumActive(ctx.db, userId);
    const rows = await ctx.db.deck.findMany({
      where: { creatorId: userId, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        ownSkinId: true,
        ownSkin: { select: { name: true } },
        cards: { select: { authorId: true, visible: true, moderation: true, nsfw: true } },
      },
    });
    return {
      premium,
      deckLimit: premium ? null : FREE_DECK_LIMIT,
      cardLimit: cardLimit(premium),
      decks: rows.map((row) => ({
        id: row.id,
        name: row.name ?? "Untitled deck",
        cardCount: row.cards.length,
        playableCount: row.cards.filter((card) => isPlayableDeckCard(card, userId)).length,
        nsfw: deckShowsAdult(row.cards, userId),
        ownSkinId: row.ownSkinId,
        ownSkinName: row.ownSkin?.name ?? null,
      })),
    };
  }),

  get: protectedProcedure.input(z.object({ id: z.string().min(1).max(64) }).strict()).query(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const row = await ctx.db.deck.findFirst({
      where: { id: input.id, creatorId: userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        ownSkinId: true,
        ownSkin: { select: { name: true, id: true, configVersion: true, config: true } },
        cards: {
          select: {
            cardId: true,
            content: true,
            nsfw: true,
            visible: true,
            moderation: true,
            authorId: true,
            author: { select: { name: true } },
          },
        },
      },
    });
    if (!row) return null;
    const rendered = row.ownSkin ? renderStoredOwnSkin(row.ownSkin) : null;
    const cards = row.cards
      .map((card) => {
        const readable = viewerCanReadCard(card, userId);
        return {
          cardId: card.cardId,
          content: readable ? card.content : "",
          nsfw: readable ? card.nsfw : false,
          authorName: card.author.name ?? "Player",
          mine: card.authorId === userId,
          editable: card.authorId === userId && card.visible === "PRIVATE" && card.moderation === "CLEAR",
          playable: isPlayableDeckCard(card, userId),
        };
      })
      .sort((a, b) => a.content.localeCompare(b.content));
    return {
      id: row.id,
      name: row.name ?? "Untitled deck",
      ownSkinId: row.ownSkinId,
      ownSkinName: row.ownSkin?.name ?? null,
      playSkin: rendered?.playSkin ?? null,
      nsfw: deckShowsAdult(row.cards, userId),
      cards,
    };
  }),

  create: protectedProcedure.input(deckWriteInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const name = normalizeDeckName(input.name);
    if (!name) bad(deckCopy.name);
    const cardIds = uniqueCardIds(input.cardIds);
    if (!cardIds) bad(deckCopy.cards);

    return ctx.db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await assertAccountOpen(tx, userId);
      const premium = await premiumActive(tx, userId);
      const activeDeckCount = await tx.deck.count({
        where: { creatorId: userId, deletedAt: null },
      });
      enforceWrite({ premium, activeDeckCount, cardCount: cardIds.length, isUpdate: false });
      await assertCardsAddable(tx, userId, cardIds);
      const ownSkinId = await resolveOwnSkinId(tx, userId, premium, input.ownSkinId ?? null, null);
      return tx.deck.create({
        data: {
          name,
          creator: { connect: { id: userId } },
          ...(cardIds.length > 0 ? { cards: { connect: cardIds.map((cardId) => ({ cardId })) } } : {}),
          ...(ownSkinId ? { ownSkin: { connect: { id: ownSkinId } } } : {}),
        },
        select: { id: true, name: true },
      });
    });
  }),

  update: protectedProcedure
    .input(deckWriteInput.extend({ id: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const name = normalizeDeckName(input.name);
      if (!name) bad(deckCopy.name);
      const cardIds = uniqueCardIds(input.cardIds);
      if (!cardIds) bad(deckCopy.cards);

      return ctx.db.$transaction(async (tx) => {
        await lockUser(tx, userId);
        await assertAccountOpen(tx, userId);
        const existing = await tx.deck.findFirst({
          where: { id: input.id, creatorId: userId, deletedAt: null },
          select: { id: true, ownSkinId: true },
        });
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.missing });
        const premium = await premiumActive(tx, userId);
        enforceWrite({ premium, activeDeckCount: 0, cardCount: cardIds.length, isUpdate: true });
        await assertCardsAddable(tx, userId, cardIds);
        const ownSkinId = await resolveOwnSkinId(tx, userId, premium, input.ownSkinId, existing.ownSkinId);
        return tx.deck.update({
          where: { id: existing.id },
          data: {
            name,
            cards: { set: cardIds.map((cardId) => ({ cardId })) },
            ...(ownSkinId !== undefined ? { ownSkinId } : {}),
          },
          select: { id: true, name: true },
        });
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }).strict())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const existing = await ctx.db.deck.findFirst({
        where: { id: input.id, deletedAt: null },
        select: { id: true, creatorId: true },
      });
      if (!existing || existing.creatorId !== userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.missing });
      }
      await ctx.db.deck.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });
      return { removed: true };
    }),
});
