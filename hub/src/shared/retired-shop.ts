/** Old skin and bundle shop routes now open the Skin Builder. Premium stays at /shop/subscribe. */
export const RETIRED_SHOP_PATH = "/skins";

export function retiredShopRedirect(pathname: string): string | null {
  const withoutQuery = pathname.split("?")[0] ?? "";
  const trimmed = withoutQuery.replace(/\/+$/, "");
  const path = trimmed.length > 0 ? trimmed : "/";
  if (path === "/shop") return RETIRED_SHOP_PATH;
  if (path === "/shop/skin" || path.startsWith("/shop/skin/")) return RETIRED_SHOP_PATH;
  if (path === "/shop/bundle" || path.startsWith("/shop/bundle/")) return RETIRED_SHOP_PATH;
  return null;
}
