"use client";

import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  User,
  Building,
  Mail,
  Clock,
  CheckCircle2,
  MapPin,
  Phone,
  Pencil,
  Check,
  X,
} from "lucide-react";
import type { AdvisorProfileInfo } from "@/lib/advisor/review-service";
import { updateAdvisorConsultationAction } from "@/app/advisor/actions";

interface AdvisorProfileViewProps {
  profile: AdvisorProfileInfo;
}

export function AdvisorProfileView({ profile }: AdvisorProfileViewProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [phone, setPhone] = React.useState(profile.phone || "");
  const [roomNumber, setRoomNumber] = React.useState(profile.room_number || "");
  const [schedule, setSchedule] = React.useState(profile.schedule || "");
  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await updateAdvisorConsultationAction({
        phone,
        roomNumber,
        schedule,
      });
      if (res.success) {
        setFeedback({ type: "success", text: res.message || "Profile updated." });
        setIsEditing(false);
      } else {
        setFeedback({ type: "error", text: res.error || "Update failed." });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Update failed.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100 max-w-4xl mx-auto py-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#1c263c] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <User className="h-7 w-7 text-[#008764]" />
            <span>Faculty Advisor Profile</span>
          </h1>
          <p className="text-sm text-[#8e9db2]">
            Authorized academic faculty credentials and advising consultation hours
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs font-semibold self-start sm:self-center">
          <CheckCircle2 className="h-4 w-4" />
          <span>Active Advising Commission</span>
        </div>
      </div>

      {/* Main Faculty Identity Card */}
      <div className="bg-[#121827] border border-[#1c263c] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 border-b border-[#1c263c] pb-6">
          <div className="flex items-center gap-4">
            <Avatar
              src={profile.avatar_url}
              fallbackText={profile.full_name}
              className="h-20 w-20 rounded-2xl border-2 border-emerald-500/40 shadow-sm shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {profile.full_name}
                </h2>
                <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-950/80 border border-blue-800 text-blue-300">
                  {profile.designation || "Faculty Advisor"}
                </span>
              </div>
              {profile.diu_id && (
                <div className="text-xs text-[#8e9db2] font-mono">
                  Faculty ID: <strong className="text-emerald-400 font-bold">{profile.diu_id}</strong>
                </div>
              )}
              <div className="text-xs text-slate-300">
                {profile.department_code
                  ? `Department of ${profile.department_code}`
                  : "Daffodil International University"}{" "}
                • {profile.activeSemesterLabel}
              </div>
            </div>
          </div>

          {!isEditing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsEditing(true);
                setFeedback(null);
              }}
              className="border-[#1c263c] bg-[#0b0f19] hover:bg-[#172136] text-slate-200 text-xs cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Edit Consultation Info
            </Button>
          )}
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              feedback.type === "success"
                ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
                : "bg-rose-950/40 border-rose-800 text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[#8e9db2] font-medium">Contact Phone</label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 1XXX-XXXXXX"
                  className="bg-[#0b0f19] border-[#263552] text-white font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[#8e9db2] font-medium">Office Room</label>
                <Input
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="e.g. Room 612, AB-04"
                  className="bg-[#0b0f19] border-[#263552] text-white text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[#8e9db2] font-medium">Consultation Hours / Schedule</label>
              <Input
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="e.g. Sun & Tue, 10:00 AM – 1:00 PM"
                className="bg-[#0b0f19] border-[#263552] text-white text-xs"
              />
            </div>

            <div className="flex items-center gap-2 justify-end pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(false)}
                className="border-[#1c263c] bg-[#0b0f19] text-slate-300 text-xs cursor-pointer"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
                className="bg-[#008764] hover:bg-[#007153] text-white text-xs cursor-pointer"
              >
                <Check className="h-3.5 w-3.5 mr-1" />
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2] font-medium">Departmental Affiliation</span>
              <div className="font-semibold text-white flex items-center gap-2 text-sm">
                <Building className="h-4 w-4 text-[#008764]" />
                <span>
                  {profile.department_code
                    ? `Department of ${profile.department_code}`
                    : "Faculty of Science & IT"}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2] font-medium">Institutional Email</span>
              <div className="font-mono font-semibold text-slate-200 flex items-center gap-2 text-xs truncate">
                <Mail className="h-4 w-4 text-[#008764] shrink-0" />
                <span className="truncate">{profile.email}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2] font-medium">Office Location &amp; Phone</span>
              <div className="font-semibold text-slate-200 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#008764] shrink-0" />
                <span>{roomNumber || "Office Room Not Set"}</span>
              </div>
              {phone && (
                <div className="font-mono text-[#8e9db2] flex items-center gap-2 pl-6">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  <span>{phone}</span>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#0b0f19] border border-[#1c263c] space-y-1.5">
              <span className="text-[#8e9db2] font-medium">Consultation Hours</span>
              <div className="font-semibold text-slate-200 flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#008764] shrink-0" />
                <span>{schedule || "By appointment via institutional email"}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
