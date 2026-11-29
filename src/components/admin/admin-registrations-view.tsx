"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  Search,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteRegistrationByAdminAction } from "@/app/admin/actions";
import type { RegistrationStatus } from "@/types/database";

export interface AdminRegistrationRecord {
  id: string;
  status: string;
  previousSection: string;
  desiredSection: string;
  paymentCleared: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
  studentName: string;
  studentDiuId: string;
  studentEmail: string;
  studentBatch: string;
  studentDepartment: string;
  courseCount: number;
  totalCredits: number;
}

interface AdminRegistrationsViewProps {
  records: AdminRegistrationRecord[];
  semesters: Array<{ id: string; label: string; isActive: boolean }>;
  selectedSemesterId: string;
}

export function AdminRegistrationsView({
  records: initialRecords,
  semesters,
  selectedSemesterId,
}: AdminRegistrationsViewProps) {
  const router = useRouter();
  const [records, setRecords] = React.useState(initialRecords);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [targetToDelete, setTargetToDelete] = React.useState<AdminRegistrationRecord | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
      const matchesQuery =
        q === "" ||
        r.studentName.toLowerCase().includes(q) ||
        r.studentDiuId.toLowerCase().includes(q) ||
        r.studentEmail.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [records, search, statusFilter]);

  const handleConfirmDelete = async () => {
    if (!targetToDelete) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteRegistrationByAdminAction(targetToDelete.id);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error || "Failed to remove application." });
      } else {
        setRecords((prev) => prev.filter((r) => r.id !== targetToDelete.id));
        setFeedback({
          type: "success",
          text: `Removed registration for ${targetToDelete.studentName} (${targetToDelete.studentDiuId}). Student can now restart registration and Advisor Queue is updated.`,
        });
        setTargetToDelete(null);
        router.refresh();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to remove application.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100 max-w-7xl mx-auto py-2">
      {/* Header */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-[#062822] border border-[#064e3b] text-[#10b981]">
              <FileText className="h-4 w-4" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Registration Applications
            </h1>
          </div>
          <p className="text-xs text-[#8e9db2]">
            Inspect all student registration applications and reset/remove applications (including approved ones) so students can restart from the beginning.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={selectedSemesterId}
            onChange={(e) =>
              router.push(`/admin/registrations?semester=${encodeURIComponent(e.target.value)}`)
            }
            aria-label="Filter by semester"
            className="h-9 rounded-lg border border-[#1c263c] bg-[#0b0f19] px-3 text-xs text-slate-100"
          >
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} {s.isActive ? "(Active)" : ""}
              </option>
            ))}
          </select>

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b0f19] hover:bg-[#172136] border border-[#1c263c] text-xs text-slate-200 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Admin Overview</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-950/40 border-emerald-800 text-emerald-200"
              : "bg-rose-950/40 border-rose-800 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#8e9db2] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, DIU ID, or email..."
            className="pl-10 bg-[#121827] border-[#1c263c] text-white text-xs h-10"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="px-3.5 py-2 rounded-xl bg-[#121827] border border-[#1c263c] text-xs text-slate-200 h-10"
        >
          <option value="ALL">All Statuses ({records.length})</option>
          <option value="pending_advisor">Pending Advisor</option>
          <option value="approved">Approved</option>
          <option value="rejected">Returned / Revisions Requested</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {/* Table */}
      <div className="border border-[#1c263c] rounded-2xl overflow-hidden bg-[#121827] shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8e9db2]">
            No registration applications match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
                <tr>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-3">Batch / Dept</th>
                  <th className="py-3.5 px-3">Cohort</th>
                  <th className="py-3.5 px-3 text-center">Courses / Cr</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c263c]">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#172136]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white text-sm">{rec.studentName}</div>
                      <div className="font-mono text-emerald-400 text-xs">{rec.studentDiuId}</div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-300">
                      Batch {rec.studentBatch} • {rec.studentDepartment}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-300">
                      {rec.previousSection} → {rec.desiredSection}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono text-slate-200">
                      {rec.courseCount} ({rec.totalCredits.toFixed(1)} Cr)
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <StatusBadge status={rec.status as RegistrationStatus} className="text-xs" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setTargetToDelete(rec)}
                        className="border-rose-800/70 bg-rose-950/30 hover:bg-rose-950/60 text-rose-200 text-xs cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Delete Dialog */}
      <Dialog open={Boolean(targetToDelete)} onClose={() => setTargetToDelete(null)}>
        <DialogContent className="bg-[#121827] border-[#1c263c] text-slate-100 max-w-md">
          {targetToDelete && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-rose-400" />
                  <span>Remove Registration Application?</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-[#8e9db2]">
                  This will permanently remove the{" "}
                  <strong className="text-white">{targetToDelete.status}</strong> registration
                  application for{" "}
                  <strong className="text-white">
                    {targetToDelete.studentName} ({targetToDelete.studentDiuId})
                  </strong>
                  . The student will need to restart course registration from the beginning, and the
                  Advisor Panel will update automatically.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTargetToDelete(null)}
                  className="border-[#1c263c] bg-[#0b0f19] text-slate-300 text-xs cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="bg-rose-700 hover:bg-rose-600 text-white text-xs cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  {isDeleting ? "Removing..." : "Confirm Remove"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
