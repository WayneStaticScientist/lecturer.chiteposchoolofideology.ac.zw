"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trophy,
  User,
} from "lucide-react";

import { AttendanceHeatmap } from "@/components/attendance/AttendanceHeatmap";
import { getLecturerStudentDetail } from "@/services/api";

interface StudentCourseOption {
  _id: string;
  code: string;
  title: string;
  isLecturerCourse?: boolean;
}

interface QuizAttemptRow {
  _id: string;
  quizId: string;
  quizTitle: string;
  durationMinutes: number;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  topicId?: string;
  topicTitle: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  status: "in-progress" | "completed";
  startedAt?: string | null;
  completedAt?: string | null;
}

interface QuizOverviewRow {
  _id: string;
  title: string;
  durationMinutes: number;
  questionCount: number;
  topicId: string;
  topicTitle: string;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  attemptStatus: "completed" | "in-progress" | "not-started";
  score: number | null;
  totalQuestions: number;
  percentage: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

interface MaterialRow {
  _id: string;
  title: string;
  type: string;
  url: string;
  topicId: string;
  topicTitle: string;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  downloaded: boolean;
  downloadCount: number;
  firstDownloadedAt?: string | null;
  lastDownloadedAt?: string | null;
  hasRead: boolean;
  completed: boolean;
  completedAt?: string | null;
  timeSpentSeconds: number;
  progressPercent: number;
  firstOpenedAt?: string | null;
  lastAccessedAt?: string | null;
}

interface AttendanceRecordRow {
  _id: string;
  date: string;
  status: string;
  watchPercent?: number | null;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  sessionTitle: string;
}

interface StudentDetailPayload {
  student: {
    _id: string;
    email: string;
    firstName: string;
    lastName: string;
    nationalId?: string;
    phoneNumber?: string;
    countryOfResidence?: string;
    city?: string;
    birthCity?: string;
    status?: string;
    enrolledAt?: string | null;
    registeredAt?: string | null;
  };
  courses: StudentCourseOption[];
  year: number;
  summary: {
    averageScore: number | null;
    completedQuizzes: number;
    inProgressQuizzes: number;
    totalAttempts: number;
    totalQuizzesInScope: number;
    attendanceRate: number;
    totalPresentInYear: number;
    materialsDownloaded: number;
    materialsRead: number;
    materialsCompleted: number;
    totalMaterialsInScope: number;
    totalReadingSeconds: number;
  };
  quizAttempts: QuizAttemptRow[];
  quizzes: QuizOverviewRow[];
  materials: MaterialRow[];
  heatmap: { days: { date: string; count: number }[]; totalPresent: number };
  attendanceRecords: AttendanceRecordRow[];
}

type DetailTab = "quizzes" | "materials" | "attendance";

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

function StudentDetailContent() {
  const { studentId } = useParams<{ studentId: string }>();
  const searchParams = useSearchParams();
  const initialCourseId = searchParams.get("courseId") ?? "";

  const currentYear = new Date().getFullYear();
  const [courseId, setCourseId] = useState(initialCourseId);
  const [year, setYear] = useState(currentYear);
  const [tab, setTab] = useState<DetailTab>("quizzes");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [payload, setPayload] = useState<StudentDetailPayload | null>(null);

  useEffect(() => {
    setCourseId(initialCourseId);
  }, [initialCourseId]);

  useEffect(() => {
    const load = async () => {
      if (!studentId) return;
      setLoading(true);
      setError("");
      try {
        const res = await getLecturerStudentDetail(studentId, {
          courseId: courseId || undefined,
          year,
        });
        setPayload(res.data);
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { error?: string } } };
        setError(axiosErr.response?.data?.error || "Failed to load student details.");
        setPayload(null);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [studentId, courseId, year]);

  if (loading && !payload) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50 py-24">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-9 w-9 animate-spin text-primary" />
          <p className="text-sm font-medium text-slate-500">
            Loading student details...
          </p>
        </div>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
        <div className="mx-auto max-w-4xl space-y-4">
          <Link
            href="/students"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
          >
            <ArrowLeft size={18} />
            Back to students
          </Link>
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-slate-600">{error || "Student not found."}</p>
          </div>
        </div>
      </div>
    );
  }

  const { student, courses, summary, quizzes, materials, heatmap, attendanceRecords } =
    payload;
  const fullName =
    [student.firstName, student.lastName].filter(Boolean).join(" ") ||
    student.email;
  const selectedCourse = courses.find((c) => c._id === courseId);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/students"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
          >
            <ArrowLeft size={18} />
            Back to students
          </Link>

          {courseId && (
            <Link
              href={`/courses/${courseId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary/40 hover:text-primary"
            >
              <BookOpen size={14} />
              Back to {selectedCourse ? selectedCourse.code : "course"}
            </Link>
          )}
        </div>

        {/* Student Profile Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <User size={28} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold text-slate-800">{fullName}</h1>
                  <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-700">
                    {student.status || "registered"}
                  </span>
                </div>

                <div className="mt-3 grid gap-x-6 gap-y-2 text-sm text-slate-600 sm:grid-cols-2">
                  <p className="flex items-center gap-2">
                    <Mail size={15} className="text-slate-400" />
                    <span>{student.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <ShieldCheck size={15} className="text-slate-400" />
                    <span>ID: {student.nationalId || "—"}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone size={15} className="text-slate-400" />
                    <span>{student.phoneNumber || "—"}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin size={15} className="text-slate-400" />
                    <span>
                      {[student.city, student.countryOfResidence]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Lecture / Course Filter
                </label>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">All my courses</option>
                  {courses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Year
                </label>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Trophy size={14} className="text-amber-500" />
                Quiz Average
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">
                {summary.completedQuizzes > 0 && summary.averageScore !== null
                  ? `${summary.averageScore}%`
                  : "—"}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary.completedQuizzes > 0
                  ? `${summary.completedQuizzes}/${summary.totalQuizzesInScope} quizzes completed`
                  : `0/${summary.totalQuizzesInScope} quizzes completed`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <FileText size={14} className="text-primary" />
                Materials Read
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">
                {summary.materialsRead}/{summary.totalMaterialsInScope}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary.materialsCompleted} completed · {summary.materialsDownloaded} downloaded
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Clock size={14} className="text-sky-600" />
                Material Study Time
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">
                {formatDuration(summary.totalReadingSeconds)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Recorded across opened materials
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Calendar size={14} className="text-emerald-600" />
                Live Attendance
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">
                {summary.attendanceRate}%
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary.totalPresentInYear} session{summary.totalPresentInYear === 1 ? "" : "s"} in{" "}
                {year}
              </p>
            </div>
          </div>
        </section>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            {
              id: "quizzes" as const,
              label: "Quizzes",
              count: quizzes.length,
              icon: BrainCircuit,
            },
            {
              id: "materials" as const,
              label: "Materials & Reading Progress",
              count: materials.length,
              icon: FileText,
            },
            {
              id: "attendance" as const,
              label: "Attendance",
              count: attendanceRecords.length,
              icon: Calendar,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-primary/30"
                }`}
              >
                <Icon size={15} />
                {t.label}
                <span className="opacity-80">({t.count})</span>
              </button>
            );
          })}
        </div>

        {/* Quizzes Section */}
        {tab === "quizzes" && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-800">
                Quizzes {selectedCourse ? `for ${selectedCourse.code}` : "across your courses"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary.completedQuizzes} completed · {summary.inProgressQuizzes} in progress ·{" "}
                {Math.max(
                  0,
                  summary.totalQuizzesInScope -
                    summary.completedQuizzes -
                    summary.inProgressQuizzes,
                )}{" "}
                not started
              </p>
            </div>

            {quizzes.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No quizzes found for this selection.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-6 py-3">Quiz</th>
                      <th className="px-6 py-3">Lecture / Topic</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Score</th>
                      <th className="px-6 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quizzes.map((q) => (
                      <tr key={q._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-800">{q.title}</p>
                          <p className="text-xs text-slate-500">
                            {q.questionCount} questions
                            {q.durationMinutes ? ` · ${q.durationMinutes} min` : ""}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-700">
                            {q.courseCode ? `${q.courseCode} — ` : ""}
                            {q.courseTitle}
                          </p>
                          <p className="text-xs text-slate-500">{q.topicTitle}</p>
                        </td>
                        <td className="px-6 py-4">
                          {q.attemptStatus === "completed" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                              <CheckCircle2 size={12} />
                              Completed
                            </span>
                          ) : q.attemptStatus === "in-progress" ? (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                              In progress
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                              Not started
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 font-bold text-slate-800">
                          {q.attemptStatus === "completed" && q.score !== null ? (
                            <span>
                              {q.percentage}% ({q.score}/{q.totalQuestions})
                            </span>
                          ) : (
                            <span className="font-normal text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right text-xs text-slate-500">
                          {formatDateTime(q.completedAt || q.startedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Materials Progress Section */}
        {tab === "materials" && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-800">
                Materials, Downloads & Reading Time
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tracks each download, opened status, completion, and duration spent studying.
              </p>
            </div>

            {materials.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No materials found for this selection.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-6 py-3">Material</th>
                      <th className="px-6 py-3">Course / Topic</th>
                      <th className="px-6 py-3">Downloaded</th>
                      <th className="px-6 py-3">Reading Status</th>
                      <th className="px-6 py-3">Time Spent</th>
                      <th className="px-6 py-3 text-right">Last Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {materials.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-800">{m.title}</p>
                          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                            {m.type}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-700">
                            {m.courseCode ? `${m.courseCode} — ` : ""}
                            {m.courseTitle}
                          </p>
                          <p className="text-xs text-slate-500">{m.topicTitle}</p>
                        </td>
                        <td className="px-6 py-4">
                          {m.downloaded ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700">
                                <Download size={12} />
                                Yes ({m.downloadCount}×)
                              </span>
                              <p className="mt-1 text-[11px] text-slate-400">
                                {formatDateTime(m.lastDownloadedAt)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          {m.completed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                              <CheckCircle2 size={12} />
                              Completed
                            </span>
                          ) : m.hasRead ? (
                            <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                              In progress{m.progressPercent > 0 ? ` (${m.progressPercent}%)` : ""}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                              Unread
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-700">
                          {m.timeSpentSeconds > 0 ? formatDuration(m.timeSpentSeconds) : "—"}
                        </td>
                        <td className="px-6 py-4 text-right text-xs text-slate-500">
                          {formatDateTime(m.lastAccessedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Attendance Section */}
        {tab === "attendance" && (
          <div className="space-y-6">
            <AttendanceHeatmap
              days={heatmap.days}
              year={year}
              title="Attendance heatmap"
              subtitle="Based on live streams watched past the lecturer’s attendance threshold."
            />

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="text-lg font-bold text-slate-800">
                  Live Attendance Log
                </h2>
              </div>
              {attendanceRecords.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500">
                  No recorded live sessions for this selection.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-400">
                        <th className="px-6 py-3">Session</th>
                        <th className="px-6 py-3">Course</th>
                        <th className="px-6 py-3">Watch %</th>
                        <th className="px-6 py-3 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attendanceRecords.map((a) => (
                        <tr key={a._id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-3 font-medium text-slate-800">
                            {a.sessionTitle}
                          </td>
                          <td className="px-6 py-3 text-slate-600">
                            {a.courseCode ? `${a.courseCode} — ` : ""}
                            {a.courseTitle}
                          </td>
                          <td className="px-6 py-3">
                            {a.watchPercent != null ? `${a.watchPercent}%` : "—"}
                          </td>
                          <td className="px-6 py-3 text-right text-xs text-slate-500">
                            {formatDateTime(a.date)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LecturerStudentDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-slate-50 py-24">
          <Loader2 className="h-9 w-9 animate-spin text-primary" />
        </div>
      }
    >
      <StudentDetailContent />
    </Suspense>
  );
}
