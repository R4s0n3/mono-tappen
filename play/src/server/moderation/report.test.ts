/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers cases by calling it() */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { reasons } from "../../util/reasons.ts";
import {
  HIDE_AFTER_REPORTS,
  REPORT_LIMIT,
  actorCountAfter,
  clientIpFromHeaders,
  hashReportIp,
  isDuplicateOpen,
  moderationAfterReport,
  planReport,
  planResolve,
  reportActorFromRequest,
} from "./report.ts";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

const base = {
  reason: "hate-speech",
  cardFound: true,
  moderation: "CLEAR" as const,
  userId: null,
  deviceId: "device-1234",
  ipHash: "ip-hash",
  recentByIp: 0,
  recentByDevice: 0,
  recentByUser: 0,
  openReports: [],
};

describe("card reports", () => {
  it("accepts a guest report and an account report", () => {
    const guest = planReport(base);
    assert.equal(guest.action, "create");
    if (guest.action !== "create") return;
    assert.equal(guest.moderation, "CLEAR");
    assert.equal(guest.damage, 400);

    const account = planReport({ ...base, userId: "user-1", deviceId: null });
    assert.equal(account.action, "create");
  });

  it("hides a card from Discover after three different reporters", () => {
    const openReports = [
      { userId: null, deviceId: "device-aaaa", ipHash: "a" },
      { userId: null, deviceId: "device-bbbb", ipHash: "b" },
    ];
    assert.equal(actorCountAfter(openReports, { userId: null, deviceId: "device-cccc", ipHash: "c" }, false), 3);
    const plan = planReport({ ...base, deviceId: "device-cccc", openReports });
    assert.equal(plan.action, "create");
    if (plan.action !== "create") return;
    assert.equal(plan.moderation, "HIDDEN");
    assert.equal(HIDE_AFTER_REPORTS, 3);
  });

  it("does not let one network address count as three reporters", () => {
    const openReports = [{ userId: null, deviceId: null, ipHash: "same" }];
    const again = planReport({
      ...base,
      deviceId: null,
      ipHash: "same",
      openReports,
    });
    assert.equal(again.action, "create");
    if (again.action !== "create") return;
    assert.equal(again.moderation, "CLEAR");
    assert.equal(actorCountAfter(openReports, { userId: null, deviceId: null, ipHash: "same" }, false), 1);
  });

  it("keeps a second report from the same account or device from stacking", () => {
    const openReports = [{ userId: "user-1", deviceId: "device-1234", ipHash: "ip" }];
    assert.equal(isDuplicateOpen(openReports, { userId: "user-1", deviceId: null, ipHash: null }), true);
    assert.equal(planReport({ ...base, userId: "user-1", openReports }).action, "duplicate");
    assert.equal(planReport({ ...base, deviceId: "device-1234", openReports }).action, "duplicate");
  });

  it("rate limits by IP, device, and account", () => {
    assert.equal(planReport({ ...base, recentByIp: REPORT_LIMIT }).action, "reject");
    assert.equal(planReport({ ...base, recentByDevice: REPORT_LIMIT }).action, "reject");
    assert.equal(planReport({ ...base, userId: "user-1", recentByUser: REPORT_LIMIT }).action, "reject");
    const limited = planReport({ ...base, recentByIp: REPORT_LIMIT });
    assert.equal(limited.action, "reject");
    if (limited.action === "reject") assert.equal(limited.code, "rate");
  });

  it("hashes the network address and keeps the raw value out of the hash input label", () => {
    const pepper = "pepper-pepper-pepper";
    const hash = hashReportIp("203.0.113.8", pepper);
    assert.equal(hash, hashReportIp("203.0.113.8", pepper));
    assert.notEqual(hash, hashReportIp("203.0.113.9", pepper));
    assert.equal(hash.includes("203.0.113.8"), false);

    const headers = new Headers({ "x-forwarded-for": "203.0.113.8, 10.0.0.1" });
    assert.equal(clientIpFromHeaders(headers), "203.0.113.8");
    const actor = reportActorFromRequest({ headers, userId: null, deviceId: "device-1234", env: { BOX_CODE_PEPPER: pepper } });
    assert.equal(actor.userId, null);
    assert.equal(actor.deviceId, "device-1234");
    assert.equal(actor.ipHash, hash);
  });

  it("drops a removed card out of public play and puts a dismissed card back", () => {
    assert.deepEqual(planResolve("remove"), {
      moderation: "REMOVED",
      reportStatus: "REMOVED",
      hideFromPublic: true,
    });
    assert.deepEqual(planResolve("dismiss"), {
      moderation: "CLEAR",
      reportStatus: "DISMISSED",
      hideFromPublic: false,
    });
    assert.equal(moderationAfterReport("REMOVED", 9), "REMOVED");
    assert.equal(moderationAfterReport("HIDDEN", 1), "HIDDEN");
  });

  it("uses the same reasons the report buttons send", () => {
    assert.deepEqual(reasons, [
      "misleading-health-advice",
      "offensive-humor",
      "hate-speech",
      "copyright",
      "fake-news",
    ]);
  });

  it("shows report on iOS without an account and hides Discover cards under review", () => {
    const playCard = fs.readFileSync(path.join(repo, "play/src/server/api/routers/card.ts"), "utf8");
    const footer = fs.readFileSync(path.join(repo, "play/src/app/_components/tappen-card/tappen-card.tsx"), "utf8");
    const live = fs.readFileSync(path.join(repo, "play/src/app/_components/rooms/live-card.tsx"), "utf8");
    const stage = fs.readFileSync(path.join(repo, "play/src/app/_components/rooms/stage-view.tsx"), "utf8");
    const controller = fs.readFileSync(path.join(repo, "play/src/app/_components/rooms/controller-view.tsx"), "utf8");
    const hubCard = fs.readFileSync(path.join(repo, "hub/src/server/api/routers/card.ts"), "utf8");

    assert.match(playCard, /reportCard: publicProcedure/);
    assert.match(playCard, /userId: ctx\.session\?\.user\?\.id \?\? null/);
    assert.match(playCard, /mode === "discover"[\s\S]{0,500}moderation: "CLEAR"/);
    assert.match(footer, /ReportControl/);
    assert.doesNotMatch(footer, /name: "flag"/);
    assert.match(live, /reportable/);
    assert.match(stage, /reportable=\{state\.deckId !== null\}/);
    assert.match(controller, /reportable=\{state\.deckId !== null\}/);
    assert.match(hubCard, /reportCard: protectedProcedure/);
    assert.match(hubCard, /fileCardReport/);
  });
});
