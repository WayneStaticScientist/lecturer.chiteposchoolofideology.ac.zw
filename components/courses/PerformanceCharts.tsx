"use client";

import React, { useState } from "react";

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  values: (number | null)[];
}

export function MultiSeriesLineChart({
  title,
  subtitle,
  labels,
  series,
  maxY,
  unit = "",
}: {
  title: string;
  subtitle?: string;
  labels: string[];
  series: LineSeries[];
  maxY?: number;
  unit?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const allNumeric = series
    .flatMap((s) => s.values)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const computedMax =
    maxY ?? Math.max(4, allNumeric.length > 0 ? Math.max(...allNumeric) : 4);

  const width = 640;
  const height = 220;
  const padLeft = 38;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const count = Math.max(1, labels.length);
  const xAt = (idx: number) =>
    count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
  const yAt = (val: number) =>
    padTop + plotH - (Math.min(computedMax, Math.max(0, val)) / computedMax) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: Math.round(t * computedMax),
    y: padTop + plotH - t * plotH,
  }));

  const labelStep = Math.max(1, Math.ceil(labels.length / 6));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="relative mt-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          {yTicks.map((t) => (
            <g key={t.val}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={t.y}
                y2={t.y}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={t.y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {t.val}
                {unit}
              </text>
            </g>
          ))}

          {labels.map((lbl, idx) => {
            if (idx % labelStep !== 0 && idx !== labels.length - 1) return null;
            return (
              <text
                key={`${lbl}-${idx}`}
                x={xAt(idx)}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                {lbl}
              </text>
            );
          })}

          {series.map((s) => {
            const pts = s.values
              .map((v, idx) => (v !== null ? { x: xAt(idx), y: yAt(v), v, idx } : null))
              .filter((p): p is { x: number; y: number; v: number; idx: number } => p !== null);

            if (pts.length === 0) return null;
            const pathD = pts
              .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(" ");

            const areaD =
              series.length === 1 && pts.length > 1
                ? `${pathD} L${pts[pts.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
                : null;

            return (
              <g key={s.key}>
                {areaD && (
                  <path d={areaD} fill={s.color} fillOpacity={0.08} />
                )}
                {pts.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((p) => (
                  <circle
                    key={p.idx}
                    cx={p.x}
                    cy={p.y}
                    r={hoveredIdx === p.idx ? 5 : 3}
                    fill="#fff"
                    stroke={s.color}
                    strokeWidth="2"
                  />
                ))}
              </g>
            );
          })}

          {hoveredIdx !== null && (
            <line
              x1={xAt(hoveredIdx)}
              x2={xAt(hoveredIdx)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {labels.map((lbl, idx) => {
            const colW = plotW / count;
            return (
              <rect
                key={`hit-${lbl}-${idx}`}
                x={xAt(idx) - colW / 2}
                y={padTop}
                width={Math.max(8, colW)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>

        {hoveredIdx !== null && (
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-bold text-slate-900">{labels[hoveredIdx]}</span>
            {series.map((s) => {
              const v = s.values[hoveredIdx];
              return (
                <span key={s.key} className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}:{" "}
                  <strong>{v !== null && v !== undefined ? `${v}${unit}` : "—"}</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function QuizPerformanceBarChart({
  items,
}: {
  items: { _id: string; title: string; attempts: number; avgScore: number; completionRate: number }[];
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-base font-bold text-slate-800">
        Quiz Score & Participation Comparison
      </h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Average percentage score and completion rate across published quizzes
      </p>

      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">
          No quizzes published in the selected scope yet.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {items.map((q) => (
            <div key={q._id} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">{q.title}</span>
                <span className="text-slate-500">
                  Avg{" "}
                  <strong className="text-slate-800">
                    {q.attempts > 0 ? `${q.avgScore}%` : "—"}
                  </strong>{" "}
                  · {q.attempts} attempt{q.attempts === 1 ? "" : "s"} ({q.completionRate}%)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="w-16 text-[10px] font-semibold uppercase text-slate-400">
                    Avg score
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${q.attempts > 0 ? q.avgScore : 0}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 text-[10px] font-semibold uppercase text-slate-400">
                    Taken
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-500"
                      style={{ width: `${q.completionRate}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
