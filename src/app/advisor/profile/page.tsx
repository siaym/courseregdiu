import { AppShell } from "@/components/shell/app-shell";
import { requireAdvisor } from "@/lib/auth/roles";
import { getAdvisorProfileInfo } from "@/lib/advisor/review-service";
import { AdvisorProfileView } from "@/components/advisor/advisor-profile-view";

export default async function AdvisorProfilePage() {
  const { user, profile } = await requireAdvisor("/advisor/profile");
  const advisorInfo = await getAdvisorProfileInfo(profile.id);

  const info = advisorInfo || {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    diu_id: profile.diu_id,
    phone: profile.phone,
    department_code: profile.department_code,
    designation: "Faculty Academic Advisor",
    room_number: null,
    schedule: null,
    avatar_url: profile.avatar_url,
    activeSemesterLabel: "Spring 2027",
  };

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={info.activeSemesterLabel}>
      <AdvisorProfileView profile={info} />
    </AppShell>
  );
}
