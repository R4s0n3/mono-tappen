/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { RETIRED_SHOP_PATH, retiredShopRedirect } from "./retired-shop";

const here = path.dirname(fileURLToPath(import.meta.url));
const hub = path.resolve(here, "../..");

function source(relativePath: string) {
  return fs.readFileSync(path.join(hub, relativePath), "utf8");
}

describe("retired shop routes", () => {
  it("sends the old shop, skin, and bundle routes to the builder", () => {
    assert.equal(RETIRED_SHOP_PATH, "/skins");
    assert.equal(retiredShopRedirect("/shop"), "/skins");
    assert.equal(retiredShopRedirect("/shop/"), "/skins");
    assert.equal(retiredShopRedirect("/shop?from=home"), "/skins");
    assert.equal(retiredShopRedirect("/shop/skin"), "/skins");
    assert.equal(retiredShopRedirect("/shop/skin/skin_123"), "/skins");
    assert.equal(retiredShopRedirect("/shop/bundle"), "/skins");
    assert.equal(retiredShopRedirect("/shop/bundle/bundle_123"), "/skins");
  });

  it("leaves Premium checkout on its own route", () => {
    assert.equal(retiredShopRedirect("/shop/subscribe"), null);
    assert.equal(retiredShopRedirect("/skins"), null);
    assert.equal(retiredShopRedirect("/payment/success"), null);
  });

  it("the removed pages redirect and no longer start a skin or bundle checkout", () => {
    const pages = [
      "src/app/shop/page.tsx",
      "src/app/shop/skin/page.tsx",
      "src/app/shop/skin/[skinId]/page.tsx",
      "src/app/shop/bundle/page.tsx",
      "src/app/shop/bundle/[bundleId]/page.tsx",
    ];
    const helper = source("src/server/shop/redirect.ts");
    assert.match(helper, /redirect\(RETIRED_SHOP_PATH\)/);
    for (const page of pages) {
      const file = source(page);
      assert.match(file, /redirectRetiredShop\(\)/);
      assert.doesNotMatch(file, /createSkinIntent|createBundleIntent|Buy now|checkout_session/);
    }

    const config = source("next.config.js");
    for (const sourcePath of [
      "/shop",
      "/shop/skin",
      "/shop/skin/:skinId",
      "/shop/bundle",
      "/shop/bundle/:bundleId",
    ]) {
      assert.match(config, new RegExp(`source: "${sourcePath}"`));
    }
    assert.match(config, /destination: "\/skins"/);
    assert.doesNotMatch(config, /\/shop\/subscribe/);

    const subscribe = source("src/app/shop/subscribe/page.tsx");
    assert.doesNotMatch(subscribe, /redirectRetiredShop/);
    assert.match(subscribe, /PayNow/);

    const payment = source("src/server/api/routers/payment.ts");
    assert.doesNotMatch(payment, /createSkinIntent|createBundleIntent/);
    assert.match(payment, /createSubIntent/);

    const checkout = source("src/server/payment/checkout.ts");
    assert.match(checkout, /canStartCheckout\(args\.line\.type\)/);
  });
});
