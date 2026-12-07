/**
 * Data access for the native shell.
 *
 * `api` is play's tRPC router (cards, rooms, skins, account.entitlement),
 * aimed at VITE_API_BASE_URL. The website keeps using the same client
 * against its own origin.
 *
 * Deck screens call play's deck and card procedures through this client.
 * Profile is not in this build. Skins are not sold here. Premium is the
 * only in app purchase, and its prompts stay on the account screen.
 */
export { api } from "@/trpc/react";

export { getAccessToken } from "./auth";
export { loadPremiumProduct, purchasePremium, storeKitProducts } from "./purchases";
