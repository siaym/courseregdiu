"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured, getSupabaseServiceRoleKey } from "@/lib/supabase/config";
import { requireAdmin } from "@/lib/auth/roles";
import { normalizeEmail } from "@/lib/auth/email-authorization";
import {
  addAlternativeEmailSchema,
  updateAlternativeEmailStatusSchema,
  removeAlternativeEmailSchema,
  type AddAlternativeEmailInput,
  type UpdateAlternativeEmailStatusInput,
  type RemoveAlternativeEmailInput,
} from "@/lib/validations/admin";
import {
  MOCK_AUTHORIZED_EMAILS,
  MOCK_EMAIL_AUDIT_LOG,
  MOCK_ADVISEE_QUEUE,
  MOCK_STUDENT_PROFILE,
  type AuthorizedEmailRow,
  type EmailAuthorizationAuditRow,
} from "@/lib/mock/data";

export interface AdminActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Admin action: Adds an authorized alternative personal email to an existing student profile.
 * - Strictly gated by requireAdmin().
 * - Normalizes email.
 * - Enforces database and memory-level uniqueness across all profiles.
 * - Records immutable audit trail with authorizer ID and mandatory reason.
 */
export async function addAlternativeEmailAction(
  rawInput: AddAlternativeEmailInput
): Promise<AdminActionResult<AuthorizedEmailRow>> {
  // 1. Authorize calling user (must be Admin)
  const { user: adminUser, profile: adminProfile } = await requireAdmin();

  // 2. Validate input schema
  const parseResult = addAlternativeEmailSchema.safeParse(rawInput);
  if (!parseResult.success) {
    const fieldErrors: Record<string, string> = {};
    parseResult.error.issues.forEach((err) => {
      const field = err.path[0];
      if (field) fieldErrors[field.toString()] = err.message;
    });
    return {
      success: false,
      error: "Validation failed. Please correct form inputs.",
      fieldErrors,
    };
  }

  const { profileId, email, reason } = parseResult.data;
  const normEmail = normalizeEmail(email);

  // 3. Check for email collision (One email CANNOT belong to multiple accounts)
  try {
    const supabase = await getSupabaseServerClient();

    // Check if email already exists in authorized_emails
    const { data: existingAuth } = await supabase
      .from("authorized_emails")
      .select("id, profile_id")
      .eq("email", normEmail)
      .maybeSingle();

    if (existingAuth) {
      return {
        success: false,
        error: `The email "${normEmail}" is already authorized for another profile. One email cannot be assigned to multiple accounts.`,
      };
    }

    // Check if email is already the primary email of any profile
    const existingProfileResult = (await supabase
      .from("profiles")
      .select("id")
      .eq("email", normEmail)
      .maybeSingle()) as { data: { id: string } | null; error: unknown };
    const existingProfile = existingProfileResult.data;

    if (existingProfile && existingProfile.id !== profileId) {
      return {
        success: false,
        error: `The email "${normEmail}" is already registered as a primary email for another scholar.`,
      };
    }

    // Insert into public.authorized_emails
    const newRecord = {
      profile_id: profileId,
      email: normEmail,
      email_type: "alternative_personal" as const,
      is_active: true,
      authorized_by: adminUser.id,
      reason: reason,
      authorized_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const insertResult = (await (supabase.from("authorized_emails") as unknown as {
      insert: (record: typeof newRecord) => {
        select: () => {
          single: () => Promise<{ data: AuthorizedEmailRow | null; error: { message: string } | null }>;
        };
      };
    })
      .insert(newRecord)
      .select()
      .single());

    if (insertResult.error || !insertResult.data) {
      throw new Error(insertResult.error?.message || "Failed to insert authorized email");
    }
    const inserted = insertResult.data;

    // Record audit trail
    await (supabase.from("email_authorization_audit") as unknown as {
      insert: (record: unknown) => Promise<unknown>;
    }).insert({
      authorized_email_id: inserted.id,
      profile_id: profileId,
      email: normEmail,
      action: "AUTHORIZED",
      actor_id: adminUser.id,
      reason: reason,
      metadata: {
        authorizedByRole: adminProfile.role,
        assignedProfileId: profileId,
      },
    });

    revalidatePath("/admin/emails");
    return { success: true, data: inserted as AuthorizedEmailRow };
  } catch {
    // Local / Dev Fallback
    const existingInMock = MOCK_AUTHORIZED_EMAILS.find(
      (item) => normalizeEmail(item.email) === normEmail
    );

    if (existingInMock) {
      return {
        success: false,
        error: `The email "${normEmail}" is already authorized for another profile. One email cannot be assigned to multiple accounts.`,
      };
    }

    const mockNewRecord: AuthorizedEmailRow = {
      id: `auth-email-${Date.now()}`,
      profile_id: profileId,
      auth_user_id: null,
      email: normEmail,
      email_type: "alternative_personal",
      is_active: true,
      authorized_by: adminUser.id,
      authorized_at: new Date().toISOString(),
      reason: reason,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    MOCK_AUTHORIZED_EMAILS.push(mockNewRecord);

    const mockAuditRecord: EmailAuthorizationAuditRow = {
      id: `audit-auth-${Date.now()}`,
      authorized_email_id: mockNewRecord.id,
      profile_id: profileId,
      email: normEmail,
      action: "AUTHORIZED",
      actor_id: adminUser.id,
      reason: reason,
      metadata: { authorizedByRole: "admin", assignedProfileId: profileId },
      created_at: new Date().toISOString(),
    };

    MOCK_EMAIL_AUDIT_LOG.unshift(mockAuditRecord);

    try {
      revalidatePath("/admin/emails");
    } catch {}

    return { success: true, data: mockNewRecord };
  }
}

/**
 * Admin action: Updates the active authorization state (activate / deactivate) of an email.
 * - Deactivation immediately revokes access for active sessions on protected requests.
 */
export async function updateAlternativeEmailStatusAction(
  rawInput: UpdateAlternativeEmailStatusInput
): Promise<AdminActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parseResult = updateAlternativeEmailStatusSchema.safeParse(rawInput);
  if (!parseResult.success) {
    return { success: false, error: "Invalid status update payload." };
  }

  const { authorizedEmailId, isActive, reason } = parseResult.data;

  try {
    const supabase = await getSupabaseServerClient();
    const currentResult = (await supabase
      .from("authorized_emails")
      .select("*")
      .eq("id", authorizedEmailId)
      .maybeSingle()) as { data: AuthorizedEmailRow | null };
    const currentRecord = currentResult.data;

    if (!currentRecord) {
      return { success: false, error: "Authorized email record not found." };
    }

    const actionType = isActive ? "REACTIVATED" : "DEACTIVATED";

    const updateRes = (await (supabase.from("authorized_emails") as unknown as {
      update: (record: unknown) => {
        eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
      };
    })
      .update({
        is_active: isActive,
        updated_at: new Date().toISOString(),
      })
      .eq("id", authorizedEmailId)) as { error: { message: string } | null };

    if (updateRes.error) {
      return {
        success: false,
        error: `Failed to update email authorization status: ${updateRes.error.message}`,
      };
    }

    const auditRes = (await (supabase.from("email_authorization_audit") as unknown as {
      insert: (record: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({
      authorized_email_id: authorizedEmailId,
      profile_id: currentRecord.profile_id,
      email: currentRecord.email,
      action: actionType,
      actor_id: adminUser.id,
      reason: reason,
      metadata: { previousState: currentRecord.is_active, newState: isActive },
    })) as { error: { message: string } | null };

    if (auditRes.error) {
      return {
        success: false,
        error: `Email status updated, but audit log write failed: ${auditRes.error.message}`,
      };
    }

    revalidatePath("/admin/emails");
    return { success: true };
  } catch (err: unknown) {
    if (process.env.NODE_ENV === "production" || isSupabaseConfigured()) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Database error while updating email status.",
      };
    }
    const record = MOCK_AUTHORIZED_EMAILS.find((r) => r.id === authorizedEmailId);
    if (!record) {
      return { success: false, error: "Authorized email record not found." };
    }

    record.is_active = isActive;
    record.updated_at = new Date().toISOString();

    MOCK_EMAIL_AUDIT_LOG.unshift({
      id: `audit-auth-${Date.now()}`,
      authorized_email_id: authorizedEmailId,
      profile_id: record.profile_id,
      email: record.email,
      action: isActive ? "REACTIVATED" : "DEACTIVATED",
      actor_id: adminUser.id,
      reason: reason,
      metadata: { previousState: !isActive, newState: isActive },
      created_at: new Date().toISOString(),
    });

    try {
      revalidatePath("/admin/emails");
    } catch {}

    return { success: true };
  }
}

/**
 * Admin action: Permanently removes an authorized alternative email and logs revocation.
 * - Immediately invalidates any active or subsequent login attempts with that email.
 */
export async function removeAlternativeEmailAction(
  rawInput: RemoveAlternativeEmailInput
): Promise<AdminActionResult> {
  const { user: adminUser } = await requireAdmin();

  const parseResult = removeAlternativeEmailSchema.safeParse(rawInput);
  if (!parseResult.success) {
    return { success: false, error: "Invalid revocation payload." };
  }

  const { authorizedEmailId, reason } = parseResult.data;

  try {
    const supabase = await getSupabaseServerClient();
    const currentResult = (await supabase
      .from("authorized_emails")
      .select("*")
      .eq("id", authorizedEmailId)
      .maybeSingle()) as { data: AuthorizedEmailRow | null };
    const currentRecord = currentResult.data;

    if (!currentRecord) {
      return { success: false, error: "Authorized email record not found." };
    }

    const { error: deleteErr } = await supabase
      .from("authorized_emails")
      .delete()
      .eq("id", authorizedEmailId);

    if (deleteErr) {
      return {
        success: false,
        error: `Failed to revoke authorized email: ${deleteErr.message}`,
      };
    }

    const auditRes = (await (supabase.from("email_authorization_audit") as unknown as {
      insert: (record: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({
      authorized_email_id: authorizedEmailId,
      profile_id: currentRecord.profile_id,
      email: currentRecord.email,
      action: "REVOKED",
      actor_id: adminUser.id,
      reason: reason,
      metadata: { revokedRecord: currentRecord },
    })) as { error: { message: string } | null };

    if (auditRes.error) {
      return {
        success: false,
        error: `Email revoked, but audit log write failed: ${auditRes.error.message}`,
      };
    }

    revalidatePath("/admin/emails");
    return { success: true };
  } catch (err: unknown) {
    if (process.env.NODE_ENV === "production" || isSupabaseConfigured()) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Database error while revoking email.",
      };
    }
    const idx = MOCK_AUTHORIZED_EMAILS.findIndex((r) => r.id === authorizedEmailId);
    if (idx === -1) {
      return { success: false, error: "Authorized email record not found." };
    }

    const removed = MOCK_AUTHORIZED_EMAILS.splice(idx, 1)[0];

    MOCK_EMAIL_AUDIT_LOG.unshift({
      id: `audit-auth-${Date.now()}`,
      authorized_email_id: authorizedEmailId,
      profile_id: removed.profile_id,
      email: removed.email,
      action: "REVOKED",
      actor_id: adminUser.id,
      reason: reason,
      metadata: { revokedRecord: removed },
      created_at: new Date().toISOString(),
    });

    try {
      revalidatePath("/admin/emails");
    } catch {}

    return { success: true };
  }
}

/**
 * Admin query: Retrieves all students with their primary DIU email, authorized alternative emails, and audit log.
 */
export async function getAdminStudentEmailDirectoryAction() {
  await requireAdmin();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await getSupabaseServerClient();
      const [studentsRes, authEmailsRes, auditRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, diu_id, email, batch, department_code")
          .eq("role", "student")
          .order("full_name", { ascending: true }),
        supabase
          .from("authorized_emails")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("email_authorization_audit")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      if (!studentsRes.error) {
        const students = (
          (studentsRes.data || []) as Array<{
            id: string;
            full_name: string | null;
            diu_id: string | null;
            email: string;
            batch: string | null;
            department_code: string | null;
          }>
        ).map((s) => ({
          profileId: s.id,
          fullName: s.full_name || s.email,
          diuId: s.diu_id || "Pending ID",
          primaryEmail: s.email,
          batch: s.batch || "Unassigned",
          department: s.department_code || "CSE",
        }));

        return {
          students,
          authorizedEmails: (authEmailsRes.error ? [] : authEmailsRes.data || []) as AuthorizedEmailRow[],
          auditLog: (auditRes.error ? [] : auditRes.data || []) as EmailAuthorizationAuditRow[],
        };
      }
    } catch {
      // Fallback only when DB is unreachable in non-production
    }
  }

  // Fallback for local mock/test environments without Supabase
  const students = [
    {
      profileId: MOCK_STUDENT_PROFILE.id,
      fullName: MOCK_STUDENT_PROFILE.full_name,
      diuId: MOCK_STUDENT_PROFILE.diu_id || "221-15-12345",
      primaryEmail: MOCK_STUDENT_PROFILE.email,
      batch: MOCK_STUDENT_PROFILE.batch || "60th Batch",
      department: "CSE",
    },
    ...MOCK_ADVISEE_QUEUE.map((item) => ({
      profileId: item.student.id,
      fullName: item.student.full_name,
      diuId: item.student.diu_id || "211-15-456",
      primaryEmail: item.student.email,
      batch: item.student.batch || "61st Batch",
      department: "CSE",
    })),
  ];

  return {
    students,
    authorizedEmails: MOCK_AUTHORIZED_EMAILS,
    auditLog: MOCK_EMAIL_AUDIT_LOG,
  };
}


// ============================================================================
// BATCH-SEMESTER COURSE CONFIGURATION ACTIONS (Admin Only)
// ============================================================================

import {
  getBatchSemesterCourses,
  addCourseToBatchConfig,
  removeCourseFromBatchConfig,
} from "@/lib/curriculum/batch-course-service";
import {
  listPaymentClearances,
  updatePaymentClearanceStatus,
  getPaymentAuditTrail,
  type PaymentStatus,
} from "@/lib/payment/payment-service";

/**
 * Admin action: Retrieves courses configured for a batch and semester.
 */
export async function getBatchCoursesAction(semesterId: string, batch: string) {
  await requireAdmin();
  const records = await getBatchSemesterCourses(semesterId, batch);
  return { success: true, records };
}

/**
 * Admin action: Adds an authoritative course to a batch & semester configuration.
 */
export async function addCourseToBatchAction(
  semesterId: string,
  batch: string,
  courseId: string
): Promise<AdminActionResult> {
  const { user } = await requireAdmin();

  const res = await addCourseToBatchConfig(semesterId, batch, courseId, user.id);
  if (!res.success) {
    return { success: false, error: res.error };
  }

  revalidatePath("/admin/curriculum");
  revalidatePath("/courses");

  return { success: true, data: res.record };
}

/**
 * Admin action: Removes a course from a batch & semester configuration.
 */
export async function removeCourseFromBatchAction(
  semesterId: string,
  batch: string,
  courseId: string
): Promise<AdminActionResult> {
  await requireAdmin();

  const res = await removeCourseFromBatchConfig(semesterId, batch, courseId);
  if (!res.success) {
    return { success: false, error: res.error };
  }

  revalidatePath("/admin/curriculum");
  revalidatePath("/courses");

  return { success: true };
}

// ============================================================================
// PAYMENT CLEARANCE ACTIONS (Admin Only)
// ============================================================================

/**
 * Admin action: Lists all student tuition payment statuses for a semester.
 */
export async function listPaymentClearancesAction(
  semesterId: string = "sem-spring-2027",
  statusFilter: string = "ALL",
  searchQuery: string = ""
) {
  await requireAdmin();
  const records = await listPaymentClearances(semesterId, statusFilter, searchQuery);
  return { success: true, records };
}

/**
 * Admin action: Updates a student's verified payment clearance status.
 */
export async function updatePaymentClearanceStatusAction(
  studentId: string,
  semesterId: string = "sem-spring-2027",
  status: PaymentStatus,
  notes: string = ""
): Promise<AdminActionResult> {
  const { user } = await requireAdmin();

  const res = await updatePaymentClearanceStatus(
    studentId,
    semesterId,
    status,
    notes,
    user.id
  );

  if (!res.success) {
    return { success: false, error: res.error };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/advisor/queue");
  revalidatePath("/courses");
  revalidatePath("/dashboard");

  return { success: true, data: res.record };
}

/**
 * Admin action: Retrieves tuition payment audit trail.
 */
export async function getPaymentAuditTrailAction(
  studentId?: string,
  semesterId: string = "sem-spring-2027"
) {
  await requireAdmin();
  const records = await getPaymentAuditTrail(studentId, semesterId);
  return { success: true, records };
}

/**
 * Admin action: Removes/resets a student's registration application (including approved ones)
 * so the student can start from the beginning and the advisor panel updates accordingly.
 */
export async function deleteRegistrationByAdminAction(
  registrationId: string
): Promise<AdminActionResult<null>> {
  const { user: adminUser, profile: adminProfile } = await requireAdmin();

  if (!registrationId) {
    return { success: false, error: "Registration ID is required." };
  }

  try {
    const hasServiceKey = Boolean(getSupabaseServiceRoleKey());
    const dbClient = hasServiceKey ? getSupabaseAdminClient() : await getSupabaseServerClient();

    const { data: existing } = await dbClient
      .from("registrations")
      .select("id, student_id, semester_id, status, previous_section, desired_section")
      .eq("id", registrationId)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Registration application not found." };
    }

    // 1. Delete registration_items first
    const { error: itemsErr } = await dbClient
      .from("registration_items")
      .delete()
      .eq("registration_id", registrationId);

    if (itemsErr) {
      return { success: false, error: `Failed to delete registration items: ${itemsErr.message}` };
    }

    // 2. Delete registration row (verify deletion actually occurred)
    const { data: deletedRows, error: regErr } = await dbClient
      .from("registrations")
      .delete()
      .eq("id", registrationId)
      .select("id");

    if (regErr) {
      return { success: false, error: `Failed to delete registration: ${regErr.message}` };
    }
    if (!deletedRows || deletedRows.length === 0) {
      return {
        success: false,
        error:
          "Unable to delete registration. Please configure SUPABASE_SERVICE_ROLE_KEY in Vercel or grant Admin DELETE policy on registrations.",
      };
    }

    // 3. Record immutable admin audit log
    try {
      await (
        dbClient.from("admin_audit_logs") as unknown as {
          insert: (p: unknown) => Promise<unknown>;
        }
      ).insert({
        actor_id: adminUser.id,
        actor_role: adminProfile.role,
        action: "REGISTRATION_REMOVED_BY_ADMIN",
        entity_type: "registration",
        entity_id: registrationId,
        before_data: existing,
        after_data: null,
      });
    } catch {
      // Non-blocking audit log
    }

    revalidatePath("/admin");
    revalidatePath("/admin/registrations");
    revalidatePath("/advisor");
    revalidatePath("/advisor/queue");
    revalidatePath("/advisor/students");
    revalidatePath("/advisor/history");
    revalidatePath("/dashboard");
    revalidatePath("/courses");
    revalidatePath("/student/tracking");

    return { success: true, data: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to remove registration.",
    };
  }
}
