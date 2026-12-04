// @ts-check
// Copied in play/src/shared/skin-builder.js and hub/src/shared/skin-builder.js.
// Coolify builds each app from its own folder, so these copies stay identical.
/**
 * Skin builder v1 helpers. Colors, patterns, and names still go through
 * own-skin.js. This file only shapes the draft the builder paints live.
 */
import {
  OWN_SKIN_LIMIT,
  OWN_SKIN_PALETTES,
  OWN_SKIN_PATTERNS,
  OwnSkinError,
  channelsToHex,
  hexChannels,
  isSafePlaySkin,
  normalizeSkinHex,
  ownSkinCatalog,
  ownSkinCopy,
  parseOwnSkinConfig,
  parseOwnSkinName,
  renderOwnSkin,
} from "./own-skin.js";

/**
 * @typedef {import("./own-skin.js").OwnSkinConfig} OwnSkinConfig
 * @typedef {import("./own-skin.js").PlaySkin} PlaySkin
 */

export const skinBuilderCopy = {
  title: "Skin builder",
  lede: "Paint a card the room will see.",
  sample: "Who brings the speaker?",
  previewTag: "Preview",
  newLook: "New look",
  save: "Save look",
  saveShort: "Save",
  update: "Update look",
  wear: "Wear it",
  wearing: "On your cards",
  classic: "Classic cards",
  classicHint: "Shop skins show again.",
  drop: "Drop look",
  dropAsk: "Drop this look?",
  keep: "Keep it",
  flipFace: "See the face",
  flipBack: "See the back",
  color: "Color",
  hex: "Hex",
  lightness: "Lightness",
  chroma: "Chroma",
  hue: "Hue",
  pattern: "Pattern",
  frame: "Frame",
  frameNote: "Classic shape.",
  font: "Font",
  ink: "Ink",
  inkNote: "Ink stays readable on the card.",
  name: "Name",
  namePlaceholder: "Sunset table",
  saved: "Your looks",
  empty: "No saved looks yet.",
  slotsTitle: "Saved looks",
  previewOnly: "Preview only. Saving waits for Premium.",
  guest: "Sign in to save this look.",
  signIn: "Sign in",
  lapsedSame: "This look stays on your cards.",
  lapsedDrift: "Preview only. The look on your cards stays put.",
  premium: "Tappen Premium lets you save your own card skins.",
  getPremium: "Get Premium",
  backHome: "Back home",
  yourSkins: "Your skins",
  paintYourOwn: "Paint your own",
  checking: "Checking Premium.",
  checkFailed: "Could not check Premium. The preview still works.",
  retry: "Try again",
  savedNotice: "Saved.",
  wornNotice: "The room will see this look.",
  droppedNotice: "Dropped.",
  errorGeneric: "That did not save. Try again.",
  unreadable: "That look cannot be shown. You can still drop it.",
  listError: "Could not load your looks.",
  close: "Close",
};

/** @type {Record<string, Record<string, string>>} */
export const skinBuilderLabels = {
  palettes: {
    mist: "Mist",
    ink: "Ink",
    sunset: "Sunset",
    orange: "Orange",
    purple: "Purple",
    green: "Green",
    night: "Night",
    cream: "Cream",
  },
  gradients: {
    linear: "Linear",
    radial: "Radial",
  },
  patterns: {
    none: "None",
    speck: "Dots",
    lines: "Lines",
    grain: "Grain",
    wash: "Gradient",
    plain: "Plain",
    dots: "Dots",
    stripes: "Stripes",
    waves: "Waves",
    grid: "Grid",
  },
  tiers: {
    common: "Common",
    rare: "Rare",
    epic: "Epic",
    legendary: "Legendary",
  },
  fonts: {
    serif: "Serif",
    sans: "Sans",
    cursive: "Script",
    bang: "Bang",
  },
  fontColors: {
    dark: "Dark",
    mid: "Mid",
    light: "Light",
  },
};

/**
 * @returns {OwnSkinConfig}
 */
export function defaultOwnSkinDraft() {
  return {
    version: 2,
    color: "#ff9912",
    gradient: "solid",
    pattern: "speck",
    frame: "classic",
    tier: "rare",
    font: "bang",
    fontColor: "dark",
  };
}

/**
 * The shop default: mist, radial, no pattern, common classic frame.
 * @returns {OwnSkinConfig}
 */
export function classicPreviewDraft() {
  return {
    version: 1,
    palette: "mist",
    gradient: "radial",
    pattern: "plain",
    frame: "classic",
    tier: "common",
    font: "serif",
    fontColor: "mid",
  };
}

/** @type {Record<string, string>} */
const LEGACY_TO_QUIET = {
  plain: "none",
  dots: "speck",
  stripes: "lines",
  waves: "grain",
  grid: "lines",
};

/**
 * Editor shape. A saved palette look opens as its main color and a quiet pattern.
 * @param {OwnSkinConfig} config
 * @returns {import("./own-skin.js").FreeOwnSkinConfig}
 */
function freeDraftFromLegacy(config) {
  const palette = config.version === 1 ? OWN_SKIN_PALETTES[config.palette] : null;
  const pattern = config.version === 1 ? (LEGACY_TO_QUIET[config.pattern] ?? "none") : "none";
  return {
    version: 2,
    color: palette?.primary ?? "#ff9912",
    gradient: "solid",
    pattern,
    frame: config.frame,
    tier: config.tier,
    font: config.font,
    fontColor: config.fontColor,
  };
}

/**
 * @param {OwnSkinConfig} config
 * @returns {OwnSkinConfig}
 */
export function draftFromConfig(config) {
  const next = config.version === 2
    ? {
        version: /** @type {2} */ (2),
        color: config.color,
        gradient: config.gradient,
        pattern: config.pattern,
        frame: config.frame,
        tier: config.tier,
        font: config.font,
        fontColor: config.fontColor,
      }
    : freeDraftFromLegacy(config);
  const painted = previewOwnSkin(next);
  return painted.ok ? painted.config : next;
}

/**
 * @param {OwnSkinConfig} draft
 * @param {string} key
 * @param {string} value
 * @returns {OwnSkinConfig}
 */
export function applyDraftChoice(draft, key, value) {
  if (!draft) return draft;
  if (key === "palette" && draft.version === 1) {
    if (!ownSkinCatalog.palettes.includes(value)) return draft;
    return { ...draft, palette: value };
  }
  if (key === "pattern") {
    if (ownSkinCatalog.patterns.includes(value)) {
      const base = draft.version === 2 ? draft : freeDraftFromLegacy(draft);
      const next = { ...base, pattern: value, gradient: "solid" };
      const painted = previewOwnSkin(next);
      return painted.ok ? painted.config : next;
    }
    if (draft.version === 1 && OWN_SKIN_PATTERNS.includes(value)) {
      return { ...draft, pattern: value };
    }
    return draft;
  }
  if (key === "gradient") {
    const list = draft.version === 2 ? ["solid", "linear", "radial"] : ownSkinCatalog.gradients;
    if (!list.includes(value)) return draft;
    const next = { ...draft, gradient: value };
    if (next.version !== 2) return next;
    const painted = previewOwnSkin(next);
    return painted.ok ? painted.config : next;
  }
  if (key === "fontColor" && draft.version === 2) {
    if (!ownSkinCatalog.fontColors.includes(value)) return draft;
    const next = { ...draft, fontColor: value };
    const painted = previewOwnSkin(next);
    return painted.ok ? painted.config : draft;
  }
  /** @type {Record<string, readonly string[]>} */
  const allowed = {
    tier: ownSkinCatalog.tiers,
    font: ownSkinCatalog.fonts,
    fontColor: ownSkinCatalog.fontColors,
  };
  if (!allowed[key]?.includes(value)) return draft;
  return { ...draft, [key]: value };
}

/**
 * Accepts #RGB, #RRGGBB, or the same without a hash. Returns canonical #rrggbb.
 * @param {unknown} input
 * @returns {string | null}
 */
export function expandSkinHex(input) {
  if (typeof input !== "string") return null;
  let raw = input.trim().toLowerCase();
  if (!raw) return null;
  if (!raw.startsWith("#")) raw = `#${raw}`;
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    raw = `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  return normalizeSkinHex(raw);
}

/**
 * Six digits only. Three digit shorthand waits until the field is finished,
 * so typing #112233 is not rewritten after the third digit.
 * @param {unknown} input
 * @returns {string | null}
 */
export function completeSkinHex(input) {
  if (typeof input !== "string") return null;
  let raw = input.trim().toLowerCase();
  if (!raw) return null;
  if (!raw.startsWith("#")) raw = `#${raw}`;
  if (!/^#[0-9a-f]{6}$/.test(raw)) return null;
  return normalizeSkinHex(raw);
}

/**
 * @param {OwnSkinConfig} draft
 * @param {unknown} input
 * @returns {OwnSkinConfig}
 */
export function applyDraftColor(draft, input) {
  const hex = expandSkinHex(input);
  if (!hex || !draft) return draft;
  const base = draft.version === 2 ? draft : freeDraftFromLegacy(draft);
  const next = { ...base, color: hex };
  const painted = previewOwnSkin(next);
  return painted.ok ? painted.config : draft;
}

/**
 * @param {OwnSkinConfig | null | undefined} draft
 */
export function draftColor(draft) {
  if (draft?.version === 2) return draft.color;
  if (draft?.version === 1) return OWN_SKIN_PALETTES[draft.palette]?.primary ?? "#ff9912";
  return "#ff9912";
}

export { channelsToHex, hexChannels };

/**
 * @param {OwnSkinConfig | null | undefined} left
 * @param {OwnSkinConfig | null | undefined} right
 */
export function draftsEqual(left, right) {
  if (!left || !right || left.version !== right.version) return false;
  if (left.version === 2 && right.version === 2) {
    return (
      left.color === right.color &&
      left.gradient === right.gradient &&
      left.pattern === right.pattern &&
      left.frame === right.frame &&
      left.tier === right.tier &&
      left.font === right.font &&
      left.fontColor === right.fontColor
    );
  }
  if (left.version !== 1 || right.version !== 1) return false;
  return (
    left.palette === right.palette &&
    left.gradient === right.gradient &&
    left.pattern === right.pattern &&
    left.frame === right.frame &&
    left.tier === right.tier &&
    left.font === right.font &&
    left.fontColor === right.fontColor
  );
}

/**
 * @param {unknown} playSkin
 * @returns {OwnSkinConfig | null}
 */
export function draftFromPlaySkin(playSkin) {
  if (!isSafePlaySkin(playSkin)) return null;
  const palette = Object.keys(OWN_SKIN_PALETTES).find((name) => {
    const entry = OWN_SKIN_PALETTES[name];
    return (
      entry?.primary === playSkin.background.colors.primary &&
      entry.secondary === playSkin.background.colors.secondary &&
      entry.pattern === playSkin.patternColor
    );
  });
  if (palette && OWN_SKIN_PATTERNS.includes(playSkin.pattern)) {
    return {
      version: 1,
      palette,
      gradient: playSkin.background.type,
      pattern: playSkin.pattern,
      frame: playSkin.border.frame,
      tier: playSkin.border.rarity,
      font: playSkin.font.type,
      fontColor: playSkin.font.color,
    };
  }
  return {
    version: 2,
    color: playSkin.background.colors.primary,
    gradient: playSkin.background.type,
    pattern: playSkin.pattern,
    frame: playSkin.border.frame,
    tier: playSkin.border.rarity,
    font: playSkin.font.type,
    fontColor: playSkin.font.color,
  };
}

/**
 * @param {OwnSkinConfig} draft
 * @param {unknown} playSkin
 */
export function draftMatchesPlaySkin(draft, playSkin) {
  return draftsEqual(draft, draftFromPlaySkin(playSkin));
}

/**
 * @param {unknown} draft
 * @returns {{ ok: true, config: OwnSkinConfig, playSkin: PlaySkin } | { ok: false, message: string }}
 */
export function previewOwnSkin(draft) {
  try {
    const config = parseOwnSkinConfig(draft);
    return { ok: true, config, playSkin: renderOwnSkin(config) };
  } catch (error) {
    const message = error instanceof OwnSkinError ? error.message : ownSkinCopy.invalid;
    return { ok: false, message };
  }
}

/**
 * Card back input for an own skin. Full skin color, no pattern and no words.
 * Highlight stays empty so the back does not invent a second paint job.
 * @param {unknown} playSkin
 * @returns {{ primary: string, secondary: string, highlight: null, rarity: string } | null}
 */
export function cardBackInputForOwnSkin(playSkin) {
  if (!isSafePlaySkin(playSkin)) return null;
  return {
    primary: playSkin.background.colors.primary,
    secondary: playSkin.background.colors.secondary,
    highlight: null,
    rarity: playSkin.border.rarity,
  };
}

/**
 * @param {unknown} input
 * @returns {{ ok: true, name: string } | { ok: false, message: string }}
 */
export function readSkinName(input) {
  try {
    return { ok: true, name: parseOwnSkinName(input) };
  } catch (error) {
    const message = error instanceof OwnSkinError ? error.message : ownSkinCopy.name;
    return { ok: false, message };
  }
}

/**
 * @param {string} palette
 * @param {readonly string[]} taken
 */
export function suggestSkinName(palette, taken) {
  const named = skinBuilderLabels.palettes?.[palette];
  const base = named ?? (palette.trim() ? palette.trim() : "Look");
  if (!taken.includes(base)) return base;
  for (let i = 2; i <= OWN_SKIN_LIMIT; i += 1) {
    const name = `${base} ${i}`;
    if (!taken.includes(name)) return name;
  }
  return base;
}

/**
 * A short name from the painted color. Used for a new look.
 * @param {string} hex
 */
function hueName(hex) {
  const { r, g, b } = hexChannels(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 510;
  const saturation = max === min ? 0 : (max - min) / (255 * (1 - Math.abs(2 * light - 1)));
  if (saturation < 0.18) {
    if (light > 0.82) return "Mist";
    if (light < 0.2) return "Ink";
    return "Stone";
  }
  const delta = max - min;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  if (hue < 18 || hue >= 345) return "Red";
  if (hue < 45) return "Orange";
  if (hue < 70) return "Gold";
  if (hue < 160) return "Green";
  if (hue < 200) return "Teal";
  if (hue < 255) return "Blue";
  if (hue < 320) return "Purple";
  return "Pink";
}

/**
 * @param {OwnSkinConfig} draft
 * @param {readonly string[]} taken
 */
export function suggestDraftName(draft, taken) {
  if (draft.version === 1) return suggestSkinName(draft.palette, taken);
  return suggestSkinName(hueName(draft.color), taken);
}

/**
 * A known count renders as `3 / 12`. An unknown count does not pretend to be zero.
 * @param {number | null | undefined} count
 */
export function skinSlotLabel(count) {
  if (typeof count !== "number" || !Number.isInteger(count) || count < 0) {
    return `Up to ${OWN_SKIN_LIMIT}`;
  }
  return `${Math.min(count, OWN_SKIN_LIMIT)} / ${OWN_SKIN_LIMIT}`;
}

/**
 * @param {number} count
 */
export function canCreateOwnSkin(count) {
  return count < OWN_SKIN_LIMIT;
}

/**
 * @param {{ editing: boolean, count: number }} input
 * @returns {"create" | "update" | "blocked"}
 */
export function saveAction(input) {
  if (input.editing) return "update";
  if (!canCreateOwnSkin(input.count)) return "blocked";
  return "create";
}

/**
 * @param {"guest" | "loading" | "ready" | "error"} status
 * @param {boolean} premium
 * @returns {"guest" | "loading" | "error" | "edit" | "readonly"}
 */
export function builderAccess(status, premium) {
  if (status === "guest") return "guest";
  if (status === "loading") return "loading";
  if (status === "error") return "error";
  return premium ? "edit" : "readonly";
}

/**
 * @param {"guest" | "loading" | "error" | "edit" | "readonly"} access
 */
export function canMutateSkins(access) {
  return access === "edit";
}

/**
 * Guest, loading, a failed Premium check, or a ready account.
 * `signedInProp === false` skips the network check (the iOS shell already knows).
 * @param {{
 *   signedInProp: boolean | undefined,
 *   pending: boolean,
 *   success: boolean,
 *   unauthorized: boolean,
 *   premium: boolean,
 * }} input
 * @returns {"guest" | "loading" | "error" | "edit" | "readonly"}
 */
export function accountAccess(input) {
  if (input.signedInProp === false) return builderAccess("guest", false);
  if (input.pending) return builderAccess("loading", false);
  if (input.unauthorized) return builderAccess("guest", false);
  if (!input.success) return builderAccess("error", false);
  return builderAccess("ready", input.premium);
}

/**
 * @param {string} name
 */
export function palettePrimary(name) {
  return OWN_SKIN_PALETTES[name]?.primary ?? "#1d1f2f";
}

/**
 * @param {string} group
 * @param {string} id
 */
export function choiceLabel(group, id) {
  return skinBuilderLabels[group]?.[id] ?? id;
}

/**
 * Quiet patterns. A worn loud pattern stays in the row so its chip can show.
 * @param {OwnSkinConfig | null | undefined} draft
 * @returns {string[]}
 */
export function patternChoices(draft) {
  const quiet = ownSkinCatalog.patterns;
  const current = draft?.pattern;
  if (typeof current === "string" && !quiet.includes(current) && OWN_SKIN_PATTERNS.includes(current)) {
    return [...quiet, current];
  }
  return quiet;
}

/**
 * Where a Premium or sign-in prompt may send the person.
 * iOS never gets a shop or checkout URL.
 * @param {"hub" | "play" | "ios"} surface
 */
export function builderSurfacePrompt(surface) {
  if (surface === "ios") {
    return {
      premiumHref: null,
      premiumAction: null,
      signInHref: "/account",
      signInAction: skinBuilderCopy.signIn,
    };
  }
  if (surface === "hub") {
    return {
      premiumHref: "/shop/subscribe",
      premiumAction: skinBuilderCopy.getPremium,
      signInHref: "/api/auth/signin",
      signInAction: skinBuilderCopy.signIn,
    };
  }
  return {
    premiumHref: "https://hub.tappen.app/shop/subscribe",
    premiumAction: skinBuilderCopy.getPremium,
    signInHref: "/api/auth/signin",
    signInAction: skinBuilderCopy.signIn,
  };
}

/**
 * @param {string} text
 */
export function hasForbiddenDash(text) {
  return text.includes("\u2014") || text.includes("\u2013") || text.includes(" - ");
}

/**
 * Every player-facing string in this module, for the dash check.
 */
export function skinBuilderText() {
  /** @type {string[]} */
  const chunks = [];
  const walk = (/** @type {unknown} */ value) => {
    if (typeof value === "string") chunks.push(value);
    else if (value && typeof value === "object") {
      for (const nested of Object.values(value)) walk(nested);
    }
  };
  walk(skinBuilderCopy);
  walk(skinBuilderLabels);
  return chunks.join("\n");
}
