import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { UserRole, Database } from "@/types/database";
import {
  MOCK_STUDENT_PROFILE,
  MOCK_FIRST_TIME_STUDENT_PROFILE,
  MOCK_ADVISOR_PROFILE,
  MOCK_ADMIN_PROFILE,
  MOCK_ADVISEE_QUEUE,
} from "@/lib/mock/data";
import {
  normalizeEmail,
  isDIUEmail,
  resolveEmailAuthorization,
} from "@/lib/auth/email-authorization";
import { DEMO_MODE } from "@/lib/config/demo";

export { normalizeEmail, isDIUEmail, resolveEmailAuthorization };

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export interface AuthSessionResult {
  user: {
    id: string;
    email: string;
    user_metadata?: {
      full_name?: string;
      avatar_url?: string;
    };
  };
  profile: Profile;
}

/**
 * Retrieves the currently authenticated user from Supabase or development session cookie.
 */
export const getCurrentUser = cache(async function getCurrentUser() {
  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user) {
      // Enforce email authorization on every protected server request
      const authCheck = await resolveEmailAuthorization(user.email);
      if (!authCheck.authorized) {
        return null;
      }
      return user;
    }
  } catch {
    // Fall through to dev session check in non-production
  }

  // CRITICAL SECURITY DIRECTIVE (P0):
  // Development impersonation and mock fallbacks are STRICTLY PROHIBITED in production.
  // In production, an authenticated session unconditionally requires a cryptographically verified Supabase token.
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  // Check development server session cookie if running locally with placeholder credentials
  let devSession: string | undefined;
  try {
    const cookieStore = await cookies();
    devSession = cookieStore.get("diu_session_role")?.value;
  } catch {
    // Outside request context (e.g. test environment)
    devSession = process.env.NODE_TEST_ROLE || undefined;
  }

  if (devSession) {
    if (devSession === "advisor_deactivated") {
      return null;
    }

    if (devSession === "admin") {
      return {
        id: MOCK_ADMIN_PROFILE.id,
        email: MOCK_ADMIN_PROFILE.email,
        user_metadata: {
          full_name: MOCK_ADMIN_PROFILE.full_name,
          avatar_url: MOCK_ADMIN_PROFILE.avatar_url || undefined,
        },
      };
    }

    if (devSession === "advisor" || devSession === "advisor_personal") {
      const email = devSession === "advisor_personal" ? "dr.rahman.ahmed@gmail.com" : MOCK_ADVISOR_PROFILE.email;
      return {
        id: MOCK_ADVISOR_PROFILE.id,
        email: email,
        user_metadata: {
          full_name: MOCK_ADVISOR_PROFILE.full_name,
          avatar_url: MOCK_ADVISOR_PROFILE.avatar_url || undefined,
        },
      };
    }

    if (devSession === "student_new") {
      return {
        id: MOCK_FIRST_TIME_STUDENT_PROFILE.id,
        email: MOCK_FIRST_TIME_STUDENT_PROFILE.email,
        user_metadata: {
          full_name: MOCK_FIRST_TIME_STUDENT_PROFILE.full_name,
        },
      };
    }

    if (devSession === "student" || devSession === "student_alt") {
      const email = devSession === "student_alt" ? "siyam.personal@gmail.com" : MOCK_STUDENT_PROFILE.email;
      return {
        id: MOCK_STUDENT_PROFILE.id,
        email: email,
        user_metadata: {
          full_name: MOCK_STUDENT_PROFILE.full_name,
          avatar_url: MOCK_STUDENT_PROFILE.avatar_url || undefined,
        },
      };
    }
  }

  // DEMO MODE: If inside request context and no session cookie exists, default to Student profile for seamless faculty demo
  let inRequestContext = false;
  try {
    await cookies();
    inRequestContext = true;
  } catch {}

  if (DEMO_MODE && inRequestContext) {
    return {
      id: MOCK_STUDENT_PROFILE.id,
      email: MOCK_STUDENT_PROFILE.email,
      user_metadata: {
        full_name: MOCK_STUDENT_PROFILE.full_name,
        avatar_url: MOCK_STUDENT_PROFILE.avatar_url || undefined,
      },
    };
  }

  return null;
});

/**
 * Retrieves the user profile from Supabase profiles table, or development session.
 */
export const getCurrentProfile = cache(async function getCurrentProfile(
  userParam?: { id: string; email?: string } | null
): Promise<Profile | null> {
  const user = userParam || (await getCurrentUser());
  if (!user) return null;

  try {
    const supabase = await getSupabaseServerClient();
    // Run email authorization and direct profile lookup in parallel to save a serial round-trip
    const [authCheck, directProfileRes] = await Promise.all([
      resolveEmailAuthorization(user.email),
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    ]);

    if (!authCheck.authorized) {
      return null;
    }

    const targetProfileId = authCheck.profileId || user.id;
    if (targetProfileId === user.id) {
      if (directProfileRes.data) return directProfileRes.data;
    } else {
      const { data: linkedProfile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", targetProfileId)
        .maybeSingle();
      if (linkedProfile) return linkedProfile;
    }
  } catch {
    // Fall through to dev profile in non-production
  }

  // CRITICAL SECURITY DIRECTIVE (P0):
  // Development impersonation and mock fallbacks are STRICTLY PROHIBITED in production.
  // In production, an authenticated profile must exist in the live PostgreSQL database.
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  let devSession: string | undefined;
  let onboardedData: string | undefined;
  try {
    const cookieStore = await cookies();
    devSession = cookieStore.get("diu_session_role")?.value;
    onboardedData = cookieStore.get("diu_onboarded_student_data")?.value;
  } catch {
    // Outside request context
    devSession = process.env.NODE_TEST_ROLE || undefined;
  }

  if (devSession === "advisor_deactivated") {
    return null;
  }

  if (devSession === "admin") {
    return MOCK_ADMIN_PROFILE;
  }

  if (devSession === "advisor" || devSession === "advisor_personal") {
    return MOCK_ADVISOR_PROFILE;
  }

  if (devSession === "student_new") {
    // Check if onboarding cookie exists
    if (onboardedData) {
      try {
        const parsed = JSON.parse(onboardedData);
        return {
          ...MOCK_FIRST_TIME_STUDENT_PROFILE,
          full_name: parsed.fullName,
          diu_id: parsed.diuId,
          batch: parsed.batch,
          onboarding_completed: true,
        };
      } catch {}
    }
    return MOCK_FIRST_TIME_STUDENT_PROFILE;
  }

  if (devSession === "student" || devSession === "student_alt") {
    return MOCK_STUDENT_PROFILE;
  }

  // DEMO MODE: Default profile for faculty presentation inside request context
  let inRequestContext = false;
  try {
    await cookies();
    inRequestContext = true;
  } catch {}

  if (DEMO_MODE && inRequestContext) {
    return MOCK_STUDENT_PROFILE;
  }

  return null;
});

/**
 * Server-side Authentication Guard.
 * Strictly redirects unauthenticated requests to /login with returnTo parameter.
 */
export async function requireAuth(returnTo?: string): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
  profile: Profile | null;
}> {
  const user = await getCurrentUser();
  if (!user) {
    const query = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    redirect(`/login${query}`);
  }

  const profile = await getCurrentProfile(user);
  return { user, profile };
}

/**
 * Server-side Role Authorization Guard.
 * Strictly verifies the authenticated profile's assigned role.
 * Redirects to /unauthorized if role is not permitted.
 */
export async function requireRole(
  allowedRoles: UserRole[],
  returnTo?: string
): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
  profile: Profile;
}> {
  const { user, profile } = await requireAuth(returnTo);

  if (!profile || !allowedRoles.includes(profile.role)) {
    redirect("/unauthorized");
  }

  return { user, profile };
}

/**
 * Server-side Student Onboarding Guard.
 * Strictly verifies that student accounts have completed profile onboarding.
 * Incomplete students are redirected to /onboarding.
 */
export async function requireOnboarded(returnTo?: string): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
  profile: Profile;
}> {
  const { user, profile } = await requireAuth(returnTo);

  if (!profile) {
    redirect("/onboarding");
  }

  if (profile.role === "student" && !profile.onboarding_completed) {
    redirect("/onboarding");
  }

  return { user, profile };
}

/**
 * Convenience wrapper for faculty and administrative routes.
 */
export async function requireAdvisor(returnTo?: string): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
  profile: Profile;
}> {
  // Production strictly enforces live database role verification
  if (process.env.NODE_ENV === "production") {
    return await requireRole(["advisor", "department_head", "admin"], returnTo);
  }

  let devSession: string | undefined;
  try {
    const cookieStore = await cookies();
    devSession = cookieStore.get("diu_session_role")?.value;
  } catch {}

  if (devSession === "advisor" || devSession === "advisor_personal") {
    return {
      user: {
        id: MOCK_ADVISOR_PROFILE.id,
        email: MOCK_ADVISOR_PROFILE.email,
        user_metadata: {
          full_name: MOCK_ADVISOR_PROFILE.full_name,
          avatar_url: MOCK_ADVISOR_PROFILE.avatar_url || undefined,
        },
      },
      profile: MOCK_ADVISOR_PROFILE,
    };
  }

  // DEMO MODE: Seamless access to advisor studio during presentation
  if (DEMO_MODE && devSession !== "student") {
    return {
      user: {
        id: MOCK_ADVISOR_PROFILE.id,
        email: MOCK_ADVISOR_PROFILE.email,
        user_metadata: {
          full_name: MOCK_ADVISOR_PROFILE.full_name,
          avatar_url: MOCK_ADVISOR_PROFILE.avatar_url || undefined,
        },
      },
      profile: MOCK_ADVISOR_PROFILE,
    };
  }

  return await requireRole(["advisor", "department_head", "admin"], returnTo);
}

/**
 * Server-side Administrator Guard.
 * Strictly verifies that the authenticated user possesses the 'admin' role.
 * Institutional email domain alone NEVER grants administrative privileges.
 */
export async function requireAdmin(returnTo?: string): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
  profile: Profile;
}> {
  return await requireRole(["admin"], returnTo);
}

/**
 * Server-side guard verifying advisor-student assignment.
 * Advisors can ONLY access applications of students explicitly assigned to them.
 * Department Heads and Admins retain institutional override oversight.
 * Unassigned access triggers immediate redirection to /unauthorized.
 */
export async function requireAssignedRegistration(
  profile: Profile,
  registrationId: string
): Promise<boolean> {
  // Department heads and admins have university-wide oversight
  if (profile.role === "admin" || profile.role === "department_head") {
    return true;
  }

  // If role is not advisor, deny
  if (profile.role !== "advisor") {
    redirect("/unauthorized");
  }

  // 1. Check live database if Supabase client succeeds
  try {
    const supabase = await getSupabaseServerClient();
    const regResult = await supabase
      .from("registrations")
      .select("id, student_id, semester_id")
      .eq("id", registrationId)
      .maybeSingle();

    const reg = regResult.data as {
      id: string;
      student_id: string;
      semester_id: string;
    } | null;

    if (!regResult.error && reg) {
      const assignmentResult = await supabase
        .from("advisor_assignments")
        .select("id")
        .eq("advisor_id", profile.id)
        .eq("student_id", reg.student_id)
        .eq("semester_id", reg.semester_id)
        .eq("is_active", true)
        .maybeSingle();

      if (!assignmentResult.error && assignmentResult.data) {
        return true;
      }
    }
  } catch {
    // Fall through to fail-closed check below
  }

  // Never fall back to mock data in production or when live Supabase is configured
  if (process.env.NODE_ENV === "production" || isSupabaseConfigured()) {
    redirect("/unauthorized");
  }

  // 2. Local mock check strictly for isolated non-production dev/test without Supabase
  const isAssigned = MOCK_ADVISEE_QUEUE.some(
    (app) => app.registration.id === registrationId
  );

  if (!isAssigned) {
    redirect("/unauthorized");
  }

  return true;
}
