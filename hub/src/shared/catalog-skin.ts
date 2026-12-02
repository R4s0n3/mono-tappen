export type CatalogSkinAccess = {
  id: string;
  name: string;
  isOwned: boolean;
};

/** Default cards and skins already on the account can be worn. Unowned catalog skins cannot. */
export function canEquipCatalogSkin(skin: Pick<CatalogSkinAccess, "name" | "isOwned">): boolean {
  return skin.name.toLowerCase() === "default" || skin.isOwned;
}

/**
 * The picker shows skins the account can wear, plus the skin already on the card
 * so an edit does not drop a look that was saved before.
 */
export function catalogSkinsForPicker<T extends CatalogSkinAccess>(
  skins: readonly T[],
  currentSkinId?: string | null,
): T[] {
  return skins.filter(
    (skin) => canEquipCatalogSkin(skin) || (currentSkinId != null && skin.id === currentSkinId),
  );
}

/**
 * Returns the catalog skin id to store on a card, or null when the request
 * should fall back to the default skin.
 */
export function cardSkinToSave(input: {
  requested: CatalogSkinAccess | null;
  currentId?: string | null;
}): string | null {
  if (!input.requested) return null;
  if (canEquipCatalogSkin(input.requested)) return input.requested.id;
  if (input.currentId && input.requested.id === input.currentId) return input.requested.id;
  return null;
}
