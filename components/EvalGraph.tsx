"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import type { Result } from "../lib/engine";
import { winPct } from "../lib/analysis";

type Props = {
  evals: Result[];
  total: number;
  ply: number;
  onSelect: (ply: number) => void;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export default function EvalGraph({ evals, total, ply, onSelect }: Props) {
  const moveCount = Math.max(total, 1);
  const points = evals.map((evaluation, index) => {
    const x = clamp((index / moveCount) * 100, 0, 100);
    const y = 100 - clamp(winPct(evaluation.cp), 0, 100);
    return { x, y };
  });

  const linePath = points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const middleX = (previous.x + point.x) / 2;
    return `${path} Q ${middleX} ${previous.y} ${point.x} ${point.y}`;
  }, "");

  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`
    : "";

  const currentX = clamp((ply / moveCount) * 100, 0, 100);
  const currentPoint = points[clamp(ply, 0, Math.max(points.length - 1, 0))];

  const selectFromPointer = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const ratio = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    onSelect(Math.round(ratio * moveCount));
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onSelect(Math.max(0, ply - 1));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onSelect(Math.min(total, ply + 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      onSelect(0);
    } else if (event.key === "End") {
      event.preventDefault();
      onSelect(total);
    }
  };

  return (
    <div className="eval-graph-shell">
      <div className="eval-graph-labels" aria-hidden="true">
        <span>White advantage</span>
        <span>Equal</span>
        <span>Black advantage</span>
      </div>

      <svg
        className="eval-graph"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="slider"
        aria-label="Position evaluation. Use left and right arrow keys to navigate moves."
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={clamp(ply, 0, total)}
        tabIndex={0}
        onClick={selectFromPointer}
        onKeyDown={handleKeyDown}
      >
        <defs>
          <linearGradient id="eval-area-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#36d6c5" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#36d6c5" stopOpacity="0.015" />
          </linearGradient>
          <linearGradient id="eval-line-gradient" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#d9b76e" />
            <stop offset="48%" stopColor="#36d6c5" />
            <stop offset="100%" stopColor="#55e2d0" />
          </linearGradient>
          <filter id="eval-line-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width="100" height="100" rx="2" fill="#081626" />

        {[25, 50, 75].map((y) => (
          <line
            key={y}
            x1="0"
            x2="100"
            y1={y}
            y2={y}
            className={y === 50 ? "eval-grid-line eval-grid-center" : "eval-grid-line"}
          />
        ))}

        {points.length > 0 && (
          <>
            <path d={areaPath} fill="url(#eval-area-gradient)" />
            <path
              d={linePath}
              fill="none"
              stroke="url(#eval-line-gradient)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              filter="url(#eval-line-glow)"
            />
          </>
        )}

        <line
          x1={currentX}
          x2={currentX}
          y1="0"
          y2="100"
          className="eval-current-line"
          vectorEffect="non-scaling-stroke"
        />

        {currentPoint && (
          <circle
            cx={currentPoint.x}
            cy={currentPoint.y}
            r="2.6"
            className="eval-current-dot"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {!points.length && (
          <text x="50" y="53" textAnchor="middle" className="eval-empty-text">
            Analysis will appear here
          </text>
        )}
      </svg>

      <div className="eval-graph-footer">
        <span>Move 0</span>
        <span>{evals.length ? `${evals.length} positions evaluated` : "Waiting for analysis"}</span>
        <span>Move {total}</span>
      </div>
    </div>
  );
}
