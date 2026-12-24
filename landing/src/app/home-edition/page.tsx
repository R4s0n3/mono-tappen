import type { Metadata } from "next";

import { StorefrontShell } from "@/app/_components/storefront-shell";
import { HomeEditionStory } from "@/app/home-edition/_components/story";
import { HOME_UNIT_AMOUNT_CENTS, formatEur } from "@/lib/home/product";
import { env } from "@/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tappen Home: the printed set",
  description: `Order Tappen Home: 100 original English cards, boxed. Each box has a single-use code that permanently unlocks Tappen Premium and the Premium card skin for one account. ${formatEur(HOME_UNIT_AMOUNT_CENTS)} incl. VAT. Ships from Germany to Germany and the EU.`,
};

export default function HomeEditionPage() {
  return (
    <StorefrontShell>
      <HomeEditionStory
        deCents={env.HOME_SHIPPING_DE_CENTS}
        euCents={env.HOME_SHIPPING_EU_CENTS}
      />
    </StorefrontShell>
  );
}
