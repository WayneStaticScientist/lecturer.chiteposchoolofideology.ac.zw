"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  GraduationCap,
  Layers,
  Megaphone,
  Pencil,
  Radio,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import { deleteCourse, getAcademicCourses, updateCourse } from "@/services/api";

export interface LecturerCourseSummary {
  _id: string;
  code: string;
  title: string;
  description?: string;
  credits?: number;
  programCourseId?: { _id: string; code: string; title: string } | string | null;
  weight?: number;
  attendanceWeight?: number;
  requireAllQuizzes?: boolean;
}

const tabs = [
  {
    slug: "topics",
    label: "Topics",
    icon: Layers,
    href: (id: string) => `/courses/${id}`,
  },
  {
    slug: "live",
    label: "Live lessons",
    icon: Radio,
    href: (id: string) => `/courses/${id}/live`,
  },
  {
    slug: "assignments",
    label: "Assignments",
    icon: ClipboardList,
    href: (id: string) => `/courses/${id}/assignments`,
  },
  {
    slug: "announcements",
    label: "Announcements",
    icon: Megaphone,
    href: (id: string) => `/courses/${id}/announcements`,
  },
  {
    slug: "gradebook",
    label: "Gradebook",
    icon: GraduationCap,
    href: (id: string) => `/courses/${id}/gradebook`,
  },
] as const;

function activeTabFromPath(pathname: string, courseId: string) {
  const base = `/courses/${courseId}`;
  if (pathname === `${base}/live` || pathname.startsWith(`${base}/live/`)) {
    return "live";
  }
  if (pathname === `${base}/assignments` || pathname.startsWith(`${base}/assignments/`)) {
    return "assignments";
  }
  if (pathname === `${base}/announcements`) {
    return "announcements";
  }
  if (pathname === `${base}/gradebook`) {
    return "gradebook";
  }
  if (pathname === base || pathname.startsWith(`${base}/topic/`)) {
    return "topics";
  }
  return "topics";
}

export default function LecturerCourseShell({
  course: initialCourse,
  children,
}: {
  course: LecturerCourseSummary;
  children: ReactNode;
}) {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const courseId = params.id as string;
  const active = activeTabFromPath(pathname ?? "", courseId);

  const [course, setCourse] = useState<LecturerCourseSummary>(initialCourse);
  const [academicCourses, setAcademicCourses] = useState<Array<{ _id: string; code: string; title: string }>>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const initialProgId =
    initialCourse.programCourseId && typeof initialCourse.programCourseId === "object"
      ? initialCourse.programCourseId._id
      : initialCourse.programCourseId ?? "";

  const [form, setForm] = useState({
    code: initialCourse.code,
    title: initialCourse.title,
    description: initialCourse.description ?? "",
    credits: String(initialCourse.credits ?? 3),
    programCourseId: initialProgId,
    weight: String(initialCourse.weight ?? 1),
    attendanceWeight: String(initialCourse.attendanceWeight ?? 0),
    requireAllQuizzes: initialCourse.requireAllQuizzes !== false,
  });

  useEffect(() => {
    setCourse(initialCourse);
  }, [initialCourse]);

  useEffect(() => {
    void getAcademicCourses()
      .then((res) => setAcademicCourses(res.courses ?? []))
      .catch(() => setAcademicCourses([]));
  }, []);

  const openEdit = () => {
    const progId =
      course.programCourseId && typeof course.programCourseId === "object"
        ? course.programCourseId._id
        : course.programCourseId ?? "";
    setForm({
      code: course.code,
      title: course.title,
      description: course.description ?? "",
      credits: String(course.credits ?? 3),
      programCourseId: progId,
      weight: String(course.weight ?? 1),
      attendanceWeight: String(course.attendanceWeight ?? 0),
      requireAllQuizzes: course.requireAllQuizzes !== false,
    });
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await updateCourse(courseId, {
        code: form.code.trim(),
        title: form.title.trim(),
        description: form.description.trim(),
        credits: Math.max(1, Number(form.credits) || 3),
        programCourseId: form.programCourseId || null,
        weight: Math.max(0, Number(form.weight) || 1),
        attendanceWeight: Math.min(100, Math.max(0, Number(form.attendanceWeight) || 0)),
        requireAllQuizzes: form.requireAllQuizzes,
      });
      if (res.course) {
        setCourse(res.course);
      }
      toast.success("Module updated");
      setEditing(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error(axiosErr.response?.data?.error || "Failed to update module");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModule = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteCourse(courseId);
      toast.success("Module deleted successfully");
      router.push("/courses");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error(axiosErr.response?.data?.error || "Failed to delete module");
      setDeleting(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-6 lg:px-10 lg:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
            >
              <ArrowLeft size={16} />
              All modules
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openEdit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
              >
                <Pencil size={13} />
                Edit module
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 size={13} />
                Delete module
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
              {course.code}
            </span>
            <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              Weight #{course.weight ?? 1}
            </span>
            <span className="inline-flex rounded-md bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800">
              Resources {course.attendanceWeight ?? 0}%
            </span>
            {course.programCourseId && typeof course.programCourseId === "object" && (
              <span className="inline-flex rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                Course: {course.programCourseId.code} — {course.programCourseId.title}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-800 lg:text-3xl">
            {course.title}
          </h1>
          {course.description && (
            <p className="mt-2 max-w-3xl text-sm text-slate-500">
              {course.description}
            </p>
          )}

          <nav
            aria-label="Module sections"
            className="-mx-1 mt-6 flex gap-2 overflow-x-auto border-t border-slate-100 px-1 pt-4 pb-1 [scrollbar-width:thin]"
          >
            {tabs.map((tab) => {
              const isActive = active === tab.slug;
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.slug}
                  href={tab.href(courseId)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-primary text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-primary/30 hover:text-primary"
                  }`}
                >
                  <Icon size={16} />
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8 lg:px-10">
        {children}
      </div>

      {editing && (
        <ModalShell onClose={() => !saving && setEditing(false)}>
          <h2 className="text-xl font-bold text-slate-800">Edit module</h2>
          <form onSubmit={handleSave} className="mt-5 space-y-4">
            {academicCourses.length > 0 && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Attached course
                </label>
                <select
                  value={form.programCourseId}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, programCourseId: e.target.value }))
                  }
                  className={inputClass}
                >
                  <option value="">Unassigned</option>
                  {academicCourses.map((ac) => (
                    <option key={ac._id} value={ac._id}>
                      {ac.code} — {ac.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Module code
                </label>
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Weight (order)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.weight}
                  onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Module title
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
                Description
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Resources progress (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.attendanceWeight}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, attendanceWeight: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Credits
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.credits}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, credits: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.requireAllQuizzes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, requireAllQuizzes: e.target.checked }))
                }
                className="h-4 w-4 accent-primary"
              />
              Require all quizzes completed to unlock next module
            </label>
            <ModalActions
              onCancel={() => setEditing(false)}
              submitLabel="Save changes"
              loading={saving}
            />
          </form>
        </ModalShell>
      )}

      {confirmDelete && (
        <ModalShell onClose={() => !deleting && setConfirmDelete(false)}>
          <h2 className="text-xl font-bold text-slate-800">Delete module</h2>
          <p className="mt-2 text-sm text-slate-600">
            Are you sure you want to delete{" "}
            <span className="font-bold text-slate-800">
              {course.code} — {course.title}
            </span>
            ? This will permanently remove all its topics, study materials,
            quizzes, assignments, announcements, live schedules, and chat room
            messages.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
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
              {deleting ? "Deleting..." : "Delete module"}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
