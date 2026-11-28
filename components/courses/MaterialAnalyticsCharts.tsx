"use client";

import React, { useState } from "react";

export interface PieSegment {
  label: string;
  count: number;
  pct: number;
  color: string;
}

export function DonutPieChart({
  title,
  subtitle,
  segments,
  centerValue,
  centerLabel,
}: {
  title: string;
  subtitle?: string;
  segments: PieSegment[];
  centerValue: string;
  centerLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = segments.reduce((sum, s) => sum + s.count, 0);

  const radius = 56;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const arcs = segments.map((seg, idx) => {
    const fraction = total > 0 ? seg.count / total : 0;
    const dashLength = fraction * circumference;
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += dashLength;
    return { ...seg, idx, dashLength, dashOffset };
  });

  const activeSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}

      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative h-40 w-40 shrink-0">
          <svg
            viewBox="0 0 160 160"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={title}
          >
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={strokeWidth}
            />
            {total > 0 &&
              arcs.map((arc) =>
                arc.count > 0 ? (
                  <circle
                    key={arc.label}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={hoveredIdx === arc.idx ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={`${arc.dashLength} ${circumference}`}
                    strokeDashoffset={arc.dashOffset}
                    className="cursor-pointer transition-all duration-300"
                    onMouseEnter={() => setHoveredIdx(arc.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                ) : null,
              )}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-bold text-slate-800">
              {activeSeg ? `${activeSeg.pct}%` : centerValue}
            </span>
            <span className="max-w-[84px] truncate text-[11px] font-medium text-slate-500">
              {activeSeg ? activeSeg.label : centerLabel}
            </span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2.5">
          {segments.map((seg, idx) => (
            <li
              key={seg.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                hoveredIdx === idx ? "bg-slate-50" : ""
              }`}
            >
              <span className="flex items-center gap-2.5 font-medium text-slate-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                {seg.label}
              </span>
              <span className="font-bold text-slate-800">
                {seg.count}{" "}
                <span className="text-xs font-medium text-slate-400">
                  ({seg.pct}%)
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function HorizontalDistributionBars({
  title,
  subtitle,
  items,
  barColor = "#059669",
}: {
  title: string;
  subtitle?: string;
  items: { label: string; count: number }[];
  barColor?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  const total = items.reduce((sum, i) => sum + i.count, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}

      <div className="mt-5 space-y-3.5">
        {items.map((item) => {
          const widthPct = Math.round((item.count / max) * 100);
          const sharePct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{item.label}</span>
                <span className="font-bold text-slate-800">
                  {item.count} student{item.count === 1 ? "" : "s"}{" "}
                  <span className="font-normal text-slate-400">({sharePct}%)</span>
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${item.count > 0 ? Math.max(4, widthPct) : 0}%`,
                    backgroundColor: barColor,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DailyActivityBarChart({
  title,
  subtitle,
  days,
}: {
  title: string;
  subtitle?: string;
  days: { date: string; label: string; count: number }[];
}) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
          {total} event{total === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-6 flex h-44 items-end gap-2 border-b border-slate-100 pb-2">
        {days.map((d, idx) => {
          const heightPct = d.count > 0 ? Math.max(10, Math.round((d.count / max) * 100)) : 4;
          const showLabel = idx === 0 || idx === days.length - 1 || idx % 3 === 0;
          return (
            <div
              key={d.date}
              title={`${d.label}: ${d.count} student${d.count === 1 ? "" : "s"}`}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="text-[10px] font-bold text-slate-500 opacity-0 transition-opacity group-hover:opacity-100">
                {d.count}
              </span>
              <div
                className={`w-full max-w-[24px] rounded-t-md transition-all ${
                  d.count > 0
                    ? "bg-primary group-hover:bg-primary/80"
                    : "bg-slate-100"
                }`}
                style={{ height: `${heightPct}%` }}
              />
              <span className="h-4 text-[10px] text-slate-400">
                {showLabel ? d.label : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
