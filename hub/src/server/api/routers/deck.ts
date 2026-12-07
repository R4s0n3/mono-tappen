import type { Prisma, PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  createTRPCRouter,
  protectedProcedure
} from "@/server/api/trpc";
import { deckCopy, isPremiumStatus, planDeckWrite, uniqueCardIds, viewerCanReadCard } from "@/shared/decks";

type Db = PrismaClient | Prisma.TransactionClient;

async function lockUser(db: Db, userId: string) {
  await db.$executeRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

async function premiumActive(db: Db, userId: string) {
  const row = await db.subscription.findUnique({
    where: { userId },
    select: { status: true },
  });
  return isPremiumStatus(row?.status ?? null);
}

export const deckRouter = createTRPCRouter({
  getById: protectedProcedure
  .input(z.string())
  .query(async ({ctx, input}) => {
    const {db, session} = ctx

    if(!session.user) return null

    const deck = await db.deck.findFirst({
      where:{
        id: input,
        creatorId: session.user.id,
        deletedAt: null,
      },
      include:{
        cards:{
          include:{
            tags:{
              select:{
                name:true
              }
            },
            author: {
              select:{
                name: true
              }
            }
          }
        }
      }
    })
    if (!deck) return null
    return {
      ...deck,
      cards: deck.cards.map((card) =>
        viewerCanReadCard(card, session.user.id)
          ? card
          : { ...card, content: "", nsfw: false },
      ),
    }
  }),
  getUserDecks: protectedProcedure
  .query(({ ctx }) => {
        const {db, session} = ctx

        if(!session.user) return null

        return db.deck.findMany({
            where: {
              deletedAt:null,
              creator:{ 
                id:session.user.id,

              }
            },
            include:{
              cards:{
                include:{
                    author:{
                        select:{
                            id: true
                        }
                    }
                }
              },
              creator:{
                select:{
                  name:true,
                }
              }
            }
        })
    }),
  delete: protectedProcedure
  .input(z.string())
  .mutation(async ({ctx, input}) => {

      const existingDeck = await ctx.db.deck.findUnique({
        where:{
          id:input
        }
      })

      if(!existingDeck){
        throw new Error("Deck to delete could not be found.")
      }

      if(existingDeck.creatorId !== ctx.session.user.id){
        throw new Error("You are not allowed to delete this deck")
      }

      console.log(`User ${ctx.session.user.id} is deleting deck ${input}`);


      return ctx.db.deck.update({ where: { id: input }, data: { deletedAt: new Date() } });

  }),
  create: protectedProcedure
    .input(z.object({ cards: z.string().array(), name: z.string()}))
    .mutation(async ({ ctx, input }) => {
      const cardIds = uniqueCardIds(input.cards);
      if (!cardIds) {
        throw new TRPCError({ code: "BAD_REQUEST", message: deckCopy.cards });
      }
      const userId = ctx.session.user.id;

      return ctx.db.$transaction(async (tx) => {
        await lockUser(tx, userId);
        const premium = await premiumActive(tx, userId);
        const activeDeckCount = await tx.deck.count({
          where: { creatorId: userId, deletedAt: null },
        });
        const plan = planDeckWrite({
          premium,
          activeDeckCount,
          cardCount: cardIds.length,
          isUpdate: false,
        });
        if (!plan.ok) {
          throw new TRPCError({ code: plan.trpc, message: plan.message });
        }

        return tx.deck.create({
          data: {
            name: input.name,
            cards: {
              connect: cardIds.map( c => ({ cardId : c }))
            },
            creator: { connect: { id: userId } },
          },
        });
      });
    }),
    update: protectedProcedure
    .input(z.object({ id:z.string(), cards: z.string().array(), name: z.string()}))
    .mutation(async ({ ctx, input }) => {
      const cardIds = uniqueCardIds(input.cards);
      if (!cardIds) {
        throw new TRPCError({ code: "BAD_REQUEST", message: deckCopy.cards });
      }

      const existingDeck = await ctx.db.deck.findFirst({
        where:{
          id: input.id,
          deletedAt: null,
        },
        include:{
          cards:{
            select:{
              cardId:true
            }
          },
          creator:{
            select:{
              id:true
            }
          }
        }
      })

    
      if(!existingDeck){
        throw new Error("no existing deck found.")
      }

      const isAuthor = existingDeck.creator.id === ctx.session.user.id

      if(!isAuthor){
        throw new Error("you are not allowed to do this.")
      }

      const premium = await premiumActive(ctx.db, ctx.session.user.id);
      const plan = planDeckWrite({
        premium,
        activeDeckCount: 0,
        cardCount: cardIds.length,
        isUpdate: true,
      });
      if (!plan.ok) {
        throw new TRPCError({ code: plan.trpc, message: plan.message });
      }

      return ctx.db.deck.update({
        where: {
          id: existingDeck.id
        },
        data: {
          name: input.name,
          cards: {
            set: cardIds.map(c => ({ cardId: c })),
          },
          creator: { connect: { id: ctx.session.user.id } },
        },
      });
    }),
});
