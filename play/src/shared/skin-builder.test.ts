/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { cardBackTone } from "./card-back";
import { OWN_SKIN_PALETTES, ownSkinCatalog, renderOwnSkin } from "./own-skin.js";
import {
  accountAccess,
  applyDraftChoice,
  applyDraftColor,
  builderSurfacePrompt,
  canCreateOwnSkin,
  canMutateSkins,
  cardBackInputForOwnSkin,
  choiceLabel,
  classicPreviewDraft,
  defaultOwnSkinDraft,
  draftFromConfig,
  draftFromPlaySkin,
  draftMatchesPlaySkin,
  completeSkinHex,
  expandSkinHex,
  hasForbiddenDash,
  patternChoices,
  previewOwnSkin,
  readSkinName,
  saveAction,
  skinBuilderLabels,
  skinBuilderText,
  skinSlotLabel,
  suggestDraftName,
  suggestSkinName,
} from "./skin-builder.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");

function cardBackMarkup(source: string) {
  const start = source.indexOf("<CardBack");
  const end = source.indexOf("/>", start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}

describe("skin builder drafts", () => {
  it("paints a safe card from the default draft and updates as choices change", () => {
    const draft = defaultOwnSkinDraft();
    const first = previewOwnSkin(draft);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.playSkin.background.colors.primary, "#ff9912");
    assert.equal(first.playSkin.pattern, "speck");
    assert.equal(first.playSkin.font.type, "bang");
    assert.equal(first.playSkin.border.rarity, "rare");

    const next = previewOwnSkin(applyDraftChoice(applyDraftColor(draft, "#112233"), "pattern", "wash"));
    assert.equal(next.ok, true);
    if (!next.ok) return;
    assert.equal(next.playSkin.background.colors.primary, "#112233");
    assert.equal(next.playSkin.pattern, "wash");
    assert.equal(next.playSkin.background.type, "solid");
    assert.equal(next.playSkin.background.colors.secondary, "#112233");
    const ignored = applyDraftColor(draft, "nope");
    assert.equal(ignored.version, 2);
    if (ignored.version === 2 && draft.version === 2) assert.equal(ignored.color, draft.color);
    assert.equal(applyDraftChoice(draft, "pattern", "waves").pattern, draft.pattern);
    assert.equal(applyDraftChoice(draft, "frame", "gold").frame, "classic");
    assert.equal(expandSkinHex("f91"), "#ff9911");
    assert.equal(expandSkinHex("#FF9912"), "#ff9912");
    assert.equal(completeSkinHex("#112"), null);
    assert.equal(completeSkinHex("112"), null);
    assert.equal(completeSkinHex("#112233"), "#112233");
    assert.equal(completeSkinHex("112233"), "#112233");
    assert.deepEqual(patternChoices(defaultOwnSkinDraft()), [...ownSkinCatalog.patterns]);
    assert.equal(suggestDraftName(draft, []), "Orange");
  });

  it("keeps the card back to skin color, the mark, and gloss", () => {
    const legendary = previewOwnSkin({ ...defaultOwnSkinDraft(), tier: "legendary", pattern: "grain" });
    assert.equal(legendary.ok, true);
    if (!legendary.ok) return;
    const input = cardBackInputForOwnSkin(legendary.playSkin);
    assert.ok(input);
    assert.equal(input?.highlight, null);
    assert.equal(Object.hasOwn(input ?? {}, "pattern"), false);
    assert.equal(JSON.stringify(input).includes("grain"), false);
    const tone = cardBackTone(input);
    assert.equal(tone.fill, "#ff9912");
    assert.ok(tone.gloss > 0.75);
    assert.equal(tone.glossTint, "#ffffff");

    const roundTrip = draftFromPlaySkin(legendary.playSkin);
    assert.equal(roundTrip?.tier, "legendary");
    assert.equal(roundTrip?.pattern, "grain");
    assert.equal(draftMatchesPlaySkin(roundTrip ?? defaultOwnSkinDraft(), legendary.playSkin), true);
    assert.equal(draftFromPlaySkin(renderOwnSkin(classicPreviewDraft()))?.pattern, "plain");
  });

  it("opens a saved palette skin as that color with a quiet pattern", () => {
    const legacy = previewOwnSkin({
      version: 1,
      palette: "night",
      gradient: "radial",
      pattern: "stripes",
      frame: "classic",
      tier: "epic",
      font: "serif",
      fontColor: "light",
    });
    assert.equal(legacy.ok, true);
    if (!legacy.ok) return;
    assert.equal(legacy.playSkin.background.colors.primary, OWN_SKIN_PALETTES.night?.primary);
    assert.equal(legacy.playSkin.pattern, "stripes");
    const opened = draftFromConfig(legacy.config);
    assert.equal(opened.version, 2);
    if (opened.version !== 2) return;
    assert.equal(opened.color, OWN_SKIN_PALETTES.night?.primary);
    assert.equal(opened.pattern, "lines");
    const worn = draftFromPlaySkin(legacy.playSkin);
    assert.equal(worn?.pattern, "stripes");
    assert.ok(patternChoices(worn).includes("stripes"));
    assert.equal(draftMatchesPlaySkin(worn ?? defaultOwnSkinDraft(), legacy.playSkin), true);
  });

  it("names looks, counts the 12 slots, and gates saving", () => {
    assert.equal(suggestSkinName("sunset", []), "Sunset");
    assert.equal(suggestSkinName("sunset", ["Sunset"]), "Sunset 2");
    assert.equal(choiceLabel("fonts", "cursive"), "Script");
    assert.equal(choiceLabel("missing", "nope"), "nope");
    assert.equal(readSkinName("  Sunset table ").ok, true);
    assert.equal(readSkinName("").ok, false);
    assert.equal(skinSlotLabel(3), "3 / 12");
    assert.equal(skinSlotLabel(0), "0 / 12");
    assert.equal(skinSlotLabel(null), "Up to 12");
    assert.equal(canCreateOwnSkin(11), true);
    assert.equal(canCreateOwnSkin(12), false);
    assert.equal(saveAction({ editing: false, count: 12 }), "blocked");
    assert.equal(saveAction({ editing: true, count: 12 }), "update");
    assert.equal(saveAction({ editing: false, count: 2 }), "create");
  });

  it("lets guests explore and only lets Premium change skins", () => {
    assert.equal(accountAccess({ signedInProp: false, pending: true, success: false, unauthorized: false, premium: false }), "guest");
    assert.equal(accountAccess({ signedInProp: undefined, pending: true, success: false, unauthorized: false, premium: false }), "loading");
    assert.equal(accountAccess({ signedInProp: true, pending: false, success: false, unauthorized: true, premium: false }), "guest");
    assert.equal(accountAccess({ signedInProp: true, pending: false, success: false, unauthorized: false, premium: false }), "error");
    assert.equal(accountAccess({ signedInProp: true, pending: false, success: true, unauthorized: false, premium: true }), "edit");
    assert.equal(accountAccess({ signedInProp: true, pending: false, success: true, unauthorized: false, premium: false }), "readonly");
    assert.equal(canMutateSkins("edit"), true);
    assert.equal(canMutateSkins("readonly"), false);
    assert.equal(canMutateSkins("guest"), false);
  });

  it("keeps shop and checkout links off the iOS prompt", () => {
    const ios = builderSurfacePrompt("ios");
    const encoded = JSON.stringify(ios);
    assert.equal(ios.premiumHref, null);
    assert.equal(ios.premiumAction, null);
    assert.equal(ios.signInHref, "/account");
    assert.equal(/https?:|stripe|checkout|shop/i.test(encoded), false);

    const play = builderSurfacePrompt("play");
    assert.equal(play.premiumHref, "https://hub.tappen.app/shop/subscribe");
    const hub = builderSurfacePrompt("hub");
    assert.equal(hub.premiumHref, "/shop/subscribe");
  });

  it("keeps builder copy free of dashes and clinical wording", () => {
    const text = skinBuilderText();
    assert.equal(hasForbiddenDash(text), false);
    assert.equal(/therap|drinking/i.test(text), false);
    for (const group of Object.values(skinBuilderLabels)) {
      for (const label of Object.values(group)) assert.equal(hasForbiddenDash(label), false);
    }
    for (const key of ["palettes", "gradients", "patterns", "tiers", "fonts", "fontColors"] as const) {
      for (const id of ownSkinCatalog[key]) assert.equal(typeof choiceLabel(key, id), "string");
    }
  });

  it("keeps the helper and the card back identical in hub and play", () => {
    const pairs: Array<[string, string]> = [
      ["play/src/shared/skin-builder.js", "hub/src/shared/skin-builder.js"],
      ["play/src/shared/oklch.js", "hub/src/shared/oklch.js"],
      ["play/src/shared/card-back.ts", "hub/src/shared/card-back.ts"],
      ["play/src/app/_components/tappen-card/card-back.tsx", "hub/src/app/_components/tappen-card/card-back.tsx"],
      ["play/src/app/_components/tappen-card/mark.tsx", "hub/src/app/_components/tappen-card/mark.tsx"],
    ];
    for (const [left, right] of pairs) {
      assert.equal(
        fs.readFileSync(path.join(repo, left), "utf8"),
        fs.readFileSync(path.join(repo, right), "utf8"),
        left,
      );
    }
  });

  it("keeps the skin builder off the play website", () => {
    const webHome = fs.readFileSync(path.join(repo, "play/src/app/page.tsx"), "utf8");
    assert.equal(fs.existsSync(path.join(repo, "play/src/app/skins/page.tsx")), false);
    assert.doesNotMatch(webHome, /\/skins/);
    assert.match(webHome, /<span className="text-xs uppercase">join<\/span>/);
    assert.match(
      webHome,
      /<Link href="https:\/\/hub\.tappen\.app" className="text-sm font-bold z-50">Tappen Hub<\/Link>/,
    );
    const nativeHome = fs.readFileSync(path.join(repo, "play/native/src/screens/home.tsx"), "utf8");
    const nativeAccount = fs.readFileSync(path.join(repo, "play/native/src/screens/account.tsx"), "utf8");
    assert.match(nativeHome, /to="\/skins"/);
    assert.match(nativeAccount, /to="\/skins"/);
  });

  it("does not put a shop link in the iOS builder screen", () => {
    const playUi = fs.readFileSync(path.join(repo, "play/src/app/_components/skin-builder/skin-builder.tsx"), "utf8");
    const nativeScreen = fs.readFileSync(path.join(repo, "play/native/src/screens/skins.tsx"), "utf8");
    const screens = fs.readFileSync(path.join(repo, "play/native/src/screens.tsx"), "utf8");
    for (const source of [playUi, nativeScreen]) {
      assert.equal(source.includes("\u2014"), false);
      assert.equal(source.includes("\u2013"), false);
      assert.equal(source.includes(" - "), false);
    }
    assert.match(playUi, /type="color"/);
    assert.match(playUi, /type="range"/);
    assert.match(playUi, /oklchSliderTrack/);
    assert.doesNotMatch(playUi, /skinBuilderCopy\.red/);
    assert.match(playUi, /completeSkinHex\(event\.target\.value\)/);
    assert.match(playUi, /expandSkinHex\(raw\)/);
    assert.match(playUi, /patternChoices\(draft\)/);
    const hubUi = fs.readFileSync(path.join(repo, "hub/src/app/skins/_components/skin-builder.tsx"), "utf8");
    assert.match(hubUi, /completeSkinHex\(event\.target\.value\)/);
    assert.match(hubUi, /expandSkinHex\(raw\)/);
    assert.match(hubUi, /patternChoices\(draft\)/);
    assert.doesNotMatch(playUi, /ownSkinCatalog\.palettes/);
    assert.match(playUi, /getRuntime\(\)\.platform === "ios"/);
    assert.match(playUi, /builderSurfacePrompt\(surface\)/);
    assert.doesNotMatch(playUi, /stripe|checkout|hub\.tappen|shop\/subscribe/i);
    assert.doesNotMatch(nativeScreen, /stripe|checkout|hub\.tappen|shop\/subscribe/i);
    assert.match(screens, /path: "\/skins"/);
    assert.match(playUi, /skin-stage/);
    assert.match(hubUi, /skin-stage/);
    assert.match(playUi, /skin-sheet/);
    assert.match(hubUi, /skin-sheet/);
    assert.match(playUi, /openTool\("color"\)/);
    assert.match(hubUi, /openTool\("color"\)/);
    assert.match(playUi, /safe-area-inset-bottom|skin-stage/);
    const playCss = fs.readFileSync(path.join(repo, "play/src/styles/globals.css"), "utf8");
    const hubCss = fs.readFileSync(path.join(repo, "hub/src/styles/globals.css"), "utf8");
    for (const css of [playCss, hubCss]) {
      assert.match(css, /100dvh/);
      assert.match(css, /env\(safe-area-inset-top\)/);
      assert.match(css, /env\(safe-area-inset-bottom\)/);
    }
    assert.match(playUi, /min-w-11/);
    assert.match(hubUi, /min-w-11/);
    const back = cardBackMarkup(playUi);
    assert.match(back, /primary=\{back\.primary\}/);
    assert.doesNotMatch(back, /pattern/);
    assert.equal(back.includes(">"), false);
  });
});
