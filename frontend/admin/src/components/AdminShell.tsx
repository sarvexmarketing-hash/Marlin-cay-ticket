"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PhoneCall,
  QrCode,
  Sun,
  TicketCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  perm?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard, perm: "reports:read" },
  { label: "Manual Bookings", href: "/bookings", icon: TicketCheck, perm: "bookings:read" },
  { label: "Pass Enquiries", href: "/enquiries", icon: PhoneCall, perm: "bookings:read" },
  { label: "QR Scanner", href: "/scanner", icon: QrCode, perm: "scanner:scan" },
  { label: "Events & Passes", href: "/events", icon: CalendarDays, perm: "events:read" },
  { label: "Live Entry", href: "/live-entry", icon: Activity, perm: "entry:read" },
  { label: "Notifications", href: "/notifications", icon: Bell, perm: "notifications:read" },
  { label: "Reports", href: "/reports", icon: BarChart3, perm: "reports:read" },
  { label: "Users & RBAC", href: "/users", icon: Users, perm: "users:read" },
  { label: "Audit Logs", href: "/audit-logs", icon: FileClock, perm: "audit:read" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading, theme, toggleTheme, hasPermission, logout } = useAuth();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [newEnquiryCount, setNewEnquiryCount] = useState<number>(0);

  useEffect(() => {
    if (!user || !hasPermission("bookings:read")) return;
    let active = true;
    apiFetch<{ new_count: number }>("/enquiries")
      .then((res) => {
        if (active) setNewEnquiryCount(res.new_count || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, pathname, hasPermission]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#090B10]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Loading Marlin Cay Console...
          </p>
        </div>
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter((i) => !i.perm || hasPermission(i.perm));

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-white/10">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-white dark:border-white/20">
            <img
              src="/admin/images/marlin-cay-logo.png"
              alt="Marlin Cay Logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Marlin Cay
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-600 dark:text-brand-500">
              Admin Console
            </p>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-brand-500/15 text-brand-600 dark:bg-brand-500/15 dark:text-brand-500"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.href === "/enquiries" && newEnquiryCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                    {newEnquiryCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 dark:border-white/10">
        <div className="rounded-xl border border-slate-200 bg-slate-100/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {user.full_name}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {user.email}
          </p>
          <span className="mt-2 inline-block rounded-md bg-brand-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-500">
            {user.role_display_name}
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600 dark:border-white/10 dark:text-slate-300 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-[#090B10]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white dark:border-white/10 dark:bg-[#0E1118] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#0E1118]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-white/10 dark:bg-[#0E1118]/90 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 dark:border-white/10 dark:text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900 dark:text-white">
              Event Ticketing &amp; QR Operations
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-brand-500" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-700" />
                  Dark
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
