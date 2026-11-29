"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Avatar } from "@/components/ui/avatar";
import {
  User,
  GraduationCap,
  Mail,
  Phone,
  Building,
  ShieldCheck,
  Check,
  Pencil,
  X,
} from "lucide-react";
import type { Database } from "@/types/database";
import type { AssignedAdvisorSummary } from "@/lib/student/student-data-service";
import { updateStudentPhoneAction } from "@/app/student/actions";

interface StudentProfileViewProps {
  profile: Database["public"]["Tables"]["profiles"]["Row"];
  assignedAdvisor: AssignedAdvisorSummary | null;
  authorizedEmails: Array<{ email: string; emailType: string }>;
  semesterLabel: string;
}

export function StudentProfileView({
  profile,
  assignedAdvisor,
  authorizedEmails,
  semesterLabel,
}: StudentProfileViewProps) {
  const [phone, setPhone] = React.useState(profile.phone || "");
  const [isEditingPhone, setIsEditingPhone] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const completedCredits = Number(profile.completed_credits) || 0;
  const degreeRequirement = 148;
  const progressPct = Math.min(100, Math.round((completedCredits / degreeRequirement) * 100));

  const altEmails = authorizedEmails.filter(
    (e) => e.emailType !== "primary_diu" && e.email !== profile.email
  );

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await updateStudentPhoneAction(phone);
      if (res.success) {
        setFeedback({ type: "success", text: "Contact phone updated." });
        setIsEditingPhone(false);
      } else {
        setFeedback({ type: "error", text: res.error || "Failed to update phone." });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update phone.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100 max-w-5xl mx-auto py-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#1c263c]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <User className="h-7 w-7 text-[#008764]" />
              <span>Student Academic Profile</span>
            </h1>
            <Badge
              variant="outline"
              className="border-emerald-700/50 bg-emerald-950/40 text-emerald-300 text-[11px] font-mono"
            >
              Verified Record
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-[#8e9db2] mt-1">
            Daffodil International University • {semesterLabel}
          </p>
        </div>
      </div>

      {/* Main Student Identity Card */}
      <Card className="border-[#1c263c] bg-[#121827] shadow-sm overflow-hidden">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1c263c]">
            <div className="flex items-center gap-4">
              <Avatar
                src={profile.avatar_url}
                fallbackText={profile.full_name}
                className="h-16 w-16 rounded-2xl border border-[#263552] bg-[#172136] text-emerald-400 font-bold"
              />
              <div>
                <h2 className="text-xl font-bold text-white">{profile.full_name}</h2>
                <div className="flex items-center gap-2 text-xs text-[#8e9db2] mt-1 flex-wrap">
                  <span className="font-mono font-bold text-emerald-400">
                    {profile.diu_id || "ID Pending"}
                  </span>
                  {profile.batch && (
                    <>
                      <span>•</span>
                      <span>Batch {profile.batch}</span>
                    </>
                  )}
                  {profile.department_code && (
                    <>
                      <span>•</span>
                      <span>Dept. of {profile.department_code}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3.5 py-2 rounded-xl bg-[#0b0f19] border border-[#1c263c] text-center">
                <div className="text-[11px] text-[#8e9db2]">CGPA</div>
                <div className="text-base font-bold font-mono text-emerald-400">
                  {(Number(profile.cgpa) || 0).toFixed(2)}
                </div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-[#0b0f19] border border-[#1c263c] text-center">
                <div className="text-[11px] text-[#8e9db2]">Completed</div>
                <div className="text-base font-bold font-mono text-white">
                  {completedCredits} Cr
                </div>
              </div>
            </div>
          </div>

          {/* Contact & Affiliation Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2]">Institutional Email</span>
              <div className="font-mono font-semibold text-slate-200 flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="truncate">{profile.email}</span>
              </div>
              {altEmails.length > 0 && (
                <div className="pt-1 text-[11px] text-emerald-400 font-mono">
                  Authorized Personal: {altEmails.map((e) => e.email).join(", ")}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#8e9db2]">Contact Phone</span>
                {!isEditingPhone && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingPhone(true);
                      setFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 text-[11px] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {isEditingPhone ? (
                <form onSubmit={handleSavePhone} className="flex items-center gap-2 pt-1">
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+880 1XXX-XXXXXX"
                    className="h-8 text-xs bg-[#121827] border-[#263552] text-white font-mono"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSaving}
                    className="h-8 px-2.5 bg-[#008764] hover:bg-[#007153] text-white text-xs cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setIsEditingPhone(false);
                      setPhone(profile.phone || "");
                    }}
                    className="h-8 px-2.5 border-[#1c263c] bg-[#121827] text-slate-300 text-xs cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </form>
              ) : (
                <div className="font-mono font-semibold text-slate-200 flex items-center gap-2">
                  <Phone className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{phone || "Not provided"}</span>
                </div>
              )}

              {feedback && (
                <p
                  className={`text-[11px] ${
                    feedback.type === "success" ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {feedback.text}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2]">Department &amp; Program</span>
              <div className="font-semibold text-white flex items-center gap-2">
                <Building className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  {profile.department_code
                    ? `Department of ${profile.department_code}`
                    : "Undergraduate Program"}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2]">Assigned Academic Advisor</span>
              <div className="font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{assignedAdvisor ? assignedAdvisor.fullName : "Assignment Pending"}</span>
              </div>
              {assignedAdvisor?.email && (
                <div className="text-[11px] font-mono text-[#8e9db2] pl-6">
                  {assignedAdvisor.email}
                </div>
              )}
            </div>
          </div>

          {/* Degree Progress */}
          <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-emerald-400" />
                <span>Degree Credit Progression</span>
              </span>
              <span className="font-mono text-slate-300">
                {completedCredits} / {degreeRequirement} Credits ({progressPct}%)
              </span>
            </div>
            <Progress value={progressPct} className="h-2 bg-[#172136]" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
