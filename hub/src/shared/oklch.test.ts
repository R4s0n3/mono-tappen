/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OKLCH_CHROMA_MAX, hexToOklch, oklchSliderTrack, oklchToHex } from "./oklch.js";

function hueGap(left: number, right: number) {
  const gap = Math.abs(left - right) % 360;
  return Math.min(gap, 360 - gap);
}

describe("oklch", () => {
  it("round trips sRGB hex, including black, white, and gray", () => {
    for (const hex of ["#000000", "#ffffff", "#808080", "#ff0000", "#00ff00", "#0000ff", "#ff9912", "#777777", "#112233"]) {
      const { l, c, h } = hexToOklch(hex);
      assert.equal(oklchToHex(l, c, h), hex);
    }
    assert.ok(hexToOklch("#000000").l < 0.001);
    assert.ok(hexToOklch("#ffffff").l > 0.999);
    assert.ok(hexToOklch("#808080").c < 0.001);
    assert.equal(hexToOklch("nope").l, 0);
  });

  it("keeps chroma 0 gray and wraps hue", () => {
    const gray = oklchToHex(0.5, 0, 123);
    assert.match(gray, /^#([0-9a-f]{2})\1\1$/);
    assert.equal(oklchToHex(0.6, 0.15, 0), oklchToHex(0.6, 0.15, 360));
    assert.equal(oklchToHex(0.6, 0.15, -20), oklchToHex(0.6, 0.15, 340));
    assert.equal(oklchToHex(0.6, 0.15, 370), oklchToHex(0.6, 0.15, 10));
    assert.equal(oklchToHex(0, 0.3, 120), "#000000");
    assert.equal(oklchToHex(1, 0.3, 200), "#ffffff");
    assert.equal(oklchToHex(-0.2, 0.1, 10), oklchToHex(0, 0.1, 10));
    assert.equal(oklchToHex(1.4, 0.1, 10), oklchToHex(1, 0.1, 10));
  });

  it("maps out of gamut colors by lowering chroma, not by clipping channels", () => {
    const mapped = oklchToHex(0.7, 0.4, 29);
    const again = oklchToHex(0.7, 0.32, 29);
    assert.equal(mapped, again);
    const back = hexToOklch(mapped);
    assert.ok(back.c < 0.25);
    assert.ok(back.c > 0.1);
    assert.ok(Math.abs(back.l - 0.7) < 0.02);
    assert.ok(hueGap(back.h, 29) < 1.5);
    const clipped = "#ff5c4d";
    assert.notEqual(mapped, clipped);
    assert.ok(OKLCH_CHROMA_MAX >= 0.4);
    const vivid = hexToOklch(oklchToHex(0.6, OKLCH_CHROMA_MAX, 140));
    assert.ok(vivid.c > 0.15);
  });

  it("builds slider tracks from in gamut hex only", () => {
    for (const axis of ["l", "c", "h"] as const) {
      const track = oklchSliderTrack(axis, 0.62, 0.2, 40);
      assert.match(track, /^linear-gradient\(90deg, /);
      assert.doesNotMatch(track, /url\s*\(|;|expression/i);
      const colors = track.match(/#[0-9a-f]{6}/g) ?? [];
      assert.ok(colors.length >= 16);
      for (const color of colors) {
        const { l, c, h } = hexToOklch(color);
        assert.equal(oklchToHex(l, c, h), color);
      }
    }
  });
});
