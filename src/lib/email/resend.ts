import { Resend } from "resend";

function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const apiKey = process.env.RESEND_API_KEY;
const isConfigured = Boolean(apiKey && !apiKey.includes("placeholder"));

export const resend = isConfigured ? new Resend(apiKey) : null;

export interface SendEmailPayload {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail({ to, subject, html, text }: SendEmailPayload) {
  const from = process.env.EMAIL_FROM || "DIU Registration <noreply@registration.diu.edu.bd>";

  if (!resend) {
    // Development / test fallback logging
    console.warn(
      `[Resend Email Mock] RESEND_API_KEY not configured. Simulated dispatch:`,
      { from, to, subject }
    );
    return {
      success: true,
      id: "mock_email_" + Math.random().toString(36).substring(2, 9),
      mocked: true,
    };
  }

  try {
    const { data, error } = await resend.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });

    if (error) {
      console.error("[Resend Error]", error);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown email error";
    console.error("[Resend Exception]", message);
    return { success: false, error: message };
  }
}

export function generateRegistrationSubmittedEmail(params: {
  studentName: string;
  studentId: string;
  semesterName: string;
  courseCount: number;
}) {
  const safeStudentName = escapeHtml(params.studentName);
  const safeStudentId = escapeHtml(params.studentId);
  const safeSemesterName = escapeHtml(params.semesterName);
  const safeCourseCount = escapeHtml(params.courseCount);

  return {
    subject: `[DIU Registration] Application Submitted - ${params.semesterName}`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="background-color: #006a4e; padding: 16px; border-radius: 6px; text-align: center; color: white; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 20px;">Daffodil International University</h2>
          <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">Course Registration Portal</p>
        </div>
        <h3 style="color: #0f172a;">Course Registration Received</h3>
        <p>Dear <strong>${safeStudentName}</strong> (ID: ${safeStudentId}),</p>
        <p>Your course registration application for <strong>${safeSemesterName}</strong> with <strong>${safeCourseCount}</strong> course section(s) has been successfully submitted and forwarded to your academic advisor for review.</p>
        <div style="background-color: #f8fafc; border-left: 4px solid #006a4e; padding: 12px; margin: 20px 0;">
          <p style="margin: 0; font-size: 14px; color: #475569;">
            You will receive an automated email notification once your advisor has reviewed your schedule.
          </p>
        </div>
        <p style="font-size: 12px; color: #94a3b8; margin-top: 30px; text-align: center;">
          This is an automated notification from the DIU Course Registration Platform. Please do not reply directly to this email.
        </p>
      </div>
    `,
  };
}

export interface AdvisorDecisionEmailCourse {
  code: string;
  title: string;
  sectionName: string;
  courseType: "general" | "retake";
  credits: number;
}

export function generateAdvisorDecisionEmail(params: {
  studentName: string;
  studentId: string;
  semesterName: string;
  advisorName: string;
  decision: "approved" | "rejected";
  advisorNotes?: string | null;
  courses?: AdvisorDecisionEmailCourse[];
}) {
  const isApproved = params.decision === "approved";
  const safeStudentName = escapeHtml(params.studentName);
  const safeStudentId = escapeHtml(params.studentId || "DIU Student");
  const safeSemesterName = escapeHtml(params.semesterName);
  const safeAdvisorName = escapeHtml(params.advisorName);
  const safeAdvisorNotes = params.advisorNotes ? escapeHtml(params.advisorNotes) : "";
  const statusTitle = isApproved
    ? "Course Registration Approved"
    : "Revisions Requested on Your Registration";
  const headerBg = isApproved ? "#006a4e" : "#b91c1c";
  const accentBorder = isApproved ? "#006a4e" : "#dc2626";
  const statusSummary = isApproved
    ? `Your course registration application for <strong>${safeSemesterName}</strong> has been officially approved and enrolled by your academic advisor (<strong>${safeAdvisorName}</strong>).`
    : `Your academic advisor (<strong>${safeAdvisorName}</strong>) has reviewed your registration application for <strong>${safeSemesterName}</strong> and requested revisions before approval.`;

  const courseList = params.courses || [];
  const totalCredits = courseList.reduce((sum, c) => sum + c.credits, 0);
  const coursesTableHtml =
    courseList.length > 0
      ? `
        <div style="margin: 20px 0;">
          <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #0f172a;">
            Registered Courses &amp; Sections (${courseList.length} Courses • ${totalCredits.toFixed(1)} Credits)
          </p>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #e2e8f0;">
            <thead>
              <tr style="background-color: #f8fafc; text-align: left; color: #475569;">
                <th style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0;">Course</th>
                <th style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0;">Section</th>
                <th style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0;">Type</th>
                <th style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">Credits</th>
              </tr>
            </thead>
            <tbody>
              ${courseList
                .map(
                  (c) => `
                <tr>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #f1f5f9;">
                    <strong style="color: #006a4e; font-family: monospace;">${escapeHtml(c.code)}</strong><br />
                    <span style="color: #334155; font-size: 12px;">${escapeHtml(c.title)}</span>
                  </td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #f1f5f9; font-family: monospace; color: #0f172a;">
                    ${escapeHtml(c.sectionName)}
                  </td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #f1f5f9; text-transform: capitalize; color: #475569;">
                    ${escapeHtml(c.courseType)}
                  </td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #f1f5f9; text-align: right; font-family: monospace; color: #0f172a;">
                    ${c.credits.toFixed(1)}
                  </td>
                </tr>`
                )
                .join("")}
            </tbody>
            <tfoot>
              <tr style="background-color: #f8fafc; font-weight: 700;">
                <td colspan="3" style="padding: 8px 10px; color: #0f172a;">Total Credits</td>
                <td style="padding: 8px 10px; text-align: right; font-family: monospace; color: #006a4e;">${totalCredits.toFixed(1)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `
      : "";

  return {
    subject: `[DIU Registration] ${isApproved ? "Approved" : "Revisions Requested"} - ${params.semesterName}`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="background-color: ${headerBg}; padding: 16px; border-radius: 6px; text-align: center; color: white; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 20px;">Daffodil International University</h2>
          <p style="margin: 4px 0 0 0; font-size: 14px; opacity: 0.9;">Course Registration Portal</p>
        </div>
        <h3 style="color: #0f172a;">${statusTitle}</h3>
        <p>Dear <strong>${safeStudentName}</strong> (ID: ${safeStudentId}),</p>
        <p>${statusSummary}</p>
        ${coursesTableHtml}
        ${
          safeAdvisorNotes
            ? `<div style="background-color: #f8fafc; border-left: 4px solid ${accentBorder}; padding: 12px; margin: 20px 0;">
                <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #0f172a;">Advisor Remarks:</p>
                <p style="margin: 0; font-size: 14px; color: #334155;">${safeAdvisorNotes}</p>
              </div>`
            : ""
        }
        <p style="font-size: 14px; color: #475569;">
          ${
            isApproved
              ? "You can view your finalized advising slip and enrolled sections in the Student Portal under Application Status."
              : "Please log in to the Student Portal, update your course selections based on the remarks above, and resubmit your application."
          }
        </p>
        <p style="font-size: 12px; color: #94a3b8; margin-top: 30px; text-align: center;">
          This is an automated notification from the DIU Course Registration Platform. Please do not reply directly to this email.
        </p>
      </div>
    `,
  };
}
