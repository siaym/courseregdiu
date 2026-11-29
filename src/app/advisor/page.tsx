import { AppShell } from "@/components/shell/app-shell";
import { requireAdvisor } from "@/lib/auth/roles";
import { getAdvisorApplicationCenterData } from "@/lib/advisor/queue-service";
import { AdvisorDashboardView } from "@/components/advisor/advisor-dashboard-view";

export default async function AdvisorPage() {
  const { user, profile } = await requireAdvisor("/advisor");

  const queueData = await getAdvisorApplicationCenterData({
    advisorProfileId: profile.id,
  });

  const semLabel =
    queueData.selectedSemester.name ||
    `${queueData.selectedSemester.season.charAt(0).toUpperCase() + queueData.selectedSemester.season.slice(1)} ${queueData.selectedSemester.year}`;

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semLabel}>
      <AdvisorDashboardView profile={profile} data={queueData} semesterLabel={semLabel} />
    </AppShell>
  );
}
