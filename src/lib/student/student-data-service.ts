import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { RegistrationStatus, ScheduleSlot } from "@/types/database";

export interface ActiveSemesterInfo {
  id: string;
  label: string;
  season: string;
  year: number;
  registrationStartsAt: string | null;
  registrationEndsAt: string | null;
  registrationWindowLabel: string;
}

export interface AssignedAdvisorSummary {
  fullName: string;
  designation?: string | null;
  email: string;
  phone?: string | null;
  departmentCode: string | null;
  roomNumber: string | null;
  schedule?: string | null;
}

export interface StudentRegisteredCourseItem {
  itemId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  sectionId: string;
  sectionName: string;
  room: string | null;
  instructorName: string | null;
  schedule: ScheduleSlot[];
  courseType: "general" | "retake";
  itemStatus: string;
}

export interface StudentRegistrationDetail {
  id: string;
  semesterId: string;
  semesterLabel: string;
  status: RegistrationStatus;
  previousSection: string | null;
  desiredSection: string | null;
  referenceId: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  advisorNotes: string | null;
  courses: StudentRegisteredCourseItem[];
  totalCredits: number;
  generalCourseCount: number;
  retakeCourseCount: number;
}

export interface StudentAcademicTermRecord {
  registrationId: string;
  semesterId: string;
  semesterLabel: string;
  year: number;
  season: string;
  approvedAt: string | null;
  totalCredits: number;
  courses: Array<{
    courseCode: string;
    courseTitle: string;
    credits: number;
    sectionName: string;
    courseType: "general" | "retake";
  }>;
}

function formatSemesterLabel(sem: {
  name?: string | null;
  season: string;
  year: number;
}): string {
  return (
    sem.name ||
    `${sem.season.charAt(0).toUpperCase() + sem.season.slice(1)} ${sem.year}`
  );
}

export async function getActiveSemesterInfo(): Promise<ActiveSemesterInfo> {
  const fallback: ActiveSemesterInfo = {
    id: "",
    label: "No Active Semester",
    season: "spring",
    year: new Date().getFullYear(),
    registrationStartsAt: null,
    registrationEndsAt: null,
    registrationWindowLabel: "Schedule pending",
  };

  try {
    const supabase = await getSupabaseServerClient();
    const { data: activeSem } = await supabase
      .from("semesters")
      .select("id, name, season, year, registration_starts_at, registration_ends_at")
      .eq("is_active", true)
      .maybeSingle();

    if (!activeSem) return fallback;

    const sem = activeSem as {
      id: string;
      name?: string | null;
      season: string;
      year: number;
      registration_starts_at: string | null;
      registration_ends_at: string | null;
    };

    let registrationWindowLabel = "Open for Registration";
    if (sem.registration_starts_at && sem.registration_ends_at) {
      const start = new Date(sem.registration_starts_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const end = new Date(sem.registration_ends_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      registrationWindowLabel = `${start} – ${end}`;
    }

    return {
      id: sem.id,
      label: formatSemesterLabel(sem),
      season: sem.season,
      year: sem.year,
      registrationStartsAt: sem.registration_starts_at,
      registrationEndsAt: sem.registration_ends_at,
      registrationWindowLabel,
    };
  } catch {
    return fallback;
  }
}

export async function getStudentAssignedAdvisor(
  profileId: string,
  diuId: string | null,
  semesterId: string
): Promise<AssignedAdvisorSummary | null> {
  if (!semesterId) return null;

  try {
    const supabase = await getSupabaseServerClient();
    const { data: asgData } = await supabase
      .from("advisor_assignments")
      .select("advisor_id, advisor_profile_id")
      .eq("student_id", profileId)
      .eq("semester_id", semesterId)
      .eq("is_active", true)
      .maybeSingle();

    let asg = asgData as {
      advisor_id: string | null;
      advisor_profile_id: string | null;
    } | null;

    if (!asg && diuId) {
      try {
        const { data: matchedAdvProfileId } = await (
          supabase.rpc as unknown as (
            fn: string,
            args: Record<string, unknown>
          ) => Promise<{ data: string | null }>
        )("resolve_student_advisor_from_rules", { p_semester_id: semesterId });

        if (matchedAdvProfileId) {
          asg = { advisor_id: null, advisor_profile_id: matchedAdvProfileId };
        }
      } catch {
        // Ignore if RPC not available
      }
    }

    if (asg?.advisor_profile_id) {
      const { data: advProf } = await supabase
        .from("advisor_profiles")
        .select("full_name, designation, email, phone, department_code, room_number, schedule")
        .eq("id", asg.advisor_profile_id)
        .maybeSingle();

      if (advProf) {
        const ap = advProf as {
          full_name: string;
          designation: string | null;
          email: string;
          phone: string | null;
          department_code: string | null;
          room_number: string | null;
          schedule: string | null;
        };
        return {
          fullName: ap.full_name,
          designation: ap.designation,
          email: ap.email,
          phone: ap.phone,
          departmentCode: ap.department_code,
          roomNumber: ap.room_number,
          schedule: ap.schedule,
        };
      }
    } else if (asg?.advisor_id) {
      const { data: advUser } = await supabase
        .from("profiles")
        .select("full_name, email, phone, department_code")
        .eq("id", asg.advisor_id)
        .maybeSingle();

      if (advUser) {
        const au = advUser as {
          full_name: string;
          email: string;
          phone: string | null;
          department_code: string | null;
        };
        return {
          fullName: au.full_name,
          email: au.email,
          phone: au.phone,
          departmentCode: au.department_code,
          roomNumber: null,
        };
      }
    }
  } catch {
    // Fail safely
  }

  return null;
}

export async function getStudentRegistrationDetail(
  profileId: string,
  semesterId: string,
  semesterLabel: string
): Promise<StudentRegistrationDetail | null> {
  if (!semesterId) return null;

  try {
    const supabase = await getSupabaseServerClient();
    const { data: regRow } = await supabase
      .from("registrations")
      .select(
        "id, semester_id, status, previous_section, desired_section, payment_reference, submitted_at, reviewed_at, advisor_notes"
      )
      .eq("student_id", profileId)
      .eq("semester_id", semesterId)
      .maybeSingle();

    if (!regRow) return null;

    const reg = regRow as {
      id: string;
      semester_id: string;
      status: RegistrationStatus;
      previous_section: string | null;
      desired_section: string | null;
      payment_reference: string | null;
      submitted_at: string | null;
      reviewed_at: string | null;
      advisor_notes: string | null;
    };

    const { data: itemsData } = await supabase
      .from("registration_items")
      .select(
        `
        id,
        status,
        course_type,
        classification,
        course_id,
        course_code_snapshot,
        course_title_snapshot,
        credits_snapshot,
        course:courses (
          id,
          code,
          title,
          credits
        ),
        section:sections (
          id,
          section_name,
          room,
          instructor_name,
          schedule,
          course:courses (
            id,
            code,
            title,
            credits
          )
        )
      `
      )
      .eq("registration_id", reg.id)
      .neq("status", "dropped");

    const rawItems = (itemsData || []) as unknown as Array<{
      id: string;
      status: string;
      course_type?: string | null;
      classification?: string | null;
      course_id?: string | null;
      course_code_snapshot?: string | null;
      course_title_snapshot?: string | null;
      credits_snapshot?: number | null;
      course?: {
        id: string;
        code: string;
        title: string;
        credits: number;
      } | null;
      section: {
        id: string;
        section_name: string;
        room: string | null;
        instructor_name: string | null;
        schedule: ScheduleSlot[] | null;
        course: {
          id: string;
          code: string;
          title: string;
          credits: number;
        } | null;
      } | null;
    }>;

    const courses: StudentRegisteredCourseItem[] = rawItems
      .filter((it) => Boolean(it.section?.course || it.course || it.course_code_snapshot))
      .map((it) => {
        const sec = it.section;
        const crs = sec?.course || it.course;
        const courseCode = crs?.code || it.course_code_snapshot || "COURSE";
        const courseTitle = crs?.title || it.course_title_snapshot || "Course";
        const credits = Number(crs?.credits ?? it.credits_snapshot ?? 0);
        const courseId = crs?.id || it.course_id || it.id;
        const isLab = courseTitle.toLowerCase().includes("lab") || credits <= 1.5;
        const fallbackSectionName = reg.desired_section
          ? isLab
            ? `${reg.desired_section}1`
            : reg.desired_section
          : "TBA";
        const courseType: "general" | "retake" =
          it.course_type === "retake" || it.classification === "retake" ? "retake" : "general";
        return {
          itemId: it.id,
          courseId,
          courseCode,
          courseTitle,
          credits,
          sectionId: sec?.id || `unlinked-${it.id}`,
          sectionName: sec?.section_name || fallbackSectionName,
          room: sec?.room || null,
          instructorName: sec?.instructor_name || null,
          schedule: sec && Array.isArray(sec.schedule) ? sec.schedule : [],
          courseType,
          itemStatus: it.status,
        };
      });

    const totalCredits = courses.reduce((sum, c) => sum + c.credits, 0);
    const generalCourseCount = courses.filter((c) => c.courseType === "general").length;
    const retakeCourseCount = courses.filter((c) => c.courseType === "retake").length;

    return {
      id: reg.id,
      semesterId: reg.semester_id,
      semesterLabel,
      status: reg.status,
      previousSection: reg.previous_section,
      desiredSection: reg.desired_section,
      referenceId: reg.payment_reference || `REG-${reg.id.slice(0, 8).toUpperCase()}`,
      submittedAt: reg.submitted_at,
      reviewedAt: reg.reviewed_at,
      advisorNotes: reg.advisor_notes,
      courses,
      totalCredits,
      generalCourseCount,
      retakeCourseCount,
    };
  } catch {
    return null;
  }
}

export async function getStudentAcademicHistory(
  profileId: string
): Promise<StudentAcademicTermRecord[]> {
  try {
    const supabase = await getSupabaseServerClient();
    const { data: regs } = await supabase
      .from("registrations")
      .select(
        `
        id,
        semester_id,
        reviewed_at,
        semester:semesters (
          id,
          name,
          season,
          year
        ),
        items:registration_items (
          status,
          course_type,
          section:sections (
            section_name,
            course:courses (
              code,
              title,
              credits
            )
          )
        )
      `
      )
      .eq("student_id", profileId)
      .eq("status", "approved")
      .order("created_at", { ascending: false });

    if (!regs || regs.length === 0) return [];

    const rows = regs as unknown as Array<{
      id: string;
      semester_id: string;
      reviewed_at: string | null;
      semester: { id: string; name?: string | null; season: string; year: number } | null;
      items: Array<{
        status: string;
        course_type?: string | null;
        section: {
          section_name: string;
          course: { code: string; title: string; credits: number } | null;
        } | null;
      }>;
    }>;

    return rows
      .filter((r) => r.semester)
      .map((r) => {
        const sem = r.semester!;
        const courses = (r.items || [])
          .filter((it) => it.status !== "dropped" && it.section?.course)
          .map((it) => ({
            courseCode: it.section!.course!.code,
            courseTitle: it.section!.course!.title,
            credits: Number(it.section!.course!.credits) || 0,
            sectionName: it.section!.section_name,
            courseType: (it.course_type === "retake" ? "retake" : "general") as
              | "general"
              | "retake",
          }));

        return {
          registrationId: r.id,
          semesterId: r.semester_id,
          semesterLabel: formatSemesterLabel(sem),
          year: sem.year,
          season: sem.season,
          approvedAt: r.reviewed_at,
          totalCredits: courses.reduce((sum, c) => sum + c.credits, 0),
          courses,
        };
      });
  } catch {
    return [];
  }
}

export async function getStudentAuthorizedEmails(
  profileId: string
): Promise<Array<{ email: string; emailType: string }>> {
  try {
    const supabase = await getSupabaseServerClient();
    const { data } = await supabase
      .from("authorized_emails")
      .select("email, email_type")
      .eq("profile_id", profileId)
      .eq("is_active", true);

    return (data || []).map((row) => ({
      email: (row as { email: string }).email,
      emailType: (row as { email_type: string }).email_type,
    }));
  } catch {
    return [];
  }
}
