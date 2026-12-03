"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Search,
  Trophy,
  Users,
} from "lucide-react";
import { getLecturerStudents } from "@/services/api";

interface StudentMetric {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  nationalId?: string;
  averageScore: number | null;
  completedQuizzes?: number;
  materialsRead?: number;
  totalReadingSeconds?: number;
  lastActive: string;
}

interface CourseOption {
  _id: string;
  code: string;
  title: string;
}

function formatStudyTime(seconds?: number) {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  if (s === 0) return "0m";
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  return mins > 0 ? `${mins}m` : `${secs}s`;
}

export default function StudentsMetricsPage() {
  const [students, setStudents] = useState<StudentMetric[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [courseId, setCourseId] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "averageScore" | "readingTime" | "lastActive">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getLecturerStudents({
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        courseId: courseId || undefined,
        sortBy,
        sortDir,
      });
      setStudents(res.students || []);
      if (Array.isArray(res.courses)) setCourses(res.courses);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [courseId, debouncedQuery, page, sortBy, sortDir]);

  useEffect(() => {
    void fetchStudents();
  }, [fetchStudents]);

  const getGrade = (score: number) => {
    if (score >= 90) return { letter: "A", color: "text-emerald-600 bg-emerald-50 border-emerald-200" };
    if (score >= 80) return { letter: "B", color: "text-blue-600 bg-blue-50 border-blue-200" };
    if (score >= 70) return { letter: "C", color: "text-indigo-600 bg-indigo-50 border-indigo-200" };
    if (score >= 60) return { letter: "D", color: "text-amber-600 bg-amber-50 border-amber-200" };
    return { letter: "F", color: "text-rose-600 bg-rose-50 border-rose-200" };
  };

  const handleExportCsv = async () => {
    try {
      const res = await getLecturerStudents({
        q: debouncedQuery.trim() || undefined,
        courseId: courseId || undefined,
        sortBy,
        sortDir,
      });
      const list = (res.students || []) as StudentMetric[];
      const header = "Name,National ID,Email,Completed Quizzes,Average Score %,Materials Read,Study Time,Last Active\n";
      const lines = list.map((s) => {
        const name = `${s.firstName} ${s.lastName}`.trim() || s.email;
        const avg = s.completedQuizzes && s.averageScore !== null ? Math.round(s.averageScore) : "—";
        return `"${name.replace(/"/g, '""')}","${s.nationalId ?? ""}","${s.email}",${s.completedQuizzes ?? 0},"${avg}",${s.materialsRead ?? 0},"${formatStudyTime(s.totalReadingSeconds)}","${s.lastActive || ""}"`;
      });
      const blob = new Blob([header + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "lecturer-students.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 scroll-smooth bg-slate-50 h-full">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
              <Users className="text-emerald-600" size={32} />
              Enrolled Students
            </h1>
            <p className="text-slate-500 mt-1">
              Track student performance and activity across your modules ({pagination.total} students).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="Search name, ID, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white shadow-sm focus:ring-2 focus:ring-emerald-500 outline-none w-60 text-sm"
              />
            </div>

            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              <option value="">All my modules</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>

            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(":") as [typeof sortBy, "asc" | "desc"];
                setSortBy(field);
                setSortDir(dir);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              <option value="name:asc">Name (A–Z)</option>
              <option value="name:desc">Name (Z–A)</option>
              <option value="averageScore:desc">Highest quiz score</option>
              <option value="readingTime:desc">Most study time</option>
              <option value="lastActive:desc">Most recently active</option>
            </select>

            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-primary/40 hover:text-primary"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="w-9 h-9 text-emerald-500 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="p-5 font-semibold text-slate-600">Student</th>
                    <th className="p-5 font-semibold text-slate-600">Average Score</th>
                    <th className="p-5 font-semibold text-slate-600">Current Grade</th>
                    <th className="p-5 font-semibold text-slate-600">Last Active</th>
                    <th className="p-5 font-semibold text-slate-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-slate-500">
                        No students found.
                      </td>
                    </tr>
                  ) : (
                    students.map((student) => {
                      const hasQuizScore =
                        (student.completedQuizzes ?? 0) > 0 &&
                        student.averageScore !== null &&
                        student.averageScore !== undefined;
                      const avgScore = hasQuizScore
                        ? Math.round(student.averageScore as number)
                        : null;
                      const grade =
                        avgScore !== null
                          ? getGrade(avgScore)
                          : {
                              letter: "—",
                              color: "text-slate-500 bg-slate-100 border-slate-200",
                            };

                      const detailHref = courseId
                        ? `/students/${student._id}?courseId=${courseId}`
                        : `/students/${student._id}`;

                      return (
                        <tr key={student._id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                          <td className="p-5">
                            <Link href={detailHref} className="group block">
                              <p className="font-bold text-slate-800 group-hover:text-primary group-hover:underline">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="text-sm text-slate-500">
                                {student.email}
                                {student.nationalId ? ` · ${student.nationalId}` : ""}
                              </p>
                            </Link>
                          </td>
                          <td className="p-5">
                            {avgScore !== null ? (
                              <div className="flex items-center gap-2">
                                <Trophy size={16} className={avgScore >= 50 ? "text-amber-500" : "text-slate-300"} />
                                <span className="font-bold text-slate-700">{avgScore}%</span>
                                <span className="text-xs text-slate-400">
                                  ({student.completedQuizzes} quiz{student.completedQuizzes === 1 ? "" : "zes"})
                                </span>
                              </div>
                            ) : (
                              <span className="text-sm text-slate-400">No quizzes yet</span>
                            )}
                          </td>
                          <td className="p-5">
                            <div className="flex items-center gap-2">
                              <span
                                title={avgScore === null ? "No completed quizzes yet" : undefined}
                                className={`px-4 py-1.5 rounded-xl border font-bold text-sm ${grade.color}`}
                              >
                                {grade.letter}
                              </span>
                              {(student.materialsRead ?? 0) > 0 && (
                                <span className="text-xs text-slate-500">
                                  {student.materialsRead} read · {formatStudyTime(student.totalReadingSeconds)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-5">
                            <div className="flex items-center gap-2 text-slate-600 text-sm">
                              <Clock size={16} className="text-slate-400" />
                              {student.lastActive
                                ? new Date(student.lastActive).toLocaleDateString(undefined, {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : "Never"}
                            </div>
                          </td>
                          <td className="p-5 text-right">
                            <Link
                              href={detailHref}
                              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-primary hover:border-primary/40 hover:bg-primary/5"
                            >
                              View details
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
