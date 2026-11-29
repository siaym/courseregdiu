import { AppShell } from "@/components/shell/app-shell";
import { requireAdvisor } from "@/lib/auth/roles";
import { getAdvisorApplicationCenterData } from "@/lib/advisor/queue-service";
import { AdviseeRosterView } from "@/components/advisor/advisee-roster-view";

export default async function AdviseeRosterPage() {
  const { user, profile } = await requireAdvisor("/advisor/students");

  const data = await getAdvisorApplicationCenterData({
    advisorProfileId: profile.id,
  });

  const semLabel =
    data.selectedSemester.name ||
    `${data.selectedSemester.season.charAt(0).toUpperCase() + data.selectedSemester.season.slice(1)} ${data.selectedSemester.year}`;

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semLabel}>
      <AdviseeRosterView data={data} semesterLabel={semLabel} />
    </AppShell>
  );
}
