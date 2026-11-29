import { AppShell } from "@/components/shell/app-shell";
import { requireAdmin } from "@/lib/auth/roles";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  AdminRegistrationsView,
  type AdminRegistrationRecord,
} from "@/components/admin/admin-registrations-view";

export default async function AdminRegistrationsPage({
  searchParams,
}: {
  searchParams?: Promise<{ semester?: string }> | { semester?: string };
}) {
  const { user, profile } = await requireAdmin("/admin/registrations");
  const resolvedParams = searchParams ? await searchParams : {};

  let semesters: Array<{
    id: string;
    label: string;
    isActive: boolean;
  }> = [];
  let selectedSemesterId = resolvedParams.semester || "";
  let selectedSemesterLabel = "Active Semester";
  let records: AdminRegistrationRecord[] = [];

  try {
    const supabase = await getSupabaseServerClient();
    const { data: semRows } = await supabase
      .from("semesters")
      .select("id, name, season, year, is_active, is_archived")
      .eq("is_archived", false)
      .order("year", { ascending: false });

    const semList = (semRows || []) as Array<{
      id: string;
      name?: string | null;
      season: string;
      year: number;
      is_active: boolean;
    }>;

    semesters = semList.map((s) => ({
      id: s.id,
      label: s.name || `${s.season.charAt(0).toUpperCase() + s.season.slice(1)} ${s.year}`,
      isActive: s.is_active,
    }));

    const activeSem =
      semList.find((s) => s.id === selectedSemesterId) ||
      semList.find((s) => s.is_active) ||
      semList[0];

    if (activeSem) {
      selectedSemesterId = activeSem.id;
      selectedSemesterLabel =
        activeSem.name ||
        `${activeSem.season.charAt(0).toUpperCase() + activeSem.season.slice(1)} ${activeSem.year}`;

      const { data: regRows } = await supabase
        .from("registrations")
        .select(
          `
          id,
          status,
          previous_section,
          desired_section,
          payment_cleared,
          submitted_at,
          reviewed_at,
          student:profiles!registrations_student_id_fkey(
            id,
            full_name,
            diu_id,
            email,
            batch,
            department_code
          ),
          items:registration_items(
            id,
            status,
            credits_snapshot,
            section:sections(
              course:courses(credits)
            )
          )
        `
        )
        .eq("semester_id", activeSem.id)
        .order("created_at", { ascending: false });

      records = (
        (regRows || []) as unknown as Array<{
          id: string;
          status: string;
          previous_section: string | null;
          desired_section: string | null;
          payment_cleared: boolean | null;
          submitted_at: string | null;
          reviewed_at: string | null;
          student: {
            id: string;
            full_name: string;
            diu_id: string | null;
            email: string;
            batch: string | null;
            department_code: string | null;
          } | null;
          items: Array<{
            id: string;
            status: string;
            credits_snapshot?: number | null;
            section?: { course?: { credits?: number } | null } | null;
          }>;
        }>
      ).map((r) => {
        const activeItems = (r.items || []).filter((it) => it.status !== "dropped");
        const totalCredits = activeItems.reduce(
          (sum, it) => sum + (Number(it.section?.course?.credits ?? it.credits_snapshot ?? 0) || 0),
          0
        );
        return {
          id: r.id,
          status: r.status,
          previousSection: r.previous_section || "—",
          desiredSection: r.desired_section || "—",
          paymentCleared: Boolean(r.payment_cleared),
          submittedAt: r.submitted_at,
          reviewedAt: r.reviewed_at,
          studentName: r.student?.full_name || "Unknown Student",
          studentDiuId: r.student?.diu_id || "—",
          studentEmail: r.student?.email || "—",
          studentBatch: r.student?.batch || "—",
          studentDepartment: r.student?.department_code || "—",
          courseCount: activeItems.length,
          totalCredits,
        };
      });
    }
  } catch {
    // Graceful empty list
  }

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={selectedSemesterLabel}>
      <AdminRegistrationsView
        key={selectedSemesterId}
        records={records}
        semesters={semesters}
        selectedSemesterId={selectedSemesterId}
      />
    </AppShell>
  );
}
