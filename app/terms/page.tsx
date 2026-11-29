
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description:
    "Read the terms for using BrilliMoves chess playing, analysis, and training tools.",
};

export default function TermsPage() {
  return (
    <main className="page-shell">
      <header className="page-heading">
        <p className="eyebrow">BRILLIMOVES</p>
        <h1>Terms and Conditions</h1>
        <p>
          These terms apply to your use of the BrilliMoves website and its
          chess tools.
        </p>
        <p>
          <strong>Last updated:</strong> October 24, 2026
        </p>
      </header>

      <article className="panel">
        <div className="panel-body">
          <section>
            <h2>1. Using BrilliMoves</h2>
            <p>
              BrilliMoves provides tools for playing chess, reviewing games,
              and practising tactical positions. By using the website, you
              agree to use its features responsibly and in accordance with
              applicable laws.
            </p>
          </section>

          <section>
            <h2>2. Chess analysis and engine results</h2>
            <p>
              Engine evaluations, suggested moves, and puzzle results are
              provided for chess practice and educational purposes. They
              may not always reflect the best practical decision or a
              perfect evaluation of a position. You are responsible for
              how you use the results.
            </p>
          </section>

          <section>
            <h2>3. User-provided content</h2>
            <p>
              You are responsible for any PGN files, game records, or
              other content you import. Only upload content you have the
              right to use. Do not use the website to distribute unlawful
              or harmful material.
            </p>
          </section>

          <section>
            <h2>4. Saved games and browser data</h2>
            <p>
              Some features may store game records in your browser. Saved
              records can become unavailable if browser storage is cleared,
              the browser profile changes, or the website&apos;s storage
              implementation changes. Keep your own copies of important
              game files.
            </p>
          </section>

          <section>
            <h2>5. Acceptable use</h2>
            <p>
              You must not attempt to disrupt the website, bypass security
              controls, interfere with other users, or use the service in
              a way that violates applicable laws or third-party rights.
            </p>
          </section>

          <section>
            <h2>6. Intellectual property</h2>
            <p>
              The website&apos;s original design, branding, and original
              content belong to their respective owners. Third-party
              software and chess engines remain subject to their own
              licences and terms.
            </p>
          </section>

          <section>
            <h2>7. Availability and changes</h2>
            <p>
              Features may be changed, temporarily unavailable, or
              discontinued. We do not guarantee uninterrupted access,
              error-free operation, or permanent storage of game records.
            </p>
          </section>

          <section>
            <h2>8. Disclaimer and limitation</h2>
            <p>
              To the extent permitted by applicable law, the website is
              provided on an &quot;as available&quot; basis without guarantees
              that every feature will meet your requirements. Nothing in
              these terms excludes rights or liabilities that cannot
              legally be excluded.
            </p>
          </section>

          <section>
            <h2>9. Changes to these terms</h2>
            <p>
              Updated terms will be published on this page. Continued use
              after changes take effect may be subject to the revised
              terms, to the extent permitted by applicable law.
            </p>
          </section>

          <section>
            <h2>10. Contact</h2>
            <p>
              For questions about these terms, contact the website owner
              using the contact details published on the official
              BrilliMoves website.
            </p>
          </section>

          <p>
            Return to <Link href="/">the BrilliMoves homepage</Link> or read
            our <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </div>
      </article>
    </main>
  );
}
