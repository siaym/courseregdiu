import { AppShell } from "@/components/shell/app-shell";
import { requireOnboarded } from "@/lib/auth/roles";
import { StudentProfileView } from "@/components/student/student-profile-view";
import {
  getActiveSemesterInfo,
  getStudentAssignedAdvisor,
  getStudentAuthorizedEmails,
} from "@/lib/student/student-data-service";

export default async function StudentProfilePage() {
  const { user, profile } = await requireOnboarded("/student/profile");
  const semester = await getActiveSemesterInfo();

  const [assignedAdvisor, authorizedEmails] = await Promise.all([
    semester.id
      ? getStudentAssignedAdvisor(profile.id, profile.diu_id, semester.id)
      : Promise.resolve(null),
    getStudentAuthorizedEmails(profile.id),
  ]);

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semester.label}>
      <StudentProfileView
        profile={profile}
        assignedAdvisor={assignedAdvisor}
        authorizedEmails={authorizedEmails}
        semesterLabel={semester.label}
      />
    </AppShell>
  );
}
