"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  File,
  FileText,
  Loader2,
  Mic,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  UploadCloud,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import {
  getAssetUrl,
  isNoteMedia,
  isTutorialMedia,
} from "@/lib/media-helpers";
import api, {
  getQuizAttemptLecturerReview,
  getTopicLecturerOverview,
  resetQuizAttemptLecturer,
  updateMaterial,
  updateTopic,
} from "@/services/api";

type TopicTab = "materials" | "quizzes" | "submissions";

interface MediaAnalytics {
  readCount: number;
  completedCount: number;
  downloadedCount: number;
  totalDownloadCount: number;
  totalTimeSpentSeconds: number;
  avgTimeSpentSeconds: number;
  totalStudents: number;
}

interface MediaItem {
  _id: string;
  title: string;
  type: string;
  url: string;
  analytics?: MediaAnalytics;
}

interface QuizItem {
  _id: string;
  title: string;
  durationMinutes?: number;
  questions?: unknown[];
}

interface AttemptUser {
  _id?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}

interface AttemptQuiz {
  title?: string;
  durationMinutes?: number;
}

interface QuizAttemptRow {
  _id: string;
  status: "in-progress" | "completed";
  score: number;
  totalQuestions: number;
  startedAt?: string;
  completedAt?: string;
  userId?: AttemptUser | null;
  quizId?: AttemptQuiz | null;
}

interface AttemptReviewPayload {
  _id: string;
  status: string;
  score: number;
  totalQuestions: number;
  startedAt?: string;
  completedAt?: string | null;
  quizTitle: string;
  student: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    nationalId?: string;
  };
  questions: {
    _id: string;
    questionText: string;
    selectedOptionId: string | null;
    correctOptionId: string | null;
    isCorrect: boolean;
    options: { _id: string; text: string; isCorrect: boolean }[];
  }[];
}

function formatDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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

function studentName(user?: AttemptUser | null) {
  if (!user) return "Student";
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return name || user.email || "Student";
}

export default function LecturerTopicDetailPage() {
  const { id: courseId, topicId } = useParams<{
    id: string;
    topicId: string;
  }>();

  const [tab, setTab] = useState<TopicTab>("materials");
  const [loading, setLoading] = useState(true);
  const [topic, setTopic] = useState<{
    title: string;
    description?: string;
  } | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [attempts, setAttempts] = useState<QuizAttemptRow[]>([]);
  const [submissionStats, setSubmissionStats] = useState({
    totalAttempts: 0,
    completed: 0,
    inProgress: 0,
  });

  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaTitle, setMediaTitle] = useState("");
  const [isSubmittingMedia, setIsSubmittingMedia] = useState(false);

  const [editingTopic, setEditingTopic] = useState(false);
  const [topicForm, setTopicForm] = useState({ title: "", description: "" });
  const [savingTopic, setSavingTopic] = useState(false);

  const [renamingMedia, setRenamingMedia] = useState<MediaItem | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [savingMediaName, setSavingMediaName] = useState(false);

  const [reviewAttempt, setReviewAttempt] = useState<AttemptReviewPayload | null>(
    null,
  );
  const [loadingReview, setLoadingReview] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const data = await getTopicLecturerOverview(topicId);
      setTopic(data.topic);
      setMedia(data.media || []);
      setQuizzes(data.quizzes || []);
      setAttempts(data.attempts || []);
      setSubmissionStats(
        data.submissionStats || {
          totalAttempts: 0,
          completed: 0,
          inProgress: 0,
        },
      );
    } catch {
      toast.error("Failed to load topic");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (topicId) void load();
  }, [topicId]);

  const notes = useMemo(
    () => media.filter((m) => isNoteMedia(m.type)),
    [media],
  );
  const tutorials = useMemo(
    () => media.filter((m) => isTutorialMedia(m.type)),
    [media],
  );
  const otherMedia = useMemo(
    () => media.filter((m) => !isNoteMedia(m.type) && !isTutorialMedia(m.type)),
    [media],
  );

  const handleUploadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaFile) return;
    setIsSubmittingMedia(true);
    try {
      const formData = new FormData();
      formData.append("topicId", topicId);
      formData.append("title", mediaTitle);
      formData.append("file", mediaFile);
      await api.post("/topics/media", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Media uploaded");
      setIsMediaModalOpen(false);
      setMediaFile(null);
      setMediaTitle("");
      void load();
    } catch {
      toast.error("Failed to upload media");
    } finally {
      setIsSubmittingMedia(false);
    }
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTopic(true);
    try {
      const res = await updateTopic(topicId, {
        title: topicForm.title.trim(),
        description: topicForm.description.trim(),
      });
      if (res.topic) setTopic(res.topic);
      toast.success("Topic updated");
      setEditingTopic(false);
    } catch {
      toast.error("Failed to update topic");
    } finally {
      setSavingTopic(false);
    }
  };

  const handleSaveMediaRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingMedia) return;
    setSavingMediaName(true);
    try {
      await updateMaterial(renamingMedia._id, { title: renameTitle.trim() });
      toast.success("Material renamed");
      setRenamingMedia(null);
      void load();
    } catch {
      toast.error("Failed to rename material");
    } finally {
      setSavingMediaName(false);
    }
  };

  const openAttemptReview = async (attemptId: string) => {
    setLoadingReview(true);
    setReviewAttempt(null);
    try {
      const res = await getQuizAttemptLecturerReview(attemptId);
      setReviewAttempt(res.data);
    } catch {
      toast.error("Failed to load quiz attempt review");
    } finally {
      setLoadingReview(false);
    }
  };

  const handleResetAttempt = async (attemptId: string) => {
    if (!confirm("Reset this attempt? The student will be allowed to retake this quiz.")) {
      return;
    }
    try {
      await resetQuizAttemptLecturer(attemptId);
      toast.success("Attempt reset");
      void load();
    } catch {
      toast.error("Failed to reset attempt");
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!confirm("Delete this file?")) return;
    try {
      await api.delete(`/topics/media/${mediaId}`);
      toast.success("Media deleted");
      void load();
    } catch {
      toast.error("Failed to delete media");
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!confirm("Delete this quiz?")) return;
    try {
      await api.delete(`/topics/quiz/${quizId}`);
      toast.success("Quiz deleted");
      void load();
    } catch {
      toast.error("Failed to delete quiz");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="py-16 text-center text-slate-500">Topic not found.</div>
    );
  }

  const tabs: { id: TopicTab; label: string; count?: number }[] = [
    { id: "materials", label: "Materials", count: media.length },
    { id: "quizzes", label: "Quizzes", count: quizzes.length },
    {
      id: "submissions",
      label: "Submissions",
      count: submissionStats.totalAttempts,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      <Link
        href={`/courses/${courseId}`}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
      >
        <ArrowLeft size={16} />
        Back to topics
      </Link>

      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">{topic.title}</h2>
            {topic.description && (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {topic.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setTopicForm({
                title: topic.title,
                description: topic.description ?? "",
              });
              setEditingTopic(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
          >
            <Pencil size={13} />
            Edit topic
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">
            {notes.length} notes / readings
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">
            {tutorials.length} tutorials
          </span>
          <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
            {submissionStats.completed} completed submissions
          </span>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              tab === t.id
                ? "bg-primary text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-primary/30"
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className="ml-1.5 opacity-80">({t.count})</span>
            )}
          </button>
        ))}
      </div>

      {tab === "materials" && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">
              Notes, readings, videos, and audio with student download and reading analytics.
            </p>
            <button
              type="button"
              onClick={() => setIsMediaModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90"
            >
              <UploadCloud size={16} />
              Upload
            </button>
          </div>

          {media.length > 0 && (() => {
            const totalStudents = media[0]?.analytics?.totalStudents ?? 0;
            const totalDownloads = media.reduce(
              (s, m) => s + (m.analytics?.totalDownloadCount ?? 0),
              0,
            );
            const totalTime = media.reduce(
              (s, m) => s + (m.analytics?.totalTimeSpentSeconds ?? 0),
              0,
            );
            const avgReadPct =
              totalStudents > 0
                ? Math.round(
                    media.reduce(
                      (s, m) =>
                        s + ((m.analytics?.readCount ?? 0) / totalStudents) * 100,
                      0,
                    ) / media.length,
                  )
                : 0;
            const totalCompletions = media.reduce(
              (s, m) => s + (m.analytics?.completedCount ?? 0),
              0,
            );

            return (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Topic Materials
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-800">
                      {media.length}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {notes.length} notes · {tutorials.length} tutorials
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Avg. Read Rate
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-primary">
                      {avgReadPct}%
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {totalCompletions} total completions
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Total Downloads
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-sky-600">
                      {totalDownloads}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Recorded across {totalStudents} students
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Total Study Time
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-800">
                      {formatDuration(totalTime)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Cumulative reading & watching
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-800">
                    Material Engagement Overview
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Click any material below or &ldquo;Progress & charts&rdquo; for pie charts and paginated student progress.
                  </p>
                  <div className="mt-4 space-y-3">
                    {media.map((m) => {
                      const read = m.analytics?.readCount ?? 0;
                      const tot = m.analytics?.totalStudents ?? 0;
                      const pct = tot > 0 ? Math.round((read / tot) * 100) : 0;
                      return (
                        <Link
                          key={m._id}
                          href={`/courses/${courseId}/topic/${topicId}/materials/${m._id}`}
                          className="block rounded-xl p-2 transition-colors hover:bg-slate-50"
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="truncate font-semibold text-slate-700">
                              {m.title}
                            </span>
                            <span className="shrink-0 font-bold text-slate-700">
                              {read}/{tot} read ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          <MaterialGroup
            title="Notes & readings"
            empty="No notes or PDFs uploaded yet."
            items={notes}
            courseId={courseId}
            topicId={topicId}
            icon={FileText}
            onDelete={handleDeleteMedia}
            onRename={(m) => {
              setRenamingMedia(m);
              setRenameTitle(m.title);
            }}
          />
          <MaterialGroup
            title="Tutorials (video & audio)"
            empty="No tutorials uploaded yet."
            items={tutorials}
            courseId={courseId}
            topicId={topicId}
            icon={PlayCircle}
            onDelete={handleDeleteMedia}
            onRename={(m) => {
              setRenamingMedia(m);
              setRenameTitle(m.title);
            }}
          />
          {otherMedia.length > 0 && (
            <MaterialGroup
              title="Other files"
              empty=""
              items={otherMedia}
              courseId={courseId}
              topicId={topicId}
              icon={File}
              onDelete={handleDeleteMedia}
              onRename={(m) => {
                setRenamingMedia(m);
                setRenameTitle(m.title);
              }}
            />
          )}
        </section>
      )}

      {tab === "quizzes" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Quizzes</h3>
              <p className="text-sm text-slate-500">
                Assessments linked to this topic.
              </p>
            </div>
            <Link
              href={`/courses/${courseId}/topic/${topicId}/quiz/create`}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
            >
              <Plus size={16} />
              Create quiz
            </Link>
          </div>
          {quizzes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
              No quizzes for this topic yet.
            </div>
          ) : (
            <ul className="space-y-3">
              {quizzes.map((q) => (
                <li
                  key={q._id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <BrainCircuit size={18} />
                    </span>
                    <div>
                      <p className="font-bold text-slate-800">{q.title}</p>
                      <p className="text-xs text-slate-500">
                        {q.questions?.length ?? 0} questions
                        {q.durationMinutes
                          ? ` · ${q.durationMinutes} min`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/courses/${courseId}/topic/${topicId}/quiz/${q._id}/edit`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                    >
                      <Pencil size={13} />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeleteQuiz(q._id)}
                      className="text-xs font-bold text-secondary hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "submissions" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-5 md:px-8">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <Users size={20} className="text-primary" />
              Student quiz activity
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {submissionStats.inProgress} in progress ·{" "}
              {submissionStats.completed} completed
            </p>
          </div>
          {attempts.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500 md:px-8">
              No student attempts yet for quizzes in this topic.
            </div>
          ) : (
            <>
              <div className="hidden border-b border-slate-100 bg-slate-50/80 px-8 py-3 md:grid md:grid-cols-12 md:gap-4">
                <div className="col-span-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Student
                </div>
                <div className="col-span-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Quiz
                </div>
                <div className="col-span-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Status / Score
                </div>
                <div className="col-span-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Date
                </div>
                <div className="col-span-2 text-right text-xs font-bold uppercase tracking-wider text-slate-400">
                  Actions
                </div>
              </div>
              <ul className="divide-y divide-slate-100">
                {attempts.map((row) => {
                  const pct =
                    row.totalQuestions > 0
                      ? Math.round((row.score / row.totalQuestions) * 100)
                      : 0;
                  return (
                    <li
                      key={row._id}
                      className="px-6 py-4 hover:bg-slate-50/80 md:px-8 md:py-5"
                    >
                      <div className="md:grid md:grid-cols-12 md:items-center md:gap-4">
                        <div className="md:col-span-3">
                          {row.userId?._id ? (
                            <Link
                              href={`/students/${row.userId._id}?courseId=${courseId}`}
                              className="group block"
                            >
                              <p className="font-semibold text-slate-800 group-hover:text-primary group-hover:underline">
                                {studentName(row.userId)}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.userId?.email}
                              </p>
                            </Link>
                          ) : (
                            <>
                              <p className="font-semibold text-slate-800">
                                {studentName(row.userId)}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.userId?.email}
                              </p>
                            </>
                          )}
                        </div>
                        <div className="mt-2 text-sm text-slate-700 md:col-span-3 md:mt-0">
                          {row.quizId?.title || "Quiz"}
                        </div>
                        <div className="mt-2 md:col-span-2 md:mt-0">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              row.status === "completed"
                                ? "bg-primary/10 text-primary"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {row.status === "completed"
                              ? `${pct}% (${row.score}/${row.totalQuestions})`
                              : "In progress"}
                          </span>
                        </div>
                        <div className="mt-2 text-xs text-slate-500 md:col-span-2 md:mt-0">
                          {formatDate(row.completedAt || row.startedAt)}
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 md:col-span-2 md:mt-0">
                          <button
                            type="button"
                            onClick={() => void openAttemptReview(row._id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-primary/40 hover:text-primary"
                          >
                            <Eye size={12} />
                            Answers
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetAttempt(row._id)}
                            title="Allow student to retake quiz"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                          >
                            <RotateCcw size={12} />
                            Reset
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {isMediaModalOpen && (
        <ModalShell onClose={() => !isSubmittingMedia && setIsMediaModalOpen(false)}>
          <h2 className="text-xl font-bold text-slate-800">Upload media</h2>
          <form onSubmit={handleUploadMedia} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="topic-media-title"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Title
              </label>
              <input
                id="topic-media-title"
                required
                type="text"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="topic-media-file"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                File (PDF, image, video, or audio)
              </label>
              <input
                id="topic-media-file"
                required
                type="file"
                onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                className={`${inputClass} file:mr-4 file:rounded-lg file:border-0 file:bg-primary/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary`}
              />
            </div>
            <ModalActions
              onCancel={() => setIsMediaModalOpen(false)}
              submitLabel="Upload"
              loading={isSubmittingMedia}
              disabled={!mediaFile}
            />
          </form>
        </ModalShell>
      )}

      {editingTopic && (
        <ModalShell onClose={() => !savingTopic && setEditingTopic(false)}>
          <h2 className="text-xl font-bold text-slate-800">Edit topic</h2>
          <form onSubmit={handleSaveTopic} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Title
              </label>
              <input
                required
                value={topicForm.title}
                onChange={(e) =>
                  setTopicForm((f) => ({ ...f, title: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Description
              </label>
              <textarea
                rows={3}
                value={topicForm.description}
                onChange={(e) =>
                  setTopicForm((f) => ({ ...f, description: e.target.value }))
                }
                className={`${inputClass} resize-none`}
              />
            </div>
            <ModalActions
              onCancel={() => setEditingTopic(false)}
              submitLabel="Save changes"
              loading={savingTopic}
            />
          </form>
        </ModalShell>
      )}

      {renamingMedia && (
        <ModalShell onClose={() => !savingMediaName && setRenamingMedia(null)}>
          <h2 className="text-xl font-bold text-slate-800">Rename material</h2>
          <form onSubmit={handleSaveMediaRename} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Material title
              </label>
              <input
                required
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                className={inputClass}
              />
            </div>
            <ModalActions
              onCancel={() => setRenamingMedia(null)}
              submitLabel="Save title"
              loading={savingMediaName}
            />
          </form>
        </ModalShell>
      )}

      {/* Quiz Attempt Answer Inspection Modal */}
      {(loadingReview || reviewAttempt) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !loadingReview && setReviewAttempt(null)}
            role="presentation"
          />
          <div className="relative flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {reviewAttempt
                    ? `${reviewAttempt.quizTitle} — ${[
                        reviewAttempt.student.firstName,
                        reviewAttempt.student.lastName,
                      ]
                        .filter(Boolean)
                        .join(" ") || reviewAttempt.student.email}`
                    : "Loading attempt..."}
                </h2>
                {reviewAttempt && (
                  <p className="text-xs text-slate-500">
                    Score: {reviewAttempt.score}/{reviewAttempt.totalQuestions} ·{" "}
                    {reviewAttempt.status}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReviewAttempt(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {loadingReview ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                reviewAttempt && (
                  <div className="space-y-4">
                    {reviewAttempt.questions.map((q, idx) => (
                      <div
                        key={q._id}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-800">
                            {idx + 1}. {q.questionText}
                          </p>
                          {q.isCorrect ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                              <CheckCircle2 size={12} />
                              Correct
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">
                              <XCircle size={12} />
                              Incorrect
                            </span>
                          )}
                        </div>
                        <ul className="mt-3 space-y-1.5 text-sm">
                          {q.options.map((opt) => {
                            const selected = opt._id === q.selectedOptionId;
                            return (
                              <li
                                key={opt._id}
                                className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                                  opt.isCorrect
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                    : selected
                                      ? "border-rose-200 bg-rose-50 text-rose-900"
                                      : "border-slate-100 bg-slate-50 text-slate-600"
                                }`}
                              >
                                <span>{opt.text}</span>
                                <span className="text-[11px] font-bold uppercase">
                                  {opt.isCorrect
                                    ? selected
                                      ? "Selected · Correct"
                                      : "Correct answer"
                                    : selected
                                      ? "Student choice"
                                      : ""}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MaterialGroup({
  title,
  empty,
  items,
  courseId,
  topicId,
  icon: Icon,
  onDelete,
  onRename,
}: {
  title: string;
  empty: string;
  items: MediaItem[];
  courseId: string;
  topicId: string;
  icon: LucideIcon;
  onDelete: (id: string) => void;
  onRename: (item: MediaItem) => void;
}) {
  if (items.length === 0 && !empty) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="mb-4 text-sm font-bold text-slate-800">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((m) => {
            const isVideo = m.type === "video";
            const isAudio = m.type === "voice";
            const RowIcon = isVideo ? PlayCircle : isAudio ? Mic : Icon;
            const href = getAssetUrl(m.url);
            const stats = m.analytics;
            return (
              <li
                key={m._id}
                className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <RowIcon size={18} className="shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">
                      {m.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-bold uppercase tracking-wide text-slate-400">
                        {m.type}
                      </span>
                      {stats && (
                        <>
                          <span>
                            · {stats.readCount}/{stats.totalStudents} read
                          </span>
                          <span>· {stats.downloadedCount} downloaded</span>
                          {stats.avgTimeSpentSeconds > 0 && (
                            <span className="inline-flex items-center gap-1">
                              · <Clock size={10} /> avg{" "}
                              {formatDuration(stats.avgTimeSpentSeconds)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  <Link
                    href={`/courses/${courseId}/topic/${topicId}/materials/${m._id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-primary/40 hover:text-primary"
                  >
                    <BarChart3 size={13} />
                    Progress & charts
                  </Link>
                  <button
                    type="button"
                    onClick={() => onRename(m)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-primary"
                  >
                    <Pencil size={12} />
                    Rename
                  </button>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                  >
                    Open
                    <ExternalLink size={13} />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDelete(m._id)}
                    className="text-xs font-bold text-secondary hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
