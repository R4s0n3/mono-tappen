export function isAdminEmail(email: string | null | undefined, allowlist: string | undefined): boolean {
  const target = email?.trim().toLowerCase() ?? "";
  if (!target || !allowlist) return false;
  const allowed = allowlist
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
  return allowed.includes(target);
}
