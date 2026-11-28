"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Users,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  DailyActivityBarChart,
  DonutPieChart,
  HorizontalDistributionBars,
} from "@/components/courses/MaterialAnalyticsCharts";
import { getAssetUrl } from "@/lib/media-helpers";
import { getMediaLecturerStudents } from "@/services/api";

interface MaterialStudentRow {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  nationalId?: string;
  downloaded: boolean;
  downloadCount: number;
  lastDownloadedAt?: string | null;
  hasRead: boolean;
  completed: boolean;
  readState: "completed" | "in-progress" | "unread";
  timeSpentSeconds: number;
  progressPercent: number;
  lastAccessedAt?: string | null;
}

interface MaterialAnalyticsResponse {
  media: { _id: string; title: string; type: string; url: string };
  topicTitle: string;
  stats: {
    totalStudents: number;
    readCount: number;
    completedCount: number;
    inProgressCount: number;
    unreadCount: number;
    downloadedCount: number;
    notDownloadedCount: number;
    totalDownloadCount: number;
    totalTimeSpentSeconds: number;
    avgTimeSpentSeconds: number;
    readRate: number;
    completionRate: number;
    downloadRate: number;
  };
  charts: {
    readingBreakdown: { label: string; count: number; pct: number }[];
    downloadBreakdown: { label: string; count: number; pct: number }[];
    durationBuckets: { label: string; count: number }[];
    dailyActivity: { date: string; label: string; count: number }[];
  };
  students: MaterialStudentRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function formatDuration(seconds?: number | null) {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  if (s === 0) return "0s";
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  return `${secs}s`;
}

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MaterialStudentProgressPage() {
  const { id: courseId, topicId, mediaId } = useParams<{
    id: string;
    topicId: string;
    mediaId: string;
  }>();

  const [data, setData] = useState<MaterialAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "completed" | "in-progress" | "unread" | "downloaded"
  >("all");
  const [sortBy, setSortBy] = useState<
    "timeSpent" | "name" | "downloads" | "lastAccessed"
  >("timeSpent");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (!mediaId) return;
    setLoading(true);
    try {
      const res = await getMediaLecturerStudents(mediaId, {
        page,
        limit: 10,
        q: debouncedSearch.trim() || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        sortBy,
        sortDir,
      });
      setData(res);
    } catch {
      toast.error("Failed to load material progress analytics");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, mediaId, page, sortBy, sortDir, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportCsv = async () => {
    if (!mediaId || !data) return;
    try {
      const res = await getMediaLecturerStudents(mediaId, {
        q: debouncedSearch.trim() || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        sortBy,
        sortDir,
      });
      const rows = (res.students || []) as MaterialStudentRow[];
      const header =
        "Name,National ID,Email,Downloaded,Download Count,Reading Status,Time Spent (s),Last Accessed\n";
      const lines = rows.map((r) => {
        const name = `${r.firstName} ${r.lastName}`.trim() || r.email;
        return `"${name.replace(/"/g, '""')}","${r.nationalId ?? ""}","${r.email}",${r.downloaded ? "Yes" : "No"},${r.downloadCount},"${r.readState}",${r.timeSpentSeconds},"${r.lastAccessedAt ?? ""}"`;
      });
      const blob = new Blob([header + lines.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${data.media.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}-progress.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to export CSV");
    }
  };

  if (loading && !data) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-16 text-center text-slate-500">
        Material analytics not found.
      </div>
    );
  }

  const { media, topicTitle, stats, charts, students, pagination } = data;
  const readingColors = ["#059669", "#2563eb", "#cbd5e1"];
  const downloadColors = ["#0284c7", "#cbd5e1"];

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/courses/${courseId}/topic/${topicId}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
        >
          <ArrowLeft size={16} />
          Back to {topicTitle}
        </Link>

        <div className="flex items-center gap-2">
          <a
            href={getAssetUrl(media.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
          >
            <ExternalLink size={14} />
            Open material
          </a>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary/90"
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="inline-flex rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
          {media.type} · Material Analytics
        </span>
        <h2 className="mt-2 text-2xl font-bold text-slate-800">{media.title}</h2>
        <p className="mt-1 text-sm text-slate-500">
          Topic: {topicTitle} · Tracking downloads, reading completion, and study duration across {stats.totalStudents} enrolled students.
        </p>
      </header>

      {/* Stats Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Students Read</span>
            <BookOpenCheck size={16} className="text-primary" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-800">
            {stats.readCount}
            <span className="text-base font-medium text-slate-400">
              /{stats.totalStudents}
            </span>
          </p>
          <p className="mt-1 text-xs font-semibold text-primary">
            {stats.readRate}% read rate ({stats.unreadCount} unread)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Completed</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-800">
            {stats.completedCount}
            <span className="text-base font-medium text-slate-400">
              /{stats.totalStudents}
            </span>
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-600">
            {stats.completionRate}% completion rate
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Downloads</span>
            <Download size={16} className="text-sky-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-800">
            {stats.downloadedCount}
            <span className="text-base font-medium text-slate-400">
              {" "}
              students
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.downloadRate}% adoption · {stats.totalDownloadCount} total downloads
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Avg. Study Time</span>
            <Clock size={16} className="text-amber-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-800">
            {formatDuration(stats.avgTimeSpentSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total class time: {formatDuration(stats.totalTimeSpentSeconds)}
          </p>
        </div>
      </section>

      {/* Pie Charts Row */}
      <section className="grid gap-6 lg:grid-cols-2">
        <DonutPieChart
          title="Reading Status Breakdown"
          subtitle="Share of students who completed, opened, or have not started"
          centerValue={`${stats.readRate}%`}
          centerLabel="Read rate"
          segments={charts.readingBreakdown.map((seg, i) => ({
            ...seg,
            color: readingColors[i] ?? "#cbd5e1",
          }))}
        />

        <DonutPieChart
          title="Download Adoption"
          subtitle="Students who downloaded a copy for offline study"
          centerValue={`${stats.downloadRate}%`}
          centerLabel="Downloaded"
          segments={charts.downloadBreakdown.map((seg, i) => ({
            ...seg,
            color: downloadColors[i] ?? "#cbd5e1",
          }))}
        />
      </section>

      {/* Bar Graphs Row */}
      <section className="grid gap-6 lg:grid-cols-2">
        <HorizontalDistributionBars
          title="Study Duration Distribution"
          subtitle="How long students spent actively reading or watching this material"
          items={charts.durationBuckets}
          barColor="#059669"
        />

        <DailyActivityBarChart
          title="14-Day Student Engagement"
          subtitle="Students who accessed or downloaded this material by day"
          days={charts.dailyActivity}
        />
      </section>

      {/* Paginated Student List */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <Users size={20} className="text-primary" />
              Student Progress List
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {pagination.total} matching student{pagination.total === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={15}
              />
              <input
                type="search"
                placeholder="Search student..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-52 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-primary focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-primary"
            >
              <option value="all">All statuses</option>
              <option value="completed">Completed</option>
              <option value="in-progress">In progress</option>
              <option value="unread">Unread</option>
              <option value="downloaded">Downloaded</option>
            </select>

            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(":") as [
                  typeof sortBy,
                  "asc" | "desc",
                ];
                setSortBy(field);
                setSortDir(dir);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-primary"
            >
              <option value="timeSpent:desc">Most study time</option>
              <option value="timeSpent:asc">Least study time</option>
              <option value="downloads:desc">Most downloads</option>
              <option value="lastAccessed:desc">Recently active</option>
              <option value="name:asc">Name (A–Z)</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : students.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            <FileText className="mx-auto mb-2 text-slate-300" size={32} />
            No students match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3">Student</th>
                  <th className="px-6 py-3">Downloaded</th>
                  <th className="px-6 py-3">Reading Status</th>
                  <th className="px-6 py-3">Time Spent</th>
                  <th className="px-6 py-3 text-right">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((row) => (
                  <tr key={row._id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <Link
                        href={`/students/${row._id}?courseId=${courseId}`}
                        className="font-semibold text-slate-800 hover:text-primary hover:underline"
                      >
                        {`${row.firstName} ${row.lastName}`.trim() || row.email}
                      </Link>
                      <p className="text-xs text-slate-400">
                        {row.email}
                        {row.nationalId ? ` · ${row.nationalId}` : ""}
                      </p>
                    </td>
                    <td className="px-6 py-3.5">
                      {row.downloaded ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700">
                            <Download size={11} />
                            Yes ({row.downloadCount}×)
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {formatDateTime(row.lastDownloadedAt)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      {row.readState === "completed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          <CheckCircle2 size={11} />
                          Completed
                        </span>
                      ) : row.readState === "in-progress" ? (
                        <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                          In progress
                          {row.progressPercent > 0 ? ` (${row.progressPercent}%)` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                          Unread
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-slate-700">
                      {row.timeSpentSeconds > 0
                        ? formatDuration(row.timeSpentSeconds)
                        : "—"}
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs text-slate-500">
                      {formatDateTime(row.lastAccessedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 text-xs font-medium text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} students)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft size={14} />
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(pagination.totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
