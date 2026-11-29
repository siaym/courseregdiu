"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Check,
  UserCheck,
  User,
  Layers,
  BookOpen,
  CreditCard,
  FileCheck2,
  Mail,
  Phone,
  Clock,
} from "lucide-react";
import {
  finalizeAdvisorReviewAction,
  reassignAdviseeSectionAction,
} from "@/app/advisor/actions";
import type { AdvisorReviewDetail } from "@/lib/advisor/review-service";

export interface AdvisorReviewViewProps {
  detail: AdvisorReviewDetail;
}

export function AdvisorReviewView({ detail }: AdvisorReviewViewProps) {
  const router = useRouter();

  const [items, setItems] = React.useState(detail.items);
  const [advisorNotes, setAdvisorNotes] = React.useState(
    detail.registration.advisor_notes || ""
  );
  const [currentStatus, setCurrentStatus] = React.useState(detail.registration.status);

  const [isApproveOpen, setIsApproveOpen] = React.useState(false);
  const [isRejectOpen, setIsRejectOpen] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [rejectionReason, setRejectionReason] = React.useState("PREREQUISITE_DEFICIENCY");
  const [toastMessage, setToastMessage] = React.useState<{
    text: string;
    type: "success" | "destructive";
  } | null>(null);

  // Keyboard navigation ([J] Prev, [K] Next)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.key === "j" || e.key === "J") && detail.prevRegistrationId) {
        router.push(`/advisor/review/${detail.prevRegistrationId}`);
      } else if ((e.key === "k" || e.key === "K") && detail.nextRegistrationId) {
        router.push(`/advisor/review/${detail.nextRegistrationId}`);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [detail.prevRegistrationId, detail.nextRegistrationId, router]);

  const totalCredits = items.reduce((sum, it) => sum + it.course.credits, 0);
  const isPaymentCleared = detail.paymentClearance.status === "cleared";

  const handleSectionReassign = async (
    itemId: string,
    currentSectionId: string,
    newSectionId: string
  ) => {
    if (currentSectionId === newSectionId) return;
    setToastMessage(null);

    const res = await reassignAdviseeSectionAction({
      registrationId: detail.registration.id,
      currentSectionId,
      newSectionId,
    });

    if (res.success) {
      setItems((prev) =>
        prev.map((it) => {
          if (it.itemId !== itemId) return it;
          const nextSec = it.availableSections.find((s) => s.id === newSectionId);
          return nextSec ? { ...it, section: nextSec } : it;
        })
      );
      setToastMessage({
        text: res.message || "Section reassigned successfully.",
        type: "success",
      });
    } else {
      setToastMessage({
        text: res.error || "Failed to reassign section.",
        type: "destructive",
      });
    }
  };

  const handleConfirmDecision = async (action: "approve" | "reject") => {
    setIsProcessing(true);
    setToastMessage(null);

    const finalNotes =
      action === "reject"
        ? `[${rejectionReason}] ${advisorNotes.trim()}`.trim()
        : advisorNotes.trim();

    try {
      const res = await finalizeAdvisorReviewAction({
        registrationId: detail.registration.id,
        action,
        notes: finalNotes,
      });

      if (res.success) {
        setCurrentStatus(action === "approve" ? "approved" : "rejected");
        setIsApproveOpen(false);
        setIsRejectOpen(false);
        setToastMessage({
          text: `${res.message || "Determination recorded."} Returning to Application Center...`,
          type: "success",
        });
        router.refresh();
        setTimeout(() => {
          router.push("/advisor/queue");
        }, 700);
      } else {
        setToastMessage({
          text: res.error || "Failed to finalize decision.",
          type: "destructive",
        });
      }
    } catch (err) {
      setToastMessage({
        text: err instanceof Error ? err.message : "Request failed.",
        type: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100 max-w-6xl mx-auto py-2">
      {/* Top Action Bar with Paging */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1c263c] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/advisor/queue"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121827] hover:bg-[#172136] border border-[#1c263c] text-xs font-medium text-slate-200 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Application Center</span>
          </Link>
          <StatusBadge status={currentStatus} />
          <span className="text-xs font-mono text-[#8e9db2]">{detail.semester.label}</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!detail.prevRegistrationId}
            onClick={() =>
              detail.prevRegistrationId &&
              router.push(`/advisor/review/${detail.prevRegistrationId}`)
            }
            className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs cursor-pointer"
          >
            ← Prev [J]
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!detail.nextRegistrationId}
            onClick={() =>
              detail.nextRegistrationId &&
              router.push(`/advisor/review/${detail.nextRegistrationId}`)
            }
            className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs cursor-pointer"
          >
            Next [K] →
          </Button>
        </div>
      </div>

      {toastMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            toastMessage.type === "success"
              ? "bg-emerald-950/40 border-emerald-800 text-emerald-200"
              : "bg-rose-950/40 border-rose-800 text-rose-200"
          }`}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 1. Student Information */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <User className="h-4 w-4 text-emerald-400" />
          <span>1. Student Information</span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono text-sm font-bold px-3 py-1 rounded-lg bg-[#062822] border border-[#064e3b] text-emerald-400">
                {detail.student.diu_id || "ID Pending"}
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-white">
                {detail.student.full_name}
              </h1>
            </div>
            <div className="text-xs text-[#8e9db2] flex items-center gap-2 flex-wrap">
              <span>
                {detail.student.department_code
                  ? `Department of ${detail.student.department_code}`
                  : "DIU Scholar"}
              </span>
              {detail.student.batch && (
                <>
                  <span>•</span>
                  <span>Batch {detail.student.batch}</span>
                </>
              )}
              <span>•</span>
              <span className="font-mono text-slate-300">
                CGPA: {detail.student.cgpa.toFixed(2)}
              </span>
              <span>•</span>
              <span className="font-mono text-slate-300">
                Completed: {detail.student.completed_credits} Cr
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs">
            <div className="flex items-center gap-2 font-mono text-slate-200">
              <Mail className="h-3.5 w-3.5 text-emerald-400" />
              <a href={`mailto:${detail.student.email}`} className="hover:underline">
                {detail.student.email}
              </a>
            </div>
            {detail.student.phone && (
              <div className="flex items-center gap-2 font-mono text-slate-300">
                <Phone className="h-3.5 w-3.5 text-emerald-400" />
                <span>{detail.student.phone}</span>
              </div>
            )}
            {detail.student.alternativeEmails.length > 0 && (
              <div className="text-[11px] font-mono text-sky-400">
                Authorized Alt Email: {detail.student.alternativeEmails.join(", ")}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Payment Information & 3. Section Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <CreditCard className="h-4 w-4 text-emerald-400" />
            <span>2. Payment Information</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                isPaymentCleared
                  ? "bg-[#062822] border-[#064e3b] text-[#10b981]"
                  : detail.paymentClearance.status === "not_cleared"
                  ? "bg-[#2e1014] border-[#881337] text-[#fb7185]"
                  : "bg-[#2b200b] border-[#78350f] text-[#f59e0b]"
              }`}
            >
              {isPaymentCleared
                ? "Accounts Cleared"
                : detail.paymentClearance.status === "not_cleared"
                ? "Financial Hold (Not Cleared)"
                : "Awaiting Accounts Verification"}
            </span>
            {detail.paymentClearance.reference && (
              <span className="font-mono text-xs text-slate-300">
                Ref: {detail.paymentClearance.reference}
              </span>
            )}
          </div>
          {detail.paymentClearance.notes && (
            <p className="text-xs text-[#8e9db2]">{detail.paymentClearance.notes}</p>
          )}
        </div>

        <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-4 w-4 text-emerald-400" />
            <span>3. Section Information</span>
          </div>
          <div className="flex items-center gap-3 text-sm font-mono">
            <span className="px-3 py-1 rounded-lg bg-[#0b0f19] border border-[#1c263c] text-slate-300">
              Previous: {detail.registration.previous_section || "—"}
            </span>
            <span className="text-[#8e9db2]">→</span>
            <span className="px-3 py-1 rounded-lg bg-[#062822] border border-[#064e3b] text-emerald-400 font-bold">
              Desired: {detail.registration.desired_section || "—"}
            </span>
          </div>
          {detail.registration.submitted_at && (
            <div className="flex items-center gap-1.5 text-xs text-[#8e9db2] font-mono">
              <Clock className="h-3.5 w-3.5" />
              <span>
                Submitted:{" "}
                {new Date(detail.registration.submitted_at).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Course Selection */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#1c263c] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <BookOpen className="h-4 w-4 text-emerald-400" />
            <span>4. Course Selection ({items.length} Courses)</span>
          </div>
          <div className="text-xs font-mono text-white">
            Total Proposed Load:{" "}
            <strong className="text-emerald-400">{totalCredits.toFixed(1)} Credits</strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
              <tr>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Prerequisites</th>
                <th className="py-3 px-3">Assigned Section</th>
                <th className="py-3 px-4 text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c263c]">
              {items.map((item) => (
                <tr key={item.itemId} className="hover:bg-[#172136]/40">
                  <td className="py-3.5 px-4">
                    <div className="font-mono font-bold text-emerald-400">
                      {item.course.code}
                    </div>
                    <div className="text-slate-200 font-medium">{item.course.title}</div>
                  </td>
                  <td className="py-3.5 px-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        item.courseType === "retake"
                          ? "bg-amber-950/40 border-amber-800 text-amber-300"
                          : "bg-[#172136] border-[#263552] text-slate-200"
                      }`}
                    >
                      {item.courseType === "retake" ? "Retake" : "General"}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-mono text-[#8e9db2]">
                    {item.course.prerequisite_codes.length > 0
                      ? item.course.prerequisite_codes.join(", ")
                      : "None"}
                  </td>
                  <td className="py-3.5 px-3">
                    {item.availableSections.length > 1 && currentStatus === "pending_advisor" ? (
                      <select
                        value={item.section.id}
                        onChange={(e) =>
                          handleSectionReassign(item.itemId, item.section.id, e.target.value)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#0b0f19] border border-[#263552] text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        aria-label={`Reassign section for ${item.course.code}`}
                      >
                        {item.availableSections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.section_name} ({sec.enrolled_count}/{sec.capacity} seats)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-mono px-2.5 py-1 rounded bg-[#0b0f19] border border-[#1c263c] text-slate-200">
                        {item.section.section_name} ({item.section.enrolled_count}/
                        {item.section.capacity})
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-white">
                    {item.course.credits.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Advisor Decision */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <FileCheck2 className="h-4 w-4 text-emerald-400" />
          <span>5. Advisor Decision</span>
        </div>

        <div className="space-y-2">
          <label htmlFor="advisor-remarks" className="text-xs font-medium text-slate-300">
            Faculty Advising Remarks
          </label>
          <textarea
            id="advisor-remarks"
            rows={3}
            value={advisorNotes}
            onChange={(e) => setAdvisorNotes(e.target.value)}
            placeholder="Add advising notes, prerequisite guidance, or section change explanations..."
            className="w-full rounded-xl bg-[#0b0f19] border border-[#1c263c] p-3 text-xs text-white placeholder:text-[#8e9db2] focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="text-xs text-[#8e9db2]">
            {currentStatus === "approved"
              ? "This application has been officially approved."
              : currentStatus === "rejected"
              ? "This application was returned for student revisions."
              : "Review all course selections and payment clearance before finalizing."}
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={isProcessing || currentStatus === "approved"}
              onClick={() => setIsRejectOpen(true)}
              className="border-rose-800/70 bg-rose-950/30 hover:bg-rose-950/60 text-rose-200 text-xs cursor-pointer"
            >
              Request Revisions
            </Button>
            <Button
              type="button"
              disabled={isProcessing || currentStatus === "approved"}
              onClick={() => setIsApproveOpen(true)}
              className="bg-[#008764] hover:bg-[#007153] text-white text-xs font-semibold cursor-pointer"
            >
              <UserCheck className="h-4 w-4 mr-1.5" />
              Approve &amp; Enroll
            </Button>
          </div>
        </div>
      </div>

      {/* Approve Confirmation Dialog */}
      <Dialog open={isApproveOpen} onClose={() => setIsApproveOpen(false)}>
        <DialogContent className="bg-[#121827] border-[#1c263c] text-slate-100 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">
              Confirm Registration Approval
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8e9db2]">
              You are about to officially approve{" "}
              <strong className="text-white">{detail.student.full_name}</strong> ({totalCredits.toFixed(1)}{" "}
              Credits) for {detail.semester.label}.
            </DialogDescription>
          </DialogHeader>
          {!isPaymentCleared && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800 text-amber-200 text-xs">
              Note: Tuition clearance is currently{" "}
              <strong>{detail.paymentClearance.status.replace("_", " ")}</strong>.
            </div>
          )}
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsApproveOpen(false)}
              className="border-[#1c263c] bg-[#0b0f19] text-slate-300 text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isProcessing}
              onClick={() => handleConfirmDecision("approve")}
              className="bg-[#008764] hover:bg-[#007153] text-white text-xs cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 mr-1.5" />
              {isProcessing ? "Approving..." : "Confirm Approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject / Revision Dialog */}
      <Dialog open={isRejectOpen} onClose={() => setIsRejectOpen(false)}>
        <DialogContent className="bg-[#121827] border-[#1c263c] text-slate-100 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">
              Request Student Revisions
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8e9db2]">
              Return this advising slip to {detail.student.full_name} with required corrections.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs py-2">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Primary Revision Reason</label>
              <select
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0b0f19] border border-[#1c263c] text-white text-xs"
              >
                <option value="PREREQUISITE_DEFICIENCY">Prerequisite Deficiency</option>
                <option value="CREDIT_LIMIT_EXCEEDED">Credit Load Limit Exceeded</option>
                <option value="SECTION_CHANGE_REQUIRED">Section / Routine Adjustment Required</option>
                <option value="PAYMENT_HOLD">Accounts / Tuition Clearance Hold</option>
                <option value="OTHER">Other Academic Advising Remark</option>
              </select>
            </div>
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRejectOpen(false)}
              className="border-[#1c263c] bg-[#0b0f19] text-slate-300 text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isProcessing}
              onClick={() => handleConfirmDecision("reject")}
              className="bg-rose-700 hover:bg-rose-600 text-white text-xs cursor-pointer"
            >
              {isProcessing ? "Returning..." : "Return to Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
