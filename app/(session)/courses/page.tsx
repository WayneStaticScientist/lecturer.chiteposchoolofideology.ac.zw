"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, Layers, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";

import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import api, { deleteCourse, getAcademicCourses } from "@/services/api";

interface AcademicCourseRef {
  _id: string;
  code: string;
  title: string;
}

interface ModuleItem {
  _id: string;
  id?: string;
  title: string;
  code: string;
  description: string;
  programCourseId?: AcademicCourseRef | string | null;
  weight?: number;
  attendanceWeight?: number;
  requireAllQuizzes?: boolean;
}

export default function CoursesSection() {
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [academicCourses, setAcademicCourses] = useState<AcademicCourseRef[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebouncedValue(searchQuery, 350);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ModuleItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    code: "",
    description: "",
    programCourseId: "",
    weight: "1",
    attendanceWeight: "0",
    requireAllQuizzes: true,
  });

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [modRes, acadRes] = await Promise.all([
        api.get("/courses"),
        getAcademicCourses().catch(() => ({ courses: [] })),
      ]);
      const loadedModules: ModuleItem[] = modRes.data.courses || [];
      const loadedAcad: AcademicCourseRef[] = acadRes.courses || [];
      setModules(loadedModules);
      setAcademicCourses(loadedAcad);
      if (loadedAcad.length > 0) {
        setFormData((prev) => ({
          ...prev,
          programCourseId: prev.programCourseId || loadedAcad[0]._id,
        }));
      }
    } catch (error) {
      console.error("Failed to fetch modules:", error);
      toast.error("Failed to load modules");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  const filteredModules = useMemo(() => {
    const needle = debouncedQuery.trim().toLowerCase();
    return modules.filter((m) => {
      const progId =
        m.programCourseId && typeof m.programCourseId === "object"
          ? m.programCourseId._id
          : m.programCourseId ?? "";
      if (courseFilter && progId !== courseFilter) return false;
      if (!needle) return true;
      const progTitle =
        m.programCourseId && typeof m.programCourseId === "object"
          ? `${m.programCourseId.code} ${m.programCourseId.title}`
          : "";
      const handleDeleteModule = async () => {
    if (!deleteTarget || deleting) return;
    const targetId = deleteTarget._id || deleteTarget.id || "";
    if (!targetId) return;
    setDeleting(true);
    try {
      await deleteCourse(targetId);
      setModules((prev) => prev.filter((m) => (m._id || m.id) !== targetId));
      setDeleteTarget(null);
      toast.success("Module deleted successfully");
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast.error(err.response?.data?.error || "Failed to delete module");
    } finally {
      setDeleting(false);
    }
  };

  return (
        m.title?.toLowerCase().includes(needle) ||
        m.code?.toLowerCase().includes(needle) ||
        progTitle.toLowerCase().includes(needle)
      );
    });
  }, [modules, debouncedQuery, courseFilter]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setIsSubmitting(true);
    try {
      const weightNum = Math.max(0, Number(formData.weight) || 1);
      const attWeightNum = Math.min(100, Math.max(0, Number(formData.attendanceWeight) || 0));

      await api.post("/courses/create", {
        title: formData.title,
        code: formData.code,
        description: formData.description,
        programCourseId: formData.programCourseId || undefined,
        weight: weightNum,
        attendanceWeight: attWeightNum,
        requireAllQuizzes: formData.requireAllQuizzes,
      });
      setFormData((prev) => ({
        ...prev,
        title: "",
        code: "",
        description: "",
        weight: String(weightNum + 1),
        attendanceWeight: "0",
        requireAllQuizzes: true,
      }));
      setIsDialogOpen(false);
      toast.success("Module created successfully");
      void fetchData();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      const msg = err.response?.data?.error || "Failed to create module";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteModule = async () => {
    if (!deleteTarget || deleting) return;
    const targetId = deleteTarget._id || deleteTarget.id || "";
    if (!targetId) return;
    setDeleting(true);
    try {
      await deleteCourse(targetId);
      setModules((prev) => prev.filter((m) => (m._id || m.id) !== targetId));
      setDeleteTarget(null);
      toast.success("Module deleted successfully");
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast.error(err.response?.data?.error || "Failed to delete module");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Curriculum
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800">
                My modules
              </h1>
              <p className="mt-2 max-w-2xl text-slate-500">
                Create modules attached to courses, set their weight order and
                progression rules, and build topics, materials, and live sessions.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto">
              {academicCourses.length > 0 && (
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:bg-white"
                >
                  <option value="">All courses</option>
                  {academicCourses.map((ac) => (
                    <option key={ac._id} value={ac._id}>
                      {ac.code} — {ac.title}
                    </option>
                  ))}
                </select>
              )}
              <div className="relative flex-1 sm:w-64">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  type="search"
                  placeholder="Search modules…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsDialogOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary/90"
              >
                <Plus size={18} />
                New module
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
        {isLoading ? (
          <div className="flex justify-center py-24">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>
        ) : filteredModules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <BookOpen className="mx-auto mb-4 h-12 w-12 text-slate-300" />
            <h2 className="text-lg font-bold text-slate-700">
              {modules.length === 0 ? "No modules yet" : "No matching modules"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {modules.length === 0
                ? "Create your first module attached to a course to start building topics and scheduling live lectures."
                : "Try a different search term or course filter."}
            </p>
            {modules.length === 0 ? (
              <button
                type="button"
                onClick={() => setIsDialogOpen(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
              >
                <Plus size={18} />
                Create module
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCourseFilter("");
                }}
                className="mt-6 text-sm font-semibold text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm font-medium text-slate-500">
              {filteredModules.length}{" "}
              {filteredModules.length === 1 ? "module" : "modules"}
            </p>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              {filteredModules.map((mod) => {
                const id = mod._id || mod.id;
                const parentCourse =
                  mod.programCourseId && typeof mod.programCourseId === "object"
                    ? mod.programCourseId
                    : null;

                return (
                  <div
                    key={id}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:border-primary/30 hover:shadow-md"
                  >
                    <div className="h-1.5 bg-primary/15">
                      <div className="h-full w-1/3 bg-primary transition-all group-hover:w-full" />
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                            {mod.code}
                          </span>
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
                            Weight #{mod.weight ?? 1}
                          </span>
                        </div>
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Layers size={20} />
                        </div>
                      </div>

                      {parentCourse && (
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-amber-700">
                          Course: {parentCourse.code} — {parentCourse.title}
                        </p>
                      )}

                      <Link href={`/courses/${id}`} className="block">
                        <h3 className="text-lg font-bold leading-snug text-slate-800 transition-colors group-hover:text-primary">
                          {mod.title}
                        </h3>
                      </Link>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-500">
                        {mod.description || "No description provided."}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          {mod.requireAllQuizzes !== false
                            ? "All quizzes required"
                            : "Quizzes optional"}
                        </span>
                        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                          Resources: {mod.attendanceWeight ?? 0}%
                        </span>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                        <Link
                          href={`/courses/${id}`}
                          className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
                        >
                          Open module
                          <ArrowRight
                            size={16}
                            className="transition-transform group-hover:translate-x-0.5"
                          />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(mod)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                          title={`Delete ${mod.title}`}
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {isDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !isSubmitting && setIsDialogOpen(false)}
            onKeyDown={() => {}}
            role="presentation"
          />
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-slate-100 px-6 py-5 sm:px-8">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-800">
                  Create module
                </h2>
                <button
                  type="button"
                  onClick={() => setIsDialogOpen(false)}
                  disabled={isSubmitting}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                >
                  <X size={22} />
                </button>
              </div>
            </div>
            <form onSubmit={handleCreateModule} className="space-y-4 p-6 sm:p-8">
              {academicCourses.length > 0 && (
                <div>
                  <label
                    htmlFor="programCourseId"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Attach to course *
                  </label>
                  <select
                    id="programCourseId"
                    name="programCourseId"
                    required
                    value={formData.programCourseId}
                    onChange={handleInputChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                  >
                    {academicCourses.map((ac) => (
                      <option key={ac._id} value={ac._id}>
                        {ac.code} — {ac.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="title"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Module title *
                </label>
                <input
                  id="title"
                  name="title"
                  required
                  type="text"
                  value={formData.title}
                  onChange={handleInputChange}
                  placeholder="e.g. Foundations of Patriotic Ideology"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="code"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Module code *
                  </label>
                  <input
                    id="code"
                    name="code"
                    required
                    type="text"
                    value={formData.code}
                    onChange={handleInputChange}
                    placeholder="e.g. MOD101"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 uppercase text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="weight"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Weight (order) *
                  </label>
                  <input
                    id="weight"
                    name="weight"
                    required
                    type="number"
                    min={0}
                    value={formData.weight}
                    onChange={handleInputChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Lower weight comes first (1, 2, 3…)
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="description"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Description *
                </label>
                <textarea
                  id="description"
                  name="description"
                  required
                  rows={3}
                  value={formData.description}
                  onChange={handleInputChange}
                  placeholder="Brief overview of topics inside this module…"
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Completion rules to unlock next module
                </p>

                <div>
                  <label
                    htmlFor="attendanceWeight"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Attendance / Resource progress weight (%)
                  </label>
                  <input
                    id="attendanceWeight"
                    name="attendanceWeight"
                    type="number"
                    min={0}
                    max={100}
                    value={formData.attendanceWeight}
                    onChange={handleInputChange}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-primary"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Minimum % of module videos/notes a student must watch or read
                    before proceeding (default 0%).
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.requireAllQuizzes}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        requireAllQuizzes: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-primary"
                  />
                  Require student to complete all quizzes in this module (default)
                </label>
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-secondary/20 bg-secondary/5 px-4 py-3 text-center text-sm font-medium text-secondary">
                  {errorMsg}
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDialogOpen(false)}
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl px-5 py-3 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-80"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Creating…
                    </>
                  ) : (
                    "Create module"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !deleting && setDeleteTarget(null)}
            role="presentation"
          />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-800">Delete module</h2>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-bold text-slate-800">
                {deleteTarget.code} — {deleteTarget.title}
              </span>
              ? This will permanently remove all its topics, materials, quizzes,
              assignments, announcements, live schedules, and chat messages.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteModule()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete module"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
