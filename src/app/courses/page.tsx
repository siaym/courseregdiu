import { AppShell } from "@/components/shell/app-shell";
import { requireOnboarded } from "@/lib/auth/roles";
import { UnifiedCoursesWorkspace } from "@/components/student/unified-courses-workspace";
import {
  getBatchSemesterCourses,
  getAllActiveCatalogCourses,
  normalizeBatch,
} from "@/lib/curriculum/batch-course-service";
import { getStudentPaymentClearance } from "@/lib/payment/payment-service";
import { getStudentRegistrationDetail } from "@/lib/student/student-data-service";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export interface StudentSemesterOption {
  id: string;
  label: string;
  isActive: boolean;
}

export default async function CoursesPage() {
  const { user, profile } = await requireOnboarded("/courses");

  let activeSemesterId = "";
  let activeSemesterName = "Active Semester";
  let registrationWindowLabel = "Open for Registration";
  let semesterOptions: StudentSemesterOption[] = [];

  try {
    const supabase = await getSupabaseServerClient();
    const { data: semRows } = await supabase
      .from("semesters")
      .select("id, name, season, year, is_active, is_archived, registration_starts_at, registration_ends_at")
      .eq("is_archived", false)
      .order("year", { ascending: false });

    if (semRows && semRows.length > 0) {
      const list = semRows as Array<{
        id: string;
        name?: string | null;
        season: string;
        year: number;
        is_active: boolean;
        registration_starts_at?: string | null;
        registration_ends_at?: string | null;
      }>;
      semesterOptions = list.map((s) => ({
        id: s.id,
        label: s.name || `${s.season.charAt(0).toUpperCase() + s.season.slice(1)} ${s.year}`,
        isActive: s.is_active,
      }));
      const activeSem = list.find((s) => s.is_active) || list[0];
      activeSemesterId = activeSem.id;
      activeSemesterName =
        activeSem.name ||
        `${activeSem.season.charAt(0).toUpperCase() + activeSem.season.slice(1)} ${activeSem.year}`;
      if (activeSem.registration_starts_at && activeSem.registration_ends_at) {
        const start = new Date(activeSem.registration_starts_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        const end = new Date(activeSem.registration_ends_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        registrationWindowLabel = `${start} – ${end}`;
      }
    }
  } catch {
    // Graceful degradation
  }

  const studentBatch = normalizeBatch(profile.batch || "72");
  const [batchCourseRecords, allCatalogCourses, paymentClearance, dbRegistration, dbSections] =
    await Promise.all([
      activeSemesterId ? getBatchSemesterCourses(activeSemesterId, studentBatch) : Promise.resolve([]),
      getAllActiveCatalogCourses(),
      activeSemesterId ? getStudentPaymentClearance(profile.id, activeSemesterId) : Promise.resolve(null),
      activeSemesterId
        ? getStudentRegistrationDetail(profile.id, activeSemesterId, activeSemesterName)
        : Promise.resolve(null),
      (async () => {
        if (!activeSemesterId) return [];
        try {
          const supabase = await getSupabaseServerClient();
          const { data } = await supabase
            .from("sections")
            .select(
              "id, course_id, section_name, semester_id, capacity, enrolled_count, room, schedule, instructor_name, created_at"
            )
            .eq("semester_id", activeSemesterId);
          return (data || []) as Array<{
            id: string;
            course_id: string;
            section_name: string;
            semester_id: string;
            capacity: number;
            enrolled_count: number;
            room: string | null;
            schedule: import("@/types/database").ScheduleSlot[];
            instructor_name: string | null;
            created_at: string;
          }>;
        } catch {
          return [];
        }
      })(),
    ]);

  const eligibleCourses = batchCourseRecords.map((r) => r.course);

  const initialActiveRegistration = dbRegistration
    ? {
        id: dbRegistration.id,
        status: dbRegistration.status,
        previous_section: dbRegistration.previousSection || "",
        desired_section: dbRegistration.desiredSection || "",
        reference_id: dbRegistration.referenceId || "",
        submitted_at: dbRegistration.submittedAt || "",
        advisor_notes: dbRegistration.advisorNotes,
        courses: dbRegistration.courses.map((c) => ({
          courseId: c.courseId,
          courseCode: c.courseCode,
          courseTitle: c.courseTitle,
          credits: c.credits,
          sectionId: c.sectionId,
          sectionName: c.sectionName,
          courseType: c.courseType,
        })),
        totalCredits: dbRegistration.totalCredits,
        generalCourseCount: dbRegistration.generalCourseCount,
        retakeCourseCount: dbRegistration.retakeCourseCount,
      }
    : null;

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={activeSemesterName}>
      <UnifiedCoursesWorkspace
        initialProfile={profile}
        initialActiveRegistration={initialActiveRegistration}
        eligibleCourses={eligibleCourses}
        allCatalogCourses={allCatalogCourses}
        initialSections={dbSections}
        semesters={semesterOptions}
        activeSemesterId={activeSemesterId}
        studentBatch={studentBatch}
        activeSemesterName={activeSemesterName}
        registrationWindowLabel={registrationWindowLabel}
        paymentClearance={paymentClearance}
      />
    </AppShell>
  );
}
