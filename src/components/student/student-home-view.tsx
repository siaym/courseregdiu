"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  ArrowRight,
  AlertCircle,
  User as UserIcon,
  Mail,
  Info,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Phone,
  MapPin,
  Calendar,
  GraduationCap,
  FileText,
} from "lucide-react";
import type { Database, RegistrationStatus } from "@/types/database";
import type { PaymentClearanceRecord } from "@/lib/payment/payment-service";

export interface AssignedAdvisorSummary {
  fullName: string;
  designation?: string | null;
  email: string;
  phone?: string | null;
  departmentCode: string | null;
  roomNumber: string | null;
  schedule?: string | null;
}

interface StudentHomeViewProps {
  profile?: Database["public"]["Tables"]["profiles"]["Row"];
  paymentClearance?: PaymentClearanceRecord | null;
  assignedAdvisor?: AssignedAdvisorSummary | null;
  activeSemesterLabel?: string;
  registrationWindowLabel?: string;
  registrationStatus?: RegistrationStatus | "not_submitted";
}

export function StudentHomeView({
  profile,
  paymentClearance,
  assignedAdvisor = null,
  activeSemesterLabel = "No Active Semester",
  registrationWindowLabel = "Schedule pending",
  registrationStatus = "not_submitted",
}: StudentHomeViewProps) {
  const [showInfoModal, setShowInfoModal] = React.useState(false);

  const isApproved = registrationStatus === "approved";
  const isPendingAdvisor = registrationStatus === "pending_advisor";
  const isRejected = registrationStatus === "rejected";
  const isPaid = paymentClearance?.status === "cleared";

  const ctaConfig = isApproved
    ? {
        href: "/student/tracking",
        label: "View Advising Slip",
        pill: "Enrolled",
        pillClass: "bg-[#062822] border-[#064e3b] text-[#10b981]",
        dotClass: "bg-[#10b981]",
        subtitle: "Your registration is officially approved for this semester.",
      }
    : isPendingAdvisor
    ? {
        href: "/student/tracking",
        label: "Track Application",
        pill: "Under Advisor Review",
        pillClass: "bg-[#0c223d] border-[#0369a1] text-[#38bdf8]",
        dotClass: "bg-[#38bdf8]",
        subtitle: "Your advising slip has been submitted and is awaiting advisor review.",
      }
    : isRejected
    ? {
        href: "/courses",
        label: "Revise & Resubmit",
        pill: "Revisions Requested",
        pillClass: "bg-[#2e1014] border-[#881337] text-[#fb7185]",
        dotClass: "bg-[#fb7185]",
        subtitle: "Your advisor requested changes to your advising slip. Review remarks and resubmit.",
      }
    : {
        href: "/courses",
        label: registrationStatus === "draft" ? "Continue Registration" : "Start Registration",
        pill: "Registration Open",
        pillClass: "bg-[#062822] border-[#064e3b] text-[#10b981]",
        dotClass: "bg-[#10b981]",
        subtitle: "Select your courses and preferred sections for this semester.",
      };

  const progressSteps = [
    {
      label: "Tuition Clearance",
      done: isPaid,
      active: !isPaid,
    },
    {
      label: "Course Selection",
      done: isPendingAdvisor || isApproved,
      active: !isPendingAdvisor && !isApproved,
    },
    {
      label: "Advisor Review",
      done: isApproved,
      active: isPendingAdvisor || isRejected,
    },
    {
      label: "Officially Enrolled",
      done: isApproved,
      active: false,
    },
  ];

  return (
    <div className="space-y-6 text-slate-100 max-w-5xl mx-auto py-2">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome back{profile?.full_name ? `, ${profile.full_name}` : ""}
          </h1>
          <p className="text-sm text-[#8e9db2]">
            {profile?.diu_id ? (
              <>
                ID: <span className="font-mono text-emerald-400 font-semibold">{profile.diu_id}</span>
                {profile.batch ? ` • Batch ${profile.batch}` : ""}
                {profile.department_code ? ` • Dept. of ${profile.department_code}` : ""}
              </>
            ) : (
              "Manage your semester course registration and advising progress."
            )}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#121827] border border-[#1c263c] text-xs font-mono text-slate-200 self-start sm:self-auto">
          <Calendar className="h-3.5 w-3.5 text-emerald-400" />
          <span>{activeSemesterLabel}</span>
        </div>
      </div>

      {/* Registration Progress Stepper */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {progressSteps.map((step, idx) => (
            <div
              key={step.label}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs ${
                step.done
                  ? "bg-[#062822]/60 border-[#064e3b] text-emerald-300"
                  : step.active
                  ? "bg-[#172136] border-[#263552] text-white"
                  : "bg-[#0b0f19]/60 border-[#1c263c] text-[#8e9db2]"
              }`}
            >
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                  step.done
                    ? "bg-[#008764] text-white"
                    : step.active
                    ? "bg-sky-500/20 border border-sky-400 text-sky-300"
                    : "bg-[#121827] border border-[#1c263c] text-[#8e9db2]"
                }`}
              >
                {step.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              <span className="font-medium truncate">{step.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Hero Action Card: Course Registration */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-sm">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-[#1a233a] border border-[#25324d] flex items-center justify-center shrink-0">
            <BookOpen className="h-7 w-7 text-sky-400" />
          </div>

          <div className="space-y-1">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium ${ctaConfig.pillClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${ctaConfig.dotClass}`} />
              <span>{ctaConfig.pill}</span>
            </div>

            <h2 className="text-xl font-bold text-white tracking-tight">
              Course Registration
            </h2>
            <p className="text-xs text-[#8e9db2]">{ctaConfig.subtitle}</p>
          </div>
        </div>

        <div className="shrink-0 self-stretch sm:self-center">
          <Link
            href={ctaConfig.href}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0b0f19] font-semibold text-sm transition-all shadow-sm active:scale-[0.98]"
          >
            <span>{ctaConfig.label}</span>
            <ArrowRight className="h-4 w-4 text-[#0b0f19]" />
          </Link>
        </div>
      </div>

      {/* Three-Column Middle Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Registration Status */}
        <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8e9db2]">Registration Status</span>
            <Link
              href="/student/tracking"
              className="text-xs text-sky-400 hover:text-sky-300 transition-colors"
            >
              Details →
            </Link>
          </div>

          <div className="flex items-start gap-3.5">
            {(registrationStatus === "not_submitted" || registrationStatus === "draft") && (
              <>
                <AlertCircle className="h-9 w-9 text-[#f59e0b] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-[#f59e0b]">
                    {registrationStatus === "draft" ? "Draft Saved" : "Not Submitted"}
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    Select your courses and submit your advising slip for faculty review.
                  </p>
                </div>
              </>
            )}

            {isPendingAdvisor && (
              <>
                <Clock className="h-9 w-9 text-sky-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-sky-400">
                    Pending Advisor Review
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    Your application is queued with your academic advisor for verification.
                  </p>
                </div>
              </>
            )}

            {isRejected && (
              <>
                <AlertCircle className="h-9 w-9 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-rose-400">
                    Revisions Requested
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    Please review your advisor&apos;s feedback and update your course selections.
                  </p>
                </div>
              </>
            )}

            {isApproved && (
              <>
                <CheckCircle2 className="h-9 w-9 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-emerald-400">
                    Officially Approved
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    All course sections enrolled. Your advising slip is finalized.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Card 2: Tuition Accounts Clearance */}
        <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="text-xs font-medium text-[#8e9db2]">Tuition Accounts Status</div>

          <div className="flex items-start gap-3.5">
            {(!paymentClearance || paymentClearance.status === "awaiting_verification") && (
              <>
                <Clock className="h-9 w-9 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-amber-400">
                    Awaiting Verification
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    {paymentClearance?.referenceCode
                      ? `Voucher: ${paymentClearance.referenceCode}`
                      : "Pending Accounts Office verification."}
                  </p>
                </div>
              </>
            )}

            {paymentClearance?.status === "cleared" && (
              <>
                <ShieldCheck className="h-9 w-9 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-emerald-400">
                    Payment Cleared
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    Verified by Accounts
                    {paymentClearance.referenceCode ? ` (${paymentClearance.referenceCode})` : ""}.
                  </p>
                </div>
              </>
            )}

            {paymentClearance?.status === "not_cleared" && (
              <>
                <AlertCircle className="h-9 w-9 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-rose-400">
                    Financial Hold
                  </div>
                  <p className="text-xs text-[#8e9db2] leading-relaxed">
                    Tuition hold active. Please contact the Finance &amp; Accounts Office.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Card 3: Your Advisor */}
        <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="text-xs font-medium text-[#8e9db2]">Your Academic Advisor</div>

          {assignedAdvisor ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#1e293b] border border-[#334155] flex items-center justify-center text-slate-300 shrink-0">
                    <UserIcon className="h-5 w-5 text-slate-300" />
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {assignedAdvisor.fullName}
                    </div>
                    <div className="text-xs text-[#8e9db2] truncate">
                      {[
                        assignedAdvisor.designation,
                        assignedAdvisor.departmentCode
                          ? `Dept. of ${assignedAdvisor.departmentCode}`
                          : "Faculty Advisor",
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </div>
                  </div>
                </div>

                <a
                  href={`mailto:${assignedAdvisor.email}?subject=DIU%20Course%20Registration%20Inquiry`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] border border-[#1e293c] text-white text-xs font-medium transition-colors shrink-0"
                >
                  <Mail className="h-3.5 w-3.5 text-slate-300" />
                  <span>Email</span>
                </a>
              </div>

              <div className="grid grid-cols-1 gap-1.5 pt-2.5 border-t border-[#1c263c] text-xs text-slate-300">
                <div className="flex items-center gap-2 font-mono min-w-0">
                  <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{assignedAdvisor.email}</span>
                </div>
                {assignedAdvisor.phone && (
                  <div className="flex items-center gap-2 font-mono">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <a
                      href={`tel:${assignedAdvisor.phone}`}
                      className="hover:text-white transition-colors"
                    >
                      {assignedAdvisor.phone}
                    </a>
                  </div>
                )}
                {(assignedAdvisor.roomNumber || assignedAdvisor.schedule) && (
                  <div className="flex items-center gap-2 text-[#8e9db2]">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {[
                        assignedAdvisor.roomNumber ? `Room ${assignedAdvisor.roomNumber}` : null,
                        assignedAdvisor.schedule,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-[#1e293b] border border-[#334155] flex items-center justify-center text-slate-400 shrink-0">
                <UserIcon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-200">
                  Assignment Pending
                </div>
                <div className="text-xs text-[#8e9db2]">
                  Your department will assign an advisor for {activeSemesterLabel}.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Student Tools */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/courses"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-sky-400 shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              Course Registration
            </div>
            <div className="text-xs text-[#8e9db2] truncate">
              Select sections &amp; preview routine
            </div>
          </div>
        </Link>

        <Link
          href="/student/tracking"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-emerald-400 shrink-0">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              Application &amp; Slip
            </div>
            <div className="text-xs text-[#8e9db2] truncate">
              Track status &amp; print advising slip
            </div>
          </div>
        </Link>

        <Link
          href="/student/history"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-amber-400 shrink-0">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              Academic History
            </div>
            <div className="text-xs text-[#8e9db2] truncate">
              Completed terms &amp; CGPA summary
            </div>
          </div>
        </Link>
      </div>

      {/* Bottom Card: Important Information */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-start sm:items-center gap-3">
          <Info className="h-5 w-5 text-sky-400 shrink-0 mt-0.5 sm:mt-0" />
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs">
            <span className="font-semibold text-white">Important Information</span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <span className="text-[#8e9db2]">
              Registration window:{" "}
              <strong className="text-slate-200 font-medium">{registrationWindowLabel}</strong> |{" "}
              Current Semester:{" "}
              <strong className="text-slate-200 font-medium">{activeSemesterLabel}</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowInfoModal(true)}
          className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 shrink-0 self-start sm:self-auto cursor-pointer transition-colors"
        >
          <span>View Details</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Details Dialog */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-[#1c263c] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Info className="h-4 w-4 text-sky-400" />
                <span>DIU Academic Advising Regulations</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="text-[#8e9db2] hover:text-white px-2 py-1 rounded-md cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-[#8e9db2]">
              <p>
                • <strong className="text-white">Active Advising Window:</strong>{" "}
                {registrationWindowLabel}. Submissions after this window require Department Head approval.
              </p>
              <p>
                • <strong className="text-white">Credit Hour Limits:</strong> Regular undergraduate students carry 12.0–18.0 credits per semester (9.0–12.0 credits on academic probation).
              </p>
              <p>
                • <strong className="text-white">Section Capacities:</strong> Theory courses are capped at 50 seats and laboratory subgroups at 25 seats.
              </p>
              <p>
                • <strong className="text-white">Prerequisites:</strong> All prerequisite courses require a minimum passing grade of D (2.00) before upper-tier courses can be authorized.
              </p>
            </div>
            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="px-4 py-2 bg-[#172136] text-white rounded-xl text-xs font-medium hover:bg-[#1e293b] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
