import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getStudentPaymentClearance, type PaymentStatus } from "@/lib/payment/payment-service";
import type { RegistrationStatus, ScheduleSlot, UserRole } from "@/types/database";

export interface AdvisorReviewItemSection {
  id: string;
  section_name: string;
  capacity: number;
  enrolled_count: number;
  room: string | null;
  instructor_name: string | null;
  schedule: ScheduleSlot[];
}

export interface AdvisorReviewCourseItem {
  itemId: string;
  status: string;
  courseType: "general" | "retake";
  course: {
    id: string;
    code: string;
    title: string;
    credits: number;
    prerequisite_codes: string[];
  };
  section: AdvisorReviewItemSection;
  availableSections: AdvisorReviewItemSection[];
}

export interface AdvisorReviewDetail {
  registration: {
    id: string;
    status: RegistrationStatus;
    previous_section: string | null;
    desired_section: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    advisor_notes: string | null;
    payment_reference: string | null;
  };
  semester: {
    id: string;
    label: string;
  };
  student: {
    id: string;
    full_name: string;
    diu_id: string | null;
    email: string;
    phone: string | null;
    department_code: string | null;
    batch: string | null;
    cgpa: number;
    completed_credits: number;
    alternativeEmails: string[];
  };
  paymentClearance: {
    status: PaymentStatus;
    reference: string | null;
    notes: string | null;
  };
  items: AdvisorReviewCourseItem[];
  totalCredits: number;
  prevRegistrationId: string | null;
  nextRegistrationId: string | null;
}

export interface AdvisorHistoryRecord {
  registrationId: string;
  studentId: string;
  studentName: string;
  studentDiuId: string | null;
  studentBatch: string | null;
  semesterLabel: string;
  status: RegistrationStatus;
  reviewedAt: string | null;
  advisorNotes: string | null;
  totalCourses: number;
  totalCredits: number;
}

export interface AdvisorProfileInfo {
  id: string;
  full_name: string;
  email: string;
  diu_id: string | null;
  phone: string | null;
  department_code: string | null;
  designation: string | null;
  room_number: string | null;
  schedule: string | null;
  avatar_url: string | null;
  activeSemesterLabel: string;
}

export async function getAdvisorReviewDetail(
  advisorProfileId: string,
  advisorRole: UserRole,
  registrationId: string
): Promise<AdvisorReviewDetail | null> {
  try {
    const supabase = await getSupabaseServerClient();

    const { data: regData } = await supabase
      .from("registrations")
      .select(
        `
        id,
        student_id,
        semester_id,
        status,
        previous_section,
        desired_section,
        submitted_at,
        reviewed_at,
        advisor_notes,
        payment_cleared,
        payment_reference,
        semester:semesters (
          id,
          name,
          season,
          year
        ),
        student:profiles!registrations_student_id_fkey (
          id,
          full_name,
          diu_id,
          email,
          phone,
          department_code,
          batch,
          cgpa,
          completed_credits
        )
      `
      )
      .eq("id", registrationId)
      .maybeSingle();

    if (!regData) return null;

    const reg = regData as unknown as {
      id: string;
      student_id: string;
      semester_id: string;
      status: RegistrationStatus;
      previous_section: string | null;
      desired_section: string | null;
      submitted_at: string | null;
      reviewed_at: string | null;
      advisor_notes: string | null;
      payment_cleared: boolean | null;
      payment_reference: string | null;
      semester: { id: string; name?: string | null; season: string; year: number } | null;
      student: {
        id: string;
        full_name: string;
        diu_id: string | null;
        email: string;
        phone: string | null;
        department_code: string | null;
        batch: string | null;
        cgpa: number | null;
        completed_credits: number | null;
      } | null;
    };

    if (!reg.student) return null;

    const semLabel = reg.semester
      ? reg.semester.name ||
        `${reg.semester.season.charAt(0).toUpperCase() + reg.semester.season.slice(1)} ${reg.semester.year}`
      : "Active Semester";

    // Fetch registration items, student alternative emails, and payment clearance in parallel
    const [itemsRes, altEmailsRes, clearance] = await Promise.all([
      supabase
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
            credits,
            prerequisite_codes
          ),
          section:sections (
            id,
            section_name,
            capacity,
            enrolled_count,
            room,
            instructor_name,
            schedule,
            course:courses (
              id,
              code,
              title,
              credits,
              prerequisite_codes
            )
          )
        `
        )
        .eq("registration_id", reg.id)
        .neq("status", "dropped"),
      supabase
        .from("authorized_emails")
        .select("email, email_type")
        .eq("profile_id", reg.student.id)
        .eq("is_active", true),
      getStudentPaymentClearance(reg.student.id, reg.semester_id),
    ]);

    const rawItems = (itemsRes.data || []) as unknown as Array<{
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
        prerequisite_codes: string[] | null;
      } | null;
      section: {
        id: string;
        section_name: string;
        capacity: number;
        enrolled_count: number;
        room: string | null;
        instructor_name: string | null;
        schedule: ScheduleSlot[] | null;
        course: {
          id: string;
          code: string;
          title: string;
          credits: number;
          prerequisite_codes: string[] | null;
        } | null;
      } | null;
    }>;

    // Fetch available sections for all courses in this registration for this semester
    const courseIds = rawItems
      .map((it) => it.section?.course?.id || it.course?.id || it.course_id)
      .filter((cid): cid is string => Boolean(cid));

    const sectionsByCourse: Record<string, AdvisorReviewItemSection[]> = {};
    if (courseIds.length > 0) {
      const { data: secRows } = await supabase
        .from("sections")
        .select("id, course_id, section_name, capacity, enrolled_count, room, instructor_name, schedule")
        .eq("semester_id", reg.semester_id)
        .in("course_id", courseIds);

      for (const s of (secRows || []) as Array<{
        id: string;
        course_id: string;
        section_name: string;
        capacity: number;
        enrolled_count: number;
        room: string | null;
        instructor_name: string | null;
        schedule: ScheduleSlot[] | null;
      }>) {
        if (!sectionsByCourse[s.course_id]) {
          sectionsByCourse[s.course_id] = [];
        }
        sectionsByCourse[s.course_id].push({
          id: s.id,
          section_name: s.section_name,
          capacity: s.capacity,
          enrolled_count: s.enrolled_count,
          room: s.room,
          instructor_name: s.instructor_name,
          schedule: Array.isArray(s.schedule) ? s.schedule : [],
        });
      }
    }

    const items: AdvisorReviewCourseItem[] = rawItems
      .filter((it) => Boolean(it.section?.course || it.course || it.course_code_snapshot))
      .map((it) => {
        const sec = it.section;
        const crs = sec?.course || it.course;
        const code = crs?.code || it.course_code_snapshot || "COURSE";
        const title = crs?.title || it.course_title_snapshot || "Course";
        const credits = Number(crs?.credits ?? it.credits_snapshot ?? 0);
        const courseId = crs?.id || it.course_id || it.id;
        const isLab = title.toLowerCase().includes("lab") || credits <= 1.5;
        const fallbackSecName = reg.desired_section
          ? isLab
            ? `${reg.desired_section}1`
            : reg.desired_section
          : "TBA";

        const currentSec: AdvisorReviewItemSection = sec
          ? {
              id: sec.id,
              section_name: sec.section_name,
              capacity: sec.capacity,
              enrolled_count: sec.enrolled_count,
              room: sec.room,
              instructor_name: sec.instructor_name,
              schedule: Array.isArray(sec.schedule) ? sec.schedule : [],
            }
          : {
              id: `unlinked-${it.id}`,
              section_name: fallbackSecName,
              capacity: isLab ? 25 : 50,
              enrolled_count: 0,
              room: null,
              instructor_name: null,
              schedule: [],
            };
        const avail = sectionsByCourse[courseId] || [currentSec];

        const resolvedType =
          it.course_type === "retake" || it.classification === "retake" ? "retake" : "general";

        return {
          itemId: it.id,
          status: it.status,
          courseType: resolvedType,
          course: {
            id: courseId,
            code,
            title,
            credits,
            prerequisite_codes: Array.isArray(crs?.prerequisite_codes)
              ? crs.prerequisite_codes
              : [],
          },
          section: currentSec,
          availableSections: avail,
        };
      });

    // Resolve Prev/Next registrations in the advisor's queue for this semester
    let prevRegistrationId: string | null = null;
    let nextRegistrationId: string | null = null;
    try {
      let queueQuery = supabase
        .from("registrations")
        .select("id")
        .eq("semester_id", reg.semester_id)
        .in("status", ["pending_advisor", "approved", "rejected"])
        .order("submitted_at", { ascending: true });

      if (advisorRole === "advisor") {
        const { data: asgRows } = await supabase
          .from("advisor_assignments")
          .select("student_id")
          .eq("advisor_id", advisorProfileId)
          .eq("is_active", true);
        const studentIds = (asgRows || []).map((a) => (a as { student_id: string }).student_id);
        if (studentIds.length > 0) {
          queueQuery = queueQuery.in("student_id", studentIds);
        }
      }

      const { data: queueList } = await queueQuery;
      const ids = (queueList || []).map((q) => (q as { id: string }).id);
      const idx = ids.indexOf(reg.id);
      if (idx > 0) prevRegistrationId = ids[idx - 1];
      if (idx >= 0 && idx < ids.length - 1) nextRegistrationId = ids[idx + 1];
    } catch {
      // Non-critical paging
    }

    const altEmails = ((altEmailsRes.data || []) as Array<{ email: string; email_type: string }>)
      .filter((e) => e.email_type !== "primary_diu" && e.email !== reg.student!.email)
      .map((e) => e.email);

    return {
      registration: {
        id: reg.id,
        status: reg.status,
        previous_section: reg.previous_section,
        desired_section: reg.desired_section,
        submitted_at: reg.submitted_at,
        reviewed_at: reg.reviewed_at,
        advisor_notes: reg.advisor_notes,
        payment_reference: reg.payment_reference,
      },
      semester: {
        id: reg.semester_id,
        label: semLabel,
      },
      student: {
        id: reg.student.id,
        full_name: reg.student.full_name,
        diu_id: reg.student.diu_id,
        email: reg.student.email,
        phone: reg.student.phone,
        department_code: reg.student.department_code,
        batch: reg.student.batch,
        cgpa: Number(reg.student.cgpa) || 0,
        completed_credits: Number(reg.student.completed_credits) || 0,
        alternativeEmails: altEmails,
      },
      paymentClearance: {
        status:
          clearance?.status === "cleared" || reg.payment_cleared
            ? "cleared"
            : clearance?.status || "awaiting_verification",
        reference: clearance?.referenceCode || reg.payment_reference,
        notes:
          clearance?.notes ||
          (reg.payment_cleared
            ? "Student declared tuition paid on registration submission."
            : null),
      },
      items,
      totalCredits: items.reduce((sum, it) => sum + it.course.credits, 0),
      prevRegistrationId,
      nextRegistrationId,
    };
  } catch {
    return null;
  }
}

export async function getAdvisorHistoryData(
  advisorProfileId: string
): Promise<AdvisorHistoryRecord[]> {
  try {
    const supabase = await getSupabaseServerClient();

    // Find all students assigned to this advisor
    const { data: asgRows } = await supabase
      .from("advisor_assignments")
      .select("student_id")
      .or(`advisor_id.eq.${advisorProfileId},advisor_profile_id.eq.${advisorProfileId}`)
      .eq("is_active", true);

    const assignedStudentIds = (asgRows || []).map((r) => (r as { student_id: string }).student_id);

    let query = supabase
      .from("registrations")
      .select(
        `
        id,
        student_id,
        status,
        reviewed_at,
        advisor_notes,
        semester:semesters (
          name,
          season,
          year
        ),
        student:profiles!registrations_student_id_fkey (
          id,
          full_name,
          diu_id,
          batch
        ),
        items:registration_items (
          status,
          section:sections (
            course:courses (
              credits
            )
          )
        )
      `
      )
      .in("status", ["approved", "rejected"])
      .order("reviewed_at", { ascending: false })
      .limit(100);

    if (assignedStudentIds.length > 0) {
      query = query.or(
        `advisor_id.eq.${advisorProfileId},student_id.in.(${assignedStudentIds.join(",")})`
      );
    } else {
      query = query.eq("advisor_id", advisorProfileId);
    }

    const { data } = await query;
    if (!data) return [];

    const rows = data as unknown as Array<{
      id: string;
      student_id: string;
      status: RegistrationStatus;
      reviewed_at: string | null;
      advisor_notes: string | null;
      semester: { name?: string | null; season: string; year: number } | null;
      student: { id: string; full_name: string; diu_id: string | null; batch: string | null } | null;
      items: Array<{
        status: string;
        section: { course: { credits: number } | null } | null;
      }>;
    }>;

    return rows.map((r) => {
      const activeItems = (r.items || []).filter((it) => it.status !== "dropped");
      const totalCredits = activeItems.reduce(
        (sum, it) => sum + (Number(it.section?.course?.credits) || 0),
        0
      );
      const semLabel = r.semester
        ? r.semester.name ||
          `${r.semester.season.charAt(0).toUpperCase() + r.semester.season.slice(1)} ${r.semester.year}`
        : "Term";

      return {
        registrationId: r.id,
        studentId: r.student_id,
        studentName: r.student?.full_name || "Student",
        studentDiuId: r.student?.diu_id || null,
        studentBatch: r.student?.batch || null,
        semesterLabel: semLabel,
        status: r.status,
        reviewedAt: r.reviewed_at,
        advisorNotes: r.advisor_notes,
        totalCourses: activeItems.length,
        totalCredits,
      };
    });
  } catch {
    return [];
  }
}

export async function getAdvisorProfileInfo(
  profileId: string
): Promise<AdvisorProfileInfo | null> {
  try {
    const supabase = await getSupabaseServerClient();

    const [profRes, advRes, semRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, diu_id, phone, department_code, avatar_url")
        .eq("id", profileId)
        .maybeSingle(),
      supabase
        .from("advisor_profiles")
        .select("designation, room_number, schedule, phone")
        .or(`auth_profile_id.eq.${profileId},id.eq.${profileId}`)
        .maybeSingle(),
      supabase
        .from("semesters")
        .select("name, season, year")
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (!profRes.data) return null;

    const p = profRes.data as {
      id: string;
      full_name: string;
      email: string;
      diu_id: string | null;
      phone: string | null;
      department_code: string | null;
      avatar_url: string | null;
    };

    const a = advRes.data as {
      designation: string | null;
      room_number: string | null;
      schedule: string | null;
      phone: string | null;
    } | null;

    const s = semRes.data as { name?: string | null; season: string; year: number } | null;
    const activeSemesterLabel = s
      ? s.name || `${s.season.charAt(0).toUpperCase() + s.season.slice(1)} ${s.year}`
      : "Spring 2027";

    return {
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      diu_id: p.diu_id,
      phone: a?.phone || p.phone,
      department_code: p.department_code,
      designation: a?.designation || "Faculty Academic Advisor",
      room_number: a?.room_number || null,
      schedule: a?.schedule || null,
      avatar_url: p.avatar_url,
      activeSemesterLabel,
    };
  } catch {
    return null;
  }
}
