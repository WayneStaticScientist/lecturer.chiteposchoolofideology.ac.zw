"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Search,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  DonutPieChart,
  HorizontalDistributionBars,
  type PieSegment,
} from "@/components/courses/MaterialAnalyticsCharts";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatSessionDate } from "@/lib/live-schedules";
import {
  getScheduleAttendanceRoster,
  markScheduleAttendanceManual,
} from "@/services/api";

export interface ScheduleRosterRow {
  userId: string;
  firstName: string;
  lastName: string;
  nationalId?: string;
  email: string;
  watchedSeconds: number;
  watchPercent: number;
  status: "Present" | "Absent" | "Late" | "Pending";
  recordedAt?: string | null;
}

interface RosterModalPayload {
  schedule: {
    _id: string;
    title: string;
    summary?: string;
    status: "scheduled" | "live" | "completed";
    startTime: string;
    endedAt?: string | null;
    attendanceThresholdPercent: number;
    sessionDurationSeconds: number;
    course?: { _id?: string; code?: string; title?: string } | null;
  };
  summary: {
    totalStudents: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    pendingCount?: number;
    watchedCount: number;
    attendanceRate?: number;
    avgWatchSeconds?: number;
    avgWatchPercent?: number;
  };
  charts?: {
    statusBreakdown: PieSegment[];
    watchDistribution: { label: string; count: number }[];
  };
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  roster: ScheduleRosterRow[];
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

const STATUS_BADGE: Record<ScheduleRosterRow["status"], string> = {
  Present: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Late: "bg-amber-50 text-amber-700 border-amber-200",
  Absent: "bg-rose-50 text-rose-700 border-rose-200",
  Pending: "bg-slate-100 text-slate-600 border-slate-200",
};

interface Props {
  scheduleId: string | null;
  onClose: () => void;
  onAttendanceUpdated?: () => void;
}

export default function ScheduleAttendanceModal({
  scheduleId,
  onClose,
  onAttendanceUpdated,
}: Props) {
  const [data, setData] = useState<RosterModalPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [markingUserId, setMarkingUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebouncedValue(searchQuery, 250);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [scheduleId, debouncedQuery, statusFilter]);

  useEffect(() => {
    if (!scheduleId) {
      setData(null);
      setSearchQuery("");
      setStatusFilter("all");
    }
  }, [scheduleId]);

  const loadRoster = useCallback(async () => {
    if (!scheduleId) return;
    setLoading(true);
    try {
      const res = await getScheduleAttendanceRoster(scheduleId, {
        q: debouncedQuery || undefined,
        status: statusFilter,
        page,
        limit: 10,
      });
      setData(res.data);
    } catch {
      toast.error("Failed to load session attendance analytics");
    } finally {
      setLoading(false);
    }
  }, [scheduleId, debouncedQuery, statusFilter, page]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const handleManualMark = async (
    userId: string,
    status: "Present" | "Absent" | "Late",
  ) => {
    if (!scheduleId) return;
    setMarkingUserId(userId);
    try {
      await markScheduleAttendanceManual(scheduleId, { userId, status });
      toast.success(`Marked ${status}`);
      await loadRoster();
      onAttendanceUpdated?.();
    } catch {
      toast.error("Failed to update attendance status");
    } finally {
      setMarkingUserId(null);
    }
  };

  const handleExportCsv = async () => {
    if (!scheduleId || !data) return;
    setExporting(true);
    try {
      const fullRes = await getScheduleAttendanceRoster(scheduleId, {
        q: debouncedQuery || undefined,
        status: statusFilter,
      });
      const rows: ScheduleRosterRow[] = fullRes.data?.roster ?? [];
      const header = [
        "First Name",
        "Last Name",
        "National ID",
        "Email",
        "Status",
        "Watched Seconds",
        "Watch Percent",
        "Recorded At",
      ];
      const csvRows = [
        header.join(","),
        ...rows.map((r) =>
          [
            r.firstName,
            r.lastName,
            r.nationalId ?? "",
            r.email,
            r.status,
            r.watchedSeconds,
            `${r.watchPercent}%`,
            r.recordedAt ? new Date(r.recordedAt).toISOString() : "",
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        ),
      ];
      const blob = new Blob([csvRows.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${data.schedule.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Attendance CSV exported");
    } catch {
      toast.error("Failed to export CSV");
    } finally {
      setExporting(false);
    }
  };

  if (!scheduleId) return null;

  const schedule = data?.schedule;
  const summary = data?.summary;
  const courseId = schedule?.course?._id;
  const attendanceRate =
    summary?.attendanceRate ??
    (summary && summary.totalStudents > 0
      ? Math.round(
          ((summary.presentCount + summary.lateCount) / summary.totalStudents) *
            100,
        )
      : 0);

  const statusTabs = [
    { id: "all", label: "All" },
    { id: "Present", label: `Present (${summary?.presentCount ?? 0})` },
    { id: "Late", label: `Late (${summary?.lateCount ?? 0})` },
    { id: "Absent", label: `Absent (${summary?.absentCount ?? 0})` },
    ...((summary?.pendingCount ?? 0) > 0
      ? [{ id: "Pending", label: `Pending (${summary?.pendingCount ?? 0})` }]
      : []),
  ];

  const totalPages = data?.pagination?.totalPages ?? 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
        role="presentation"
      />
      <div className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900">
              {schedule
                ? `Session Attendance · ${schedule.title}`
                : "Loading session analytics..."}
            </h2>
            {schedule && (
              <p className="mt-1 text-sm text-slate-500">
                {schedule.course?.code ? `${schedule.course.code} — ` : ""}
                {formatSessionDate(schedule.startTime)} · Duration{" "}
                {formatDuration(schedule.sessionDurationSeconds)} · Threshold{" "}
                {schedule.attendanceThresholdPercent}%
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} />
          </button>
        </div>
        {loading && !data ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : data && schedule && summary ? (
        <div className="space-y-6">
          {/* Top Stats Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-700">
                <span>Present</span>
                <UserCheck className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-800">
                {summary.presentCount}
              </p>
              <p className="text-xs text-emerald-700/80">
                of {summary.totalStudents} students
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-700">
                <span>Late</span>
                <Clock className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-800">
                {summary.lateCount}
              </p>
              <p className="text-xs text-amber-700/80">
                Credited late arrival
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-rose-700">
                <span>Absent</span>
                <UserX className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-800">
                {summary.absentCount}
              </p>
              <p className="text-xs text-rose-700/80">
                Below {schedule.attendanceThresholdPercent}% threshold
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-600">
                <span>Avg Watch</span>
                <Users className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatDuration(summary.avgWatchSeconds ?? 0)}
              </p>
              <p className="text-xs text-slate-500">
                {summary.watchedCount} viewers · avg {summary.avgWatchPercent ?? 0}%
              </p>
            </div>
          </div>

          {/* Analytics Charts */}
          {data.charts && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <DonutPieChart
                title="Attendance Status Breakdown"
                subtitle="Distribution across all active enrolled students"
                segments={data.charts.statusBreakdown}
                centerValue={`${attendanceRate}%`}
                centerLabel="Attended"
              />
              <HorizontalDistributionBars
                title="Watch Time Engagement Buckets"
                subtitle="How much of the live session each student watched"
                items={data.charts.watchDistribution}
                barColor="#0f766e"
              />
            </div>
          )}

          {/* Filter & CSV Toolbar */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student by name, email, or national ID..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {statusTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                Export CSV
              </button>
            </div>
          </div>

          {/* Roster Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Watch Progress</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Manual Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && data.roster.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
                    </td>
                  </tr>
                ) : data.roster.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-slate-400">
                      No students match the current filter.
                    </td>
                  </tr>
                ) : (
                  data.roster.map((row) => {
                    const isUpdating = markingUserId === row.userId;
                    const name =
                      `${row.firstName} ${row.lastName}`.trim() || row.email;
                    return (
                      <tr key={row.userId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <Link
                            href={`/students/${row.userId}${
                              courseId ? `?courseId=${courseId}` : ""
                            }`}
                            className="font-semibold text-slate-800 hover:text-primary hover:underline"
                          >
                            {name}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {row.email}
                            {row.nationalId ? ` · ${row.nationalId}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-36">
                            <div className="mb-1 flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-700">
                                {formatDuration(row.watchedSeconds)}
                              </span>
                              <span className="font-bold text-slate-900">
                                {row.watchPercent}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  row.watchPercent >=
                                  schedule.attendanceThresholdPercent
                                    ? "bg-emerald-500"
                                    : row.watchPercent > 0
                                      ? "bg-amber-400"
                                      : "bg-slate-300"
                                }`}
                                style={{
                                  width: `${Math.min(100, row.watchPercent)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE[row.status]
                            }`}
                          >
                            {row.status === "Present" && (
                              <CheckCircle2 size={12} />
                            )}
                            {row.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {(["Present", "Late", "Absent"] as const).map(
                              (opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={isUpdating || row.status === opt}
                                  onClick={() =>
                                    void handleManualMark(row.userId, opt)
                                  }
                                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                                    row.status === opt
                                      ? "bg-slate-900 text-white"
                                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                  } disabled:opacity-50`}
                                >
                                  {opt}
                                </button>
                              ),
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing page {data.pagination?.page ?? page} of {totalPages} (
                {data.pagination?.total ?? 0} students)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
      </div>
    </div>
  );
}
