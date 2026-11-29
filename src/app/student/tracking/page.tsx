import { AppShell } from "@/components/shell/app-shell";
import { requireOnboarded } from "@/lib/auth/roles";
import { RegistrationTrackingView } from "@/components/student/registration-tracking-view";
import {
  getActiveSemesterInfo,
  getStudentAssignedAdvisor,
  getStudentRegistrationDetail,
} from "@/lib/student/student-data-service";
import { getStudentPaymentClearance } from "@/lib/payment/payment-service";

export default async function StudentTrackingPage() {
  const { user, profile } = await requireOnboarded("/student/tracking");
  const semester = await getActiveSemesterInfo();

  const [registration, assignedAdvisor, paymentClearance] = await Promise.all([
    semester.id
      ? getStudentRegistrationDetail(profile.id, semester.id, semester.label)
      : Promise.resolve(null),
    semester.id
      ? getStudentAssignedAdvisor(profile.id, profile.diu_id, semester.id)
      : Promise.resolve(null),
    semester.id
      ? getStudentPaymentClearance(profile.id, semester.id)
      : Promise.resolve(null),
  ]);

  return (
    <AppShell user={user} profile={profile} activeSemesterLabel={semester.label}>
      <RegistrationTrackingView
        profile={profile}
        semesterLabel={semester.label}
        registration={registration}
        assignedAdvisor={assignedAdvisor}
        paymentClearance={paymentClearance}
      />
    </AppShell>
  );
}
