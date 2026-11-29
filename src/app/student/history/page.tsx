import { AppShell } from "@/components/shell/app-shell";
import { requireOnboarded } from "@/lib/auth/roles";
import { AcademicHistoryView } from "@/components/student/academic-history-view";
import {
  getActiveSemesterInfo,
  getStudentAcademicHistory,
} from "@/lib/student/student-data-service";

export default async function StudentHistoryPage() {
  const { user, profile } = await requireOnboarded("/student/history");
  const [semester, history] = await Promise.all([
    getActiveSemesterInfo(),
    getStudentAcademicHistory(profile.id),
  ]);

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semester.label}>
      <AcademicHistoryView profile={profile} terms={history} />
    </AppShell>
  );
}
