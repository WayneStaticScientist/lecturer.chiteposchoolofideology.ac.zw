"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import { getAssetUrl } from "@/lib/media-helpers";
import {
  createCourseAssignment,
  deleteCourseAssignment,
  getAssignmentSubmissions,
  getCourseAssignments,
  gradeAssignmentSubmission,
  updateCourseAssignment,
} from "@/services/api";

interface AssignmentItem {
  _id: string;
  title: string;
  description?: string;
  dueDate: string;
  maxScore: number;
  allowFileSubmission: boolean;
  submissionCount?: number;
  gradedCount?: number;
}

interface SubmissionRow {
  student: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    nationalId?: string;
  };
  submission: {
    _id: string;
    textResponse?: string;
    fileUrl?: string;
    fileName?: string;
    submittedAt: string;
    status: "submitted" | "graded";
    score?: number;
    feedback?: string;
  } | null;
}

function toDatetimeLocal(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CourseAssignmentsPage() {
  const { id: courseId } = useParams<{ id: string }>();

  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    dueDate: "",
    maxScore: "100",
    allowFileSubmission: true,
  });

  const [activeAssignment, setActiveAssignment] =
    useState<AssignmentItem | null>(null);
  const [submissionRows, setSubmissionRows] = useState<SubmissionRow[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { score: string; feedback: string }>
  >({});

  const load = async () => {
    try {
      setLoading(true);
      const res = await getCourseAssignments(courseId);
      setAssignments(res.assignments || []);
    } catch {
      toast.error("Failed to load assignments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) void load();
  }, [courseId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      description: "",
      dueDate: "",
      maxScore: "100",
      allowFileSubmission: true,
    });
    setModalOpen(true);
  };

  const openEdit = (item: AssignmentItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description ?? "",
      dueDate: toDatetimeLocal(item.dueDate),
      maxScore: String(item.maxScore ?? 100),
      allowFileSubmission: item.allowFileSubmission !== false,
    });
    setModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        dueDate: new Date(form.dueDate).toISOString(),
        maxScore: Math.max(1, Number(form.maxScore) || 100),
        allowFileSubmission: form.allowFileSubmission,
      };
      if (editing) {
        await updateCourseAssignment(editing._id, payload);
        toast.success("Assignment updated");
      } else {
        await createCourseAssignment(courseId, payload);
        toast.success("Assignment created");
      }
      setModalOpen(false);
      void load();
    } catch {
      toast.error("Failed to save assignment");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this assignment and all student submissions?")) return;
    try {
      await deleteCourseAssignment(id);
      toast.success("Assignment deleted");
      void load();
    } catch {
      toast.error("Failed to delete assignment");
    }
  };

  const openSubmissions = async (item: AssignmentItem) => {
    setActiveAssignment(item);
    setLoadingSubs(true);
    try {
      const res = await getAssignmentSubmissions(item._id);
      const rows = (res.rows || []) as SubmissionRow[];
      setSubmissionRows(rows);
      const inputs: Record<string, { score: string; feedback: string }> = {};
      for (const r of rows) {
        if (r.submission) {
          inputs[r.submission._id] = {
            score:
              r.submission.score !== undefined ? String(r.submission.score) : "",
            feedback: r.submission.feedback ?? "",
          };
        }
      }
      setGradeInputs(inputs);
    } catch {
      toast.error("Failed to load submissions");
      setSubmissionRows([]);
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleGrade = async (submissionId: string) => {
    if (!activeAssignment) return;
    const entry = gradeInputs[submissionId];
    const score = Number(entry?.score);
    if (
      entry?.score === "" ||
      Number.isNaN(score) ||
      score < 0 ||
      score > activeAssignment.maxScore
    ) {
      toast.error(`Score must be 0–${activeAssignment.maxScore}`);
      return;
    }

    setGradingId(submissionId);
    try {
      await gradeAssignmentSubmission(submissionId, {
        score,
        feedback: entry?.feedback ?? "",
      });
      toast.success("Grade saved");
      await openSubmissions(activeAssignment);
      void load();
    } catch {
      toast.error("Failed to save grade");
    } finally {
      setGradingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
              <ClipboardList size={22} className="text-primary" />
              Assignments & grading
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Publish coursework, review uploaded files or written responses, and post grades.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
          >
            <Plus size={18} />
            New assignment
          </button>
        </div>

        {assignments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
            No assignments yet for this module.
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((a) => {
              const pastDue = new Date(a.dueDate).getTime() < Date.now();
              return (
                <article
                  key={a._id}
                  className="flex flex-col gap-4 rounded-xl border border-slate-200 p-5 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                          pastDue
                            ? "bg-slate-100 text-slate-600"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        <Clock size={12} />
                        Due{" "}
                        {new Date(a.dueDate).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-bold text-primary">
                        Max {a.maxScore} pts
                      </span>
                      <span className="text-slate-500">
                        {a.submissionCount ?? 0} submitted · {a.gradedCount ?? 0} graded
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-800">
                      {a.title}
                    </h3>
                    {a.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                        {a.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openSubmissions(a)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary/90"
                    >
                      <Users size={14} />
                      Submissions ({a.submissionCount ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-primary/40 hover:text-primary"
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a._id)}
                      className="rounded-xl border border-slate-200 p-2 text-rose-500 hover:border-rose-300 hover:bg-rose-50"
                      title="Delete assignment"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {modalOpen && (
        <ModalShell onClose={() => !saving && setModalOpen(false)}>
          <h2 className="text-xl font-bold text-slate-800">
            {editing ? "Edit assignment" : "New assignment"}
          </h2>
          <form onSubmit={handleSaveAssignment} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Title
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Instructions / Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                className={`${inputClass} resize-none`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Due date
                </label>
                <input
                  required
                  type="datetime-local"
                  value={form.dueDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, dueDate: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Max score
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.maxScore}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxScore: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.allowFileSubmission}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    allowFileSubmission: e.target.checked,
                  }))
                }
              />
              Allow file uploads (PDF/DOCX/etc.)
            </label>
            <ModalActions
              onCancel={() => setModalOpen(false)}
              submitLabel={editing ? "Save changes" : "Publish assignment"}
              loading={saving}
            />
          </form>
        </ModalShell>
      )}

      {activeAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setActiveAssignment(null)}
            role="presentation"
          />
          <div className="relative flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Submissions — {activeAssignment.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Max score: {activeAssignment.maxScore}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAssignment(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {loadingSubs ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-3">
                  {submissionRows.map(({ student, submission }) => {
                    const name =
                      `${student.firstName} ${student.lastName}`.trim() ||
                      student.email;
                    const gradeState = submission
                      ? gradeInputs[submission._id] ?? { score: "", feedback: "" }
                      : null;

                    return (
                      <div
                        key={student._id}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link
                              href={`/students/${student._id}?courseId=${courseId}`}
                              className="font-bold text-slate-800 hover:text-primary hover:underline"
                            >
                              {name}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {student.email}
                              {student.nationalId ? ` · ${student.nationalId}` : ""}
                            </p>
                          </div>
                          {!submission ? (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                              Not submitted
                            </span>
                          ) : submission.status === "graded" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 size={12} />
                              Graded: {submission.score}/{activeAssignment.maxScore}
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                              Needs grading
                            </span>
                          )}
                        </div>

                        {submission && (
                          <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                            {submission.textResponse && (
                              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                                {submission.textResponse}
                              </p>
                            )}
                            {submission.fileUrl && (
                              <a
                                href={getAssetUrl(submission.fileUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                              >
                                <ExternalLink size={13} />
                                {submission.fileName || "Download submitted file"}
                              </a>
                            )}

                            {gradeState && (
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={activeAssignment.maxScore}
                                  placeholder={`Score / ${activeAssignment.maxScore}`}
                                  value={gradeState.score}
                                  onChange={(e) =>
                                    setGradeInputs((prev) => ({
                                      ...prev,
                                      [submission._id]: {
                                        ...gradeState,
                                        score: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-32 rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-primary"
                                />
                                <input
                                  type="text"
                                  placeholder="Feedback for student..."
                                  value={gradeState.feedback}
                                  onChange={(e) =>
                                    setGradeInputs((prev) => ({
                                      ...prev,
                                      [submission._id]: {
                                        ...gradeState,
                                        feedback: e.target.value,
                                      },
                                    }))
                                  }
                                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-primary"
                                />
                                <button
                                  type="button"
                                  disabled={gradingId === submission._id}
                                  onClick={() => void handleGrade(submission._id)}
                                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {gradingId === submission._id
                                    ? "Saving..."
                                    : "Save grade"}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
