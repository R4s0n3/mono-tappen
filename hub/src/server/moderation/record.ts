import { type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";

import {
  REPORT_WINDOW_MS,
  planReport,
  planResolve,
  reportActorFromRequest,
  reportErrorMessage,
} from "./report";

function rejectReport(code: "bad-reason" | "missing-card" | "missing-actor" | "rate"): never {
  const message = reportErrorMessage(code);
  if (code === "rate") throw new TRPCError({ code: "TOO_MANY_REQUESTS", message });
  if (code === "missing-card") throw new TRPCError({ code: "NOT_FOUND", message });
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

/**
 * Store one report. Signed-in callers pass userId. Guests pass null and a
 * device id when the app has one. The same account or device cannot stack
 * open reports on one card. Enough distinct open reports hide the card from
 * Discover until a moderator dismisses or removes it.
 */
export async function fileCardReport(
  db: PrismaClient,
  input: {
    reason: string;
    cardId: string;
    userId?: string | null;
    deviceId?: string | null;
    headers: Headers;
  },
): Promise<{ ok: true }> {
  const actor = reportActorFromRequest({
    userId: input.userId,
    deviceId: input.deviceId,
    headers: input.headers,
  });
  const card = await db.card.findUnique({
    where: { cardId: input.cardId },
    select: { moderation: true },
  });
  const since = new Date(Date.now() - REPORT_WINDOW_MS);
  const [recentByIp, recentByDevice, recentByUser, openReports] = await Promise.all([
    actor.ipHash
      ? db.cardReport.count({ where: { ipHash: actor.ipHash, createdAt: { gte: since } } })
      : Promise.resolve(0),
    actor.deviceId
      ? db.cardReport.count({ where: { deviceId: actor.deviceId, createdAt: { gte: since } } })
      : Promise.resolve(0),
    actor.userId
      ? db.cardReport.count({ where: { userId: actor.userId, createdAt: { gte: since } } })
      : Promise.resolve(0),
    card
      ? db.cardReport.findMany({
          where: { cardId: input.cardId, status: "OPEN" },
          select: { userId: true, deviceId: true, ipHash: true },
        })
      : Promise.resolve([]),
  ]);

  const plan = planReport({
    reason: input.reason,
    cardFound: Boolean(card),
    moderation: card?.moderation ?? "CLEAR",
    userId: actor.userId,
    deviceId: actor.deviceId,
    ipHash: actor.ipHash,
    recentByIp,
    recentByDevice,
    recentByUser,
    openReports,
  });

  if (plan.action === "reject") rejectReport(plan.code);
  if (plan.action === "create") {
    await db.$transaction([
      db.cardReport.create({
        data: {
          cardId: input.cardId,
          reason: input.reason,
          userId: actor.userId,
          deviceId: actor.deviceId,
          ipHash: actor.ipHash,
        },
      }),
      db.card.update({
        where: { cardId: input.cardId },
        data: {
          health: { decrement: plan.damage },
          moderation: plan.moderation,
        },
      }),
    ]);
  }
  return { ok: true };
}

export async function resolveCardReports(
  db: PrismaClient,
  input: { cardId: string; action: "dismiss" | "remove" },
): Promise<{ ok: true }> {
  const card = await db.card.findUnique({
    where: { cardId: input.cardId },
    select: { cardId: true },
  });
  if (!card) throw new TRPCError({ code: "NOT_FOUND", message: "Card not found." });

  const plan = planResolve(input.action);
  const now = new Date();
  await db.$transaction([
    db.cardReport.updateMany({
      where: { cardId: input.cardId, status: "OPEN" },
      data: { status: plan.reportStatus, resolvedAt: now },
    }),
    db.card.update({
      where: { cardId: input.cardId },
      data: {
        moderation: plan.moderation,
        ...(plan.hideFromPublic ? { visible: "PRIVATE" as const } : {}),
      },
    }),
  ]);
  return { ok: true };
}
