import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const nativeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const playRoot = path.resolve(nativeRoot, "..");

describe("native play dock", () => {
  const home = fs.readFileSync(path.join(nativeRoot, "src/screens/home.tsx"), "utf8");
  const dock = fs.readFileSync(path.join(nativeRoot, "src/screens/play-dock.tsx"), "utf8");
  const cards = fs.readFileSync(path.join(playRoot, "src/app/_components/game-cards.tsx"), "utf8");
  const webHome = fs.readFileSync(path.join(playRoot, "src/app/page.tsx"), "utf8");

  it("keeps the website card controls on the overlay", () => {
    assert.match(cards, /controls\?: "overlay" \| "external"/);
    assert.match(cards, /controls = "overlay"/);
    assert.match(cards, /absolute bottom-6/);
    assert.doesNotMatch(webHome, /controls=/);
  });

  it("moves native card controls into a safe-area dock", () => {
    assert.match(home, /controls="external"/);
    assert.match(home, /env\(safe-area-inset-bottom\)/);
    assert.match(home, /pt-\[max\(1rem,var\(--safe-top-clear\)\)\]/);
    assert.match(dock, /min-h-11/);
  });

  it("keeps top-pinned content below the iOS status bar blur", () => {
    const globals = fs.readFileSync(path.join(playRoot, "src/styles/globals.css"), "utf8");
    assert.match(globals, /--safe-top-clear: calc\(env\(safe-area-inset-top\) \+ min\(/);
    assert.match(webHome, /pt-\[max\(3rem,var\(--safe-top-clear\)\)\]/);
  });

  it("keeps the dock actions", () => {
    assert.match(dock, /min-h-12/);
    assert.match(dock, /aria-label="Previous card"/);
    assert.match(dock, /aria-label="Next card"/);
    assert.match(dock, /Host a night/);
    assert.match(dock, /Join with a code/);
    assert.match(dock, /to="\/host"/);
    assert.match(dock, /to="\/join"/);
    assert.match(cards, /previous: goBack/);
    assert.match(cards, /swipe\("right"\)/);
  });

  it("opens the skin builder without a shop or checkout link", () => {
    const screens = fs.readFileSync(path.join(nativeRoot, "src/screens.tsx"), "utf8");
    const screen = fs.readFileSync(path.join(nativeRoot, "src/screens/skins.tsx"), "utf8");
    const home = fs.readFileSync(path.join(nativeRoot, "src/screens/home.tsx"), "utf8");
    const account = fs.readFileSync(path.join(nativeRoot, "src/screens/account.tsx"), "utf8");
    const builder = fs.readFileSync(path.join(playRoot, "src/app/_components/skin-builder/skin-builder.tsx"), "utf8");
    assert.match(screens, /path: "\/skins"/);
    assert.match(screen, /SkinBuilder/);
    assert.match(home, /to="\/skins"/);
    assert.match(account, /to="\/skins"/);
    for (const source of [screen, home, account, builder]) {
      assert.doesNotMatch(source, /stripe|checkout|hub\.tappen|shop\/subscribe/i);
    }
  });
});
