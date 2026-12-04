/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hideCardLocally, readHiddenCardIds, readOrCreateDeviceId } from "./hidden-cards.ts";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

describe("local card hide", () => {
  it("hides a reported card on this device", () => {
    const storage = memory();
    assert.deepEqual(hideCardLocally(storage, "card-1"), ["card-1"]);
    assert.deepEqual(hideCardLocally(storage, "card-1"), ["card-1"]);
    assert.deepEqual(hideCardLocally(storage, "card-2"), ["card-1", "card-2"]);
    assert.deepEqual(readHiddenCardIds(storage), ["card-1", "card-2"]);
  });

  it("keeps one anonymous device id", () => {
    const storage = memory();
    const first = readOrCreateDeviceId(storage, () => "device-1234");
    const second = readOrCreateDeviceId(storage, () => "device-9999");
    assert.equal(first, "device-1234");
    assert.equal(second, "device-1234");
  });
});
