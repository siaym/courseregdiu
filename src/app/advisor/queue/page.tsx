import { AppShell } from "@/components/shell/app-shell";
import { requireAdvisor } from "@/lib/auth/roles";
import { getAdvisorApplicationCenterData } from "@/lib/advisor/queue-service";
import { AdvisorQueueView } from "@/components/advisor/advisor-queue-view";

export default async function AdvisorQueuePage() {
  const { user, profile } = await requireAdvisor("/advisor/queue");

  const initialData = await getAdvisorApplicationCenterData({
    advisorProfileId: profile.id,
  });

  const semLabel =
    initialData.selectedSemester.name ||
    `${initialData.selectedSemester.season.charAt(0).toUpperCase() + initialData.selectedSemester.season.slice(1)} ${initialData.selectedSemester.year}`;

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semLabel}>
      <AdvisorQueueView initialData={initialData} />
    </AppShell>
  );
}
