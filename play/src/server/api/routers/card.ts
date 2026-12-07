import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} from "@/server/api/trpc";
import { eraseCardIds } from "@/server/decks/erase-cards";
import { lockAccountRow } from "@/server/iap/claim-premium";
import { fileCardReport } from "@/server/moderation/record";
import {
  deckCopy,
  isOfficialAuthor,
  normalizeCardText,
  playableDeckCardWhere,
  TAPPEN_AUTHOR_EMAIL,
  TAPPEN_AUTHOR_NAME,
} from "@/shared/decks";

async function assertAccountOpen(tx: Prisma.TransactionClient, userId: string) {
  await lockAccountRow(tx, userId);
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { deletedAt: true },
  });
  if (!user || user.deletedAt) {
    throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.cardMissing });
  }
}

export const cardRouter = createTRPCRouter({
  getByPublicId: publicProcedure
  .input(z.string())
  .query(async ({ctx, input}) => {
    const existingCard = await ctx.db.card.findFirst({
      where: { cardId: input },
      select: { 
        content: true,
        nsfw: true,
        moderation: true,
        likedBy: {
          select:{
            id: true
          }
        },
        author: {
          select: {
            name: true
          }
        },
      }
    });

    interface CardResponse {
      content: string;
      author: string;
      nsfw: boolean;
      isLiked: boolean;
    }

    if (!existingCard || existingCard.moderation === "REMOVED"){
      return null
    }

    const { content, nsfw, author } = existingCard;

    const hasLiked = existingCard.likedBy
    .find(u => u.id === ctx.session?.user.id)

    const card: CardResponse = {
      content,
      author: author.name ?? "anonymous",
      nsfw,
      isLiked: (hasLiked !== undefined)
    };
    return card;
  }),
  reportCard: publicProcedure
  .input(z.object({
    reason: z.string(),
    cardId: z.string().min(1).max(64),
    deviceId: z.string().min(8).max(64).optional(),
  }))
  .mutation(async ({ ctx, input }) => {
    return fileCardReport(ctx.db, {
      reason: input.reason,
      cardId: input.cardId,
      userId: ctx.session?.user?.id ?? null,
      deviceId: input.deviceId,
      headers: ctx.headers,
    })
  }),
  toggleStarred: protectedProcedure
  .input(z.string())
  .mutation(async ({ ctx, input }) => {
    
    const existingCard = await ctx.db.card.findFirst({
      where: { cardId: input },
      select: { 
        likedBy: {
          select: { id: true } 
        },
        author: {
          select: {
            name: true
          }
        },
      }
    });
    
    if (!existingCard){ 
      return null
    }

    const isLiked = existingCard.likedBy.some(item => item.id === ctx.session?.user.id)

    await ctx.db.card.update({
      where: { cardId: input },
      data: {
        likedBy: {
          [isLiked ? 'disconnect' : 'connect']: { 
            id: ctx.session.user.id 
          }
        },
        health: {
          [isLiked ? 'decrement' : 'increment']: 50
        }
      }
    });

    return isLiked ? 'unstarred' : 'starred'
  }),
  getByParams: publicProcedure.input(z.object({
    mode: z.string().optional(),
    uid: z.string().optional(),
    did: z.string().optional(),
    tid: z.string().array().optional(),
    game: z.string().array().optional()
  })).query(async ({ ctx,input }) => {
  const { db } = ctx;

  if(input.mode === "tappen"){
    const cards = await db.card.findMany({
      where: {
        author: {
          name: { equals: "Tappen", mode: "insensitive" },
          email: { equals: "admio@tappen.app", mode: "insensitive" },
          emailVerified: { not: null }
        },
        nsfw: false,
        visible: "PUBLIC",
        moderation: { not: "REMOVED" },
        health: { gte: 700000 }
      },
      take: 100, // Get more cards than needed
      select:{
        cardId:true,
        skinId:true
      }
    });
    // Shuffle array using Fisher-Yates algorithm
    const shuffled = cards.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 30); // Return first 30 after
    }

    if(input.mode === "discover"){
      const cards = await db.card.findMany({
        where: {
          visible: "PUBLIC",
          nsfw: false,
          moderation: "CLEAR",
          health: { gte: 500000 }
        },
        take: 100, // Get more cards than needed
        select:{
          cardId:true,
          skinId:true
        }
      });
      // Shuffle array using Fisher-Yates algorithm
      const shuffled = cards.sort(() => Math.random() - 0.5);
      return shuffled.slice(0, 20); // Return first 30 after
      }

  if(input.did !== undefined){
    if(input.did === "favs"){
      return db.card.findMany({
        where: {
              moderation: { not: "REMOVED" },
              likedBy: {
                some: {
                  id: ctx.session?.user.id,
                }
              }
  
          
        },
        orderBy:{
          createdAt: "desc"
        },
        select:{
          cardId:true,
          skinId:true,
        }
      })
    }
    
    const userId = ctx.session?.user.id;
    if (!userId) return [];
    const deck = await db.deck.findFirst({
      where: { id: input.did, deletedAt: null, creatorId: userId },
      select: { id: true, creatorId: true },
    });
    if (!deck) return [];
    return db.card.findMany({
      where: {
        decks: { some: { id: deck.id } },
        ...playableDeckCardWhere(deck.creatorId),
      },
      select: {
        cardId: true,
        skinId: true,
      },
    });
}

if(input.tid && input.tid?.length > 0){
  const cards = await db.card.findMany({
    where:{
      moderation: "CLEAR",
      tags: {
        some: {  
          name: { in: input.tid, mode: "insensitive" }
        }
      }
    },
    take:100,
    select:{
      skinId:true,
      cardId:true
    }
  })
   // Shuffle array using Fisher-Yates algorithm
   const shuffled = cards.sort(() => Math.random() - 0.5);
   return shuffled.slice(0, 20); // Return first 30 after
}

if(input.game !== undefined && input.game?.length > 0){
  return db.card.findMany({
    where:{
      moderation: { not: "REMOVED" },
      cardId:{
        in:input.game.filter(Boolean)
      }
    },
    select:{
      skinId:true,
      cardId:true
    }
  })
}

return db.card.findMany({
  where:{
    visible: "PUBLIC",
    moderation: "CLEAR",
    health: {
      gte: 1000000
    }
  },
  take:20
})
  }),

  /** Cards the signed in account can put in a private deck. */
  forDeck: protectedProcedure
    .input(
      z
        .object({
          source: z.enum(["mine", "starred", "tappen"]),
          query: z.string().max(40).optional(),
        })
        .strict(),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const query = input.query?.trim() ?? "";
      const cards = await ctx.db.card.findMany({
        where:
          input.source === "mine"
            ? { authorId: userId, moderation: "CLEAR", content: { not: "" } }
            : input.source === "starred"
              ? {
                  visible: "PUBLIC",
                  moderation: "CLEAR",
                  authorId: { not: userId },
                  likedBy: { some: { id: userId } },
                }
              : {
                  visible: "PUBLIC",
                  moderation: "CLEAR",
                  ...(query.length > 0 ? { content: { contains: query, mode: "insensitive" as const } } : {}),
                  author: {
                    name: { equals: TAPPEN_AUTHOR_NAME, mode: "insensitive" as const },
                    email: { equals: TAPPEN_AUTHOR_EMAIL, mode: "insensitive" as const },
                    emailVerified: { not: null },
                  },
                },
        orderBy: input.source === "tappen" ? { content: "asc" } : { createdAt: "desc" },
        take: input.source === "tappen" ? 40 : 100,
        select: {
          cardId: true,
          content: true,
          nsfw: true,
          visible: true,
          authorId: true,
          author: { select: { name: true, email: true, emailVerified: true } },
        },
      });
      return {
        cards: cards.map((card) => ({
          cardId: card.cardId,
          content: card.content,
          nsfw: card.nsfw,
          authorName: card.author.name ?? "Player",
          mine: card.authorId === userId,
          official: isOfficialAuthor(card.author),
          editable: card.authorId === userId && card.visible === "PRIVATE",
        })),
      };
    }),

  /** Private cards only. iOS never publishes a card. */
  create: protectedProcedure
    .input(z.object({ content: z.string().min(1).max(80), nsfw: z.boolean() }).strict())
    .mutation(async ({ ctx, input }) => {
      const content = normalizeCardText(input.content);
      if (!content) throw new TRPCError({ code: "BAD_REQUEST", message: deckCopy.question });
      const skin = await ctx.db.skin.findFirst({
        where: { name: { equals: "default", mode: "insensitive" } },
        select: { id: true },
      });
      if (!skin) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: deckCopy.skin });
      const userId = ctx.session.user.id;
      return ctx.db.$transaction(async (tx) => {
        await assertAccountOpen(tx, userId);
        return tx.card.create({
          data: {
            content,
            nsfw: input.nsfw,
            visible: "PRIVATE",
            skin: { connect: { id: skin.id } },
            author: { connect: { id: userId } },
          },
          select: { cardId: true, content: true, nsfw: true },
        });
      });
    }),

  update: protectedProcedure
    .input(
      z.object({ id: z.string().min(1).max(64), content: z.string().min(1).max(80), nsfw: z.boolean() }).strict(),
    )
    .mutation(async ({ ctx, input }) => {
      const content = normalizeCardText(input.content);
      if (!content) throw new TRPCError({ code: "BAD_REQUEST", message: deckCopy.question });
      const userId = ctx.session.user.id;
      return ctx.db.$transaction(async (tx) => {
        await assertAccountOpen(tx, userId);
        const existing = await tx.card.findUnique({
          where: { cardId: input.id },
          select: { authorId: true, visible: true },
        });
        if (!existing || existing.authorId !== userId || existing.visible !== "PRIVATE") {
          throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.cardMissing });
        }
        return tx.card.update({
          where: { cardId: input.id },
          data: { content, nsfw: input.nsfw },
          select: { cardId: true, content: true, nsfw: true },
        });
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }).strict())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      await ctx.db.$transaction(async (tx) => {
        await assertAccountOpen(tx, userId);
        const existing = await tx.card.findUnique({
          where: { cardId: input.id },
          select: { authorId: true, visible: true },
        });
        if (!existing || existing.authorId !== userId || existing.visible !== "PRIVATE") {
          throw new TRPCError({ code: "NOT_FOUND", message: deckCopy.cardMissing });
        }
        await eraseCardIds(tx, [input.id]);
      });
      return { removed: true };
    }),

});
