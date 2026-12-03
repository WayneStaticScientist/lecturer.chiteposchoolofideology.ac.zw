"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpenCheck,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  Download,
  Loader2,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "react-hot-toast";

import { AttendanceHeatmap } from "@/components/attendance/AttendanceHeatmap";
import { DonutPieChart } from "@/components/courses/MaterialAnalyticsCharts";
import {
  MultiSeriesLineChart,
  QuizPerformanceBarChart,
} from "@/components/courses/PerformanceCharts";
import { getLecturerPerformanceAnalytics } from "@/services/api";

interface CourseOption {
  _id: string;
  code: string;
  title: string;
}

interface StudentRollup {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  nationalId?: string;
  quizAverage: number | null;
  completedQuizzes: number;
  materialsRead: number;
  totalMaterials: number;
  studySeconds: number;
  attendanceRate: number;
}

interface PerformancePayload {
  courses: CourseOption[];
  year: number;
  trendDays: number;
  stats: {
    totalStudents: number;
    totalCourses: number;
    totalTopics: number;
    totalQuizzes: number;
    totalAssignments: number;
    totalMaterials: number;
    totalLiveSessions: number;
    completedAttempts: number;
    averageQuizScore: number | null;
    quizPassRate: number | null;
    assignmentAverageScore: number | null;
    materialReadRate: number;
    downloadedMaterials: number;
    totalStudySeconds: number;
    attendanceRate: number;
  };
  charts: {
    gradeDistribution: { label: string; count: number; pct: number }[];
    materialBreakdown: { label: string; count: number; pct: number }[];
    attendanceBreakdown: { label: string; count: number; pct: number }[];
    scoreTrend: { date: string; label: string; avgScore: number | null; attempts: number }[];
    activityTrend: {
      date: string;
      label: string;
      quizzes: number;
      materials: number;
      attendance: number;
    }[];
    quizPerformance: {
      _id: string;
      title: string;
      attempts: number;
      avgScore: number;
      completionRate: number;
    }[];
  };
  heatmaps: {
    learningDays: { date: string; count: number }[];
    attendanceDays: { date: string; count: number }[];
  };
  topStudents: StudentRollup[];
  needsAttentionStudents: StudentRollup[];
}

function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  if (s === 0) return "0m";
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return mins > 0 ? `${mins}m` : `${s}s`;
}

export default function LecturerPerformancePage() {
  const currentYear = new Date().getFullYear();
  const [courseId, setCourseId] = useState("");
  const [year, setYear] = useState(currentYear);
  const [days, setDays] = useState(30);
  const [heatmapMode, setHeatmapMode] = useState<"learning" | "attendance">("learning");

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PerformancePayload | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getLecturerPerformanceAnalytics({
        courseId: courseId || undefined,
        year,
        days,
      });
      setData(res.data);
    } catch {
      toast.error("Failed to load student performance analytics");
    } finally {
      setLoading(false);
    }
  }, [courseId, days, year]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportReport = () => {
    if (!data) return;
    const rows = [
      ["Metric", "Value"],
      ["Enrolled Students", data.stats.totalStudents],
      ["Modules in Scope", data.stats.totalCourses],
      ["Quizzes", data.stats.totalQuizzes],
      ["Completed Quiz Attempts", data.stats.completedAttempts],
      [
        "Average Quiz Score",
        data.stats.averageQuizScore !== null ? `${data.stats.averageQuizScore}%` : "—",
      ],
      [
        "Quiz Pass Rate (>=60%)",
        data.stats.quizPassRate !== null ? `${data.stats.quizPassRate}%` : "—",
      ],
      [
        "Assignment Average",
        data.stats.assignmentAverageScore !== null
          ? `${data.stats.assignmentAverageScore}%`
          : "—",
      ],
      ["Material Read Rate", `${data.stats.materialReadRate}%`],
      ["Total Study Time", formatDuration(data.stats.totalStudySeconds)],
      ["Live Attendance Rate", `${data.stats.attendanceRate}%`],
    ];
    const csv = rows.map((r) => `"${r[0]}","${r[1]}"`).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `student-performance-summary-${year}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-10 text-slate-500">
        Could not load performance analytics.
      </div>
    );
  }

  const { stats, charts, heatmaps, topStudents, needsAttentionStudents, courses } =
    data;
  const gradeColors = ["#059669", "#2563eb", "#6366f1", "#f59e0b", "#e11d48", "#cbd5e1"];
  const materialColors = ["#059669", "#0284c7", "#cbd5e1"];
  const attendanceColors = ["#059669", "#f59e0b", "#cbd5e1"];

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
      <div className="mx-auto max-w-7xl space-y-8 pb-16">
        {/* Header & Filters */}
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              <BarChart3 size={15} />
              Analytics
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-800 lg:text-3xl">
              Overall Student Performance
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Class-wide quiz scores, material engagement, live attendance, and trends across your lectures.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 outline-none focus:border-primary focus:bg-white"
            >
              <option value="">All my modules ({courses.length})</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>

            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-primary focus:bg-white"
            >
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>

            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-primary focus:bg-white"
            >
              {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90"
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </header>

        {/* Stats Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Students</span>
              <Users size={15} className="text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {stats.totalStudents}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.totalCourses} module{stats.totalCourses === 1 ? "" : "s"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Quiz Avg</span>
              <Trophy size={15} className="text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {stats.averageQuizScore !== null ? `${stats.averageQuizScore}%` : "—"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.quizPassRate !== null
                ? `${stats.quizPassRate}% pass rate`
                : `${stats.completedAttempts} attempts`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Assignments</span>
              <ClipboardCheck size={15} className="text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {stats.assignmentAverageScore !== null
                ? `${stats.assignmentAverageScore}%`
                : "—"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.totalAssignments} published
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Materials Read</span>
              <BookOpenCheck size={15} className="text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {stats.materialReadRate}%
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.downloadedMaterials} downloaded
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Attendance</span>
              <CalendarCheck size={15} className="text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {stats.attendanceRate}%
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.totalLiveSessions} completed live
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Study Time</span>
              <Clock size={15} className="text-slate-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">
              {formatDuration(stats.totalStudySeconds)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {stats.totalMaterials} total materials
            </p>
          </div>
        </section>

        {/* Line Graphs */}
        <section className="grid gap-6 lg:grid-cols-2">
          <MultiSeriesLineChart
            title="Class Quiz Score Trend"
            subtitle={`Daily average quiz score (%) over the last ${days} days`}
            labels={charts.scoreTrend.map((d) => d.label)}
            maxY={100}
            unit="%"
            series={[
              {
                key: "avgScore",
                label: "Avg Score",
                color: "#059669",
                values: charts.scoreTrend.map((d) => d.avgScore),
              },
            ]}
          />

          <MultiSeriesLineChart
            title="Daily Student Engagement Activity"
            subtitle={`Quizzes submitted, materials read, and live attendance (${days} days)`}
            labels={charts.activityTrend.map((d) => d.label)}
            series={[
              {
                key: "quizzes",
                label: "Quizzes",
                color: "#6366f1",
                values: charts.activityTrend.map((d) => d.quizzes),
              },
              {
                key: "materials",
                label: "Materials",
                color: "#0284c7",
                values: charts.activityTrend.map((d) => d.materials),
              },
              {
                key: "attendance",
                label: "Live Attendance",
                color: "#059669",
                values: charts.activityTrend.map((d) => d.attendance),
              },
            ]}
          />
        </section>

        {/* Pie Charts */}
        <section className="grid gap-6 lg:grid-cols-3">
          <DonutPieChart
            title="Student Grade Distribution"
            subtitle="Based on each student’s quiz average"
            centerValue={
              stats.averageQuizScore !== null ? `${stats.averageQuizScore}%` : "—"
            }
            centerLabel="Class avg"
            segments={charts.gradeDistribution.map((seg, i) => ({
              ...seg,
              color: gradeColors[i] ?? "#cbd5e1",
            }))}
          />

          <DonutPieChart
            title="Material Reading Progress"
            subtitle="Completion across all module materials"
            centerValue={`${stats.materialReadRate}%`}
            centerLabel="Read rate"
            segments={charts.materialBreakdown.map((seg, i) => ({
              ...seg,
              color: materialColors[i] ?? "#cbd5e1",
            }))}
          />

          <DonutPieChart
            title="Live Session Attendance"
            subtitle="Present vs. late vs. missed live lectures"
            centerValue={`${stats.attendanceRate}%`}
            centerLabel="Attendance"
            segments={charts.attendanceBreakdown.map((seg, i) => ({
              ...seg,
              color: attendanceColors[i] ?? "#cbd5e1",
            }))}
          />
        </section>

        {/* Year Activity Heatmap */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-800">
              {year} Engagement Heatmap
            </h2>
            <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setHeatmapMode("learning")}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  heatmapMode === "learning"
                    ? "bg-primary text-white"
                    : "text-slate-600 hover:text-primary"
                }`}
              >
                All learning activity
              </button>
              <button
                type="button"
                onClick={() => setHeatmapMode("attendance")}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  heatmapMode === "attendance"
                    ? "bg-primary text-white"
                    : "text-slate-600 hover:text-primary"
                }`}
              >
                Live sessions only
              </button>
            </div>
          </div>
          <AttendanceHeatmap
            days={
              heatmapMode === "learning"
                ? heatmaps.learningDays
                : heatmaps.attendanceDays
            }
            year={year}
            title={
              heatmapMode === "learning"
                ? "Daily Student Activity (Quizzes, Reading & Live)"
                : "Live Lecture Attendance Heatmap"
            }
            subtitle={
              heatmapMode === "learning"
                ? "Combined daily student quiz submissions, material reads, and live attendance."
                : "Daily count of students who met live lecture attendance thresholds."
            }
          />
        </section>

        {/* Bar Graph: Quiz Comparison */}
        <QuizPerformanceBarChart items={charts.quizPerformance} />

        {/* Top Performers & Needs Attention */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <Award size={18} className="text-emerald-600" />
              Top Performing Students
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Highest quiz averages in the selected scope
            </p>
            {topStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No completed quizzes yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {topStudents.map((st) => (
                  <li
                    key={st._id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <Link
                      href={
                        courseId
                          ? `/students/${st._id}?courseId=${courseId}`
                          : `/students/${st._id}`
                      }
                      className="min-w-0 flex-1 group"
                    >
                      <p className="truncate font-semibold text-slate-800 group-hover:text-primary group-hover:underline">
                        {`${st.firstName} ${st.lastName}`.trim() || st.email}
                      </p>
                      <p className="text-xs text-slate-400">
                        {st.completedQuizzes} quizzes · {st.materialsRead}/
                        {st.totalMaterials} materials ·{" "}
                        {formatDuration(st.studySeconds)}
                      </p>
                    </Link>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                      {st.quizAverage}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <AlertTriangle size={18} className="text-amber-500" />
              Students Needing Attention
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Low quiz average (&lt; 60%), no quizzes attempted, or unread materials
            </p>
            {needsAttentionStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                All students are actively progressing!
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {needsAttentionStudents.map((st) => (
                  <li
                    key={st._id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <Link
                      href={
                        courseId
                          ? `/students/${st._id}?courseId=${courseId}`
                          : `/students/${st._id}`
                      }
                      className="min-w-0 flex-1 group"
                    >
                      <p className="truncate font-semibold text-slate-800 group-hover:text-primary group-hover:underline">
                        {`${st.firstName} ${st.lastName}`.trim() || st.email}
                      </p>
                      <p className="text-xs text-slate-400">
                        {st.completedQuizzes} quizzes · {st.materialsRead}/
                        {st.totalMaterials} materials · {st.attendanceRate}% attendance
                      </p>
                    </Link>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        st.quizAverage === null
                          ? "bg-slate-100 text-slate-600"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {st.quizAverage !== null ? `${st.quizAverage}%` : "No quizzes"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
