/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isAdminEmail } from "./admin";

describe("moderation allowlist", () => {
  it("matches emails from ADMIN_EMAILS and ignores everyone else", () => {
    const allowlist = "Ada@Example.com, bob@example.com";
    assert.equal(isAdminEmail("ada@example.com", allowlist), true);
    assert.equal(isAdminEmail(" Bob@example.com ", allowlist), true);
    assert.equal(isAdminEmail("cara@example.com", allowlist), false);
    assert.equal(isAdminEmail("ada@example.com", undefined), false);
    assert.equal(isAdminEmail(null, allowlist), false);
    assert.equal(isAdminEmail("ada@example.com", " , "), false);
  });
});
