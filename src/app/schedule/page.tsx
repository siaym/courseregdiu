import { AppShell } from "@/components/shell/app-shell";
import { requireOnboarded } from "@/lib/auth/roles";
import { WeeklyScheduleView } from "@/components/student/weekly-schedule-view";
import {
  getActiveSemesterInfo,
  getStudentRegistrationDetail,
} from "@/lib/student/student-data-service";

export default async function SchedulePage() {
  const { user, profile } = await requireOnboarded("/schedule");
  const semester = await getActiveSemesterInfo();

  const registration = semester.id
    ? await getStudentRegistrationDetail(profile.id, semester.id, semester.label)
    : null;

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semester.label}>
      <WeeklyScheduleView
        semesterLabel={semester.label}
        registrationStatus={registration?.status || null}
        courses={registration?.courses || []}
      />
    </AppShell>
  );
}
