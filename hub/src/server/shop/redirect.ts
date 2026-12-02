import { redirect } from "next/navigation";

import { RETIRED_SHOP_PATH } from "@/shared/retired-shop";

export function redirectRetiredShop(): never {
  redirect(RETIRED_SHOP_PATH);
}
