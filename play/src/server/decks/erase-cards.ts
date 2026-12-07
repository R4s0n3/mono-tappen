import { Prisma } from "@prisma/client";

import { privateCardsToErase } from "@/server/auth/delete-account";

/**
 * Erases private card text. A card that was drawn in a room is blanked so the
 * turn row can stay. Every other private card is deleted.
 */
export async function eraseCardIds(tx: Prisma.TransactionClient, cardIds: readonly string[]): Promise<void> {
  if (cardIds.length === 0) return;
  const ids = [...cardIds];
  // Hold the card rows so a draw cannot add a Turn between this check and the delete.
  await tx.$queryRaw(Prisma.sql`SELECT "cardId" FROM "Card" WHERE "cardId" IN (${Prisma.join(ids)}) FOR UPDATE`);
  const played = await tx.turn.findMany({
    where: { cardId: { in: [...cardIds] } },
    select: { cardId: true },
    distinct: ["cardId"],
  });
  const split = privateCardsToErase({
    cardIds,
    playedIds: played.map((turn) => turn.cardId),
  });
  for (const cardId of split.blankIds) {
    await tx.card.update({
      where: { cardId },
      data: {
        content: "",
        nsfw: false,
        tags: { set: [] },
        likedBy: { set: [] },
        decks: { set: [] },
      },
    });
  }
  if (split.deleteIds.length > 0) {
    await tx.card.deleteMany({ where: { cardId: { in: split.deleteIds } } });
  }
}

export async function erasePrivateCards(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const cards = await tx.card.findMany({
    where: { authorId: userId, visible: "PRIVATE" },
    select: { cardId: true },
  });
  await eraseCardIds(
    tx,
    cards.map((card) => card.cardId),
  );
}
