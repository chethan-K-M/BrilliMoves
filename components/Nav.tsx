
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  { label: "Home", href: "/" },
  { label: "Analysis", href: "/analysis" },
  { label: "Play Chess", href: "/play" },
  { label: "Puzzles", href: "/puzzles" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <header className="site-nav">
      <div className="site-nav-inner">
        {/* BrilliMoves Logo */}
        <Link
          href="/"
          className="brand"
          aria-label="BrilliMoves home"
        >
          <span className="brand-mark" aria-hidden="true">
            B
          </span>

          <span className="brand-name">
            <span className="brand-brilli">Brilli</span>
            <span className="brand-moves">Moves</span>
          </span>
        </Link>

        {/* Main Navigation */}
        <nav
          className="site-nav-links"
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
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Call to Action */}
        <Link href="/play" className="nav-cta">
          Start playing <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}
