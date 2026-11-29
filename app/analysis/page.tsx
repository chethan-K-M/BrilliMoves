
import type { Metadata } from "next";
import AnalysisBoard from "../../components/AnalysisBoard";

export const metadata: Metadata = {
  title: "Game Analysis | BrilliMoves",
  description:
    "Review chess games, explore Stockfish evaluations, compare moves, and improve your chess decisions.",
};

export default function AnalysisPage() {
  return (
    <main className="analysis-page">
      <AnalysisBoard />
    </main>
  );
}
