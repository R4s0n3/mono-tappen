import crypto from "node:crypto";

import { calculateDamage } from "@/util/functions";

export const REPORT_REASONS = [
  "misleading-health-advice",
  "offensive-humor",
  "hate-speech",
  "copyright",
  "fake-news",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

/** Open reports from this many different people hide the card from Discover. */
export const HIDE_AFTER_REPORTS = 3;

/** Reports allowed per IP, device, or account inside REPORT_WINDOW_MS. */
export const REPORT_LIMIT = 8;

export const REPORT_WINDOW_MS = 15 * 60 * 1000;

const DEVICE_ID = /^[A-Za-z0-9_-]{8,64}$/;

export type Moderation = "CLEAR" | "HIDDEN" | "REMOVED";

export type ReportActor = {
  userId: string | null;
  deviceId: string | null;
  ipHash: string | null;
};

export type ReportPlan =
  | { action: "reject"; code: "bad-reason" | "missing-card" | "missing-actor" | "rate" }
  | { action: "duplicate" }
  | { action: "create"; moderation: Moderation; damage: number };

export function isReportReason(value: string): value is ReportReason {
  return (REPORT_REASONS as readonly string[]).includes(value);
}

export function normalizeDeviceId(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return DEVICE_ID.test(trimmed) ? trimmed : null;
}

export function reportPepper(env: NodeJS.ProcessEnv = process.env): string {
  const box = env.BOX_CODE_PEPPER?.trim() ?? "";
  const secret = env.NEXTAUTH_SECRET?.trim() ?? "";
  let raw = "tappen-report-dev-pepper";
  if (box.length > 0) raw = box;
  else if (secret.length > 0) raw = secret;
  return raw.length >= 16 ? raw : raw.padEnd(16, ".");
}

/** HMAC of the client address. The address is not returned or stored. */
export function hashReportIp(ip: string, pepper: string): string {
  return crypto.createHmac("sha256", pepper).update(`report-ip:${ip}`).digest("hex");
}

export function clientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim() ?? "";
    if (first) return first.slice(0, 128);
  }
  const real = headers.get("x-real-ip")?.trim() ?? "";
  return real ? real.slice(0, 128) : null;
}

export function reportActorFromRequest(input: {
  userId?: string | null;
  deviceId?: string | null;
  headers: Headers;
  env?: NodeJS.ProcessEnv;
}): ReportActor {
  const ip = clientIpFromHeaders(input.headers);
  return {
    userId: input.userId ?? null,
    deviceId: normalizeDeviceId(input.deviceId),
    ipHash: ip ? hashReportIp(ip, reportPepper(input.env)) : null,
  };
}

export function actorKey(actor: ReportActor): string | null {
  if (actor.userId) return `user:${actor.userId}`;
  if (actor.deviceId) return `device:${actor.deviceId}`;
  if (actor.ipHash) return `ip:${actor.ipHash}`;
  return null;
}

export function isDuplicateOpen(openReports: ReportActor[], actor: ReportActor): boolean {
  return openReports.some((report) => {
    if (actor.userId && report.userId === actor.userId) return true;
    if (actor.deviceId && report.deviceId === actor.deviceId) return true;
    return false;
  });
}

export function actorCountAfter(openReports: ReportActor[], actor: ReportActor, duplicate: boolean): number {
  const keys = new Set(openReports.map(actorKey).filter((key): key is string => key !== null));
  if (!duplicate) {
    const next = actorKey(actor);
    if (next) keys.add(next);
  }
  return keys.size;
}

export function moderationAfterReport(current: Moderation, openActors: number): Moderation {
  if (current === "REMOVED") return "REMOVED";
  if (current === "HIDDEN" || openActors >= HIDE_AFTER_REPORTS) return "HIDDEN";
  return "CLEAR";
}

export function planReport(input: {
  reason: string;
  cardFound: boolean;
  moderation: Moderation;
  userId: string | null;
  deviceId: string | null;
  ipHash: string | null;
  recentByIp: number;
  recentByDevice: number;
  recentByUser: number;
  openReports: ReportActor[];
}): ReportPlan {
  if (!isReportReason(input.reason)) return { action: "reject", code: "bad-reason" };
  if (!input.cardFound) return { action: "reject", code: "missing-card" };

  const actor: ReportActor = {
    userId: input.userId,
    deviceId: input.deviceId,
    ipHash: input.ipHash,
  };
  if (!actor.userId && !actor.deviceId && !actor.ipHash) {
    return { action: "reject", code: "missing-actor" };
  }

  const limited =
    (actor.ipHash !== null && input.recentByIp >= REPORT_LIMIT) ||
    (actor.deviceId !== null && input.recentByDevice >= REPORT_LIMIT) ||
    (actor.userId !== null && input.recentByUser >= REPORT_LIMIT);
  if (limited) return { action: "reject", code: "rate" };

  if (input.moderation === "REMOVED") return { action: "duplicate" };

  const duplicate = isDuplicateOpen(input.openReports, actor);
  if (duplicate) return { action: "duplicate" };

  return {
    action: "create",
    moderation: moderationAfterReport(input.moderation, actorCountAfter(input.openReports, actor, false)),
    damage: calculateDamage(input.reason),
  };
}

export function planResolve(action: "dismiss" | "remove"): {
  moderation: "CLEAR" | "REMOVED";
  reportStatus: "DISMISSED" | "REMOVED";
  hideFromPublic: boolean;
} {
  if (action === "remove") {
    return { moderation: "REMOVED", reportStatus: "REMOVED", hideFromPublic: true };
  }
  return { moderation: "CLEAR", reportStatus: "DISMISSED", hideFromPublic: false };
}

export function reportErrorMessage(code: Extract<ReportPlan, { action: "reject" }>["code"]): string {
  switch (code) {
    case "bad-reason":
      return "Pick a report reason.";
    case "missing-card":
      return "Card not found.";
    case "rate":
      return "Too many reports. Try again later.";
    case "missing-actor":
      return "Could not file this report.";
  }
}
