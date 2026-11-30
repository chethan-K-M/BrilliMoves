import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

async function signOutAction() {
  "use server";

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const displayName =
    typeof user.user_metadata?.display_name === "string" &&
    user.user_metadata.display_name.trim()
      ? user.user_metadata.display_name.trim()
      : user.email?.split("@")[0] || "Chess player";

  const initials = displayName
    .split(/\\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const memberSince = new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(user.created_at));

  const emailVerified = Boolean(user.email_confirmed_at);

  return (
    <main
      style={{
        minHeight: "calc(100vh - 78px)",
        padding: "clamp(38px, 7vw, 76px) 20px",
        background:
          "radial-gradient(circle at 50% 0%, rgba(54,214,197,.11), transparent 36%), var(--paper)",
      }}
    >
      <div style={{ width: "min(100%, 980px)", margin: "0 auto" }}>
        <p className="eyebrow" style={{ marginBottom: 12 }}>
          <span className="eyebrow-line" />
          YOUR BRILLIMOVES ACCOUNT
        </p>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 20,
            marginBottom: 30,
          }}
        >
          <div>
            <h1 style={{ fontSize: "clamp(2.3rem, 6vw, 3.8rem)", marginBottom: 9 }}>
              Your profile.
            </h1>
            <p style={{ color: "var(--muted)", margin: 0 }}>
              Manage your account and continue your chess journey.
            </p>
          </div>
          <Link href="/play" className="button button-dark">
            Play chess <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.2fr) minmax(260px, .8fr)",
            gap: 18,
          }}
        >
          <div
            style={{
              padding: "clamp(22px, 4vw, 34px)",
              border: "1px solid var(--line)",
              borderRadius: 18,
              background: "linear-gradient(145deg, #102238, #0b192a)",
              boxShadow: "0 24px 70px rgba(0,0,0,.22)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 30 }}>
              <div
                aria-label={`Avatar initials: ${initials}`}
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 68,
                  height: 68,
                  flexShrink: 0,
                  borderRadius: 18,
                  background: "linear-gradient(135deg, #22b8aa, #55e2d0)",
                  color: "#04151b",
                  fontSize: "1.45rem",
                  fontWeight: 900,
                }}
              >
                {initials}
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ margin: "0 0 5px", fontSize: "1.55rem", overflowWrap: "anywhere" }}>
                  {displayName}
                </h2>
                <p style={{ color: "var(--muted)", margin: 0, fontSize: ".9rem" }}>
                  BrilliMoves member
                </p>
              </div>
            </div>

            <div style={{ display: "grid", gap: 0 }}>
              <div style={{ padding: "16px 0", borderTop: "1px solid var(--line)" }}>
                <p style={{ color: "var(--muted)", fontSize: ".76rem", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: ".1em" }}>
                  Email address
                </p>
                <p style={{ margin: 0, overflowWrap: "anywhere", fontWeight: 650 }}>
                  {user.email || "No email available"}
                </p>
              </div>
              <div style={{ padding: "16px 0", borderTop: "1px solid var(--line)" }}>
                <p style={{ color: "var(--muted)", fontSize: ".76rem", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: ".1em" }}>
                  Account status
                </p>
                <p style={{ margin: 0, color: emailVerified ? "var(--teal)" : "var(--gold)", fontWeight: 750 }}>
                  {emailVerified ? "✓ Email verified" : "Email verification pending"}
                </p>
              </div>
              <div style={{ padding: "16px 0", borderTop: "1px solid var(--line)" }}>
                <p style={{ color: "var(--muted)", fontSize: ".76rem", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: ".1em" }}>
                  Member since
                </p>
                <p style={{ margin: 0, fontWeight: 650 }}>{memberSince}</p>
              </div>
            </div>
          </div>

          <aside
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 24,
              padding: "clamp(22px, 4vw, 30px)",
              border: "1px solid rgba(54,214,197,.2)",
              borderRadius: 18,
              background:
                "radial-gradient(circle at 100% 0%, rgba(54,214,197,.12), transparent 55%), #0b192a",
            }}
          >
            <div>
              <p className="eyebrow" style={{ marginBottom: 12 }}>YOUR NEXT MOVE</p>
              <h2 style={{ fontSize: "1.7rem", marginBottom: 12 }}>
                Ready to improve?
              </h2>
              <p style={{ color: "var(--muted)", lineHeight: 1.75, margin: 0 }}>
                Play against Stockfish, analyse your games, and sharpen your tactics with puzzles.
              </p>
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              <Link href="/play" className="button button-dark" style={{ justifyContent: "center" }}>
                Play a game <span aria-hidden="true">↗</span>
              </Link>
              <Link href="/analysis" className="button button-ghost" style={{ justifyContent: "center" }}>
                Analyse a game
              </Link>
              <Link href="/puzzles" className="button button-ghost" style={{ justifyContent: "center" }}>
                Solve puzzles
              </Link>
            </div>
          </aside>
        </section>

        <form action={signOutAction} style={{ display: "flex", justifyContent: "flex-end", marginTop: 22 }}>
          <button
            type="submit"
            style={{
              minHeight: 42,
              padding: "10px 16px",
              border: "1px solid rgba(255,143,143,.35)",
              borderRadius: 8,
              background: "rgba(255,143,143,.06)",
              color: "#ffaaaa",
              fontWeight: 750,
              cursor: "pointer",
            }}
          >
            Sign out
          </button>
        </form>
      </div>

      <style>{`
        @media (max-width: 720px) {
          main section {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </main>
  );
}
