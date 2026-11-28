"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  CheckCheck,
  Loader2,
  MailOpen,
  MessageSquare,
  Sparkles,
} from "lucide-react";

import NotificationDetailModal from "@/components/notifications/NotificationDetailModal";
import {
  FormattedNotificationText,
  formatRelativeTime,
  getCategoryMeta,
  type NotificationItem,
} from "@/components/notifications/notification-utils";
import { registerFcmPushToken } from "@/lib/firebase";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  registerFcmToken,
} from "@/services/api";

const CATEGORY_TABS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "admin_broadcast", label: "Admin Broadcasts" },
  { id: "chat", label: "Student Messages" },
] as const;

export default function LecturerNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [tab, setTab] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [pushStatus, setPushStatus] = useState<string>("default");
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushStatus(Notification.permission);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyNotifications({
        page,
        limit: 15,
        unreadOnly: tab === "unread" ? true : undefined,
        category: tab !== "all" && tab !== "unread" ? tab : undefined,
      });
      setItems(res.notifications ?? []);
      setUnreadCount(res.unreadCount ?? 0);
      setTotal(res.pagination?.total ?? 0);
      setTotalPages(res.pagination?.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [page, tab]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleEnablePush = async () => {
    setEnabling(true);
    try {
      const res = await registerFcmPushToken(registerFcmToken, {
        promptPermission: true,
      });
      setPushStatus(res.status);
    } finally {
      setEnabling(false);
    }
  };

  const handleOpen = async (item: NotificationItem) => {
    setSelected({ ...item, isRead: true });
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await markNotificationRead(item._id);
        window.dispatchEvent(new Event("notifications:refresh"));
      } catch {
        /* ignore */
      }
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllNotificationsRead();
    window.dispatchEvent(new Event("notifications:refresh"));
  };

  const chatCount = items.filter((i) => i.category === "chat").length;

  return (
    <div className="h-full flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-6 pb-16">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-amber-600">
              <Sparkles size={14} />
              Alert Center
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Lecturer Notifications
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              View admin notices, chat room activity, and system updates. Click any
              card to inspect the full message.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {pushStatus === "granted" ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700">
                <BellRing size={14} />
                Push Alerts Active
              </span>
            ) : pushStatus === "denied" ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                Push Blocked in Browser
              </span>
            ) : (
              <button
                type="button"
                disabled={enabling}
                onClick={handleEnablePush}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-50"
              >
                <BellRing size={14} />
                {enabling ? "Enabling..." : "Enable Push Alerts"}
              </button>
            )}

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <CheckCheck size={14} className="text-primary" />
                Mark all read
              </button>
            )}
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Total Alerts</span>
              <Bell size={16} className="text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold text-slate-900">{total}</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-700">
              <span>Unread</span>
              <MailOpen size={16} className="text-amber-600" />
            </div>
            <p className="mt-2 text-3xl font-bold text-amber-800">
              {unreadCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Chat Alerts (Page)</span>
              <MessageSquare size={16} className="text-sky-500" />
            </div>
            <p className="mt-2 text-3xl font-bold text-slate-900">{chatCount}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setPage(1);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Bell className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-semibold text-slate-700">No notifications yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const meta = getCategoryMeta(item.category);
              const Icon = meta.icon;
              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => void handleOpen(item)}
                  className={`group flex w-full items-start gap-4 rounded-2xl border p-5 text-left shadow-sm transition-all hover:border-amber-300 hover:shadow-md ${
                    !item.isRead
                      ? "border-amber-300/80 bg-gradient-to-r from-amber-50/40 via-white to-white"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${meta.iconBg}`}
                  >
                    <Icon size={20} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {item.senderName && (
                          <span className="text-xs font-medium text-slate-500">
                            · {item.senderName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                        {!item.isRead && (
                          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                        )}
                      </div>
                    </div>

                    <h3 className="mt-2 text-base font-bold text-slate-900 group-hover:text-primary">
                      <FormattedNotificationText
                        text={item.title}
                        variant="title"
                      />
                    </h3>

                    <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                      <FormattedNotificationText
                        text={item.summary || item.body}
                        variant="title"
                      />
                    </p>

                    <p className="mt-2 text-xs font-bold text-amber-600">
                      Click to view full message →
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <NotificationDetailModal
        notification={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
