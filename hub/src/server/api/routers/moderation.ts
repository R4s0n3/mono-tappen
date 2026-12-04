import { z } from "zod";
import { TRPCError } from "@trpc/server";

import { env } from "@/env";
import { isAdminEmail } from "@/server/moderation/admin";
import { resolveCardReports } from "@/server/moderation/record";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isAdminEmail(ctx.session.user.email, env.ADMIN_EMAILS)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Moderators only." });
  }
  return next();
});

export const moderationRouter = createTRPCRouter({
  list: adminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.cardReport.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        reason: true,
        createdAt: true,
        userId: true,
        card: {
          select: {
            cardId: true,
            content: true,
            moderation: true,
            author: { select: { name: true } },
          },
        },
      },
    });

    const byCard = new Map<
      string,
      {
        cardId: string;
        content: string;
        authorName: string;
        moderation: string;
        reports: { id: string; reason: string; guest: boolean; createdAt: Date }[];
      }
    >();

    for (const row of rows) {
      const current = byCard.get(row.card.cardId) ?? {
        cardId: row.card.cardId,
        content: row.card.content,
        authorName: row.card.author.name ?? "anonymous",
        moderation: row.card.moderation,
        reports: [],
      };
      current.reports.push({
        id: row.id,
        reason: row.reason,
        guest: row.userId === null,
        createdAt: row.createdAt,
      });
      byCard.set(row.card.cardId, current);
    }

    return [...byCard.values()];
  }),

  resolve: adminProcedure
    .input(
      z.object({
        cardId: z.string().min(1),
        action: z.enum(["dismiss", "remove"]),
      }),
    )
    .mutation(({ ctx, input }) => resolveCardReports(ctx.db, input)),
});
