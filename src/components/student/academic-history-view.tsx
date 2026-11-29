"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  History,
  Download,
  Calendar,
  CheckCircle2,
  GraduationCap,
} from "lucide-react";
import type { Database } from "@/types/database";
import type { StudentAcademicTermRecord } from "@/lib/student/student-data-service";

interface AcademicHistoryViewProps {
  profile: Database["public"]["Tables"]["profiles"]["Row"];
  terms: StudentAcademicTermRecord[];
}

export function AcademicHistoryView({ profile, terms }: AcademicHistoryViewProps) {
  const recordedCredits = terms.reduce((sum, t) => sum + t.totalCredits, 0);
  const displayCredits =
    profile.completed_credits && profile.completed_credits > 0
      ? profile.completed_credits
      : recordedCredits;

  return (
    <div className="space-y-6 max-w-5xl mx-auto py-2 text-slate-100">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#1c263c]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <History className="h-7 w-7 text-[#008764]" />
            <span>Academic History &amp; Enrolled Terms</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#8e9db2] mt-1">
            Official academic summary for Student ID:{" "}
            <code className="font-mono text-emerald-400 font-semibold">
              {profile.diu_id || "Pending ID"}
            </code>
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs self-start sm:self-auto cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 mr-1.5" />
          Export Summary (PDF)
        </Button>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#1c263c] bg-[#121827] p-5">
          <div className="text-xs text-[#8e9db2] mb-1">Cumulative GPA</div>
          <div className="text-2xl font-bold text-emerald-400 font-mono">
            {(Number(profile.cgpa) || 0).toFixed(2)} / 4.00
          </div>
          <div className="text-[11px] text-[#8e9db2] mt-1">Official DIU Grading Scale</div>
        </Card>

        <Card className="border-[#1c263c] bg-[#121827] p-5">
          <div className="text-xs text-[#8e9db2] mb-1">Credits Completed</div>
          <div className="text-2xl font-bold text-white font-mono">
            {Number(displayCredits).toFixed(1)} Credits
          </div>
          <div className="text-[11px] text-[#8e9db2] mt-1">Degree Requirement: ~148 Cr</div>
        </Card>

        <Card className="border-[#1c263c] bg-[#121827] p-5">
          <div className="text-xs text-[#8e9db2] mb-1">Academic Standing</div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-white">
              {Number(profile.cgpa) > 0 && Number(profile.cgpa) < 2.0
                ? "Academic Probation"
                : "Good Standing"}
            </span>
            <Badge
              variant="outline"
              className="border-emerald-700 bg-emerald-950/50 text-emerald-300 text-[10px]"
            >
              Active
            </Badge>
          </div>
          <div className="text-[11px] text-[#8e9db2] mt-1">
            {profile.department_code ? `Department of ${profile.department_code}` : "DIU"}
            {profile.batch ? ` • Batch ${profile.batch}` : ""}
          </div>
        </Card>
      </div>

      {/* Approved Term Records */}
      {terms.length === 0 ? (
        <Card className="border-[#1c263c] bg-[#121827] p-8 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#172136] border border-[#263552] flex items-center justify-center">
            <GraduationCap className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="text-sm font-bold text-white">No Approved Term Records Found</div>
          <p className="text-xs text-[#8e9db2] max-w-md mx-auto leading-relaxed">
            Approved semester registrations and enrolled course histories will appear here once
            your advising applications are approved by your faculty advisor.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {terms.map((term) => (
            <Card key={term.registrationId} className="border-[#1c263c] bg-[#121827] overflow-hidden">
              <CardHeader className="py-3.5 px-5 bg-[#0b0f19] border-b border-[#1c263c] flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-emerald-400" />
                  <CardTitle className="text-sm font-bold text-white">
                    {term.semesterLabel}
                  </CardTitle>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono text-slate-300">
                    {term.totalCredits.toFixed(1)} Credits
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approved
                  </span>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#121827] border-b border-[#1c263c] text-[11px] uppercase tracking-wider text-[#8e9db2]">
                    <tr>
                      <th className="py-2.5 px-5">Course Code</th>
                      <th className="py-2.5 px-3">Course Title</th>
                      <th className="py-2.5 px-3">Section</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-5 text-right">Credits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1c263c]">
                    {term.courses.map((c, idx) => (
                      <tr key={`${c.courseCode}-${idx}`} className="hover:bg-[#172136]/40">
                        <td className="py-2.5 px-5 font-mono font-bold text-emerald-400">
                          {c.courseCode}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">{c.courseTitle}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">{c.sectionName}</td>
                        <td className="py-2.5 px-3 capitalize text-[#8e9db2]">{c.courseType}</td>
                        <td className="py-2.5 px-5 text-right font-mono text-white">
                          {c.credits.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
