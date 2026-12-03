"use client";

import React, { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, Search, User } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import LecturerSideBar from "@/components/layouts/lecturer-sidebar";
import NotificationBell from "@/components/notifications/NotificationBell";
import PushPermissionBanner from "@/components/notifications/PushPermissionBanner";
import { getLecturerDashboard } from "@/services/api";

export default function SessionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("chitepo_lecturer_sidebar_expanded");
      if (saved === "false") setIsSidebarExpanded(false);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const handleSetSidebarExpanded = (next: boolean) => {
    setIsSidebarExpanded(next);
    try {
      window.localStorage.setItem("chitepo_lecturer_sidebar_expanded", String(next));
    } catch {
      /* ignore storage errors */
    }
  };
  const [user, setUser] = useState<{
    firstName: string;
    lastName: string;
    role: string;
  } | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const isLiveRoom = /\/courses\/[^/]+\/live\/[^/]+$/.test(pathname ?? "");

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await getLecturerDashboard();
        const roles: string[] =
          res.user?.roles?.length > 0
            ? res.user.roles
            : res.user?.role
              ? [res.user.role]
              : [];

        if (!roles.includes("lecturer")) {
          router.push("/login");
          return;
        }
        setUser(res.user);
      } catch {
        router.push("/login");
      }
    };
    fetchUser();
  }, [router]);

  const displayName = user ? user.firstName : "";
  const fullName = user ? `${user.firstName} ${user.lastName}` : "";

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 font-sans text-slate-800">
      {isMobileSidebarOpen && (
        <div
          role="button"
          tabIndex={0}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm transition-opacity lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              setIsMobileSidebarOpen(false);
            }
          }}
        />
      )}

      {!isLiveRoom && (
        <LecturerSideBar
          isMobileSidebarOpen={isMobileSidebarOpen}
          isSidebarExpanded={isSidebarExpanded}
          setIsMobileSidebarOpen={setIsMobileSidebarOpen}
          setIsSidebarExpanded={handleSetSidebarExpanded}
        />
      )}

      <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        {!isLiveRoom && (
        <header className="z-20 flex h-20 flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 shadow-sm lg:px-10">
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 lg:hidden"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={24} />
            </button>
            <button
              type="button"
              className="hidden rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:inline-flex"
              onClick={() => handleSetSidebarExpanded(!isSidebarExpanded)}
              aria-label={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
              title={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            >
              {isSidebarExpanded ? <PanelLeftClose size={22} /> : <PanelLeftOpen size={22} />}
            </button>
            <h1 className="hidden text-xl font-bold text-slate-800 sm:block md:text-2xl">
              {displayName ? `Welcome, ${displayName}` : "Lecturer portal"}
            </h1>
          </div>

          <div className="flex items-center gap-4 md:gap-6">
            <div className="relative hidden md:block">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                type="search"
                placeholder="Search..."
                className="w-64 rounded-full border-none bg-slate-100 py-2 pl-10 pr-4 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <NotificationBell />
            <div className="hidden h-8 w-px bg-slate-200 md:block" />
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                <User size={20} />
              </div>
              {fullName && (
                <div className="hidden text-left md:block">
                  <p className="text-sm font-semibold leading-tight text-slate-700">
                    {fullName}
                  </p>
                  <p className="text-xs text-slate-500">Lecturer</p>
                </div>
              )}
            </div>
          </div>
        </header>
        )}

        {!isLiveRoom && (
          <PushPermissionBanner />
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      </main>
    </div>
  );
}
