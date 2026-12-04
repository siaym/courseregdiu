import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { requireAssignedRegistration } from "../src/lib/auth/roles.ts";
import { submitStudentRegistration } from "../src/app/courses/actions.ts";
import { generateAdvisorDecisionEmail } from "../src/lib/email/resend.ts";
import { isCourseEligibleForBatch } from "../src/lib/curriculum/batch-course-service.ts";

test("P0 Security: requireAssignedRegistration fails closed in production even for mock IDs", async () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    const fakeAdvisorProfile = {
      id: "00000000-0000-0000-0000-000000000099",
      diu_id: null,
      full_name: "Advisor Test",
      email: "advisor@diu.edu.bd",
      role: "advisor",
      department_code: "CSE",
      cgpa: null,
      completed_credits: null,
      phone: null,
      avatar_url: null,
      onboarding_completed: true,
      batch: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Even with a registrationId that exists in MOCK_ADVISEE_QUEUE, production must deny/redirect
    await assert.rejects(
      async () => {
        await requireAssignedRegistration(fakeAdvisorProfile, "reg-app-101");
      },
      (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        return msg.includes("NEXT_REDIRECT") || msg.includes("unauthorized") || msg.includes("cookies");
      },
      "Production requireAssignedRegistration must never fall back to MOCK_ADVISEE_QUEUE"
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test("P0 Security: submitStudentRegistration rejects missing payment declaration (isPaid)", async () => {
  const res = await submitStudentRegistration({
    previousSection: "60_A",
    desiredSection: "60_B",
    courses: [
      {
        courseId: "course-cse221",
        courseCode: "CSE221",
        courseTitle: "Algorithms Design and Analysis",
        credits: 3.0,
        sectionId: "sec-cse221-60a",
        sectionName: "60_A",
        courseType: "general",
      },
    ],
  });

  assert.equal(res.success, false, "Missing isPaid declaration must be rejected");
});

test("P0 Security: generateAdvisorDecisionEmail escapes HTML/XSS payloads", () => {
  const email = generateAdvisorDecisionEmail({
    studentName: '<script>alert("xss")</script>',
    studentId: '221-15-12345" onclick="evil()',
    semesterName: "Spring <2027>",
    advisorName: "Dr. <b>Advisor</b>",
    decision: "rejected",
    advisorNotes: '<img src=x onerror=alert(1)>',
    courses: [
      {
        code: "CSE221<script>",
        title: "Algorithms & <i>Data</i>",
        sectionName: "60_A\"'",
        courseType: "general",
        credits: 3,
      },
    ],
  });

  assert.equal(email.html.includes("<script>"), false, "Raw <script> tag must be escaped");
  assert.equal(email.html.includes("<img src=x"), false, "Raw <img> tag must be escaped");
  assert.ok(email.html.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
  assert.ok(email.html.includes("&lt;img src=x onerror=alert(1)&gt;"));
});

test("P0 Security: 20261205000000_p0_security_hardening.sql enforces DB-level containment", () => {
  const migrationPath = path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20261205000000_p0_security_hardening.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");

  assert.ok(sql.includes("REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon;"));
  assert.ok(sql.includes("REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC;"));
  assert.ok(sql.includes("IF auth.uid() IS NULL THEN"));
  assert.ok(sql.includes("IF v_caller_jwt_email = '' OR v_norm_email <> v_caller_jwt_email THEN"));
  assert.ok(sql.includes("IF OLD.advisor_id IS DISTINCT FROM NEW.advisor_id THEN"));
  assert.ok(sql.includes("IF OLD.batch IS DISTINCT FROM NEW.batch THEN"));
  assert.ok(sql.includes("IF OLD.department_code IS DISTINCT FROM NEW.department_code THEN"));
  assert.ok(sql.includes("SET search_path = public, pg_temp"));
  assert.ok(sql.includes("REVOKE ALL ON TABLE public.profiles FROM anon;"));
  assert.ok(sql.includes("REVOKE ALL ON TABLE public.registrations FROM anon;"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.admin_assign_student_advisor"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.resolve_student_advisor_from_rules"));
});

test("P0 Security: next.config.ts configures HTTP security headers and middleware fails closed", () => {
  const nextConfig = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
  assert.ok(nextConfig.includes("Content-Security-Policy"));
  assert.ok(nextConfig.includes("frame-ancestors 'none'"));
  assert.ok(nextConfig.includes("X-Frame-Options"));
  assert.ok(nextConfig.includes("X-Content-Type-Options"));
  assert.ok(nextConfig.includes("Strict-Transport-Security"));
  assert.ok(nextConfig.includes("Referrer-Policy"));

  const middleware = fs.readFileSync(
    path.join(process.cwd(), "src", "lib", "supabase", "middleware.ts"),
    "utf8"
  );
  assert.ok(middleware.includes("authLookupFailed"));
});

test("P0 Security: isCourseEligibleForBatch fails closed when batch has no configured courses", async () => {
  const eligible = await isCourseEligibleForBatch("sem-spring-2027", "999", "course-cse221");
  assert.equal(eligible, false, "Unconfigured batch must not treat all courses as eligible");
});

test("P0 Security: 20261205010000_atomic_registration_and_finalization.sql defines atomic RPCs", () => {
  const migrationPath = path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20261205010000_atomic_registration_and_finalization.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");

  assert.ok(sql.includes("CREATE OR REPLACE FUNCTION public.submit_student_registration_atomic"));
  assert.ok(sql.includes("CREATE OR REPLACE FUNCTION public.finalize_advisor_review_atomic"));
  assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.submit_student_registration_atomic"));
  assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.finalize_advisor_review_atomic"));
  assert.ok(sql.includes("FOR UPDATE OF s"));
});
