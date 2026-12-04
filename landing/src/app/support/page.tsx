import type { Metadata } from "next";
import Link from "next/link";

import { PolicyPage, PolicySection } from "@/app/_components/policy-page";

export const metadata: Metadata = {
  title: "Support: Tappen",
  description: "Contact Tappen, restore purchases, delete an account, or report a card.",
};

export default function SupportPage() {
  return (
    <PolicyPage title="Support">
      <PolicySection title="Contact">
        <p>
          Email{" "}
          <a className="underline underline-offset-4" href="mailto:legal@miomideal.com">
            legal@miomideal.com
          </a>{" "}
          and we will help.
        </p>
      </PolicySection>

      <PolicySection title="Restore purchases">
        <p>
          Sign in on the iOS app with the Apple ID that bought Premium. Open Account and tap
          Restore purchases.
        </p>
      </PolicySection>

      <PolicySection title="Delete an account">
        <p>
          In the iOS app, open Account and tap Delete account. This removes the account and personal
          details. Orders we must keep for accounting stay, without your name or email.
        </p>
        <p>On the Hub, open your profile and use Delete account. That marks the account deleted.</p>
      </PolicySection>

      <PolicySection title="Report a card">
        <p>
          On a Discover card, or on a card in a host deck, tap the flag and choose a reason. You can
          do this without an account. The card is hidden on your device right away. You can also
          email legal@miomideal.com. We review reports and remove objectionable content within 24
          hours.
        </p>
      </PolicySection>

      <PolicySection title="Tappen Home">
        <p>
          For an order, shipping, or a withdrawal, email legal@miomideal.com. The withdrawal notice
          is on the{" "}
          <Link className="underline underline-offset-4" href="/legal/withdrawal">
            withdrawal page
          </Link>
          .
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
