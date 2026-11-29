"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  User,
  ShieldCheck,
  AlertTriangle,
  Printer,
  RotateCcw,
  BookOpen,
  ArrowRight,
  Mail,
} from "lucide-react";
import type { Database } from "@/types/database";
import type {
  AssignedAdvisorSummary,
  StudentRegistrationDetail,
} from "@/lib/student/student-data-service";
import type { PaymentClearanceRecord } from "@/lib/payment/payment-service";
import { withdrawStudentRegistrationAction } from "@/app/student/actions";

interface RegistrationTrackingViewProps {
  profile: Database["public"]["Tables"]["profiles"]["Row"];
  semesterLabel: string;
  registration: StudentRegistrationDetail | null;
  assignedAdvisor: AssignedAdvisorSummary | null;
  paymentClearance: PaymentClearanceRecord | null;
}

export function RegistrationTrackingView({
  profile,
  semesterLabel,
  registration,
  assignedAdvisor,
  paymentClearance,
}: RegistrationTrackingViewProps) {
  const router = useRouter();
  const [isWithdrawing, setIsWithdrawing] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const handleWithdrawToDraft = async () => {
    if (!registration) return;
    setIsWithdrawing(true);
    setActionError(null);
    try {
      const res = await withdrawStudentRegistrationAction(registration.id);
      if (!res.success) {
        setActionError(res.error || "Unable to return application to draft.");
      } else {
        router.push("/courses");
        router.refresh();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setIsWithdrawing(false);
    }
  };

  if (!registration) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto py-2 text-slate-100">
        <div className="border-b border-[#1c263c] pb-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <FileCheck2 className="h-7 w-7 text-[#008764]" />
            <span>Registration Application Status</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#8e9db2] mt-1">
            Track your advising submission and advisor review progress for {semesterLabel}.
          </p>
        </div>

        <Card className="border-[#1c263c] bg-[#121827] shadow-sm">
          <CardContent className="p-8 sm:p-10 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#172136] border border-[#263552] flex items-center justify-center">
              <BookOpen className="h-7 w-7 text-sky-400" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-bold text-white">No Application Submitted Yet</h2>
              <p className="text-xs text-[#8e9db2] leading-relaxed">
                You have not submitted a course registration application for{" "}
                <strong className="text-slate-200">{semesterLabel}</strong>. Head to the Course
                Registration workspace to select your sections and submit your advising slip.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008764] hover:bg-[#007153] text-white text-xs font-semibold transition-colors"
              >
                <span>Go to Course Registration</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const steps = [
    {
      title: "Draft & Selection",
      description: "Courses and sections chosen by student",
      completed: true,
      active: registration.status === "draft",
      icon: Clock,
    },
    {
      title: "Submitted to Advisor",
      description: registration.submittedAt
        ? `Submitted ${new Date(registration.submittedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}`
        : "Awaiting submission",
      completed: registration.status !== "draft",
      active: registration.status === "pending_advisor",
      icon: FileCheck2,
    },
    {
      title: "Advisor Review",
      description:
        registration.status === "rejected"
          ? "Revisions requested by advisor"
          : registration.status === "approved"
          ? "Verified & signed by advisor"
          : "Pending faculty verification",
      completed: registration.status === "approved",
      active: registration.status === "pending_advisor" || registration.status === "rejected",
      icon: User,
    },
    {
      title: "Officially Enrolled",
      description: "Finalized in DIU Academic Records",
      completed: registration.status === "approved",
      active: registration.status === "approved",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto py-2 text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#1c263c]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2">
              <FileCheck2 className="h-7 w-7 text-[#008764]" />
              <span>Application Status</span>
            </h1>
            <StatusBadge status={registration.status} />
          </div>
          <p className="text-xs sm:text-sm text-[#8e9db2] mt-1">
            Reference:{" "}
            <code className="font-mono text-emerald-400 font-semibold">
              {registration.referenceId}
            </code>{" "}
            • {semesterLabel} • Student ID:{" "}
            <code className="font-mono text-slate-200">{profile.diu_id || "—"}</code>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 mr-1.5" />
            Print Advising Slip
          </Button>

          {(registration.status === "pending_advisor" || registration.status === "rejected") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isWithdrawing}
              onClick={handleWithdrawToDraft}
              className="border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50 text-amber-200 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              {isWithdrawing ? "Returning..." : "Edit Courses (Return to Draft)"}
            </Button>
          )}

          {registration.status === "draft" && (
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008764] hover:bg-[#007153] text-white text-xs font-semibold transition-colors"
            >
              <span>Continue Editing</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-200 text-xs">
          {actionError}
        </div>
      )}

      {/* Advisor Feedback Banner (if rejected or approved with notes) */}
      {registration.advisorNotes && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
            registration.status === "rejected"
              ? "bg-rose-950/30 border-rose-800/80 text-rose-200"
              : "bg-emerald-950/30 border-emerald-800/80 text-emerald-200"
          }`}
        >
          {registration.status === "rejected" ? (
            <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="font-bold text-white">Advisor Remarks</div>
            <p className="leading-relaxed">{registration.advisorNotes}</p>
          </div>
        </div>
      )}

      {/* 4-Step Pipeline Timeline */}
      <Card className="border-[#1c263c] bg-[#121827] shadow-sm">
        <CardHeader className="pb-3 border-b border-[#1c263c]">
          <CardTitle className="text-sm font-bold text-white">
            Advising Approval Pipeline
          </CardTitle>
          <CardDescription className="text-xs text-[#8e9db2]">
            {registration.previousSection && registration.desiredSection
              ? `Cohort Progression: ${registration.previousSection} → ${registration.desiredSection}`
              : "Live status of your semester advising workflow"}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    step.completed
                      ? "bg-[#062822]/50 border-[#064e3b]"
                      : step.active
                      ? "bg-[#172136] border-[#263552]"
                      : "bg-[#0b0f19]/60 border-[#1c263c]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                        step.completed
                          ? "bg-[#008764] text-white"
                          : step.active
                          ? "bg-sky-950/80 border border-sky-700 text-sky-300"
                          : "bg-[#121827] border border-[#1c263c] text-[#8e9db2]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] font-mono text-[#8e9db2]">0{idx + 1}</span>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{step.title}</div>
                    <div className="text-[11px] text-[#8e9db2] mt-0.5">{step.description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Two-Column Info: Assigned Advisor & Accounts Clearance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-[#1c263c] bg-[#121827] shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-white">Assigned Faculty Advisor</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            {assignedAdvisor ? (
              <>
                <div className="font-semibold text-white text-sm">{assignedAdvisor.fullName}</div>
                <div className="text-[#8e9db2]">
                  {assignedAdvisor.designation || "Faculty Advisor"}
                  {assignedAdvisor.departmentCode ? ` • Dept. of ${assignedAdvisor.departmentCode}` : ""}
                </div>
                <div className="flex items-center gap-2 font-mono text-slate-300 pt-1">
                  <Mail className="h-3.5 w-3.5 text-emerald-400" />
                  <a href={`mailto:${assignedAdvisor.email}`} className="hover:underline">
                    {assignedAdvisor.email}
                  </a>
                </div>
              </>
            ) : (
              <div className="text-[#8e9db2]">
                Advisor assignment is pending departmental configuration.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#1c263c] bg-[#121827] shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-white">Tuition Accounts Clearance</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  paymentClearance?.status === "cleared"
                    ? "border-emerald-700 bg-emerald-950/60 text-emerald-300"
                    : paymentClearance?.status === "not_cleared"
                    ? "border-rose-700 bg-rose-950/60 text-rose-300"
                    : "border-amber-700 bg-amber-950/60 text-amber-300"
                }
              >
                {paymentClearance?.status === "cleared"
                  ? "Cleared"
                  : paymentClearance?.status === "not_cleared"
                  ? "Financial Hold"
                  : "Awaiting Verification"}
              </Badge>
              {paymentClearance?.referenceCode && (
                <span className="font-mono text-slate-300">{paymentClearance.referenceCode}</span>
              )}
            </div>
            <p className="text-[#8e9db2]">
              {paymentClearance?.notes ||
                "Verified by DIU Accounts Office prior to final enrollment confirmation."}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Submitted Courses Table */}
      <Card className="border-[#1c263c] bg-[#121827] shadow-sm overflow-hidden">
        <CardHeader className="pb-3 border-b border-[#1c263c] flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-bold text-white">
              Registered Course Offerings ({registration.courses.length})
            </CardTitle>
            <CardDescription className="text-xs text-[#8e9db2]">
              General: {registration.generalCourseCount} • Retake: {registration.retakeCourseCount} •
              Total Credits:{" "}
              <strong className="text-emerald-400 font-mono">
                {registration.totalCredits.toFixed(1)} Cr
              </strong>
            </CardDescription>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
              <tr>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-3">Section</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3 text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c263c]">
              {registration.courses.map((course) => (
                <tr key={course.itemId} className="hover:bg-[#172136]/50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-emerald-400">{course.courseCode}</div>
                    <div className="text-slate-200 font-medium">{course.courseTitle}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0b0f19] border border-[#1c263c] text-slate-200">
                      {course.sectionName}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <Badge
                      variant="outline"
                      className={
                        course.courseType === "retake"
                          ? "border-amber-700/60 bg-amber-950/40 text-amber-300 text-[11px]"
                          : "border-[#263552] bg-[#172136] text-slate-200 text-[11px]"
                      }
                    >
                      {course.courseType === "retake" ? "Retake" : "General"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-white">
                    {course.credits.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
