"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser, getCurrentProfile, requireAssignedRegistration } from "@/lib/auth/roles";
import { sendEmail, generateAdvisorDecisionEmail } from "@/lib/email/resend";
import {
  MOCK_ADVISEE_QUEUE,
  MOCK_SECTIONS,
} from "@/lib/mock/data";
import type { RegistrationStatus } from "@/types/database";

export interface AdvisorActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Server action for advisors to finalize a student's registration (Approve or Reject/Return).
 * Strictly enforces advisor role and assignment.
 */
export async function finalizeAdvisorReviewAction({
  registrationId,
  action,
  notes,
}: {
  registrationId: string;
  action: "approve" | "reject";
  notes?: string;
}): Promise<AdvisorActionResult> {
  const user = await getCurrentUser();
  const profile = await getCurrentProfile(user);

  if (!user || !profile) {
    return {
      success: false,
      error: "Authentication required. Please sign in with your authorized faculty account.",
    };
  }

  const allowedRoles = ["advisor", "department_head", "admin"];
  if (!allowedRoles.includes(profile.role)) {
    return {
      success: false,
      error: "Unauthorized: Only assigned academic advisors and department heads can finalize reviews.",
    };
  }

  // Enforce advisor-student assignment isolation
  if (profile.role === "advisor") {
    const isAssigned = await requireAssignedRegistration(profile, registrationId);
    if (!isAssigned) {
      return {
        success: false,
        error: "Forbidden: You are not assigned as the academic advisor for this student's application.",
      };
    }
  }

  const targetStatus: RegistrationStatus = action === "approve" ? "approved" : "rejected";
  const now = new Date().toISOString();
  const isMockReg = registrationId.startsWith("reg-app-");
  const mustUseLiveDb = process.env.NODE_ENV === "production" || !isMockReg;

  if (process.env.NODE_ENV === "production" && isMockReg) {
    return {
      success: false,
      error: "Invalid registration identifier in production.",
    };
  }

  if (mustUseLiveDb) {
    // 1. Atomic Supabase finalization RPC (validates assignment, pending_advisor state, and section capacity)
    try {
      const supabase = await getSupabaseServerClient();
      const { data: rpcRes, error: rpcErr } = await (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>
        ) => Promise<{
          data: { success?: boolean; error?: string } | null;
          error: { message: string } | null;
        }>
      )("finalize_advisor_review_atomic", {
        p_registration_id: registrationId,
        p_decision: targetStatus,
        p_notes: notes || null,
      });

      if (rpcErr || !rpcRes?.success) {
        return {
          success: false,
          error: `Database error: ${rpcErr?.message || rpcRes?.error || "Failed to finalize advisor review."}`,
        };
      }

      // Best-effort transactional email notification to student with course & section breakdown
      try {
        const { data: regMeta } = await supabase
          .from("registrations")
          .select(
            `
            desired_section,
            semester:semesters(name, season, year),
            student:profiles!registrations_student_id_fkey(full_name, diu_id, email),
            items:registration_items(
              status,
              course_type,
              classification,
              course_code_snapshot,
              course_title_snapshot,
              credits_snapshot,
              course:courses(code, title, credits),
              section:sections(section_name)
            )
          `
          )
          .eq("id", registrationId)
          .maybeSingle();

        const meta = regMeta as unknown as {
          desired_section?: string | null;
          semester?: { name?: string | null; season: string; year: number } | null;
          student?: { full_name: string; diu_id: string | null; email: string } | null;
          items?: Array<{
            status: string;
            course_type?: string | null;
            classification?: string | null;
            course_code_snapshot?: string | null;
            course_title_snapshot?: string | null;
            credits_snapshot?: number | null;
            course?: { code: string; title: string; credits: number } | null;
            section?: { section_name: string } | null;
          }>;
        } | null;

        if (meta?.student?.email) {
          const semName = meta.semester
            ? meta.semester.name ||
              `${meta.semester.season.charAt(0).toUpperCase() + meta.semester.season.slice(1)} ${meta.semester.year}`
            : "Active Semester";

          const emailCourses = (meta.items || [])
            .filter((it) => it.status !== "dropped")
            .map((it) => {
              const code = it.course?.code || it.course_code_snapshot || "COURSE";
              const title = it.course?.title || it.course_title_snapshot || "Course";
              const credits = Number(it.course?.credits ?? it.credits_snapshot ?? 0);
              const isLab = title.toLowerCase().includes("lab") || credits <= 1.5;
              const fallbackSec = meta.desired_section
                ? isLab
                  ? `${meta.desired_section}1`
                  : meta.desired_section
                : "TBA";
              const sectionName = it.section?.section_name || fallbackSec;
              const courseType: "general" | "retake" =
                it.course_type === "retake" || it.classification === "retake"
                  ? "retake"
                  : "general";
              return { code, title, sectionName, courseType, credits };
            });

          const emailContent = generateAdvisorDecisionEmail({
            studentName: meta.student.full_name,
            studentId: meta.student.diu_id || "",
            semesterName: semName,
            advisorName: profile.full_name,
            decision: action === "approve" ? "approved" : "rejected",
            advisorNotes: notes || null,
            courses: emailCourses,
          });
          await sendEmail({
            to: meta.student.email,
            subject: emailContent.subject,
            html: emailContent.html,
          });
        }
      } catch {
        // Non-blocking email dispatch
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Database write failed";
      return {
        success: false,
        error: `Database error: Failed to record advisor determination (${errMsg}).`,
      };
    }
  } else {
    // Isolated non-production mock/dev update
    const appIndex = MOCK_ADVISEE_QUEUE.findIndex((a) => a.registration.id === registrationId);
    if (appIndex >= 0) {
      const existing = MOCK_ADVISEE_QUEUE[appIndex];
      if (existing) {
        existing.registration.status = targetStatus;
        existing.registration.reviewed_at = now;
        existing.registration.advisor_notes = notes || null;
        existing.isUnderReview = false;
      }
    }

    try {
      const cookieStore = await cookies();
      const studentCookie = cookieStore.get("diu_student_active_registration")?.value;
      if (studentCookie) {
        try {
          const parsed = JSON.parse(studentCookie);
          if (parsed.id === registrationId) {
            parsed.status = targetStatus;
            parsed.advisor_notes = notes || null;
            parsed.reviewed_at = now;
            cookieStore.set("diu_student_active_registration", JSON.stringify(parsed), {
              path: "/",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 7,
            });
          }
        } catch {
          // ignore parse error
        }
      }
    } catch {
      // outside cookie context
    }
  }

  revalidatePath("/advisor");
  revalidatePath(`/advisor/review/${registrationId}`);
  revalidatePath("/student/tracking");
  revalidatePath("/dashboard");

  return {
    success: true,
    message:
      action === "approve"
        ? "Application officially approved and enrolled."
        : "Advising slip returned to student with requested revisions.",
  };
}

/**
 * Server action to reassign a student's course section in their application.
 */
export async function reassignAdviseeSectionAction({
  registrationId,
  currentSectionId,
  newSectionId,
}: {
  registrationId: string;
  currentSectionId: string;
  newSectionId: string;
}): Promise<AdvisorActionResult> {
  const user = await getCurrentUser();
  const profile = await getCurrentProfile(user);

  if (!user || !profile || !["advisor", "department_head", "admin"].includes(profile.role)) {
    return {
      success: false,
      error: "Unauthorized: Advisor privileges required.",
    };
  }

  if (profile.role === "advisor") {
    const isAssigned = await requireAssignedRegistration(profile, registrationId);
    if (!isAssigned) {
      return {
        success: false,
        error: "Forbidden: You are not assigned as the academic advisor for this student's application.",
      };
    }
  }

  // 1. Atomic section switch in Supabase via switch_section_atomic RPC
  let sectionLabel = newSectionId;
  try {
    const supabase = await getSupabaseServerClient();

    const { data: targetSec, error: targetSecErr } = await supabase
      .from("sections")
      .select("id, section_name")
      .eq("id", newSectionId)
      .maybeSingle();

    if (targetSecErr) {
      return {
        success: false,
        error: `Database error: Failed to look up target section (${targetSecErr.message}).`,
      };
    }

    if (targetSec) {
      sectionLabel = (targetSec as { id: string; section_name: string }).section_name;

      const { data: rpcResult, error: rpcErr } = await (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>
        ) => Promise<{ data: { success?: boolean; error?: string } | null; error: { message: string } | null }>
      )("switch_section_atomic", {
        p_registration_id: registrationId,
        p_old_section_id: currentSectionId,
        p_new_section_id: newSectionId,
      });

      if (rpcErr || !rpcResult?.success) {
        return {
          success: false,
          error: rpcErr?.message || rpcResult?.error || "Failed to reassign section atomically.",
        };
      }

      revalidatePath(`/advisor/review/${registrationId}`);
      revalidatePath("/advisor/queue");
      return {
        success: true,
        message: `Reassigned to Section ${sectionLabel}.`,
      };
    }
  } catch (err: unknown) {
    if (process.env.NODE_ENV === "production" || isSupabaseConfigured()) {
      const msg = err instanceof Error ? err.message : "Database write failed";
      return {
        success: false,
        error: `Database error: Failed to reassign section (${msg}).`,
      };
    }
  }

  // Fallback for unit-test mock data when no live DB section row matches
  const newSection = MOCK_SECTIONS.find((s) => s.id === newSectionId);
  if (!newSection) {
    return {
      success: false,
      error: "Selected section was not found.",
    };
  }

  const app = MOCK_ADVISEE_QUEUE.find((a) => a.registration.id === registrationId);
  if (app) {
    app.items = app.items.map((it) =>
      it.section.id === currentSectionId ? { ...it, section: newSection } : it
    );
  }

  revalidatePath(`/advisor/review/${registrationId}`);
  return {
    success: true,
    message: `Reassigned to Section ${newSection.section_name}.`,
  };
}

const updateAdvisorConsultationSchema = z.object({
  phone: z.string().trim().max(25, "Phone number too long").optional().or(z.literal("")),
  roomNumber: z.string().trim().max(40, "Room number too long").optional().or(z.literal("")),
  schedule: z.string().trim().max(200, "Schedule description too long").optional().or(z.literal("")),
});

export async function updateAdvisorConsultationAction(input: {
  phone?: string;
  roomNumber?: string;
  schedule?: string;
}): Promise<AdvisorActionResult> {
  const user = await getCurrentUser();
  const profile = await getCurrentProfile(user);

  if (!user || !profile || !["advisor", "department_head", "admin"].includes(profile.role)) {
    return { success: false, error: "Unauthorized: Advisor privileges required." };
  }

  const parsed = updateAdvisorConsultationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid consultation details.",
    };
  }

  try {
    const supabase = await getSupabaseServerClient();
    const now = new Date().toISOString();

    const { error: profileErr } = await supabase
      .from("profiles")
      .update({
        phone: parsed.data.phone || null,
        updated_at: now,
      })
      .eq("id", profile.id);

    if (profileErr) {
      return {
        success: false,
        error: `Failed to update profile phone: ${profileErr.message}`,
      };
    }

    const { error: advisorErr } = await supabase
      .from("advisor_profiles")
      .update({
        phone: parsed.data.phone || null,
        room_number: parsed.data.roomNumber || null,
        schedule: parsed.data.schedule || null,
        updated_at: now,
      })
      .or(`profile_id.eq.${profile.id},id.eq.${profile.id}`);

    if (advisorErr) {
      return {
        success: false,
        error: `Profile phone updated, but advisor directory update failed: ${advisorErr.message}`,
      };
    }

    revalidatePath("/advisor/profile");
    return {
      success: true,
      message: "Consultation details updated successfully.",
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update consultation details.",
    };
  }
}
