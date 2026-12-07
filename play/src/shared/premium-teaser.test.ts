/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { premiumSubscribeHref } from "../client/premium-subscribe";
import { hasForbiddenDash, builderSurfacePrompt } from "./skin-builder.js";
import {
  accountOfferVisible,
  acquireTeaserStorage,
  dismissPremiumTeaser,
  iosPremiumPath,
  premiumTeaserCopy,
  premiumTeaserMessage,
  premiumTeaserSpots,
  premiumTeaserText,
  premiumTeaserVisible,
  readDismissedTeasers,
  skinBuilderTeaserSpot,
  type PremiumTeaserSpot,
  type TeaserStorage,
} from "./premium-teaser";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function memoryStorage(seed?: string): TeaserStorage & { snapshot(): string | null } {
  const data = new Map<string, string>();
  if (seed !== undefined) data.set("tappen.premiumTeaser.dismissed", seed);
  return {
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    snapshot() {
      return data.get("tappen.premiumTeaser.dismissed") ?? null;
    },
  };
}

describe("premium teasers", () => {
  it("shows only when Premium is confirmed off and the spot is still open", () => {
    for (const spot of premiumTeaserSpots) {
      assert.equal(premiumTeaserVisible({ premium: false, dismissed: [], spot }), true);
      assert.equal(premiumTeaserVisible({ premium: true, dismissed: [], spot }), false);
      assert.equal(premiumTeaserVisible({ premium: null, dismissed: [], spot }), false);
      assert.equal(premiumTeaserVisible({ premium: false, dismissed: [spot], spot }), false);
    }
  });

  it("keeps a dismissal on that spot for the session and leaves the others up", () => {
    const storage = memoryStorage();
    assert.deepEqual(readDismissedTeasers(storage), []);
    assert.deepEqual(dismissPremiumTeaser(storage, "skin-preview"), ["skin-preview"]);
    assert.deepEqual(readDismissedTeasers(storage), ["skin-preview"]);
    assert.equal(
      premiumTeaserVisible({ premium: false, dismissed: readDismissedTeasers(storage), spot: "skin-preview" }),
      false,
    );
    assert.equal(
      premiumTeaserVisible({ premium: false, dismissed: readDismissedTeasers(storage), spot: "account" }),
      true,
    );
    assert.deepEqual(dismissPremiumTeaser(storage, "skin-preview"), ["skin-preview"]);
    assert.deepEqual(dismissPremiumTeaser(storage, "locked-save"), ["skin-preview", "locked-save"]);
    assert.equal(premiumTeaserVisible({ premium: true, dismissed: [], spot: "account" }), false);
  });

  it("ignores a broken session record and a storage failure", () => {
    assert.deepEqual(readDismissedTeasers(memoryStorage("not-json")), []);
    assert.deepEqual(readDismissedTeasers(memoryStorage('{"spot":"account"}')), []);
    assert.deepEqual(readDismissedTeasers(memoryStorage('["account","banner",4]')), ["account"]);
    assert.deepEqual(
      readDismissedTeasers({
        getItem() {
          throw new Error("blocked");
        },
      }),
      [],
    );
    const refused: TeaserStorage = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    assert.deepEqual(dismissPremiumTeaser(refused, "account"), ["account"]);
    assert.deepEqual(dismissPremiumTeaser(refused, "locked-save", ["skin-preview"]), [
      "skin-preview",
      "locked-save",
    ]);
    const recovered = memoryStorage();
    assert.deepEqual(dismissPremiumTeaser(recovered, "locked-save", ["skin-preview"]), [
      "skin-preview",
      "locked-save",
    ]);
    assert.deepEqual(readDismissedTeasers(recovered), ["skin-preview", "locked-save"]);
    const blocked = memoryStorage();
    const storage = acquireTeaserStorage(() => {
      throw new Error("SecurityError");
    }, blocked);
    assert.equal(storage, blocked);
    assert.deepEqual(dismissPremiumTeaser(storage, "account"), ["account"]);
    assert.deepEqual(readDismissedTeasers(blocked), ["account"]);
    const open = memoryStorage();
    assert.equal(
      acquireTeaserStorage(() => open, blocked),
      open,
    );
  });

  it("shows the skin preview first and the locked save only after that note is gone", () => {
    const open = { premium: false as boolean | null, dismissed: [] as PremiumTeaserSpot[], askedToSave: false };
    assert.equal(skinBuilderTeaserSpot(open), "skin-preview");
    assert.equal(skinBuilderTeaserSpot({ ...open, askedToSave: true }), "skin-preview");
    assert.equal(skinBuilderTeaserSpot({ ...open, premium: true, askedToSave: true }), null);
    assert.equal(skinBuilderTeaserSpot({ ...open, premium: null, askedToSave: true }), null);

    const dismissedPreview = { ...open, dismissed: ["skin-preview"] as PremiumTeaserSpot[] };
    assert.equal(skinBuilderTeaserSpot(dismissedPreview), null);
    assert.equal(skinBuilderTeaserSpot({ ...dismissedPreview, askedToSave: true }), "locked-save");
    assert.equal(
      skinBuilderTeaserSpot({
        premium: false,
        dismissed: ["skin-preview", "locked-save"],
        askedToSave: true,
      }),
      null,
    );
    assert.equal(
      skinBuilderTeaserSpot({ premium: true, dismissed: ["skin-preview"], askedToSave: true }),
      null,
    );
  });

  it("hides the account offer for owners and after dismiss, and reopens it when asked", () => {
    const base = { premium: false as boolean | null, dismissed: [] as string[], asked: false, closed: false };
    assert.equal(accountOfferVisible(base), true);
    assert.equal(accountOfferVisible({ ...base, premium: true }), false);
    assert.equal(accountOfferVisible({ ...base, premium: null }), false);
    assert.equal(accountOfferVisible({ ...base, dismissed: ["account"] }), false);
    assert.equal(accountOfferVisible({ ...base, dismissed: ["account"], asked: true }), true);
    assert.equal(accountOfferVisible({ ...base, asked: true, premium: true }), false);
    assert.equal(accountOfferVisible({ ...base, asked: true, closed: true }), false);
    assert.equal(accountOfferVisible({ ...base, dismissed: ["skin-preview"] }), true);
    assert.equal(accountOfferVisible({ ...base, dismissed: ["account-guest"] }), true);
    assert.equal(premiumTeaserVisible({ premium: false, dismissed: ["account-guest"], spot: "account" }), true);
    assert.match(premiumTeaserMessage("account-guest", false), /Premium card skin/);
  });

  it("names real Premium features and stays free of dashes", () => {
    assert.equal(premiumTeaserMessage("skin-preview"), premiumTeaserCopy.skinPreview);
    assert.equal(premiumTeaserMessage("locked-save"), premiumTeaserCopy.lockedSave);
    assert.match(premiumTeaserMessage("account", false), /Premium card skin/);
    assert.match(premiumTeaserMessage("account", false), /own card skins/);
    assert.equal(premiumTeaserMessage("account", true), premiumTeaserCopy.accountSkins);
    assert.doesNotMatch(premiumTeaserMessage("account", true), /Premium card skin/);
    const text = premiumTeaserText();
    assert.equal(hasForbiddenDash(text), false);
    assert.equal(/therap|drinking/i.test(text), false);
    assert.doesNotMatch(text, /deck|countdown|banner/i);
    assert.equal(iosPremiumPath, "/account?premium=open");
    assert.equal(/https?:|stripe|checkout|shop/i.test(iosPremiumPath), false);
    assert.equal(premiumSubscribeHref, builderSurfacePrompt("play").premiumHref);
    assert.equal(builderSurfacePrompt("ios").premiumHref, null);
  });

  it("keeps the web purchase link off the iOS screens", () => {
    const builder = fs.readFileSync(path.join(repo, "play/src/app/_components/skin-builder/skin-builder.tsx"), "utf8");
    const page = fs.readFileSync(path.join(repo, "play/src/app/page.tsx"), "utf8");
    const panel = fs.readFileSync(path.join(repo, "play/native/src/screens/premium.tsx"), "utf8");
    const account = fs.readFileSync(path.join(repo, "play/native/src/screens/account.tsx"), "utf8");
    const decks = fs.readFileSync(path.join(repo, "play/native/src/screens/decks.tsx"), "utf8");
    const editor = fs.readFileSync(path.join(repo, "play/native/src/screens/deck-editor.tsx"), "utf8");
    const teaser = fs.readFileSync(path.join(repo, "play/src/app/_components/premium-teaser.tsx"), "utf8");
    assert.match(builder, /iosPremiumPath/);
    assert.match(builder, /skinBuilderTeaserSpot/);
    assert.doesNotMatch(builder, /hub\.tappen|shop\/subscribe|stripe|checkout/i);
    assert.doesNotMatch(page, /premiumSubscribeHref|AccountPremiumNote|entitlementCopy/);
    assert.match(page, /Host a night/);
    assert.match(page, /<span className="text-xs uppercase">join<\/span>/);
    assert.match(page, /href="https:\/\/hub\.tappen\.app"/);
    const nativeHome = fs.readFileSync(path.join(repo, "play/native/src/screens/home.tsx"), "utf8");
    assert.doesNotMatch(nativeHome, /AccountPremiumNote|entitlementCopy|Get Premium/);
    assert.match(account, /AccountPremiumNote/);
    assert.match(account, /PremiumPanel/);
    assert.match(panel, /accountOfferVisible/);
    assert.match(panel, /purchasePremium/);
    assert.match(panel, /Get Premium/);
    assert.match(panel, /entitlement\.isError/);
    assert.match(panel, /entitlement\.refetch/);
    assert.match(panel, /Restore purchases/);
    assert.doesNotMatch(panel, /!entitlement\.isSuccess/);
    assert.match(account, /disabled=\{account\.busy\}/);
    assert.match(teaser, /acquireTeaserStorage\(\(\) => window\.sessionStorage/);
    assert.doesNotMatch(teaser, /(?:readDismissedTeasers|dismissPremiumTeaser)\(window/);
    assert.match(decks, /iosPremiumPath/);
    assert.match(editor, /iosPremiumPath/);
    assert.doesNotMatch([panel, account, teaser, decks, editor].join("\n"), /hub\.tappen|shop\/subscribe|stripe/i);
  });
});
