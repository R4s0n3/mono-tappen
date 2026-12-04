import type { Metadata } from "next";
import Link from "next/link";

import { PolicyPage, PolicySection } from "@/app/_components/policy-page";

export const metadata: Metadata = {
  title: "Terms: Tappen",
  description: "Terms for playing Tappen and publishing cards.",
};

export default function TermsPage() {
  return (
    <PolicyPage title="Terms">
      <PolicySection title="The service">
        <p>
          These terms cover Tappen, a fun social party game from Pascal Schoenen, trading as Mio
          Mideal, Kaiser-Friedrich-Ring 17, 66740 Saarlouis, Germany. Contact:{" "}
          <a className="underline underline-offset-4" href="mailto:legal@miomideal.com">
            legal@miomideal.com
          </a>
          .
        </p>
        <p>Using Tappen means you accept these terms.</p>
      </PolicySection>

      <PolicySection title="Age">
        <p>You need to be at least 13. If you are under 18, a parent or guardian should agree.</p>
      </PolicySection>

      <PolicySection title="Your cards">
        <p>
          You can write cards and publish them for others to play. You are responsible for what you
          submit. There is zero tolerance for objectionable content. Do not submit hate, harassment,
          threats, sexual content involving anyone under 18, or spam.
        </p>
        <p>Before a card is published to Discover you accept these terms in the Hub.</p>
      </PolicySection>

      <PolicySection title="Reports and removal">
        <p>
          Anyone can report a card, including a guest with no account. We review reports. A card
          with several reports is hidden from Discover until it is reviewed. We remove objectionable
          content within 24 hours. Repeated violations can close the account.
        </p>
      </PolicySection>

      <PolicySection title="Accounts">
        <p>
          You can delete an account in the app. Open Account, then Delete account. On the Hub,
          Delete account marks the account deleted.
        </p>
      </PolicySection>

      <PolicySection title="Premium and Tappen Home">
        <p>
          Premium in the iOS app is an App Store purchase. Restore it from Account in the app.
          Tappen Home is a printed card set sold on this website. Price, shipping, and the
          withdrawal notice are on the{" "}
          <Link className="underline underline-offset-4" href="/legal">
            legal page
          </Link>
          .
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
