/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { privateCardsToErase } from "./delete-account.ts";

describe("private card erasure", () => {
  it("deletes cards that were never drawn and blanks cards a room already showed", () => {
    const split = privateCardsToErase({
      cardIds: ["fresh", "played", "also-fresh"],
      playedIds: ["played", "missing"],
    });
    assert.deepEqual(split.deleteIds, ["fresh", "also-fresh"]);
    assert.deepEqual(split.blankIds, ["played"]);
  });

  it("deletes every private card when none were drawn", () => {
    assert.deepEqual(privateCardsToErase({ cardIds: ["a"], playedIds: [] }), {
      deleteIds: ["a"],
      blankIds: [],
    });
  });
});
