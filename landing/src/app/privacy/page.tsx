import type { Metadata } from "next";
import Link from "next/link";

import { PolicyPage, PolicySection } from "@/app/_components/policy-page";

export const metadata: Metadata = {
  title: "Privacy: Tappen",
  description: "What Tappen stores, why, and how to delete an account.",
};

const mail = "legal@miomideal.com";

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy">
      <PolicySection title="Who we are">
        <p>
          Tappen is a fun social party game run by Pascal Schoenen, trading as Mio Mideal,
          Kaiser-Friedrich-Ring 17, 66740 Saarlouis, Germany.
        </p>
        <p>
          Contact:{" "}
          <a className="underline underline-offset-4" href={`mailto:${mail}`}>
            {mail}
          </a>
          .
        </p>
      </PolicySection>

      <PolicySection title="What we collect">
        <p>
          You can play without an account. We do not run ads or analytics, and we do not track you
          across other apps or websites.
        </p>
        <p>
          If you sign in with Apple we store your Apple user id, the email Apple gives us (this can
          be a private relay address), and your name if Apple shares it the first time you sign in.
          The app keeps your sign in session as a hash only. We also store Apple&apos;s refresh token
          so we can revoke the sign in when you delete the account.
        </p>
        <p>
          If you sign in on the Hub with Google, Discord, or email, we store the name and email that
          service gives us, and the sign in session and tokens used to keep you signed in.
        </p>
        <p>
          If you use the app or the Hub we also store skin looks you save, cards and decks you
          create, the display name you type when joining a room, rooms and turns of a night, and
          your Premium purchase from the App Store (the transaction id). We never see your payment
          card details.
        </p>
        <p>
          Web orders of Tappen Home store your email, name, shipping address, country, quantity,
          amount, shipping amount, and order status. Stripe processes the card payment. When a code
          from the box is claimed we store a hash of that code and the account that claimed it. We
          do not store the code itself.
        </p>
        <p>
          Anyone can report a card, including guests with no account. A report stores the reason and
          the card id. If you are signed in we store your account with the report. A guest report
          can include an anonymous id kept on the device. We store a hash of the network address to
          limit abuse. We do not store the network address itself.
        </p>
        <p>
          We keep short server logs of room actions (a room id, a player id, and the action) to run
          the service. These logs are not used for ads or to track you across other apps or websites.
        </p>
      </PolicySection>

      <PolicySection title="Why">
        <p>
          We use this information to run your account, play rooms, show skins, unlock Premium, ship
          Tappen Home orders, and review reports. The legal basis is the contract with you, and our
          legitimate interest in running the service safely.
        </p>
      </PolicySection>

      <PolicySection title="Who sees it">
        <p>
          Apple, Stripe, Google, and Discord see only the part they process for us. Our hosting
          provider stores the data to run Tappen. We do not sell personal data. We do not share it
          for ads.
        </p>
      </PolicySection>

      <PolicySection title="Retention">
        <p>
          Account data stays until the account is deleted. In the app, open Account and choose
          Delete account. That removes the account, the sign in, saved skins, and personal details.
          Orders we must keep for accounting stay, without your name, email, or shipping address.
          Published cards can remain so a night can still be played, without your name.
        </p>
        <p>
          On the Hub, Delete account marks the account deleted. A night is linked to an account only
          if you claimed that night. Reports stay until a moderator resolves them.
        </p>
      </PolicySection>

      <PolicySection title="Your rights">
        <p>
          You can delete the account in the app, or mark it deleted on the Hub. For access,
          correction, or a copy of your data, email{" "}
          <a className="underline underline-offset-4" href={`mailto:${mail}`}>
            {mail}
          </a>
          . You can also complain to your data protection authority.
        </p>
      </PolicySection>

      <PolicySection title="Children">
        <p>
          Tappen is not meant for children under 13. If you are under 18, use it with a parent or
          guardian.
        </p>
      </PolicySection>

      <PolicySection title="Changes">
        <p>We update this page and the date at the top.</p>
        <p>
          The imprint and the Tappen Home order notes are on the{" "}
          <Link className="underline underline-offset-4" href="/legal">
            legal page
          </Link>
          .
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
