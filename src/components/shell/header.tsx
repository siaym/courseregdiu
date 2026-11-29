"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  Bell,
  GraduationCap,
  UserCheck,
  ShieldCheck,
  LogOut,
  User as UserIcon,
  ChevronDown,
  FileText,
  BookOpen,
  Calendar,
} from "lucide-react";
import { clearSession } from "@/app/login/actions";
import type { UserRole } from "@/types/database";

export interface HeaderProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  activeSemesterLabel?: string;
  user?: {
    email?: string | null;
    user_metadata?: {
      full_name?: string;
      avatar_url?: string;
    };
  } | null;
  profile?: {
    full_name?: string;
    role?: UserRole;
    diu_id?: string | null;
    department_code?: string | null;
    avatar_url?: string | null;
  } | null;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getRoleLabel(role?: UserRole): string {
  switch (role) {
    case "admin":
      return "Registrar / Admin";
    case "department_head":
      return "Department Head";
    case "advisor":
      return "Faculty Advisor";
    default:
      return "Student";
  }
}

export function Header({
  onToggleSidebar,
  isSidebarOpen,
  activeSemesterLabel = "Active Term",
  user,
  profile,
}: HeaderProps) {
  const pathname = usePathname();
  const role = profile?.role || "student";
  const isAdminRoute = pathname?.startsWith("/admin") || role === "admin";
  const isAdvisorRoute =
    pathname?.startsWith("/advisor") || role === "advisor" || role === "department_head";

  const [notifOpen, setNotifOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const notifRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email || "DIU Member";
  const initials = getInitials(displayName, user?.email);
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;
  const profileHref = isAdminRoute
    ? "/admin/settings"
    : isAdvisorRoute
    ? "/advisor/profile"
    : "/student/profile";

  const portalBadge = isAdminRoute
    ? { label: "Administration", icon: ShieldCheck, color: "text-purple-400" }
    : isAdvisorRoute
    ? { label: "Advisor Portal", icon: UserCheck, color: "text-blue-400" }
    : { label: "Student Portal", icon: GraduationCap, color: "text-emerald-400" };

  const PortalIcon = portalBadge.icon;

  const quickLinks = isAdminRoute
    ? [
        { title: "Payment Clearances", desc: "Verify student tuition clearances", href: "/admin/payments", icon: ShieldCheck },
        { title: "Email Authorizations", desc: "Manage institutional & personal email access", href: "/admin/emails", icon: FileText },
        { title: "Semester Management", desc: "Configure active registration windows", href: "/admin/semesters", icon: Calendar },
      ]
    : isAdvisorRoute
    ? [
        { title: "Application Center", desc: "Review pending student advising slips", href: "/advisor/queue", icon: FileText },
        { title: "My Assigned Students", desc: "View assigned cohort roster & contacts", href: "/advisor/students", icon: UserCheck },
        { title: "Review History", desc: "Inspect signed determinations & remarks", href: "/advisor/history", icon: Calendar },
      ]
    : [
        { title: "Course Registration", desc: "Select sections & submit advising slip", href: "/courses", icon: BookOpen },
        { title: "Application Status", desc: "Track advisor review & clearance", href: "/student/tracking", icon: FileText },
        { title: "Academic History", desc: "Completed terms & CGPA summary", href: "/student/history", icon: GraduationCap },
      ];

  return (
    <header className="sticky top-0 z-30 w-full bg-[#0b0f19]/85 backdrop-blur-md border-b border-[#1c263c]/70">
      <div className="flex h-16 items-center justify-between px-4 sm:px-8 gap-3">
        {/* Left: Mobile hamburger + Portal Tag */}
        <div className="flex items-center gap-3 min-w-0">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="inline-flex items-center justify-center p-2 rounded-xl text-[#8e9db2] hover:text-white hover:bg-[#121827] lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {isSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#121827] border border-[#1c263c] text-xs text-slate-200 truncate">
            <PortalIcon className={`h-3.5 w-3.5 shrink-0 ${portalBadge.color}`} />
            <span className="font-semibold tracking-tight">{portalBadge.label}</span>
            <span className="text-[#475569] hidden sm:inline">•</span>
            <span className="text-[#8e9db2] font-mono text-[11px] hidden sm:inline truncate">
              {activeSemesterLabel}
            </span>
          </div>
        </div>

        {/* Right side: Quick Notifications + User Profile Menu */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Notification / Quick Shortcuts Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              className="relative p-2 rounded-xl text-slate-300 hover:text-white hover:bg-[#121827] border border-transparent hover:border-[#1c263c] transition-colors cursor-pointer"
              aria-label="Portal shortcuts and notifications"
              aria-expanded={notifOpen}
            >
              <Bell className="h-4.5 w-4.5" />
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#121827] border border-[#1c263c] shadow-2xl p-2 z-50">
                <div className="px-3 py-2 border-b border-[#1c263c]">
                  <div className="text-xs font-semibold text-white">Quick Workspace Navigation</div>
                  <div className="text-[11px] text-[#8e9db2]">{activeSemesterLabel}</div>
                </div>
                <div className="py-1 space-y-0.5">
                  {quickLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setNotifOpen(false)}
                        className="flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-[#172136] transition-colors"
                      >
                        <Icon className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-medium text-white">{item.title}</div>
                          <div className="text-[11px] text-[#8e9db2]">{item.desc}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* User Profile Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-[#121827] hover:bg-[#172136] border border-[#1c263c] transition-colors cursor-pointer"
              aria-expanded={menuOpen}
              aria-label="User account menu"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-7 w-7 rounded-full object-cover border border-[#2c3b59]"
                />
              ) : (
                <div className="h-7 w-7 rounded-full bg-[#008764] flex items-center justify-center text-white font-semibold text-xs select-none">
                  {initials}
                </div>
              )}
              <div className="hidden md:flex flex-col items-start leading-tight text-left">
                <span className="text-xs font-semibold text-white max-w-[140px] truncate">
                  {displayName}
                </span>
                <span className="text-[10px] text-[#8e9db2]">
                  {profile?.diu_id ? `${profile.diu_id}` : getRoleLabel(role)}
                </span>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#8e9db2] hidden sm:block" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#121827] border border-[#1c263c] shadow-2xl p-2 z-50">
                <div className="px-3 py-2 border-b border-[#1c263c] space-y-0.5">
                  <div className="text-xs font-semibold text-white truncate">{displayName}</div>
                  {user?.email && (
                    <div className="text-[11px] text-[#8e9db2] truncate font-mono">{user.email}</div>
                  )}
                  <div className="pt-1 flex items-center gap-1.5">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#172136] border border-[#263552] text-emerald-400">
                      {getRoleLabel(role)}
                    </span>
                    {profile?.department_code && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#0b0f19] border border-[#1c263c] text-slate-300">
                        {profile.department_code}
                      </span>
                    )}
                  </div>
                </div>

                <div className="py-1 space-y-0.5">
                  <Link
                    href={profileHref}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:text-white hover:bg-[#172136] transition-colors"
                  >
                    <UserIcon className="h-3.5 w-3.5 text-[#8e9db2]" />
                    <span>My Profile</span>
                  </Link>

                  <form action={clearSession}>
                    <button
                      type="submit"
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 transition-colors cursor-pointer text-left"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
