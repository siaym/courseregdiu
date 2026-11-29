"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Home,
  BookOpen,
  FileText,
  User,
  Users,
  Clock,
  Headphones,
  ShieldCheck,
  Layers,
  Mail,
  UserCheck,
  FileSpreadsheet,
  GitBranch,
  Calendar,
  ScrollText,
  Settings,
  GraduationCap,
} from "lucide-react";
import { DiuLogo } from "@/components/brand/diu-logo";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UserRole } from "@/types/database";

export interface SidebarProps {
  role?: UserRole;
  isOpen?: boolean;
  onClose?: () => void;
}

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  badge?: string | number;
}

export function Sidebar({ role, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");
  const isAdvisorRoute = pathname.startsWith("/advisor");
  const [helpOpen, setHelpOpen] = React.useState(false);

  const studentLinks: NavItem[] = [
    { title: "Home", href: "/dashboard", icon: Home },
    { title: "Course Registration", href: "/courses", icon: BookOpen },
    { title: "Application Status", href: "/student/tracking", icon: FileText },
    { title: "Academic History", href: "/student/history", icon: GraduationCap },
    { title: "Profile", href: "/student/profile", icon: User },
  ];

  const advisorLinks: NavItem[] = [
    { title: "Dashboard", href: "/advisor", icon: Home },
    { title: "Application Center", href: "/advisor/queue", icon: FileText },
    { title: "My Assigned Students", href: "/advisor/students", icon: Users },
    { title: "Review History", href: "/advisor/history", icon: Clock },
    { title: "Profile", href: "/advisor/profile", icon: User },
  ];

  const adminLinks: NavItem[] = [
    { title: "Overview", href: "/admin", icon: Home },
    { title: "Registrations", href: "/admin/registrations", icon: FileText },
    { title: "Advisor Management", href: "/admin/advisors", icon: UserCheck },
    { title: "Student Assignments", href: "/admin/assignments", icon: GitBranch },
    { title: "Advisor Roster Import", href: "/admin/import", icon: FileSpreadsheet },
    { title: "Batch Management", href: "/admin/batches", icon: Users },
    { title: "Curriculum Management", href: "/admin/curriculum", icon: Layers },
    { title: "Payment Clearance", href: "/admin/payments", icon: ShieldCheck },
    { title: "Email Authorization", href: "/admin/emails", icon: Mail },
    { title: "Semester Management", href: "/admin/semesters", icon: Calendar },
    { title: "Audit Logs", href: "/admin/audit", icon: ScrollText },
    { title: "System Settings", href: "/admin/settings", icon: Settings },
  ];

  const links =
    isAdminRoute || role === "admin"
      ? adminLinks
      : isAdvisorRoute || role === "advisor" || role === "department_head"
      ? advisorLinks
      : studentLinks;

  const homeHref =
    isAdminRoute || role === "admin"
      ? "/admin"
      : isAdvisorRoute || role === "advisor" || role === "department_head"
      ? "/advisor"
      : "/dashboard";

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          "fixed top-0 bottom-0 left-0 z-40 w-60 border-r border-[#1c263c] bg-[#090d16] flex flex-col justify-between p-5 overflow-y-auto transition-transform duration-200 ease-in-out lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Top: Logo & Navigation */}
        <div className="space-y-6">
          {/* DIU Brand Logo */}
          <Link href={homeHref} className="flex items-center gap-3 group" onClick={onClose}>
            <DiuLogo className="h-9 w-9 shrink-0" />
            <div className="leading-tight">
              <div className="text-xs font-bold text-white tracking-tight group-hover:text-emerald-400 transition-colors">
                DIU Portal
              </div>
              <div className="text-[11px] text-[#8e9db2]">Course Registration</div>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="space-y-1" aria-label="Portal Navigation">
            {links.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href === "/advisor" && pathname === "/advisor/dashboard") ||
                (item.href === "/dashboard" && pathname === "/");

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-xl transition-colors",
                    isActive
                      ? "bg-[#172136] text-white shadow-xs border border-[#263552]/70"
                      : "text-[#8e9db2] hover:text-white hover:bg-[#121827]"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-emerald-400" : "text-[#8e9db2]"
                    )}
                  />
                  <span className="flex-1 truncate">{item.title}</span>
                  {item.badge !== undefined && (
                    <span className="h-5 w-5 rounded-full bg-rose-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom: Interactive Support Modal Trigger */}
        <div className="pt-4 border-t border-[#1c263c]/60">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-full flex items-center gap-3 p-2.5 rounded-xl text-left text-xs text-[#8e9db2] hover:text-white hover:bg-[#121827] transition-colors cursor-pointer"
          >
            <Headphones className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] text-[#8e9db2]">Need help?</span>
              <span className="text-[11px] font-medium text-slate-200">
                {isAdvisorRoute || isAdminRoute ? "Registrar & IT Support" : "Advising & Support"}
              </span>
            </div>
          </button>
        </div>
      </aside>

      {/* Support Dialog */}
      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)}>
        <DialogContent className="bg-[#121827] border-[#1c263c] text-slate-100 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">
              DIU Registration Support
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8e9db2]">
              Official university channels for advising, tuition clearance, and account access.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs pt-2">
            <div className="p-3.5 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1">
              <div className="font-semibold text-white">Academic Advising</div>
              <p className="text-[#8e9db2]">
                For prerequisite waivers, section capacity overrides, or course selection guidance, contact your assigned faculty advisor directly from your Dashboard.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1">
              <div className="font-semibold text-white">Accounts & Tuition Clearance</div>
              <p className="text-[#8e9db2]">
                Tuition clearance updates are verified by the DIU Accounts Office. Keep your payment receipt ready if your status shows Awaiting Verification.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1">
              <div className="font-semibold text-white">IT & Institutional Email Helpdesk</div>
              <p className="text-[#8e9db2]">
                Daffodil Smart City, Birulia, Savar, Dhaka-1216 •{" "}
                <span className="font-mono text-emerald-400">registrar@daffodilvarsity.edu.bd</span>
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
