/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { canEquipCatalogSkin, cardSkinToSave, catalogSkinsForPicker } from "./catalog-skin";

const owned = { id: "sunset", name: "Sunset", isOwned: true };
const unowned = { id: "night", name: "Night", isOwned: false };
const classic = { id: "default-id", name: "default", isOwned: false };
const premium = { id: "premium", name: "Premium", isOwned: true };

describe("catalog skin ownership", () => {
  it("keeps an owned skin equippable and hides skins that were never bought", () => {
    assert.equal(canEquipCatalogSkin(owned), true);
    assert.equal(canEquipCatalogSkin(premium), true);
    assert.equal(canEquipCatalogSkin(classic), true);
    assert.equal(canEquipCatalogSkin(unowned), false);

    assert.equal(cardSkinToSave({ requested: owned, currentId: null }), "sunset");
    assert.equal(cardSkinToSave({ requested: premium, currentId: null }), "premium");
    assert.equal(cardSkinToSave({ requested: classic, currentId: null }), "default-id");
    assert.equal(cardSkinToSave({ requested: unowned, currentId: null }), null);
    assert.equal(cardSkinToSave({ requested: null, currentId: null }), null);
    assert.equal(cardSkinToSave({ requested: unowned, currentId: "night" }), "night");

    assert.deepEqual(
      catalogSkinsForPicker([classic, owned, premium, unowned], null).map((skin) => skin.id),
      ["default-id", "sunset", "premium"],
    );
    assert.deepEqual(
      catalogSkinsForPicker([classic, owned, unowned], "night").map((skin) => skin.id),
      ["default-id", "sunset", "night"],
    );
  });
});
