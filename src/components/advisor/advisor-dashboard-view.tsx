"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Clock,
  CheckCircle2,
  FileCheck2,
  Search,
  ArrowRight,
  AlertCircle,
  Calendar,
  History,
  UserCheck,
} from "lucide-react";
import type { AdvisorQueueData } from "@/lib/advisor/queue-service";
import type { Database } from "@/types/database";
import { fetchAdvisorQueueAction } from "@/app/advisor/queue/actions";

interface AdvisorDashboardViewProps {
  profile: Database["public"]["Tables"]["profiles"]["Row"];
  data: AdvisorQueueData;
  semesterLabel: string;
}

export function AdvisorDashboardView({
  profile,
  data: initialData,
  semesterLabel: initialSemesterLabel,
}: AdvisorDashboardViewProps) {
  const [data, setData] = React.useState<AdvisorQueueData>(initialData);
  const [selectedSemesterId, setSelectedSemesterId] = React.useState<string>(
    initialData.selectedSemester.id
  );
  const [isSwitchingTerm, setIsSwitchingTerm] = React.useState(false);
  const [searchInput, setSearchInput] = React.useState("");
  const [batchFilter, setBatchFilter] = React.useState("ALL");

  const semesterLabel = React.useMemo(() => {
    const sem = data.selectedSemester;
    if (!sem) return initialSemesterLabel;
    return (
      sem.name ||
      `${sem.season.charAt(0).toUpperCase() + sem.season.slice(1)} ${sem.year}`
    );
  }, [data.selectedSemester, initialSemesterLabel]);

  const handleSemesterChange = async (newSemesterId: string) => {
    setSelectedSemesterId(newSemesterId);
    setIsSwitchingTerm(true);
    try {
      const res = await fetchAdvisorQueueAction(newSemesterId);
      if (res.success && res.data) {
        setData(res.data);
      }
    } finally {
      setIsSwitchingTerm(false);
    }
  };

  const inProgressCount = React.useMemo(
    () => data.pending.filter((item) => item.isUnderReview).length,
    [data.pending]
  );

  const availableBatches = React.useMemo(() => {
    const set = new Set<string>();
    data.pending.forEach((p) => {
      if (p.student.batch) set.add(p.student.batch);
    });
    return Array.from(set).sort();
  }, [data.pending]);

  const filteredPending = React.useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return data.pending.filter((app) => {
      const matchesSearch =
        q === "" ||
        app.student.full_name.toLowerCase().includes(q) ||
        (app.student.diu_id && app.student.diu_id.toLowerCase().includes(q));

      const matchesBatch = batchFilter === "ALL" || app.student.batch === batchFilter;
      return matchesSearch && matchesBatch;
    });
  }, [data.pending, searchInput, batchFilter]);

  return (
    <div className="space-y-6 text-slate-100 max-w-7xl mx-auto py-2">
      {/* 1. Header with Faculty Identity and Active Term */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1c263c] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome, {profile.full_name}
          </h1>
          <p className="text-sm text-[#8e9db2]">
            Faculty Academic Advisor
            {profile.department_code ? ` • Department of ${profile.department_code}` : ""}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#121827] border border-[#1c263c] text-xs font-mono text-slate-200 self-start sm:self-center">
          <Calendar className="h-4 w-4 text-[#008764] shrink-0" />
          <span className="text-[#8e9db2]">Academic Term:</span>
          {data.semesters.length > 1 ? (
            <select
              value={selectedSemesterId}
              disabled={isSwitchingTerm}
              onChange={(e) => handleSemesterChange(e.target.value)}
              aria-label="Select Academic Term"
              className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
            >
              {data.semesters.map((sem) => {
                const label =
                  sem.name ||
                  `${sem.season.charAt(0).toUpperCase() + sem.season.slice(1)} ${sem.year}`;
                return (
                  <option key={sem.id} value={sem.id} className="bg-[#121827] text-white">
                    {label}{sem.is_active ? " (Active)" : ""}
                  </option>
                );
              })}
            </select>
          ) : (
            <strong className="text-white font-semibold">{semesterLabel}</strong>
          )}
        </div>
      </div>

      {/* 2. Four Actionable Stat Cards linking to Application Center */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/advisor/queue"
          className="bg-[#121827] hover:bg-[#151c2d] border border-[#1c263c] border-l-4 border-l-amber-500 rounded-2xl p-5 flex items-center justify-between shadow-sm transition-all group"
        >
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 group-hover:text-amber-400 transition-colors">
              Pending
            </div>
            <div className="text-3xl font-bold text-white tracking-tight font-mono">
              {data.counts.pending}
            </div>
            <div className="text-xs text-[#8e9db2]">Awaiting Review</div>
          </div>
          <div className="h-11 w-11 rounded-xl bg-amber-950/50 border border-amber-800/50 flex items-center justify-center text-amber-400 shrink-0">
            <Clock className="h-5 w-5" />
          </div>
        </Link>

        <Link
          href="/advisor/queue"
          className="bg-[#121827] hover:bg-[#151c2d] border border-[#1c263c] border-l-4 border-l-sky-500 rounded-2xl p-5 flex items-center justify-between shadow-sm transition-all group"
        >
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 group-hover:text-sky-400 transition-colors">
              In Progress
            </div>
            <div className="text-3xl font-bold text-white tracking-tight font-mono">
              {inProgressCount}
            </div>
            <div className="text-xs text-[#8e9db2]">Under Review</div>
          </div>
          <div className="h-11 w-11 rounded-xl bg-sky-950/50 border border-sky-800/50 flex items-center justify-center text-sky-400 shrink-0">
            <FileCheck2 className="h-5 w-5" />
          </div>
        </Link>

        <Link
          href="/advisor/queue"
          className="bg-[#121827] hover:bg-[#151c2d] border border-[#1c263c] border-l-4 border-l-emerald-500 rounded-2xl p-5 flex items-center justify-between shadow-sm transition-all group"
        >
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 group-hover:text-emerald-400 transition-colors">
              Approved
            </div>
            <div className="text-3xl font-bold text-white tracking-tight font-mono">
              {data.counts.approved}
            </div>
            <div className="text-xs text-[#8e9db2]">Finalized Slips</div>
          </div>
          <div className="h-11 w-11 rounded-xl bg-emerald-950/50 border border-emerald-800/50 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </Link>

        <Link
          href="/advisor/students"
          className="bg-[#121827] hover:bg-[#151c2d] border border-[#1c263c] border-l-4 border-l-rose-500 rounded-2xl p-5 flex items-center justify-between shadow-sm transition-all group"
        >
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 group-hover:text-rose-400 transition-colors">
              Not Applied
            </div>
            <div className="text-3xl font-bold text-white tracking-tight font-mono">
              {data.counts.notApplied}
            </div>
            <div className="text-xs text-[#8e9db2]">
              Of {data.counts.totalAssigned} Assigned
            </div>
          </div>
          <div className="h-11 w-11 rounded-xl bg-rose-950/50 border border-rose-800/50 flex items-center justify-center text-rose-400 shrink-0">
            <AlertCircle className="h-5 w-5" />
          </div>
        </Link>
      </div>

      {/* 3. Pending Applications Requiring Action */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 sm:p-5 border-b border-[#1c263c] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Pending Applications Requiring Action ({filteredPending.length})
            </h2>
            <p className="text-xs text-[#8e9db2]">
              Review submitted advising slips in chronological order
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#8e9db2] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name or DIU ID..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#0b0f19] border border-[#1c263c] text-xs text-white placeholder:text-[#8e9db2] focus:outline-none focus:border-emerald-500 w-52"
              />
            </div>

            {availableBatches.length > 0 && (
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#0b0f19] border border-[#1c263c] text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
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

            <Link
              href="/advisor/queue"
              className="px-3 py-1.5 rounded-xl bg-[#172136] hover:bg-[#1e293b] border border-[#263552] text-xs font-medium text-white transition-colors"
            >
              Open Application Center →
            </Link>
          </div>
        </div>

        {filteredPending.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <div className="text-sm font-semibold text-white">
              {data.pending.length === 0
                ? "All Pending Applications Reviewed"
                : "No Matching Applications"}
            </div>
            <p className="text-xs text-[#8e9db2]">
              {data.pending.length === 0
                ? `You have no pending advising slips for ${semesterLabel}.`
                : "Try adjusting your search or batch filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0b0f19] border-b border-[#1c263c] text-[11px] font-semibold uppercase tracking-wider text-[#8e9db2]">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-3">Cohort</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center">Courses / Cr</th>
                  <th className="py-3 px-3 text-center">Payment</th>
                  <th className="py-3 px-3">Submitted</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c263c]">
                {filteredPending.slice(0, 10).map((app) => (
                  <tr key={app.registrationId} className="hover:bg-[#172136]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white text-sm">
                        {app.student.full_name}
                      </div>
                      <div className="font-mono text-emerald-400 text-xs">
                        {app.student.diu_id || "—"}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="font-mono text-slate-300">
                        {app.previousSection} → {app.desiredSection}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          app.status === "rejected"
                            ? "bg-[#2e1014] border-[#881337] text-[#fb7185]"
                            : app.isUnderReview
                            ? "bg-[#0c223d] border-[#0369a1] text-[#38bdf8]"
                            : "bg-[#2b200b] border-[#78350f] text-[#f59e0b]"
                        }`}
                      >
                        {app.statusLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono text-slate-200">
                      {app.totalCourses} ({app.totalCredits.toFixed(1)} Cr)
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          app.paymentCleared
                            ? "bg-[#062822] border-[#064e3b] text-[#10b981]"
                            : "bg-[#2b200b] border-[#78350f] text-[#f59e0b]"
                        }`}
                      >
                        {app.paymentCleared ? "Cleared" : "Pending"}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-[#8e9db2] font-mono">{app.formattedDate}</td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/advisor/review/${app.registrationId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008764] hover:bg-[#007153] text-white text-xs font-semibold transition-colors"
                      >
                        <span>Review</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Quick Navigation Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/advisor/queue"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-amber-400 shrink-0">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              Application Center
            </div>
            <div className="text-xs text-[#8e9db2]">Pending, Approved &amp; Not Applied</div>
          </div>
        </Link>

        <Link
          href="/advisor/students"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-sky-400 shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              My Assigned Students
            </div>
            <div className="text-xs text-[#8e9db2]">Full cohort roster &amp; CSV export</div>
          </div>
        </Link>

        <Link
          href="/advisor/history"
          className="bg-[#121827] hover:bg-[#151d30] border border-[#1c263c] rounded-2xl p-4 flex items-center gap-3.5 transition-colors group"
        >
          <div className="h-10 w-10 rounded-xl bg-[#172136] flex items-center justify-center text-emerald-400 shrink-0">
            <History className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
              Review History
            </div>
            <div className="text-xs text-[#8e9db2]">Signed determinations audit log</div>
          </div>
        </Link>
      </div>
    </div>
  );
}
