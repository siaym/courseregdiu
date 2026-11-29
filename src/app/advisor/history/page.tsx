import { AppShell } from "@/components/shell/app-shell";
import { requireAdvisor } from "@/lib/auth/roles";
import { getAdvisorHistoryData } from "@/lib/advisor/review-service";
import { getActiveSemesterInfo } from "@/lib/student/student-data-service";
import { AdvisingHistoryView } from "@/components/advisor/advising-history-view";

export default async function AdvisingHistoryPage() {
  const { user, profile } = await requireAdvisor("/advisor/history");

  const [records, semester] = await Promise.all([
    getAdvisorHistoryData(profile.id),
    getActiveSemesterInfo(),
  ]);

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semester.label}>
      <AdvisingHistoryView
        advisorName={profile.full_name}
        semesterLabel={semester.label}
        records={records}
      />
    </AppShell>
  );
}
