import { cardRouter } from "./routers/card";
import { moderationRouter } from "./routers/moderation";
import { deckRouter } from "./routers/deck";
import { createCallerFactory, createTRPCRouter } from "@/server/api/trpc";
import { tagRouter } from "./routers/tag";
import { userRouter } from "./routers/user";
import { ownSkinRouter } from "./routers/own-skin";
import { skinRouter } from "./routers/skin";
import { paymentRouter } from "./routers/payment";
/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  card: cardRouter,
  moderation: moderationRouter,
  deck: deckRouter,
  payment: paymentRouter,
  ownSkin: ownSkinRouter,
  skin: skinRouter,
  user: userRouter,
  tag: tagRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
