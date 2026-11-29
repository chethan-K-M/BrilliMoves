"use client";
import type { Result } from "../lib/engine";
import { winPct } from "../lib/analysis";

type Props = { evals: Result[]; total: number; ply: number; onSelect: (ply: number) => void };

export default function EvalGraph({ evals, total, ply, onSelect }: Props) {
  const n = Math.max(total, 1);
  const pts = evals.map((e, i) => `${(i / n) * 100},${100 - winPct(e.cp)}`).join(" ");
  const lastX = (Math.max(evals.length - 1, 0) / n) * 100;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ width: "100%", height: 90, cursor: "pointer", display: "block", borderRadius: 4 }}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onSelect(Math.min(total, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * n))));
      }}
    >
      <rect width="100" height="100" fill="#3a3a3a" />
      {evals.length > 0 && <polygon points={`0,100 ${pts} ${lastX},100`} fill="#e6e6e6" />}
      <line x1={0} x2={100} y1={50} y2={50} stroke="#888" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <line x1={(ply / n) * 100} x2={(ply / n) * 100} y1={0} y2={100} stroke="#fa412d" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
