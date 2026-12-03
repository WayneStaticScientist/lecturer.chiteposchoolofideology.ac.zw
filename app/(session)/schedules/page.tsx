"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Radio,
  Search,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  DonutPieChart,
  HorizontalDistributionBars,
  type PieSegment,
} from "@/components/courses/MaterialAnalyticsCharts";
import {
  MultiSeriesLineChart,
  type LineSeries,
} from "@/components/courses/PerformanceCharts";
import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import ScheduleAttendanceModal, {
  formatDuration,
} from "@/components/schedules/ScheduleAttendanceModal";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  bucketOf,
  formatSessionDate,
  type LiveSessionFilter,
} from "@/lib/live-schedules";
import api, {
  createLiveSchedule,
  getLecturerSchedules,
  updateLiveSchedule,
} from "@/services/api";

interface CourseOption {
  _id: string;
  code: string;
  title: string;
}

interface AttendanceStats {
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  pendingCount: number;
  watchedCount: number;
  attendedCount: number;
  attendanceRate: number;
  avgWatchSeconds: number;
  sessionDurationSeconds: number;
}

interface EnrichedSchedule {
  _id: string;
  title: string;
  summary?: string;
  startTime: string;
  endedAt?: string;
  status: "scheduled" | "live" | "completed";
  attendanceThresholdPercent?: number;
  courseId?: { _id: string; code?: string; title?: string } | null;
  attendanceStats: AttendanceStats;
}

interface LecturerSchedulesSummary {
  totalSchedules: number;
  liveCount: number;
  upcomingCount: number;
  pastCount: number;
  totalStudents: number;
  overallAttendanceRate: number;
  avgWatchSeconds: number;
  totalAttendedRecords: number;
}

interface TrendPoint {
  scheduleId: string;
  label: string;
  title: string;
  courseCode: string;
  status: string;
  attendanceRate: number;
  presentCount: number;
  lateCount: number;
  watchedCount: number;
}

interface CourseAttendanceBar {
  courseId: string;
  code: string;
  title: string;
  sessionsCount: number;
  attendanceRate: number;
  attendedCount: number;
}

interface LecturerSchedulesCharts {
  attendanceTrend: TrendPoint[];
  overallAttendanceBreakdown: PieSegment[];
  scheduleStatusBreakdown: PieSegment[];
  courseAttendance: CourseAttendanceBar[];
}

type SortKey = "newest" | "oldest" | "highest_attendance" | "lowest_attendance";

function toLocalDatetimeValue(iso?: string) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export default function LecturerSchedulesPage() {
  const [schedules, setSchedules] = useState<EnrichedSchedule[]>([]);
  const [summary, setSummary] = useState<LecturerSchedulesSummary | null>(null);
  const [charts, setCharts] = useState<LecturerSchedulesCharts | null>(null);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 250);
  const [courseFilter, setCourseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<LiveSessionFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingSchedule, setEditingSchedule] =
    useState<EnrichedSchedule | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  const [titleInput, setTitleInput] = useState("");
  const [summaryInput, setSummaryInput] = useState("");
  const [courseInput, setCourseInput] = useState("");
  const [startTimeInput, setStartTimeInput] = useState("");
  const [thresholdInput, setThresholdInput] = useState("50");

  const [analyticsScheduleId, setAnalyticsScheduleId] = useState<string | null>(
    null,
  );

  const loadCourses = useCallback(async () => {
    try {
      const res = await api.get("/courses");
      const list: CourseOption[] = res.data?.courses ?? [];
      setCourses(list);
      if (list.length > 0 && !courseInput) {
        setCourseInput(list[0]._id);
      }
    } catch {
      /* course list fallback handled cleanly */
    }
  }, [courseInput]);

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getLecturerSchedules({
        courseId: courseFilter !== "all" ? courseFilter : undefined,
        q: debouncedSearch || undefined,
      });
      setSchedules(data.schedules ?? []);
      setSummary(data.summary ?? null);
      setCharts(data.charts ?? null);
    } catch {
      toast.error("Failed to load live schedules");
    } finally {
      setLoading(false);
    }
  }, [courseFilter, debouncedSearch]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    void loadSchedules();
  }, [loadSchedules]);

  const countsByBucket = useMemo(() => {
    const nowMs = Date.now();
    let live = 0;
    let upcoming = 0;
    let past = 0;
    for (const s of schedules) {
      const b = bucketOf(s, nowMs);
      if (b === "live") live += 1;
      else if (b === "upcoming") upcoming += 1;
      else past += 1;
    }
    return { all: schedules.length, live, upcoming, past };
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    const nowMs = Date.now();
    const list = schedules.filter((s) => {
      if (statusFilter === "all") return true;
      return bucketOf(s, nowMs) === statusFilter;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      }
      if (sortBy === "highest_attendance") {
        return (
          (b.attendanceStats?.attendanceRate ?? 0) -
          (a.attendanceStats?.attendanceRate ?? 0)
        );
      }
      if (sortBy === "lowest_attendance") {
        return (
          (a.attendanceStats?.attendanceRate ?? 0) -
          (b.attendanceStats?.attendanceRate ?? 0)
        );
      }
      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
    });
  }, [schedules, statusFilter, sortBy]);

  const trendChartData = useMemo(() => {
    const pts = charts?.attendanceTrend ?? [];
    const totalStudents = summary?.totalStudents ?? 0;
    const labels = pts.map((p) =>
      p.courseCode ? `${p.label} (${p.courseCode})` : p.label,
    );
    const series: LineSeries[] = [
      {
        key: "attendanceRate",
        label: "Attendance Rate (%)",
        color: "#10b981",
        values: pts.map((p) => p.attendanceRate),
      },
      {
        key: "viewerParticipation",
        label: "Viewer Participation (%)",
        color: "#0ea5e9",
        values: pts.map((p) =>
          totalStudents > 0
            ? Math.min(100, Math.round((p.watchedCount / totalStudents) * 100))
            : null,
        ),
      },
    ];
    return { labels, series };
  }, [charts, summary]);

  const courseComparisonItems = useMemo(
    () =>
      (charts?.courseAttendance ?? []).map((c) => ({
        label: `${c.code} · ${c.sessionsCount} session${
          c.sessionsCount === 1 ? "" : "s"
        } (${c.attendanceRate}%)`,
        count: c.attendanceRate,
      })),
    [charts],
  );

  const openCreateModal = () => {
    setEditingSchedule(null);
    setTitleInput("");
    setSummaryInput("");
    setCourseInput(courses[0]?._id ?? "");
    setStartTimeInput(toLocalDatetimeValue());
    setThresholdInput("50");
    setShowCreateModal(true);
  };

  const openEditModal = (s: EnrichedSchedule) => {
    setEditingSchedule(s);
    setTitleInput(s.title);
    setSummaryInput(s.summary ?? "");
    setCourseInput(s.courseId?._id ?? courses[0]?._id ?? "");
    setStartTimeInput(toLocalDatetimeValue(s.startTime));
    setThresholdInput(String(s.attendanceThresholdPercent ?? 50));
    setShowCreateModal(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim() || !startTimeInput) {
      toast.error("Please fill in title and start time");
      return;
    }

    const threshold = Math.min(
      100,
      Math.max(1, Number(thresholdInput) || 50),
    );
    setSavingForm(true);
    try {
      if (editingSchedule) {
        await updateLiveSchedule(editingSchedule._id, {
          title: titleInput.trim(),
          summary: summaryInput.trim(),
          startTime: new Date(startTimeInput).toISOString(),
          attendanceThresholdPercent: threshold,
        });
        toast.success("Schedule updated");
      } else {
        if (!courseInput) {
          toast.error("Please select a module");
          setSavingForm(false);
          return;
        }
        await createLiveSchedule({
          title: titleInput.trim(),
          summary: summaryInput.trim(),
          courseId: courseInput,
          startTime: new Date(startTimeInput).toISOString(),
          attendanceThresholdPercent: threshold,
        });
        toast.success("Live session scheduled");
      }
      setShowCreateModal(false);
      await loadSchedules();
    } catch {
      toast.error(
        editingSchedule
          ? "Failed to update schedule"
          : "Failed to schedule broadcast",
      );
    } finally {
      setSavingForm(false);
    }
  };

  return (
    <div className="h-full flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
      <div className="mx-auto max-w-7xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Schedules & Attendance Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage upcoming broadcasts, search past lectures, and analyse live
            student attendance trends.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary/90"
        >
          <Plus size={18} />
          Schedule Broadcast
        </button>
      </div>

      {/* Summary Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Total Broadcasts</span>
            <Video size={16} className="text-primary" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {summary?.totalSchedules ?? schedules.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {(summary?.liveCount ?? 0) > 0 ? (
              <span className="font-semibold text-rose-600">
                {summary?.liveCount} streaming live now
              </span>
            ) : (
              "No active live stream"
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Upcoming</span>
            <CalendarClock size={16} className="text-sky-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {summary?.upcomingCount ?? countsByBucket.upcoming}
          </p>
          <p className="mt-1 text-xs text-slate-500">Scheduled broadcasts</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Past Completed</span>
            <CheckCircle2 size={16} className="text-emerald-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {summary?.pastCount ?? countsByBucket.past}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Available for attendance review
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-700">
            <span>Attendance Rate</span>
            <TrendingUp size={16} className="text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-800">
            {summary?.overallAttendanceRate ?? 0}%
          </p>
          <p className="mt-1 text-xs text-emerald-700/80">
            {summary?.totalAttendedRecords ?? 0} total check-ins
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Avg Watch Time</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {formatDuration(summary?.avgWatchSeconds ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {summary?.totalStudents ?? 0} active students
          </p>
        </div>
      </div>

      {/* Analytics Graphs & Pie Charts */}
      {charts && schedules.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <MultiSeriesLineChart
                title="Live Attendance Trend"
                subtitle="Session attendance rate vs viewer participation (%) over recent broadcasts"
                labels={trendChartData.labels}
                series={trendChartData.series}
                maxY={100}
                unit="%"
              />
            </div>

            <DonutPieChart
              title="Overall Attendance Breakdown"
              subtitle="Across all completed broadcasts"
              segments={charts.overallAttendanceBreakdown}
              centerValue={`${summary?.overallAttendanceRate ?? 0}%`}
              centerLabel="Attended"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DonutPieChart
              title="Schedule Status Mix"
              subtitle="Completed, upcoming, and live sessions"
              segments={charts.scheduleStatusBreakdown}
              centerValue={String(summary?.totalSchedules ?? schedules.length)}
              centerLabel="Schedules"
            />

            <HorizontalDistributionBars
              title="Attendance Rate by Module"
              subtitle="Average completed lecture attendance (%) per module"
              items={courseComparisonItems}
              barColor="#0f766e"
            />
          </div>
        </div>
      )}

      {/* Search, Module Filter, Status Tabs & Sort */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search live or past schedules by title, topic summary, or module..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-primary"
            >
              <option value="all">All Modules</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-primary"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="highest_attendance">Highest attendance %</option>
              <option value="lowest_attendance">Lowest attendance %</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          {(
            [
              { id: "all", label: "All", count: countsByBucket.all },
              { id: "live", label: "Live now", count: countsByBucket.live },
              {
                id: "upcoming",
                label: "Upcoming",
                count: countsByBucket.upcoming,
              },
              {
                id: "past",
                label: "Past / Completed",
                count: countsByBucket.past,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.id === "live" && tab.count > 0 && (
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              )}
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  statusFilter === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Schedules List */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filteredSchedules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Calendar className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="font-semibold text-slate-700">
            No matching broadcast schedules found
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Try clearing your filters or schedule a new live lecture session.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredSchedules.map((s) => {
            const bucket = bucketOf(s);
            const stats = s.attendanceStats;
            const threshold = s.attendanceThresholdPercent ?? 50;
            const courseId = s.courseId?._id;
            const rateColor =
              stats.attendanceRate >= 70
                ? "bg-emerald-500"
                : stats.attendanceRate >= 40
                  ? "bg-amber-500"
                  : "bg-rose-500";

            return (
              <div
                key={s._id}
                className={`rounded-2xl border bg-white p-5 shadow-sm transition-all ${
                  bucket === "live"
                    ? "border-rose-300 bg-rose-50/20"
                    : "border-slate-200 hover:border-primary/30"
                }`}
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Course, Title & Metadata */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {bucket === "live" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                          Live Now
                        </span>
                      ) : bucket === "upcoming" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700">
                          Upcoming
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                          {s.status === "completed" ? "Completed" : "Past Due"}
                        </span>
                      )}

                      {s.courseId && (
                        <span className="rounded-md bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                          {s.courseId.code} — {s.courseId.title}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <CalendarClock size={13} />
                        {formatSessionDate(s.startTime)}
                      </span>

                      {stats.sessionDurationSeconds > 0 && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          Duration {formatDuration(stats.sessionDurationSeconds)}
                        </span>
                      )}

                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Threshold {threshold}%
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900">
                      {s.title}
                    </h3>
                    {s.summary && (
                      <p className="text-sm text-slate-600 line-clamp-2">
                        {s.summary}
                      </p>
                    )}

                    {/* Attendance Summary Strip */}
                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      <div className="w-52">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-500">
                            Attendance ({stats.attendedCount}/{stats.totalStudents})
                          </span>
                          <span className="font-bold text-slate-900">
                            {stats.attendanceRate}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${rateColor}`}
                            style={{
                              width: `${Math.min(100, stats.attendanceRate)}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                          {stats.presentCount} Present
                        </span>
                        <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
                          {stats.lateCount} Late
                        </span>
                        <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
                          {stats.absentCount} Absent
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                          <Users size={12} />
                          {stats.watchedCount} watched · avg{" "}
                          {formatDuration(stats.avgWatchSeconds)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAnalyticsScheduleId(s._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/20"
                    >
                      <BarChart3 size={14} />
                      Analyse Attendance
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <Pencil size={13} />
                      Edit
                    </button>

                    {courseId && s.status !== "completed" && (
                      <Link
                        href={`/courses/${courseId}/live/${s._id}`}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors ${
                          bucket === "live"
                            ? "bg-rose-600 hover:bg-rose-700"
                            : "bg-slate-900 hover:bg-slate-800"
                        }`}
                      >
                        <Radio size={14} />
                        {bucket === "live" ? "Rejoin Studio" : "Enter Studio"}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Session Attendance Analytics Modal */}
      <ScheduleAttendanceModal
        scheduleId={analyticsScheduleId}
        onClose={() => setAnalyticsScheduleId(null)}
        onAttendanceUpdated={() => void loadSchedules()}
      />

      {/* Schedule / Edit Modal */}
      {showCreateModal && (
        <ModalShell onClose={() => setShowCreateModal(false)}>
          <div className="mb-5 pr-8">
            <h3 className="text-xl font-bold text-slate-900">
              {editingSchedule
                ? "Edit Scheduled Broadcast"
                : "Schedule Live Broadcast"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Set session topic, timing, and minimum attendance watch threshold.
            </p>
          </div>
          <form onSubmit={handleSaveSchedule} className="space-y-4">
            {!editingSchedule && (
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Module
                </label>
                <select
                  required
                  value={courseInput}
                  onChange={(e) => setCourseInput(e.target.value)}
                  className={inputClass}
                >
                  {courses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Session Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Week 4 Seminar: Constitutional Frameworks"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Agenda / Summary
              </label>
              <textarea
                rows={3}
                placeholder="Brief overview of what will be covered..."
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Start Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startTimeInput}
                  onChange={(e) => setStartTimeInput(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Attendance Threshold (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <ModalActions
              onCancel={() => setShowCreateModal(false)}
              loading={savingForm}
              submitLabel={editingSchedule ? "Save Changes" : "Schedule Broadcast"}
            />
          </form>
        </ModalShell>
      )}
      </div>
    </div>
  );
}
