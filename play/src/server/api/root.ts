import { accountRouter } from "@/server/api/routers/account";
import { cardRouter } from "@/server/api/routers/card";
import { deckRouter } from "@/server/api/routers/deck";
import { createCallerFactory, createTRPCRouter } from "@/server/api/trpc";
import { ownSkinRouter } from "./routers/own-skin";
import { roomRouter } from "./routers/room";
import { skinRouter } from "./routers/skin";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  account: accountRouter,
  card: cardRouter,
  deck: deckRouter,
  ownSkin: ownSkinRouter,
  room: roomRouter,
  skin: skinRouter,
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
