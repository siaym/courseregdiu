"use client";

import * as React from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { History, Eye, Calendar, CheckCircle2 } from "lucide-react";
import type { AdvisorHistoryRecord } from "@/lib/advisor/review-service";

interface AdvisingHistoryViewProps {
  advisorName: string;
  semesterLabel: string;
  records: AdvisorHistoryRecord[];
}

export function AdvisingHistoryView({
  advisorName,
  semesterLabel,
  records,
}: AdvisingHistoryViewProps) {
  return (
    <div className="space-y-6 text-slate-100 max-w-7xl mx-auto py-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#1c263c] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <History className="h-7 w-7 text-[#008764]" />
            <span>Review History</span>
          </h1>
          <p className="text-sm text-[#8e9db2]">
            Institutional audit trail of signed registration determinations made by{" "}
            <strong className="text-white">{advisorName}</strong>
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121827] border border-[#1c263c] text-xs font-mono text-slate-300 self-start sm:self-center">
          <Calendar className="h-4 w-4 text-[#008764]" />
          <span>{semesterLabel}</span>
        </div>
      </div>

      {/* Decisions Audit Table */}
      <div className="border border-[#1c263c] rounded-2xl overflow-hidden bg-[#121827] shadow-sm">
        <div className="p-4 bg-[#0b0f19] border-b border-[#1c263c] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Recorded Academic Determinations ({records.length})
          </h2>
          <span className="text-xs text-[#8e9db2] font-mono">
            Timestamped faculty review records
          </span>
        </div>

        {records.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <div className="text-sm font-semibold text-white">No Review History Yet</div>
            <p className="text-xs text-[#8e9db2]">
              Approved and returned student applications will be logged here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
                <tr>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-3">Term</th>
                  <th className="py-3.5 px-3 text-center">Decision</th>
                  <th className="py-3.5 px-3">Timestamp</th>
                  <th className="py-3.5 px-4">Faculty Remarks</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c263c]">
                {records.map((rec) => (
                  <tr key={rec.registrationId} className="hover:bg-[#172136]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white text-sm">{rec.studentName}</div>
                      <div className="font-mono text-emerald-400 text-xs">
                        {rec.studentDiuId || "—"}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-300">{rec.semesterLabel}</td>
                    <td className="py-3.5 px-3 text-center">
                      <StatusBadge status={rec.status} className="text-xs" />
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono text-slate-300">
                      {rec.reviewedAt
                        ? new Date(rec.reviewedAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 max-w-xs truncate">
                      {rec.advisorNotes || "No remarks recorded."}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/advisor/review/${rec.registrationId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#172136] hover:bg-[#1e293b] border border-[#263552] text-white text-xs font-medium transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
