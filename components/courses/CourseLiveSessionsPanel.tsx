"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  Loader2,
  Pencil,
  Radio,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import {
  bucketOf,
  formatSessionDate,
  partitionSchedules,
  type CourseLiveSchedule,
  type LiveSessionFilter,
  type ScheduleBucket,
} from "@/lib/live-schedules";
import api, {
  getScheduleAttendanceRoster,
  markScheduleAttendanceManual,
  updateLiveSchedule,
} from "@/services/api";

const filterTabs: { id: LiveSessionFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "live", label: "Live now" },
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
];

interface RosterRow {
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

function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins >= 60) {
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  }
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function toDatetimeLocalValue(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function StatusBadge({ bucket }: { bucket: ScheduleBucket }) {
  if (bucket === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-secondary">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
        </span>
        Live
      </span>
    );
  }
  if (bucket === "upcoming") {
    return (
      <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
        Upcoming
      </span>
    );
  }
  return (
    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
      Past
    </span>
  );
}

export default function CourseLiveSessionsPanel({
  schedules,
  courseId,
  onScheduleClick,
  onUpdated,
}: {
  schedules: CourseLiveSchedule[];
  courseId: string;
  onScheduleClick: () => void;
  onUpdated?: () => void;
}) {
  const [filter, setFilter] = useState<LiveSessionFilter>("all");
  const partitioned = useMemo(() => partitionSchedules(schedules), [schedules]);

  const [editingSchedule, setEditingSchedule] =
    useState<CourseLiveSchedule | null>(null);
  const [editForm, setEditForm] = useState({
    title: "",
    summary: "",
    startTime: "",
    attendanceThresholdPercent: "50",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [rosterSchedule, setRosterSchedule] =
    useState<CourseLiveSchedule | null>(null);
  const [rosterRows, setRosterRows] = useState<RosterRow[]>([]);
  const [rosterSummary, setRosterSummary] = useState({
    totalStudents: 0,
    presentCount: 0,
    lateCount: 0,
    absentCount: 0,
    watchedCount: 0,
  });
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const [recordingSchedule, setRecordingSchedule] =
    useState<CourseLiveSchedule | null>(null);
  const [topics, setTopics] = useState<{ _id: string; title: string }[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [recordingTitle, setRecordingTitle] = useState("");
  const [recordingFile, setRecordingFile] = useState<File | null>(null);
  const [uploadingRecording, setUploadingRecording] = useState(false);

  const counts = useMemo(
    () => ({
      all: schedules.length,
      live: partitioned.live.length,
      upcoming: partitioned.upcoming.length,
      past: partitioned.past.length,
    }),
    [schedules.length, partitioned],
  );

  const visible = useMemo(() => {
    if (filter === "live") return partitioned.live;
    if (filter === "upcoming") return partitioned.upcoming;
    if (filter === "past") return partitioned.past;
    return [
      ...partitioned.live,
      ...partitioned.upcoming,
      ...partitioned.past,
    ];
  }, [filter, partitioned]);

  const openEditModal = (s: CourseLiveSchedule) => {
    setEditingSchedule(s);
    setEditForm({
      title: s.title,
      summary: s.summary ?? "",
      startTime: toDatetimeLocalValue(s.startTime),
      attendanceThresholdPercent: String(s.attendanceThresholdPercent ?? 50),
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;
    setSavingEdit(true);
    try {
      await updateLiveSchedule(editingSchedule._id, {
        title: editForm.title.trim(),
        summary: editForm.summary.trim(),
        startTime: editForm.startTime
          ? new Date(editForm.startTime).toISOString()
          : undefined,
        attendanceThresholdPercent:
          Number(editForm.attendanceThresholdPercent) || 50,
      });
      toast.success("Live session updated");
      setEditingSchedule(null);
      onUpdated?.();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error(
        axiosErr.response?.data?.error || "Failed to update live session",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const openRoster = async (s: CourseLiveSchedule) => {
    setRosterSchedule(s);
    setLoadingRoster(true);
    try {
      const res = await getScheduleAttendanceRoster(s._id);
      setRosterRows(res.data?.roster || []);
      setRosterSummary(
        res.data?.summary || {
          totalStudents: 0,
          presentCount: 0,
          lateCount: 0,
          absentCount: 0,
          watchedCount: 0,
        },
      );
    } catch {
      toast.error("Failed to load attendance roster");
      setRosterRows([]);
    } finally {
      setLoadingRoster(false);
    }
  };

  const handleManualMark = async (
    userId: string,
    status: "Present" | "Absent" | "Late",
  ) => {
    if (!rosterSchedule) return;
    setUpdatingUserId(userId);
    try {
      await markScheduleAttendanceManual(rosterSchedule._id, {
        userId,
        status,
      });
      await openRoster(rosterSchedule);
      toast.success(`Marked ${status}`);
    } catch {
      toast.error("Failed to update attendance");
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleExportRosterCsv = () => {
    if (!rosterSchedule || rosterRows.length === 0) return;
    const header = "Name,National ID,Email,Watch Time (s),Watch %,Status\n";
    const lines = rosterRows.map((r) => {
      const name = `${r.firstName} ${r.lastName}`.trim() || r.email;
      return `"${name.replace(/"/g, '""')}","${r.nationalId ?? ""}","${r.email}",${r.watchedSeconds},${r.watchPercent},"${r.status}"`;
    });
    const blob = new Blob([header + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${rosterSchedule.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const openRecordingModal = async (s: CourseLiveSchedule) => {
    setRecordingSchedule(s);
    setRecordingTitle(`${s.title} — Recording`);
    setRecordingFile(null);
    try {
      const res = await api.get(`/topics/course/${courseId}`);
      const list = (res.data.topics || []) as { _id: string; title: string }[];
      setTopics(list);
      setSelectedTopicId(list[0]?._id ?? "");
    } catch {
      setTopics([]);
    }
  };

  const handleUploadRecording = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordingFile || !selectedTopicId) return;
    setUploadingRecording(true);
    try {
      const formData = new FormData();
      formData.append("topicId", selectedTopicId);
      formData.append("title", recordingTitle.trim());
      formData.append("file", recordingFile);
      await api.post("/topics/media", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Recording published to course tutorials");
      setRecordingSchedule(null);
      setRecordingFile(null);
    } catch {
      toast.error("Failed to upload recording");
    } finally {
      setUploadingRecording(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
            <Radio size={22} className="text-primary" />
            Live sessions
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage upcoming broadcasts, review session attendance rosters, and publish recordings.
          </p>
        </div>
        <button
          type="button"
          onClick={onScheduleClick}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
        >
          <Radio size={18} />
          Schedule session
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? "bg-primary text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center">
          <p className="font-medium text-slate-500">
            {schedules.length === 0
              ? "No live sessions scheduled yet."
              : "No sessions in this filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((schedule) => {
            const bucket = bucketOf(schedule);
            const isPast = bucket === "past";

            return (
              <article
                key={schedule._id}
                className={`flex flex-col gap-4 rounded-xl border p-5 md:flex-row md:items-center md:justify-between ${
                  isPast
                    ? "border-slate-200 bg-slate-50/80"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <StatusBadge bucket={bucket} />
                    <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                      <CalendarClock size={14} />
                      {formatSessionDate(schedule.startTime)}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      Threshold: {schedule.attendanceThresholdPercent ?? 50}%
                    </span>
                  </div>
                  <h3
                    className={`font-bold ${isPast ? "text-slate-600" : "text-slate-800"}`}
                  >
                    {schedule.title}
                  </h3>
                  {schedule.summary && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                      {schedule.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isPast && (
                    <button
                      type="button"
                      onClick={() => openEditModal(schedule)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                  )}

                  {(bucket === "live" || isPast) && (
                    <button
                      type="button"
                      onClick={() => void openRoster(schedule)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
                    >
                      <Users size={14} />
                      Attendance roster
                    </button>
                  )}

                  {isPast && (
                    <button
                      type="button"
                      onClick={() => void openRecordingModal(schedule)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-primary hover:border-primary/40 hover:bg-primary/5"
                    >
                      <UploadCloud size={14} />
                      Publish recording
                    </button>
                  )}

                  {bucket === "live" && (
                    <Link
                      href={`/courses/${courseId}/live/${schedule._id}`}
                      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
                    >
                      Open studio
                    </Link>
                  )}
                  {bucket === "upcoming" && (
                    <Link
                      href={`/courses/${courseId}/live/${schedule._id}`}
                      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/5 px-5 py-2.5 text-sm font-bold text-primary hover:bg-primary/10"
                    >
                      Prepare session
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Edit Schedule Modal */}
      {editingSchedule && (
        <ModalShell onClose={() => !savingEdit && setEditingSchedule(null)}>
          <h2 className="text-xl font-bold text-slate-800">
            Edit live session
          </h2>
          <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Title
              </label>
              <input
                required
                value={editForm.title}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, title: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Summary
              </label>
              <textarea
                rows={3}
                value={editForm.summary}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, summary: e.target.value }))
                }
                className={`${inputClass} resize-none`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Start time
              </label>
              <input
                required
                type="datetime-local"
                value={editForm.startTime}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, startTime: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Attendance threshold (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={editForm.attendanceThresholdPercent}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    attendanceThresholdPercent: e.target.value,
                  }))
                }
                className={inputClass}
              />
            </div>
            <ModalActions
              onCancel={() => setEditingSchedule(null)}
              submitLabel="Save changes"
              loading={savingEdit}
            />
          </form>
        </ModalShell>
      )}

      {/* Attendance Roster Modal */}
      {rosterSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setRosterSchedule(null)}
            role="presentation"
          />
          <div className="relative flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Attendance Roster — {rosterSchedule.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Present: {rosterSummary.presentCount} · Late:{" "}
                  {rosterSummary.lateCount} · Absent:{" "}
                  {rosterSummary.absentCount} · Watched:{" "}
                  {rosterSummary.watchedCount}/{rosterSummary.totalStudents}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportRosterCsv}
                  disabled={rosterRows.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary disabled:opacity-50"
                >
                  <Download size={14} />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setRosterSchedule(null)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingRoster ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : rosterRows.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No enrolled students found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Watched</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Manual Mark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rosterRows.map((row) => (
                        <tr key={row.userId} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <Link
                              href={`/students/${row.userId}?courseId=${courseId}`}
                              className="font-semibold text-slate-800 hover:text-primary hover:underline"
                            >
                              {`${row.firstName} ${row.lastName}`.trim() ||
                                row.email}
                            </Link>
                            <p className="text-xs text-slate-400">
                              {row.email}
                              {row.nationalId ? ` · ${row.nationalId}` : ""}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {row.watchedSeconds > 0
                              ? `${formatDuration(row.watchedSeconds)} (${row.watchPercent}%)`
                              : "—"}
                          </td>
                          <td className="px-4 py-3">
                            {row.status === "Present" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                <CheckCircle2 size={11} />
                                Present
                              </span>
                            ) : row.status === "Late" ? (
                              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                                Late
                              </span>
                            ) : row.status === "Absent" ? (
                              <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                                Absent
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1">
                              {(["Present", "Late", "Absent"] as const).map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={updatingUserId === row.userId}
                                    onClick={() =>
                                      void handleManualMark(row.userId, st)
                                    }
                                    className={`rounded-md border px-2 py-1 text-[11px] font-bold transition-colors ${
                                      row.status === st
                                        ? "border-primary bg-primary text-white"
                                        : "border-slate-200 bg-white text-slate-600 hover:border-primary/40"
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ),
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Session Recording Modal */}
      {recordingSchedule && (
        <ModalShell
          onClose={() => !uploadingRecording && setRecordingSchedule(null)}
        >
          <h2 className="text-xl font-bold text-slate-800">
            Publish session recording
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Upload the recorded video or audio directly into a course topic for students to replay.
          </p>
          <form onSubmit={handleUploadRecording} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Target topic
              </label>
              {topics.length === 0 ? (
                <p className="text-xs text-rose-600">
                  Create a topic in this course first before uploading a recording.
                </p>
              ) : (
                <select
                  required
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  className={inputClass}
                >
                  {topics.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Title
              </label>
              <input
                required
                value={recordingTitle}
                onChange={(e) => setRecordingTitle(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Recording file (MP4, WebM, audio)
              </label>
              <input
                required
                type="file"
                accept="video/*,audio/*"
                onChange={(e) => setRecordingFile(e.target.files?.[0] || null)}
                className={`${inputClass} file:mr-4 file:rounded-lg file:border-0 file:bg-primary/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary`}
              />
            </div>
            <ModalActions
              onCancel={() => setRecordingSchedule(null)}
              submitLabel="Publish recording"
              loading={uploadingRecording}
              disabled={!recordingFile || !selectedTopicId}
            />
          </form>
        </ModalShell>
      )}
    </section>
  );
}
