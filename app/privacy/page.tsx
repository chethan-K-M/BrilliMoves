
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Learn how BrilliMoves handles information when you use the chess website.",
};

export default function PrivacyPage() {
  return (
    <main className="page-shell">
      <header className="page-heading">
        <p className="eyebrow">BRILLIMOVES</p>
        <h1>Privacy policy</h1>
        <p>
          This policy explains how information is handled when you use
          BrilliMoves.
        </p>
        <p>
          <strong>Last updated:</strong> October 24, 2026
        </p>
      </header>

      <article className="panel">
        <div className="panel-body">
          <section>
            <h2>1. Information you provide</h2>
            <p>
              BrilliMoves lets you play chess, analyse games, and practise
              chess positions. If you import a PGN file or enter a game,
              that content is used to provide the requested chess features.
            </p>
          </section>

          <section>
            <h2>2. Saved games and local storage</h2>
            <p>
              Saved games may be stored in your browser&apos;s local storage
              so that they remain available when you revisit the website
              using the same browser. Clearing browser data may remove
              these saved games.
            </p>
          </section>

          <section>
            <h2>3. Chess engine processing</h2>
            <p>
              BrilliMoves uses a chess engine to evaluate positions and
              suggest moves. Your moves and positions are processed to
              provide game analysis and playing features.
            </p>
          </section>

          <section>
            <h2>4. Cookies and tracking</h2>
            <p>
              BrilliMoves is not intended to require an account to use its
              core chess features. This policy does not promise that every
              hosting provider, embedded service, or future feature is
              free of cookies or technical logs. Review any third-party
              services you enable before publishing the website.
            </p>
          </section>

          <section>
            <h2>5. Sharing and disclosure</h2>
            <p>
              Do not enter passwords, payment information, or other
              sensitive personal information into chess game fields.
              Information may be processed by the website hosting provider
              as necessary to deliver the service.
            </p>
          </section>

          <section>
            <h2>6. Data security and retention</h2>
            <p>
              Browser-stored games remain under the control of the browser
              profile in which they were saved. No website can guarantee
              absolute security. Remove saved games or clear local browser
              data if you no longer want them stored there.
            </p>
          </section>

          <section>
            <h2>7. Children&apos;s privacy</h2>
            <p>
              If you are a parent or guardian and have questions about a
              child&apos;s use of BrilliMoves, please review the features and
              data practices of the deployed website before allowing use.
            </p>
          </section>

          <section>
            <h2>8. Changes to this policy</h2>
            <p>
              This policy may be updated when website features or data
              practices change. The updated version will be published on
              this page with a revised date.
            </p>
          </section>

          <section>
            <h2>9. Contact</h2>
            <p>
              For privacy questions, contact the website owner using the
              contact details provided on the official BrilliMoves website.
            </p>
          </section>

          <p>
            Return to <Link href="/">the BrilliMoves homepage</Link> or read
            our <Link href="/terms">Terms and Conditions</Link>.
          </p>
        </div>
      </article>
    </main>
  );
}
