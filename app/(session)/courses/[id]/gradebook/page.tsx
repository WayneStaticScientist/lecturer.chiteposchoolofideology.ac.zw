"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Download, GraduationCap, Loader2, Search } from "lucide-react";
import { toast } from "react-hot-toast";

import { getCourseGradebook } from "@/services/api";

interface GradebookQuizCol {
  _id: string;
  title: string;
  questionCount: number;
}

interface GradebookAssignCol {
  _id: string;
  title: string;
  maxScore: number;
}

interface GradebookRow {
  student: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    nationalId?: string;
  };
  quizScores: Record<string, { score: number; total: number; pct: number } | null>;
  assignmentScores: Record<
    string,
    { status: string; score: number | null; maxScore: number; pct: number | null } | null
  >;
  quizAverage: number | null;
  assignmentAverage: number | null;
  overallAverage: number | null;
  materialsRead: number;
  totalMaterials: number;
  readingSeconds: number;
  presentSessions: number;
  totalLiveSessions: number;
  attendanceRate: number | null;
}

interface GradebookPayload {
  course: { code: string; title: string };
  quizzes: GradebookQuizCol[];
  assignments: GradebookAssignCol[];
  totalMaterials: number;
  totalLiveSessions: number;
  rows: GradebookRow[];
}

function letterFor(pct: number | null) {
  if (pct === null) return "—";
  if (pct >= 90) return "A";
  if (pct >= 80) return "B";
  if (pct >= 70) return "C";
  if (pct >= 60) return "D";
  return "F";
}

function formatStudyMinutes(seconds: number) {
  const mins = Math.round(seconds / 60);
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
}

export default function CourseGradebookPage() {
  const { id: courseId } = useParams<{ id: string }>();
  const [data, setData] = useState<GradebookPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await getCourseGradebook(courseId);
        setData(res);
      } catch {
        toast.error("Failed to load module gradebook");
      } finally {
        setLoading(false);
      }
    };
    if (courseId) void load();
  }, [courseId]);

  const filteredRows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter((r) =>
      `${r.student.firstName} ${r.student.lastName} ${r.student.email} ${r.student.nationalId ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [data, search]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      "Student",
      "National ID",
      "Email",
      ...data.quizzes.map((q) => `Quiz: ${q.title}`),
      ...data.assignments.map((a) => `Assignment: ${a.title} (/${a.maxScore})`),
      "Materials Read",
      "Study Time (min)",
      "Attendance %",
      "Overall Avg %",
      "Letter",
    ];
    const escape = (v: string | number) =>
      `"${String(v).replace(/"/g, '""')}"`;

    const lines = filteredRows.map((row) => {
      const name =
        `${row.student.firstName} ${row.student.lastName}`.trim() ||
        row.student.email;
      const quizCells = data.quizzes.map((q) => {
        const cell = row.quizScores[q._id];
        return cell ? `${cell.score}/${cell.total} (${cell.pct}%)` : "—";
      });
      const assignCells = data.assignments.map((a) => {
        const cell = row.assignmentScores[a._id];
        if (!cell) return "—";
        return cell.score !== null
          ? `${cell.score}/${cell.maxScore} (${cell.pct}%)`
          : cell.status;
      });
      return [
        name,
        row.student.nationalId ?? "",
        row.student.email,
        ...quizCells,
        ...assignCells,
        `${row.materialsRead}/${row.totalMaterials}`,
        Math.round(row.readingSeconds / 60),
        row.attendanceRate !== null ? `${row.attendanceRate}%` : "—",
        row.overallAverage !== null ? `${row.overallAverage}%` : "—",
        letterFor(row.overallAverage),
      ]
        .map(escape)
        .join(",");
    });

    const csv = [headers.map(escape).join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.course.code || "course"}-gradebook.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-16 text-center text-slate-500">
        Could not load gradebook.
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
              <GraduationCap size={22} className="text-primary" />
              Module Gradebook
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredRows.length} student{filteredRows.length === 1 ? "" : "s"} ·{" "}
              {data.quizzes.length} quizzes · {data.assignments.length} assignments ·{" "}
              {data.totalMaterials} materials
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={16}
              />
              <input
                type="search"
                placeholder="Filter student..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-primary focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="sticky left-0 bg-slate-50 px-4 py-3">Student</th>
                {data.quizzes.map((q) => (
                  <th key={q._id} className="px-3 py-3 whitespace-nowrap">
                    {q.title}
                  </th>
                ))}
                {data.assignments.map((a) => (
                  <th key={a._id} className="px-3 py-3 whitespace-nowrap">
                    {a.title} (/{a.maxScore})
                  </th>
                ))}
                <th className="px-3 py-3 whitespace-nowrap">Materials</th>
                <th className="px-3 py-3 whitespace-nowrap">Attendance</th>
                <th className="px-3 py-3 whitespace-nowrap">Overall</th>
                <th className="px-3 py-3 text-right">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      5 + data.quizzes.length + data.assignments.length
                    }
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No matching students.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const name =
                    `${row.student.firstName} ${row.student.lastName}`.trim() ||
                    row.student.email;
                  return (
                    <tr key={row.student._id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 bg-white px-4 py-3">
                        <Link
                          href={`/students/${row.student._id}?courseId=${courseId}`}
                          className="font-semibold text-slate-800 hover:text-primary hover:underline"
                        >
                          {name}
                        </Link>
                        <p className="text-[11px] text-slate-400">
                          {row.student.nationalId || row.student.email}
                        </p>
                      </td>

                      {data.quizzes.map((q) => {
                        const cell = row.quizScores[q._id];
                        return (
                          <td
                            key={q._id}
                            className="px-3 py-3 whitespace-nowrap text-xs"
                          >
                            {cell ? (
                              <span className="font-semibold text-slate-700">
                                {cell.pct}%{" "}
                                <span className="text-slate-400">
                                  ({cell.score}/{cell.total})
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}

                      {data.assignments.map((a) => {
                        const cell = row.assignmentScores[a._id];
                        return (
                          <td
                            key={a._id}
                            className="px-3 py-3 whitespace-nowrap text-xs"
                          >
                            {!cell ? (
                              <span className="text-slate-300">—</span>
                            ) : cell.score !== null ? (
                              <span className="font-semibold text-slate-700">
                                {cell.score}/{cell.maxScore} ({cell.pct}%)
                              </span>
                            ) : (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                Pending
                              </span>
                            )}
                          </td>
                        );
                      })}

                      <td className="px-3 py-3 whitespace-nowrap text-xs text-slate-600">
                        {row.materialsRead}/{row.totalMaterials} ·{" "}
                        {formatStudyMinutes(row.readingSeconds)}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap text-xs text-slate-600">
                        {row.attendanceRate !== null
                          ? `${row.attendanceRate}% (${row.presentSessions}/${row.totalLiveSessions})`
                          : "—"}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap font-bold text-slate-800">
                        {row.overallAverage !== null
                          ? `${row.overallAverage}%`
                          : "—"}
                      </td>

                      <td className="px-3 py-3 text-right font-bold text-primary">
                        {letterFor(row.overallAverage)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
