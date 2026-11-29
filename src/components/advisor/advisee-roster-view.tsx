"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Users,
  Search,
  Mail,
  Download,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  Phone,
} from "lucide-react";
import type { AdvisorQueueData } from "@/lib/advisor/queue-service";

interface AdviseeRosterViewProps {
  data: AdvisorQueueData;
  semesterLabel: string;
}

export function AdviseeRosterView({ data, semesterLabel }: AdviseeRosterViewProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [batchFilter, setBatchFilter] = React.useState("ALL");

  const allAssigned = React.useMemo(() => {
    const list: Array<{
      id: string;
      fullName: string;
      diuId: string | null;
      email: string;
      phone: string | null;
      batch: string | null;
      departmentCode: string | null;
      cgpa: number;
      completedCredits: number;
      registrationId: string | null;
      status: "pending_advisor" | "approved" | "not_applied";
    }> = [];

    data.pending.forEach((item) => {
      list.push({
        id: item.student.id,
        fullName: item.student.full_name,
        diuId: item.student.diu_id,
        email: item.student.email,
        phone: item.student.phone,
        batch: item.student.batch,
        departmentCode: item.student.department_code,
        cgpa: Number(item.student.cgpa) || 0,
        completedCredits: Number(item.student.completed_credits) || 0,
        registrationId: item.registrationId,
        status: "pending_advisor",
      });
    });

    data.approved.forEach((item) => {
      list.push({
        id: item.student.id,
        fullName: item.student.full_name,
        diuId: item.student.diu_id,
        email: item.student.email,
        phone: item.student.phone,
        batch: item.student.batch,
        departmentCode: item.student.department_code,
        cgpa: Number(item.student.cgpa) || 0,
        completedCredits: Number(item.student.completed_credits) || 0,
        registrationId: item.registrationId,
        status: "approved",
      });
    });

    data.notApplied.forEach((item) => {
      list.push({
        id: item.student.id,
        fullName: item.student.full_name,
        diuId: item.student.diu_id,
        email: item.student.email,
        phone: item.student.phone,
        batch: item.student.batch,
        departmentCode: item.student.department_code,
        cgpa: Number(item.student.cgpa) || 0,
        completedCredits: Number(item.student.completed_credits) || 0,
        registrationId: null,
        status: "not_applied",
      });
    });

    return list;
  }, [data]);

  const availableBatches = React.useMemo(() => {
    const set = new Set<string>();
    allAssigned.forEach((s) => {
      if (s.batch) set.add(s.batch);
    });
    return Array.from(set).sort();
  }, [allAssigned]);

  const filteredAdvisees = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAssigned.filter((a) => {
      const matchesSearch =
        q === "" ||
        a.fullName.toLowerCase().includes(q) ||
        (a.diuId && a.diuId.toLowerCase().includes(q));
      const matchesBatch = batchFilter === "ALL" || a.batch === batchFilter;
      return matchesSearch && matchesBatch;
    });
  }, [allAssigned, searchQuery, batchFilter]);

  const handleExportCsv = () => {
    const headers = ["DIU ID", "Full Name", "Email", "Phone", "Batch", "CGPA", "Status"];
    const rows = filteredAdvisees.map((a) => [
      a.diuId || "",
      `"${a.fullName.replace(/"/g, '""')}"`,
      a.email,
      a.phone || "",
      a.batch || "",
      a.cgpa.toFixed(2),
      a.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `diu-assigned-students-${semesterLabel.replace(/\s+/g, "-").toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 text-slate-100 max-w-7xl mx-auto py-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#1c263c] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Users className="h-7 w-7 text-[#008764]" />
            <span>My Assigned Students</span>
          </h1>
          <p className="text-sm text-[#8e9db2]">
            Cohort roster of {allAssigned.length} assigned students • {semesterLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121827] border border-[#1c263c] text-xs font-mono text-slate-300">
            <Calendar className="h-4 w-4 text-[#008764]" />
            <span>{semesterLabel}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#8e9db2] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name or DIU ID..."
            className="pl-10 bg-[#121827] border-[#1c263c] text-white text-xs h-10"
          />
        </div>

        {availableBatches.length > 0 && (
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-[#121827] border border-[#1c263c] text-xs text-slate-200 h-10"
            aria-label="Filter by batch"
          >
            <option value="ALL">All Batches</option>
            {availableBatches.map((b) => (
              <option key={b} value={b}>
                Batch {b}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Roster Table */}
      <div className="border border-[#1c263c] rounded-2xl overflow-hidden bg-[#121827] shadow-sm">
        {filteredAdvisees.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8e9db2]">
            No assigned students match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
                <tr>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-3">Batch / Dept</th>
                  <th className="py-3.5 px-3 text-center">CGPA</th>
                  <th className="py-3.5 px-3">Contact</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c263c]">
                {filteredAdvisees.map((a) => (
                  <tr key={a.id} className="hover:bg-[#172136]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white text-sm">{a.fullName}</div>
                      <div className="font-mono text-emerald-400 text-xs">{a.diuId || "—"}</div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-300">
                      {a.batch ? `Batch ${a.batch}` : "—"}
                      {a.departmentCode ? ` • ${a.departmentCode}` : ""}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono font-semibold text-white">
                      {a.cgpa.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-3 space-y-1">
                      <div className="flex items-center gap-1.5 font-mono text-slate-300">
                        <Mail className="h-3 w-3 text-[#8e9db2]" />
                        <a href={`mailto:${a.email}`} className="hover:text-white truncate max-w-[180px]">
                          {a.email}
                        </a>
                      </div>
                      {a.phone && (
                        <div className="flex items-center gap-1.5 font-mono text-[#8e9db2]">
                          <Phone className="h-3 w-3" />
                          <span>{a.phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      {a.status === "approved" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#062822] border border-[#064e3b] text-[#10b981] text-[11px] font-medium">
                          <CheckCircle2 className="h-3 w-3" />
                          Approved
                        </span>
                      ) : a.status === "pending_advisor" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2b200b] border border-[#78350f] text-[#f59e0b] text-[11px] font-medium">
                          <Clock className="h-3 w-3" />
                          Pending Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2e1014] border border-[#881337] text-[#fb7185] text-[11px] font-medium">
                          <AlertCircle className="h-3 w-3" />
                          Not Applied
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {a.registrationId ? (
                        <Link
                          href={`/advisor/review/${a.registrationId}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#172136] hover:bg-[#1e293b] border border-[#263552] text-white text-xs font-medium transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Review</span>
                        </Link>
                      ) : (
                        <a
                          href={`mailto:${a.email}?subject=Reminder:%20DIU%20Course%20Registration%20(${encodeURIComponent(semesterLabel)})`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b0f19] hover:bg-[#172136] border border-[#1c263c] text-slate-300 text-xs font-medium transition-colors"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Remind</span>
                        </a>
                      )}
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
