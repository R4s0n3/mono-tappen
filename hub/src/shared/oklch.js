// @ts-check
// Copied in play/src/shared/oklch.js and hub/src/shared/oklch.js.
// Coolify builds each app from its own folder, so these copies stay identical.
/**
 * OKLCH for the skin builder. Storage stays sRGB hex.
 * Out of gamut colors lose chroma at the same lightness and hue.
 */

/** Generous chroma. sRGB tops out lower for most hues, and the extra is mapped in. */
export const OKLCH_CHROMA_MAX = 0.4;

const HEX6 = /^#([0-9a-f]{6})$/i;

/**
 * @param {number} value
 * @param {number} fallback
 */
function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * @param {number} hue
 */
function wrapHue(hue) {
  const turns = ((hue % 360) + 360) % 360;
  return turns;
}

/**
 * @param {number} channel 0 to 1 sRGB
 */
function toLinear(channel) {
  const abs = Math.abs(channel);
  const sign = channel < 0 ? -1 : 1;
  if (abs <= 0.04045) return (sign * abs) / 12.92;
  return sign * ((abs + 0.055) / 1.055) ** 2.4;
}

/**
 * @param {number} channel linear light
 */
function toSrgbByte(channel) {
  const v = Math.min(1, Math.max(0, channel));
  const encoded = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, encoded)) * 255);
}

/**
 * @param {number} l
 * @param {number} c
 * @param {number} h
 * @returns {[number, number, number]}
 */
function linearFromOklch(l, c, h) {
  const hue = wrapHue(h);
  const rad = (hue * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const lmsL = l + 0.3963377774 * a + 0.2158037573 * b;
  const lmsM = l - 0.1055613458 * a - 0.0638541728 * b;
  const lmsS = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = lmsL * lmsL * lmsL;
  const m3 = lmsM * lmsM * lmsM;
  const s3 = lmsS * lmsS * lmsS;
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
}

/**
 * @param {number} r
 * @param {number} g
 * @param {number} b
 */
function inGamut(r, g, b) {
  const eps = 1e-4;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Lower chroma until the color fits sRGB. Lightness and hue stay put.
 * @param {number} l
 * @param {number} c
 * @param {number} h
 */
function mapChroma(l, c, h) {
  if (inGamut(...linearFromOklch(l, c, h))) return c;
  let lo = 0;
  let hi = c;
  for (let step = 0; step < 24; step += 1) {
    const mid = (lo + hi) / 2;
    if (inGamut(...linearFromOklch(l, mid, h))) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * @param {number} r
 * @param {number} g
 * @param {number} b
 */
function bytesToHex(r, g, b) {
  const part = (/** @type {number} */ channel) => channel.toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * Gamut mapped sRGB hex for an OKLCH color.
 * @param {number} lightness 0 to 1
 * @param {number} chroma
 * @param {number} hue degrees
 * @returns {string}
 */
export function oklchToHex(lightness, chroma, hue) {
  const l = Math.min(1, Math.max(0, finite(lightness, 0)));
  const c = Math.max(0, finite(chroma, 0));
  const h = finite(hue, 0);
  const mapped = mapChroma(l, c, h);
  const [r, g, b] = linearFromOklch(l, mapped, h);
  return bytesToHex(toSrgbByte(r), toSrgbByte(g), toSrgbByte(b));
}

/**
 * @param {unknown} hex
 * @returns {{ l: number, c: number, h: number }}
 */
export function hexToOklch(hex) {
  const match = typeof hex === "string" ? HEX6.exec(hex.trim()) : null;
  const packed = match?.[1] ? Number.parseInt(match[1], 16) : 0;
  const r = toLinear(((packed >> 16) & 255) / 255);
  const g = toLinear(((packed >> 8) & 255) / 255);
  const b = toLinear((packed & 255) / 255);
  const lmsL = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const lmsM = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const lmsS = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * lmsL + 0.793617785 * lmsM - 0.0040720468 * lmsS;
  const a = 1.9779984951 * lmsL - 2.428592205 * lmsM + 0.4505937099 * lmsS;
  const b2 = 0.0259040371 * lmsL + 0.7827717662 * lmsM - 0.808675766 * lmsS;
  const c = Math.hypot(a, b2);
  let h = (Math.atan2(b2, a) * 180) / Math.PI;
  if (!Number.isFinite(h) || c < 1e-4) h = 0;
  else if (h < 0) h += 360;
  return { l, c, h };
}

/**
 * A CSS track of the color the slider will actually show.
 * @param {"l" | "c" | "h"} axis
 * @param {number} lightness
 * @param {number} chroma
 * @param {number} hue
 */
export function oklchSliderTrack(axis, lightness, chroma, hue) {
  const count = axis === "h" ? 24 : 16;
  /** @type {string[]} */
  const stops = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const hex =
      axis === "l"
        ? oklchToHex(t, chroma, hue)
        : axis === "c"
          ? oklchToHex(lightness, t * OKLCH_CHROMA_MAX, hue)
          : oklchToHex(lightness, chroma, t * 360);
    stops.push(`${hex} ${(t * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
