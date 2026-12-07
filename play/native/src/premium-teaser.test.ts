import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const playRoot = path.resolve(root, "..");

describe("native premium teasers", () => {
  const panel = fs.readFileSync(path.join(root, "src/screens/premium.tsx"), "utf8");
  const account = fs.readFileSync(path.join(root, "src/screens/account.tsx"), "utf8");
  const decks = fs.readFileSync(path.join(root, "src/screens/decks.tsx"), "utf8");
  const editor = fs.readFileSync(path.join(root, "src/screens/deck-editor.tsx"), "utf8");
  const builder = fs.readFileSync(path.join(playRoot, "src/app/_components/skin-builder/skin-builder.tsx"), "utf8");

  it("keeps StoreKit on the account screen and shop links out of the shell", () => {
    assert.match(panel, /accountOfferVisible/);
    assert.match(panel, /purchasePremium/);
    assert.match(panel, /Get Premium/);
    assert.match(panel, /Restore purchases/);
    assert.match(panel, /entitlement\.isError/);
    assert.match(panel, /entitlement\.refetch/);
    assert.doesNotMatch(panel, /!entitlement\.isSuccess/);
    assert.match(account, /PremiumPanel/);
    assert.match(account, /AccountPremiumNote/);
    assert.match(account, /disabled=\{account\.busy\}/);
    assert.match(builder, /iosPremiumPath/);
    assert.match(decks, /iosPremiumPath/);
    assert.match(editor, /iosPremiumPath/);
    assert.match(decks, /Get Premium/);
    assert.match(editor, /Adult/);
    const sources = [panel, account, builder, decks, editor].join("\n");
    assert.doesNotMatch(sources, /hub\.tappen|shop\/subscribe|stripe|checkout/i);
    assert.match(panel, /premium === false|premium !== false|accountOfferVisible/);
  });
});
