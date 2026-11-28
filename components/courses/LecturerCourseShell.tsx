"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  GraduationCap,
  Layers,
  Megaphone,
  Pencil,
  Radio,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import { updateCourse } from "@/services/api";

export interface LecturerCourseSummary {
  _id: string;
  code: string;
  title: string;
  description?: string;
  credits?: number;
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
  const courseId = params.id as string;
  const active = activeTabFromPath(pathname ?? "", courseId);

  const [course, setCourse] = useState<LecturerCourseSummary>(initialCourse);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: initialCourse.code,
    title: initialCourse.title,
    description: initialCourse.description ?? "",
    credits: String(initialCourse.credits ?? 3),
  });

  useEffect(() => {
    setCourse(initialCourse);
  }, [initialCourse]);

  const openEdit = () => {
    setForm({
      code: course.code,
      title: course.title,
      description: course.description ?? "",
      credits: String(course.credits ?? 3),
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
      });
      if (res.course) {
        setCourse(res.course);
      }
      toast.success("Course updated");
      setEditing(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error(axiosErr.response?.data?.error || "Failed to update course");
    } finally {
      setSaving(false);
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
              All courses
            </Link>

            <button
              type="button"
              onClick={openEdit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
            >
              <Pencil size={13} />
              Edit course
            </button>
          </div>

          <span className="mt-4 inline-flex rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
            {course.code}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-800 lg:text-3xl">
            {course.title}
          </h1>
          {course.description && (
            <p className="mt-2 max-w-3xl text-sm text-slate-500">
              {course.description}
            </p>
          )}

          <nav
            aria-label="Course sections"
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
          <h2 className="text-xl font-bold text-slate-800">Edit course</h2>
          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Course code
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
                Course title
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
            <ModalActions
              onCancel={() => setEditing(false)}
              submitLabel="Save changes"
              loading={saving}
            />
          </form>
        </ModalShell>
      )}
    </div>
  );
}
