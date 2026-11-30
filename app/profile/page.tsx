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

  if (error || !user) redirect("/login");

  const displayName =
    typeof user.user_metadata?.display_name === "string" &&
    user.user_metadata.display_name.trim()
      ? user.user_metadata.display_name.trim()
      : user.email?.split("@")[0] || "Chess player";

  const username =\n    typeof user.user_metadata?.username === "string" && user.user_metadata.username.trim()\n      ? user.user_metadata.username.trim()\n      : user.email?.split("@")[0] || "player";\n  const avatarUrl =\n    typeof user.user_metadata?.avatar_url === "string"\n      ? user.user_metadata.avatar_url\n      : "";
  const initials = displayName
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const memberSince = new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(user.created_at));

  const emailVerified = Boolean(user.email_confirmed_at);

  const ratings = [
    { label: "RAPID", symbol: "◷", value: "—", note: "Not rated yet", tone: "teal" },
    { label: "BLITZ", symbol: "ϟ", value: "—", note: "Not rated yet", tone: "gold" },
    { label: "BULLET", symbol: "➤", value: "—", note: "Not rated yet", tone: "blue" },
    { label: "PUZZLES", symbol: "♟", value: "Ready?", note: "Train your tactics", tone: "orange" },
  ];

  return (
    <main className="bm-profile-page">
      <div className="bm-profile-wrap">
        <section className="bm-profile-hero" id="overview">
          <div className="bm-profile-identity">
            <div className="bm-profile-avatar" aria-label={`Avatar for ${displayName}`}>
              {initials}
              <span className="bm-avatar-crown">♛</span>
            </div>
            <div className="bm-profile-heading">
              <div className="bm-profile-name-row">
                <h1>{displayName}</h1>
                <span className="bm-member-chip">BRILLIMOVES MEMBER</span>
              </div>
              <p className="bm-profile-handle">@{username}</p>
              <p className="bm-profile-email">{user.email || "No email available"}</p>
              <div className="bm-profile-meta">
                <span><i className="bm-online-dot" /> {emailVerified ? "Verified account" : "Verification pending"}</span>
                <span>Joined {memberSince}</span>
              </div>
            </div>
          </div>
          <div className="bm-profile-hero-actions">
            <Link href="/profile/edit" className="bm-profile-signout">Edit profile</Link>\n            <Link href="/play" className="bm-profile-primary">Play chess <span>↗</span></Link>
            <form action={signOutAction}>
              <button type="submit" className="bm-profile-signout">Sign out</button>
            </form>
          </div>
        </section>

        <nav className="bm-profile-tabs" aria-label="Profile sections">
          <a className="is-active" href="#overview">Overview</a>
          <Link href="/play">Play</Link>
          <Link href="/analysis">Analysis</Link>
          <Link href="/puzzles">Puzzles</Link>
          <a href="#game-history">Game history</a>
          <a href="#account">Account</a>
        </nav>

        <div className="bm-profile-layout">
          <div className="bm-profile-main">
            <section className="bm-rating-grid" aria-label="Chess ratings">
              {ratings.map((rating) => (
                <article className={`bm-rating-card tone-${rating.tone}`} key={rating.label}>
                  <div className="bm-rating-top">
                    <span className="bm-rating-symbol">{rating.symbol}</span>
                    <span>{rating.label}</span>
                  </div>
                  <div className="bm-rating-value">{rating.value}</div>
                  <p>{rating.note}</p>
                  {rating.label === "PUZZLES" ? (
                    <Link href="/puzzles" className="bm-rating-link">Start solving ↗</Link>
                  ) : (
                    <span className="bm-rating-foot">Play games to build your rating</span>
                  )}
                </article>
              ))}
            </section>

            <section className="bm-dashboard-panel bm-daily-panel">
              <div className="bm-panel-heading">
                <div>
                  <span className="bm-section-kicker">KEEP YOUR MOMENTUM</span>
                  <h2>Daily practice</h2>
                </div>
                <span className="bm-panel-count">TODAY</span>
              </div>
              <div className="bm-empty-state">
                <div className="bm-empty-icon">♞</div>
                <div>
                  <h3>Your next move starts here.</h3>
                  <p>You haven't started a session today. Play a game or solve a puzzle to get going.</p>
                </div>
                <div className="bm-empty-actions">
                  <Link href="/play" className="bm-small-primary">Play now</Link>
                  <Link href="/puzzles" className="bm-small-secondary">Solve puzzles</Link>
                </div>
              </div>
            </section>

            <section className="bm-dashboard-panel" id="game-history">
              <div className="bm-panel-heading">
                <div>
                  <span className="bm-section-kicker">YOUR CHESS JOURNEY</span>
                  <h2>Game history</h2>
                </div>
                <Link href="/play" className="bm-panel-link">Play a game ↗</Link>
              </div>
              <div className="bm-history-empty">
                <span className="bm-history-piece">♜</span>
                <div>
                  <h3>No games recorded yet</h3>
                  <p>Your recent games will have a home here as game-history saving is added to BrilliMoves.</p>
                </div>
              </div>
            </section>
          </div>

          <aside className="bm-profile-sidebar">
            <section className="bm-side-card bm-progress-card">
              <div className="bm-side-feature">
                <span className="bm-side-emoji">🔥</span>
                <div><h3>Your streak</h3><p>Start your first practice day</p></div>
              </div>
              <div className="bm-side-divider" />
              <div className="bm-side-feature">
                <span className="bm-side-emoji">🏆</span>
                <div><h3>BrilliMoves league</h3><p>Unranked · Keep practising</p></div>
              </div>
            </section>

            <section className="bm-board-theme-card">
              <div className="bm-mini-board" aria-hidden="true">
                {Array.from({ length: 16 }, (_, index) => (
                  <span className={(Math.floor(index / 4) + index) % 2 === 0 ? "light" : "dark"} key={index}>
                    {({ 3: "♛", 6: "♟", 9: "♙", 12: "♖" } as Record<number, string>)[index] || ""}
                  </span>
                ))}
              </div>
              <div className="bm-board-theme-copy"><strong>Your board, your style.</strong><span>Explore chess in BrilliMoves</span></div>
            </section>

            <section className="bm-side-card bm-friends-card">
              <span className="bm-section-kicker">PLAY TOGETHER</span>
              <h3>Friends</h3>
              <p>Challenge friends and share your chess journey. Social features are coming to BrilliMoves.</p>
              <Link href="/play" className="bm-small-secondary bm-side-full-link">Play a game instead</Link>
            </section>

            <section className="bm-account-card" id="account">
              <span className="bm-section-kicker">ACCOUNT DETAILS</span>
              <div className="bm-account-row"><span>Email status</span><strong className={emailVerified ? "verified" : "pending"}>{emailVerified ? "Verified" : "Pending"}</strong></div>
              <div className="bm-account-row"><span>Member since</span><strong>{memberSince}</strong></div>
              <div className="bm-account-row"><span>Account email</span><strong className="bm-account-email">{user.email}</strong></div>
              <form action={signOutAction}>
                <button type="submit" className="bm-account-logout">Sign out of BrilliMoves</button>
              </form>
            </section>
          </aside>
        </div>
      </div>

      <style>{`
        .bm-profile-page{min-height:calc(100vh - 78px);padding:38px 24px 80px;background:radial-gradient(ellipse at 50% 0%,rgba(54,214,197,.09),transparent 42%),var(--paper);color:var(--ink)}
        .bm-profile-wrap{width:min(1180px,100%);margin:0 auto}
        .bm-profile-hero{display:flex;align-items:center;justify-content:space-between;gap:28px;padding:30px 34px;border:1px solid rgba(54,214,197,.2);border-radius:17px 17px 0 0;background:linear-gradient(120deg,rgba(16,34,56,.98),rgba(9,25,43,.98));box-shadow:0 18px 48px rgba(0,0,0,.18)}
        .bm-profile-identity{display:flex;align-items:center;gap:24px;min-width:0}
        .bm-profile-avatar{position:relative;display:grid;place-items:center;flex:0 0 112px;width:112px;height:112px;border:1px solid rgba(85,226,208,.35);border-radius:17px;background:linear-gradient(145deg,#173d4b,#102238);color:#eafffb;font-size:2.5rem;font-weight:800;letter-spacing:-.06em;box-shadow:inset 0 0 30px rgba(54,214,197,.1)}
        .bm-profile-avatar img{width:100%;height:100%;object-fit:cover;border-radius:inherit}\n        .bm-avatar-crown{position:absolute;right:8px;bottom:5px;color:var(--gold);font-size:1.2rem;text-shadow:0 1px 5px #07111f}
        .bm-profile-heading{min-width:0}
        .bm-profile-name-row{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
        .bm-profile-name-row h1{margin:0;font-family:"DM Sans",Arial,sans-serif;font-size:clamp(1.55rem,3vw,2.2rem);font-weight:800;letter-spacing:-.045em;overflow-wrap:anywhere}
        .bm-member-chip{padding:5px 8px;border:1px solid rgba(217,183,110,.28);border-radius:5px;background:rgba(217,183,110,.08);color:var(--gold);font-size:.59rem;font-weight:800;letter-spacing:.09em}
        .bm-profile-handle{margin:7px 0 2px;color:var(--teal);font-size:.88rem;font-weight:700}
        .bm-profile-email{margin:0;color:var(--muted);font-size:.87rem;overflow-wrap:anywhere}
        .bm-profile-meta{display:flex;flex-wrap:wrap;gap:18px;margin-top:17px;color:#b4c4d5;font-size:.76rem}
        .bm-profile-meta span{display:inline-flex;align-items:center;gap:7px}
        .bm-online-dot{width:7px;height:7px;border-radius:50%;background:var(--teal);box-shadow:0 0 10px rgba(54,214,197,.55)}
        .bm-profile-hero-actions{display:flex;align-items:center;gap:10px;flex-shrink:0}
        .bm-profile-hero-actions form{margin:0}
        .bm-profile-primary,.bm-profile-signout{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:42px;padding:10px 15px;border-radius:7px;font-size:.8rem;font-weight:800}
        .bm-profile-primary{background:linear-gradient(110deg,#20a99f,#55e2d0);color:#04151b}
        .bm-profile-primary:hover{filter:brightness(1.08)}
        .bm-profile-signout{border:1px solid rgba(255,143,143,.3);background:rgba(255,143,143,.06);color:#ffaaaa}
        .bm-profile-tabs{display:flex;align-items:center;gap:0;overflow-x:auto;padding:0 18px;border:1px solid rgba(54,214,197,.13);border-top:0;border-radius:0 0 12px 12px;background:rgba(13,27,45,.96);scrollbar-width:thin}
        .bm-profile-tabs a{position:relative;flex:0 0 auto;padding:17px 16px;color:#9aacc2;font-size:.81rem;font-weight:750;white-space:nowrap}
        .bm-profile-tabs a:hover,.bm-profile-tabs a.is-active{color:var(--ink)}
        .bm-profile-tabs a.is-active:after{position:absolute;right:12px;bottom:0;left:12px;height:3px;border-radius:3px 3px 0 0;background:var(--teal);content:""}
        .bm-profile-layout{display:grid;grid-template-columns:minmax(0,1fr) 292px;gap:22px;margin-top:24px}
        .bm-profile-main,.bm-profile-sidebar{display:flex;flex-direction:column;gap:18px;min-width:0}
        .bm-rating-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
        .bm-rating-card{position:relative;min-width:0;min-height:154px;padding:17px 16px 14px;overflow:hidden;border:1px solid rgba(154,172,194,.1);border-radius:11px;background:linear-gradient(145deg,#102238,#0b192a);box-shadow:0 9px 24px rgba(0,0,0,.13)}
        .bm-rating-card:after{position:absolute;right:-25px;bottom:-42px;width:105px;height:105px;border-radius:50%;background:currentColor;opacity:.055;content:""}
        .bm-rating-top{display:flex;align-items:center;gap:9px;color:#a9bdcf;font-size:.68rem;font-weight:800;letter-spacing:.09em}
        .bm-rating-symbol{font-size:1.45rem;line-height:1}
        .tone-teal .bm-rating-symbol{color:#7fca57}.tone-gold .bm-rating-symbol{color:#e5bf55}.tone-blue .bm-rating-symbol{color:#5cc6e6}.tone-orange .bm-rating-symbol{color:#ed9855}
        .bm-rating-value{margin-top:9px;color:#f1f7ff;font-size:1.7rem;font-weight:850;line-height:1.1;letter-spacing:-.04em}
        .bm-rating-card p{margin:5px 0 0;color:#9aacc2;font-size:.72rem}
        .bm-rating-foot,.bm-rating-link{display:inline-block;margin-top:13px;color:#738ba2;font-size:.64rem}
        .bm-rating-link{color:var(--teal);font-weight:800}
        .bm-dashboard-panel,.bm-side-card,.bm-account-card{border:1px solid rgba(154,172,194,.11);border-radius:11px;background:linear-gradient(145deg,rgba(16,34,56,.94),rgba(9,24,41,.98));box-shadow:0 10px 28px rgba(0,0,0,.12)}
        .bm-dashboard-panel{overflow:hidden}
        .bm-panel-heading{display:flex;align-items:center;justify-content:space-between;gap:15px;padding:19px 22px;border-bottom:1px solid rgba(154,172,194,.1)}
        .bm-section-kicker{display:block;margin-bottom:5px;color:var(--teal);font-size:.59rem;font-weight:850;letter-spacing:.13em}
        .bm-panel-heading h2{margin:0;font-family:"DM Sans",Arial,sans-serif;font-size:1.12rem;font-weight:800;letter-spacing:-.025em}
        .bm-panel-count{padding:5px 8px;border:1px solid rgba(54,214,197,.2);border-radius:5px;color:var(--teal);font-size:.61rem;font-weight:800;letter-spacing:.08em}
        .bm-empty-state{display:flex;align-items:center;gap:17px;padding:23px}
        .bm-empty-icon{display:grid;place-items:center;flex:0 0 52px;width:52px;height:52px;border-radius:12px;background:rgba(54,214,197,.09);color:var(--teal);font-size:1.9rem}
        .bm-empty-state h3,.bm-history-empty h3{margin:0 0 5px;font-family:"DM Sans",Arial,sans-serif;font-size:.93rem;font-weight:800;letter-spacing:0}
        .bm-empty-state p,.bm-history-empty p{max-width:430px;margin:0;color:var(--muted);font-size:.76rem;line-height:1.65}
        .bm-empty-actions{display:flex;gap:8px;margin-left:auto;flex-shrink:0}
        .bm-small-primary,.bm-small-secondary{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:8px 12px;border-radius:6px;font-size:.72rem;font-weight:800;white-space:nowrap}
        .bm-small-primary{background:linear-gradient(110deg,#20a99f,#55e2d0);color:#04151b}
        .bm-small-secondary{border:1px solid rgba(54,214,197,.25);background:rgba(54,214,197,.06);color:var(--teal)}
        .bm-panel-link{color:var(--teal);font-size:.74rem;font-weight:800}
        .bm-history-empty{display:flex;align-items:center;gap:15px;padding:23px}
        .bm-history-piece{display:grid;place-items:center;width:46px;height:46px;border-radius:10px;background:rgba(217,183,110,.08);color:var(--gold);font-size:1.65rem}
        .bm-side-card{padding:19px}
        .bm-side-feature{display:flex;align-items:center;gap:13px}
        .bm-side-emoji{display:grid;place-items:center;width:39px;height:39px;border-radius:10px;background:rgba(217,183,110,.08);font-size:1.35rem}
        .bm-side-feature h3,.bm-friends-card h3{margin:0 0 3px;font-family:"DM Sans",Arial,sans-serif;font-size:.9rem;font-weight:800;letter-spacing:0}
        .bm-side-feature p{margin:0;color:var(--muted);font-size:.7rem}
        .bm-side-divider{height:1px;margin:16px 0;background:rgba(154,172,194,.12)}
        .bm-board-theme-card{position:relative;min-height:91px;overflow:hidden;border:1px solid rgba(154,172,194,.13);border-radius:10px;background:#102238}
        .bm-mini-board{position:absolute;inset:0;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);opacity:.65}
        .bm-mini-board span{display:grid;place-items:center;color:#f2f5ef;font-size:1.4rem}
        .bm-mini-board .light{background:#78918c}.bm-mini-board .dark{background:#315c59}
        .bm-board-theme-copy{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:3px;padding:14px;background:linear-gradient(90deg,rgba(7,17,31,.9),rgba(7,17,31,.35))}
        .bm-board-theme-copy strong{font-size:.85rem}.bm-board-theme-copy span{color:#d1dfeb;font-size:.67rem}
        .bm-friends-card h3{margin:2px 0 7px;font-size:1rem}
        .bm-friends-card p{margin:0 0 15px;color:var(--muted);font-size:.75rem;line-height:1.7}
        .bm-side-full-link{width:100%}
        .bm-account-card{padding:18px}
        .bm-account-row{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px solid rgba(154,172,194,.1);font-size:.7rem}
        .bm-account-row span{color:var(--muted)}
        .bm-account-row strong{color:var(--ink);text-align:right}
        .bm-account-row strong.verified{color:var(--teal)}.bm-account-row strong.pending{color:var(--gold)}
        .bm-account-email{max-width:145px;overflow-wrap:anywhere}
        .bm-account-logout{width:100%;margin-top:14px;padding:10px;border:1px solid rgba(255,143,143,.25);border-radius:6px;background:rgba(255,143,143,.05);color:#ffaaaa;font-size:.72rem;font-weight:800}
        @media(max-width:1000px){.bm-profile-layout{grid-template-columns:minmax(0,1fr) 260px}.bm-rating-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.bm-empty-state{flex-wrap:wrap}.bm-empty-actions{width:100%;margin-left:69px}}
        @media(max-width:760px){.bm-profile-page{padding:24px 15px 55px}.bm-profile-hero{align-items:flex-start;flex-direction:column;padding:23px}.bm-profile-hero-actions{width:100%}.bm-profile-hero-actions>*{flex:1}.bm-profile-hero-actions form{display:flex}.bm-profile-signout{width:100%}.bm-profile-layout{grid-template-columns:minmax(0,1fr)}.bm-profile-sidebar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.bm-progress-card,.bm-account-card{grid-column:1/-1}.bm-profile-tabs{padding-inline:5px}.bm-profile-tabs a{padding:15px 12px;font-size:.75rem}}
        @media(max-width:520px){.bm-profile-identity{align-items:flex-start;gap:14px}.bm-profile-avatar{flex-basis:72px;width:72px;height:72px;border-radius:13px;font-size:1.8rem}.bm-profile-name-row{gap:7px}.bm-profile-name-row h1{font-size:1.35rem}.bm-member-chip{font-size:.5rem}.bm-profile-meta{gap:8px 13px;font-size:.68rem}.bm-rating-card{min-height:142px;padding:14px}.bm-rating-value{font-size:1.45rem}.bm-empty-state{align-items:flex-start;padding:18px}.bm-empty-actions{margin-left:0}.bm-empty-actions>*{flex:1}.bm-panel-heading{padding:16px}.bm-history-empty{padding:18px}.bm-profile-sidebar{grid-template-columns:minmax(0,1fr)}.bm-progress-card,.bm-account-card{grid-column:auto}}
        @media(prefers-reduced-motion:reduce){.bm-profile-page *{scroll-behavior:auto!important;transition:none!important}}
      `}</style>
    </main>
  );
}
