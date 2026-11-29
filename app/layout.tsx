
import type { Metadata } from "next";
import "./globals.css";
import Nav from "../components/Nav";
import Providers from "./providers";

export const metadata: Metadata = {
  title: {
    default: "BrilliMoves | Play, Analyse, Improve",
    template: "%s | BrilliMoves",
  },
  description:
    "Play chess against Stockfish, analyse your games, and practise tactical positions with BrilliMoves.",
  applicationName: "BrilliMoves",
  keywords: [
    "chess",
    "chess analysis",
    "Stockfish",
    "chess puzzles",
    "chess training",
  ],
  icons: {
    icon: "/icon.svg",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Nav />
          {children}
        </Providers>
      </body>
    </html>
  );
}
