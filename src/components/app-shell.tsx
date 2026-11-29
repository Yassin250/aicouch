"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  FileText,
  Gauge,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Sparkles,
  TrendingUp,
  User,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { BrandLockup, BrandMark } from "@/components/brand";
import { NotificationBell } from "@/components/notification-bell";
import { cn, initials } from "@/lib/utils";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
  exact?: boolean;
};

const STUDENT_NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Learning Hub",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "My Materials", href: "/materials", icon: FileText },
      { label: "AI Coach", href: "/assistant", icon: Sparkles },
      { label: "Profile", href: "/profile", icon: User },
    ],
  },
  {
    section: "Revision & Practice",
    items: [
      { label: "Quizzes", href: "/quizzes", icon: ListChecks },
      { label: "Study Planner", href: "/planner", icon: CalendarDays },
      { label: "Progress", href: "/progress", icon: TrendingUp },
    ],
  },
];

const ADMIN_NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Platform Management",
    items: [
      { label: "Overview", href: "/admin", icon: Gauge, exact: true },
      { label: "Student Accounts", href: "/admin/users", icon: Users },
      { label: "Programmes & Courses", href: "/admin/courses", icon: BookOpen },
      { label: "Profile", href: "/profile", icon: User },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = {
  STUDENT: "Student",
  ADMIN: "Administrator",
};

export function AppShell({
  user,
  aiConfigured,
  children,
}: {
  user: {
    fullName: string;
    email: string;
    role: string;
    programmeName?: string | null;
    yearOfStudy?: number | null;
  };
  aiConfigured: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const subtitle =
    user.role === "STUDENT" && user.programmeName
      ? `${user.programmeName}${user.yearOfStudy ? ` · Year ${user.yearOfStudy}` : ""}`
      : ROLE_LABEL[user.role] ?? "Member";

  const navGroups =
    user.role === "ADMIN" ? ADMIN_NAV : STUDENT_NAV;

  const nav = (
    <nav className="flex flex-1 flex-col gap-7 overflow-y-auto px-3 py-5">
      {navGroups.map((group) => (
        <div key={group.section}>
          <div className="eyebrow mb-2 px-2.5">{group.section}</div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              if (item.soon) {
                return (
                  <li key={item.href}>
                    <span className="flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] text-muted/70">
                      <Icon size={16} strokeWidth={1.9} />
                      <span className="flex-1">{item.label}</span>
                      <span className="chip border-line bg-surface-muted text-[9.5px] text-muted">
                        Soon
                      </span>
                    </span>
                  </li>
                );
              }

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-semibold transition-all duration-150",
                      active
                        ? "bg-mint text-brand-deep shadow-[0_1px_3px_rgba(5,31,32,0.06)] ring-1 ring-sage/40"
                        : "text-muted hover:bg-surface-muted hover:text-ink",
                    )}
                  >
                    {active ? (
                      <span className="absolute top-1/2 left-0 h-5 w-[3.5px] -translate-y-1/2 rounded-r-full bg-brand" />
                    ) : null}
                    <Icon
                      size={18}
                      strokeWidth={active ? 2.3 : 1.9}
                      className={
                        active
                          ? "text-brand-deep"
                          : "text-muted group-hover:text-ink"
                      }
                    />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-line p-3.5">
      <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint text-[12.5px] font-bold text-brand-deep ring-1 ring-sage/40">
          {initials(user.fullName)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[14px] font-bold text-ink">
            {user.fullName}
          </div>
          <div className="truncate text-[12px] font-medium text-muted">
            {subtitle}
          </div>
        </div>
        <button
          onClick={signOut}
          title="Sign out"
          className="rounded-lg p-2 text-muted transition-colors hover:bg-rose-soft hover:text-rose"
        >
          <LogOut size={16} strokeWidth={2} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[258px] shrink-0 flex-col border-r border-line bg-gradient-to-b from-surface via-surface to-surface-muted lg:flex">
        <div className="flex h-16 items-center border-b border-line px-4">
          <Link
            href={user.role === "ADMIN" ? "/admin" : "/dashboard"}
            className="outline-none"
          >
            <BrandLockup
              subtitle={
                user.role === "ADMIN" ? "Admin Portal" : "MKU · Study Coach"
              }
              compact
            />
          </Link>
        </div>
        {nav}
        {footer}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/35 backdrop-blur-[2px] animate-fade"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="animate-rise absolute inset-y-0 left-0 flex w-[268px] flex-col border-r border-line bg-surface">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <BrandLockup
                subtitle={
                  user.role === "ADMIN" ? "Admin Portal" : "MKU · Study Coach"
                }
                compact
              />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-muted hover:bg-surface-muted"
              >
                <X size={18} />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-2 text-ink-soft hover:bg-surface-muted lg:hidden"
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>

          <Link
            href={user.role === "ADMIN" ? "/admin" : "/dashboard"}
            className="lg:hidden"
          >
            <BrandMark size={28} />
          </Link>

          <div className="hidden items-center gap-2 lg:flex">
            <span
              className={cn(
                "chip",
                aiConfigured
                  ? "border-emerald-soft bg-emerald-soft text-emerald"
                  : "border-amber-soft bg-amber-soft text-amber",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  aiConfigured ? "bg-emerald" : "bg-amber",
                )}
              />
              {aiConfigured ? "Live AI connected" : "Offline demo mode"}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* In-app notification centre: study reminders that fell due while
                the student was on any page. Students only — an administrator
                has no study reminders. */}
            {user.role === "STUDENT" ? <NotificationBell /> : null}

            {user.role === "STUDENT" ? (
              <Link
                href="/assistant"
                className="btn btn-subtle hidden text-[13px] sm:inline-flex"
              >
                <Sparkles size={14} />
                Ask the coach
              </Link>
            ) : (
              <Link
                href="/admin/courses"
                className="btn btn-subtle hidden text-[13px] sm:inline-flex"
              >
                <BookOpen size={14} />
                Manage courses
              </Link>
            )}

            <div className="relative">
              <button
                onClick={() => setMenuOpen((open) => !open)}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface py-1 pr-2 pl-1 text-[13px] font-medium text-ink-soft transition-colors hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-soft text-[11px] font-semibold text-brand-dark">
                  {initials(user.fullName)}
                </span>
                <span className="hidden max-w-[120px] truncate sm:block">
                  {user.fullName.split(" ")[0]}
                </span>
                <ChevronDown size={14} className="text-muted" />
              </button>

              {menuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="animate-rise absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-lg shadow-ink/5">
                    <div className="border-b border-line px-3.5 py-3">
                      <div className="truncate text-[13px] font-medium text-ink">
                        {user.fullName}
                      </div>
                      <div className="truncate text-[11.5px] text-muted">
                        {user.email}
                      </div>
                      <div className="mt-1.5 chip border-brand-ring bg-brand-soft text-brand-dark">
                        {ROLE_LABEL[user.role] ?? user.role}
                      </div>
                    </div>
                    <button
                      onClick={signOut}
                      className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-surface-muted hover:text-rose"
                    >
                      <LogOut size={14} />
                      Sign out
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
