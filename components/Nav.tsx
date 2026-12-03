"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../lib/supabase/client";

const navigation = [
  { label: "Home", href: "/" },
  { label: "Analysis", href: "/analysis" },
  { label: "Play Chess", href: "/play" },
  { label: "Multiplayer", href: "/multiplayer" },
  { label: "Leaderboard", href: "/leaderboard" },
  { label: "Puzzles", href: "/puzzles" },
];

export default function Nav() {
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
      setAuthReady(true);
    });

    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      setSignedIn(Boolean(data.user));
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <header className="site-nav">
      <div className="site-nav-inner">
        <Link
          href="/"
          className="brand"
          aria-label="BrilliMoves home"
          onClick={() => setMenuOpen(false)}
        >
          <span className="brand-mark" aria-hidden="true">
            B
          </span>

          <span className="brand-name">
            <span className="brand-brilli">Brilli</span>
            <span className="brand-moves">Moves</span>
          </span>
        </Link>

        <button
          type="button"
          className={`nav-menu-toggle ${menuOpen ? "is-open" : ""}`}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav
          id="main-navigation"
          className={`site-nav-links ${menuOpen ? "is-open" : ""}`}
          aria-label="Main navigation"
        >
          {navigation.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={active ? "active-link" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
          {authReady && (
            <Link
              href={signedIn ? "/profile" : "/login"}
              aria-current={signedIn && pathname.startsWith("/profile") ? "page" : undefined}
              className={signedIn && pathname.startsWith("/profile") ? "active-link" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {signedIn ? "Profile" : "Sign in"}
            </Link>
          )}
        </nav>

        <div className="nav-cta-group">
          <Link
            href="/play"
            className="nav-cta"
            onClick={() => setMenuOpen(false)}
          >
            Start playing
            <span aria-hidden="true">↗</span>
          </Link>
          <Link
            href={signedIn ? "/profile" : "/login?mode=signup"}
            className="nav-cta nav-cta-secondary"
            onClick={() => setMenuOpen(false)}
          >
            {signedIn ? "My profile" : "Create account"}
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
