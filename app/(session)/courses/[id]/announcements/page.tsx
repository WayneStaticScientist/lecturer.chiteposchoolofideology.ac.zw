"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, Megaphone, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

import {
  inputClass,
  ModalActions,
  ModalShell,
} from "@/components/courses/lecturer-modals";
import {
  createCourseAnnouncement,
  deleteCourseAnnouncement,
  getCourseAnnouncements,
  updateCourseAnnouncement,
} from "@/services/api";

interface AnnouncementItem {
  _id: string;
  title: string;
  message: string;
  pinned: boolean;
  createdAt: string;
  lecturerId?: { firstName?: string; lastName?: string; email?: string } | null;
}

export default function CourseAnnouncementsPage() {
  const { id: courseId } = useParams<{ id: string }>();

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AnnouncementItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: "", message: "", pinned: false });

  const load = async () => {
    try {
      setLoading(true);
      const res = await getCourseAnnouncements(courseId);
      setAnnouncements(res.announcements || []);
    } catch {
      toast.error("Failed to load announcements");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) void load();
  }, [courseId]);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: "", message: "", pinned: false });
    setModalOpen(true);
  };

  const openEdit = (item: AnnouncementItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      message: item.message,
      pinned: Boolean(item.pinned),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        message: form.message.trim(),
        pinned: form.pinned,
      };
      if (editing) {
        await updateCourseAnnouncement(editing._id, payload);
        toast.success("Announcement updated");
      } else {
        await createCourseAnnouncement(courseId, payload);
        toast.success("Announcement posted");
      }
      setModalOpen(false);
      void load();
    } catch {
      toast.error("Failed to save announcement");
    } finally {
      setSaving(false);
    }
  };

  const togglePin = async (item: AnnouncementItem) => {
    try {
      await updateCourseAnnouncement(item._id, { pinned: !item.pinned });
      void load();
    } catch {
      toast.error("Failed to update pin");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this announcement?")) return;
    try {
      await deleteCourseAnnouncement(id);
      toast.success("Announcement deleted");
      void load();
    } catch {
      toast.error("Failed to delete announcement");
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
              <Megaphone size={22} className="text-primary" />
              Course announcements
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Post notices, schedule reminders, or reading guidance visible to all students in this course.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
          >
            <Plus size={18} />
            Post announcement
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
            No announcements yet.
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <article
                key={a._id}
                className={`rounded-xl border p-5 ${
                  a.pinned
                    ? "border-primary/30 bg-primary/5"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {a.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          <Pin size={10} />
                          Pinned
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-800">
                      {a.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void togglePin(a)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        a.pinned
                          ? "border-primary/40 bg-white text-primary"
                          : "border-slate-200 bg-white text-slate-600 hover:border-primary/40"
                      }`}
                    >
                      {a.pinned ? "Unpin" : "Pin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-primary"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a._id)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-500 hover:border-rose-300"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {a.message}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {modalOpen && (
        <ModalShell onClose={() => !saving && setModalOpen(false)}>
          <h2 className="text-xl font-bold text-slate-800">
            {editing ? "Edit announcement" : "New announcement"}
          </h2>
          <form onSubmit={handleSave} className="mt-5 space-y-4">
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
                Message
              </label>
              <textarea
                required
                rows={4}
                value={form.message}
                onChange={(e) =>
                  setForm((f) => ({ ...f, message: e.target.value }))
                }
                className={`${inputClass} resize-none`}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pinned: e.target.checked }))
                }
              />
              Pin announcement at top
            </label>
            <ModalActions
              onCancel={() => setModalOpen(false)}
              submitLabel={editing ? "Save changes" : "Post"}
              loading={saving}
            />
          </form>
        </ModalShell>
      )}
    </div>
  );
}
