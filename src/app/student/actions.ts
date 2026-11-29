"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, getCurrentProfile } from "@/lib/auth/roles";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const updatePhoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .max(20, "Phone number cannot exceed 20 characters")
    .regex(/^[+\d\s\-()]+$/, "Please enter a valid contact phone number"),
});

export async function updateStudentPhoneAction(phone: string) {
  const user = await getCurrentUser();
  const profile = await getCurrentProfile(user);
  if (!user || !profile) {
    return { success: false, error: "Authentication required." };
  }

  const parsed = updatePhoneSchema.safeParse({ phone });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid phone number.",
    };
  }

  try {
    const supabase = await getSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        phone: parsed.data.phone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id);

    if (error) {
      return { success: false, error: `Failed to update phone: ${error.message}` };
    }

    revalidatePath("/student/profile");
    revalidatePath("/dashboard");
    return { success: true, phone: parsed.data.phone };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update phone.",
    };
  }
}

export async function withdrawStudentRegistrationAction(registrationId: string) {
  const user = await getCurrentUser();
  const profile = await getCurrentProfile(user);
  if (!user || !profile) {
    return { success: false, error: "Authentication required." };
  }

  try {
    const supabase = await getSupabaseServerClient();

    const { data: existing } = await supabase
      .from("registrations")
      .select("id, student_id, status")
      .eq("id", registrationId)
      .eq("student_id", profile.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Registration application not found." };
    }

    const row = existing as { id: string; status: string };
    if (row.status === "approved") {
      return {
        success: false,
        error: "Approved registrations cannot be withdrawn directly. Contact your academic advisor.",
      };
    }

    const { error } = await supabase
      .from("registrations")
      .update({
        status: "draft",
        updated_at: new Date().toISOString(),
      })
      .eq("id", registrationId)
      .eq("student_id", profile.id);

    if (error) {
      return { success: false, error: `Unable to return application to draft: ${error.message}` };
    }

    revalidatePath("/student/tracking");
    revalidatePath("/courses");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to withdraw registration.",
    };
  }
}
