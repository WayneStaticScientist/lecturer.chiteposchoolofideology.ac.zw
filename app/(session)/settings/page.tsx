"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BellOff,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  MonitorPlay,
  RefreshCw,
  Shield,
  Smartphone,
  Tablet,
  User,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  changeMyPassword,
  getAuthMe,
  getMySessions,
  revokeMySession,
  revokeOtherSessions,
  updateLivePreferences,
  updateMyProfile,
} from "@/services/api";
import {
  DEFAULT_LIVE_PREFS,
  LiveChatPreferences,
  readCachedLivePreferences,
  writeCachedLivePreferences,
} from "@/components/live/live-chat-codec";

interface UserProfile {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  roles: string[];
  preferences?: Partial<LiveChatPreferences>;
  createdAt?: string | null;
}

interface SessionItem {
  sessionId: string;
  deviceLabel: string;
  browser: string;
  os: string;
  deviceType: "desktop" | "mobile" | "tablet" | "other";
  ipAddress: string;
  origin: string;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  isCurrent: boolean;
}

function DeviceIcon({ type }: { type: SessionItem["deviceType"] }) {
  if (type === "mobile") return <Smartphone size={20} />;
  if (type === "tablet") return <Tablet size={20} />;
  return <Laptop size={20} />;
}

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LecturerSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [recentEnded, setRecentEnded] = useState<SessionItem[]>([]);

  const [profileForm, setProfileForm] = useState({ firstName: "", lastName: "" });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    revokeOtherSessions: true,
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [refreshingSessions, setRefreshingSessions] = useState(false);

  const [livePrefs, setLivePrefs] = useState<LiveChatPreferences>(DEFAULT_LIVE_PREFS);
  const [savingLivePrefs, setSavingLivePrefs] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLivePrefs(readCachedLivePreferences());
    try {
      const [meRes, sessRes] = await Promise.all([getAuthMe(), getMySessions()]);
      const u = meRes.user as UserProfile;
      setUser(u);
      setProfileForm({
        firstName: u?.firstName ?? "",
        lastName: u?.lastName ?? "",
      });
      if (u?.preferences) {
        const nextPrefs: LiveChatPreferences = {
          disableLiveChatPopupsInPresentation: Boolean(
            u.preferences.disableLiveChatPopupsInPresentation,
          ),
          notifyOnLiveMentionDuringPresentation:
            u.preferences.notifyOnLiveMentionDuringPresentation !== false,
        };
        setLivePrefs(nextPrefs);
        writeCachedLivePreferences(nextPrefs);
      }
      setSessions(sessRes.sessions || []);
      setRecentEnded(sessRes.recentEnded || []);
    } catch {
      toast.error("Failed to load account settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const reloadSessions = async () => {
    setRefreshingSessions(true);
    try {
      const sessRes = await getMySessions();
      setSessions(sessRes.sessions || []);
      setRecentEnded(sessRes.recentEnded || []);
    } catch {
      toast.error("Failed to refresh sessions");
    } finally {
      setRefreshingSessions(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await updateMyProfile({
        firstName: profileForm.firstName.trim(),
        lastName: profileForm.lastName.trim(),
      });
      if (res.user) setUser((prev) => ({ ...(prev ?? res.user), ...res.user }));
      toast.success("Profile updated");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error(axiosErr.response?.data?.error || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleLivePref = async (
    key: keyof LiveChatPreferences,
    value: boolean,
  ) => {
    const previous = livePrefs;
    const optimistic: LiveChatPreferences = { ...livePrefs, [key]: value };
    setLivePrefs(optimistic);
    writeCachedLivePreferences(optimistic);
    setSavingLivePrefs(true);
    try {
      const res = await updateLivePreferences({ [key]: value });
      if (res?.preferences) {
        setLivePrefs(res.preferences);
        writeCachedLivePreferences(res.preferences);
      }
      toast.success("Live presentation preferences saved");
    } catch {
      setLivePrefs(previous);
      writeCachedLivePreferences(previous);
      toast.error("Failed to update live presentation preference");
    } finally {
      setSavingLivePrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (passwordForm.newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changeMyPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        revokeOtherSessions: passwordForm.revokeOtherSessions,
      });
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
        revokeOtherSessions: passwordForm.revokeOtherSessions,
      });
      const note =
        res.revokedOtherCount > 0
          ? ` Password updated and ${res.revokedOtherCount} other session(s) signed out.`
          : " Password updated.";
      setPasswordSuccess(note.trim());
      toast.success("Password updated");
      await reloadSessions();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      setPasswordError(
        axiosErr.response?.data?.error || "Failed to change password.",
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (session: SessionItem) => {
    if (
      session.isCurrent &&
      !confirm("This is your current device. Logging it out will sign you out now.")
    ) {
      return;
    }
    setRevokingId(session.sessionId);
    try {
      const res = await revokeMySession(session.sessionId);
      if (res.revokedCurrent) {
        window.location.href = "/login";
        return;
      }
      toast.success(`Signed out "${session.deviceLabel}"`);
      await reloadSessions();
    } catch {
      toast.error("Failed to sign out device");
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    try {
      const res = await revokeOtherSessions();
      toast.success(res.message || "Signed out other devices");
      await reloadSessions();
    } catch {
      toast.error("Failed to sign out other devices");
    } finally {
      setRevokingOthers(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50">
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
      </div>
    );
  }

  const otherActiveCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 lg:p-10">
      <div className="mx-auto max-w-4xl space-y-8 pb-16">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Account
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-800">
            Settings & Security
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your lecturer profile, update your password, and monitor logged-in devices.
          </p>
        </header>

        {/* Profile */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <User size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Profile details</h2>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(user?.roles ?? []).map((r) => (
                <span
                  key={r}
                  className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-700"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  First name
                </label>
                <input
                  required
                  value={profileForm.firstName}
                  onChange={(e) =>
                    setProfileForm((f) => ({ ...f, firstName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Last name
                </label>
                <input
                  required
                  value={profileForm.lastName}
                  onChange={(e) =>
                    setProfileForm((f) => ({ ...f, lastName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
              >
                {savingProfile && <Loader2 size={15} className="animate-spin" />}
                Save profile
              </button>
            </div>
          </form>
        </section>

        {/* Live Lecture & Presentation Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <MonitorPlay size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Live lecture & presentation popups
                </h2>
                <p className="text-xs text-slate-500">
                  Control floating live chat notifications during presentations.
                </p>
              </div>
            </div>
            {savingLivePrefs && <Loader2 size={16} className="animate-spin text-primary" />}
          </div>

          <div className="mt-5 space-y-4">
            <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer hover:bg-slate-50">
              <div className="flex items-start gap-3">
                <BellOff size={18} className="mt-0.5 shrink-0 text-slate-500" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Disable live chat message popups during presentations
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Stops floating pop-out message cards while Presentation view is active.
                    Unread counts remain visible on the chat button.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={livePrefs.disableLiveChatPopupsInPresentation}
                onChange={(e) =>
                  void handleToggleLivePref(
                    "disableLiveChatPopupsInPresentation",
                    e.target.checked,
                  )
                }
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-primary focus:ring-primary"
              />
            </label>

            <label
              className={`flex items-start justify-between gap-4 rounded-xl border p-4 transition ${
                livePrefs.disableLiveChatPopupsInPresentation
                  ? "border-slate-200 bg-white cursor-pointer hover:bg-slate-50"
                  : "border-slate-100 bg-slate-50/40 opacity-60 cursor-not-allowed"
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Still show alert popup when someone @tags me
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Allows urgent mention popups to break through even when presentation popups are muted.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!livePrefs.disableLiveChatPopupsInPresentation}
                checked={livePrefs.notifyOnLiveMentionDuringPresentation}
                onChange={(e) =>
                  void handleToggleLivePref(
                    "notifyOnLiveMentionDuringPresentation",
                    e.target.checked,
                  )
                }
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-primary focus:ring-primary disabled:cursor-not-allowed"
              />
            </label>
          </div>
        </section>

        {/* Change Password */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <KeyRound size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">Change password</h2>
              <p className="text-xs text-slate-500">
                Use a strong password at least 6 characters long.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            {passwordError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {passwordError}
              </p>
            )}
            {passwordSuccess && (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 size={15} />
                {passwordSuccess}
              </p>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Current password
              </label>
              <div className="relative">
                <input
                  required
                  type={showCurrentPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={passwordForm.currentPassword}
                  onChange={(e) =>
                    setPasswordForm((f) => ({
                      ...f,
                      currentPassword: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  New password
                </label>
                <div className="relative">
                  <input
                    required
                    minLength={6}
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    value={passwordForm.newPassword}
                    onChange={(e) =>
                      setPasswordForm((f) => ({
                        ...f,
                        newPassword: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Confirm new password
                </label>
                <input
                  required
                  minLength={6}
                  type={showNewPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((f) => ({
                      ...f,
                      confirmPassword: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={passwordForm.revokeOtherSessions}
                onChange={(e) =>
                  setPasswordForm((f) => ({
                    ...f,
                    revokeOtherSessions: e.target.checked,
                  }))
                }
              />
              Sign out of all other logged-in devices after changing password
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
              >
                {savingPassword && <Loader2 size={15} className="animate-spin" />}
                Update password
              </button>
            </div>
          </form>
        </section>

        {/* Active Sessions & Devices */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Shield size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Active sessions & devices
                </h2>
                <p className="text-xs text-slate-500">
                  {sessions.length} active session{sessions.length === 1 ? "" : "s"} currently signed into your account.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void reloadSessions()}
                disabled={refreshingSessions}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw
                  size={13}
                  className={refreshingSessions ? "animate-spin" : ""}
                />
                Refresh
              </button>
              {otherActiveCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRevokeOthers()}
                  disabled={revokingOthers}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  <LogOut size={13} />
                  Sign out other devices ({otherActiveCount})
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {sessions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No tracked active sessions yet. Sign in again to register this browser session.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.sessionId}
                  className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    s.isCurrent
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        s.isCurrent
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <DeviceIcon type={s.deviceType} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-slate-800">{s.deviceLabel}</p>
                        {s.isCurrent && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            This device
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        {s.ipAddress && <span>IP: {s.ipAddress}</span>}
                        {s.origin && (
                          <span className="inline-flex items-center gap-1">
                            <Globe size={11} />
                            {s.origin}
                          </span>
                        )}
                        <span>Last active: {formatDateTime(s.lastActiveAt)}</span>
                        <span>Signed in: {formatDateTime(s.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={revokingId === s.sessionId}
                    onClick={() => void handleRevokeSession(s)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <LogOut size={13} />
                    {revokingId === s.sessionId ? "Logging out..." : "Log out"}
                  </button>
                </div>
              ))
            )}
          </div>

          {recentEnded.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Recently ended sessions
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs text-slate-500">
                {recentEnded.map((s) => (
                  <li
                    key={s.sessionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="font-medium text-slate-700">
                      {s.deviceLabel} {s.ipAddress ? `· ${s.ipAddress}` : ""}
                    </span>
                    <span>Ended {formatDateTime(s.revokedAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
