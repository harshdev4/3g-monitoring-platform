const EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

function isConfigured(value) {
  const normalized = typeof value === "string" ? value.trim() : "";
  return Boolean(normalized && !/^(YOUR_|REPLACE_ME)/i.test(normalized));
}

export function assertEmailJsConfigured(templateId) {
  const required = {
    EMAILJS_SERVICE_ID: process.env.EMAILJS_SERVICE_ID,
    EMAILJS_PUBLIC_KEY: process.env.EMAILJS_PUBLIC_KEY,
    EMAILJS_PRIVATE_KEY: process.env.EMAILJS_PRIVATE_KEY,
    EMAILJS_SENDER_EMAIL: process.env.EMAILJS_SENDER_EMAIL,
    templateId,
  };
  const missing = Object.entries(required)
    .filter(([, value]) => !isConfigured(value))
    .map(([name]) => name);

  if (missing.length) {
    throw new Error(`EmailJS configuration is missing or still uses placeholders: ${missing.join(", ")}.`);
  }
}

export async function sendEmailJsTemplate({ templateId, templateParams }) {
  assertEmailJsConfigured(templateId);

  const response = await fetch(EMAILJS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: process.env.EMAILJS_SERVICE_ID,
      template_id: templateId,
      user_id: process.env.EMAILJS_PUBLIC_KEY,
      accessToken: process.env.EMAILJS_PRIVATE_KEY,
      template_params: {
        ...templateParams,
        from_email: process.env.EMAILJS_SENDER_EMAIL,
        reply_to: process.env.EMAILJS_SENDER_EMAIL,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`EmailJS request failed (${response.status}): ${details || "No details returned."}`);
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function buildTeacherDigestTemplateParams(submissions) {
  const rows = submissions.map((submission) => [
    submission.action_title,
    submission.student_name,
    submission.university_roll_no,
    submission.semester,
    submission.section,
  ]);
  const headings = ["Action", "Student", "Roll No.", "Semester", "Section"];
  const table = `
    <table border="1" cellpadding="6" cellspacing="0">
      <thead><tr>${headings.map((heading) => `<th>${heading}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  `.trim();
  const text = [
    headings.join(" | "),
    ...rows.map((row) => row.map((value) => String(value ?? "")).join(" | ")),
  ].join("\n");

  return {
    submission_count: submissions.length,
    submissions_html: table,
    submissions_text: text,
  };
}

export function buildStudentReviewTemplateParams({
  studentName,
  actionTitle,
  status,
  feedback,
  teacherName,
}) {
  const readableStatus = status === "approved" ? "Approved" : "Resubmission required";

  return {
    student_name: studentName,
    action_title: actionTitle,
    notification_title: "Submission reviewed",
    notification_message: "A faculty member has responded to your submission.",
    status: readableStatus,
    details_heading: "Faculty feedback",
    details: feedback || "No additional feedback.",
    course_code: "—",
    semester: "—",
    target_category: "—",
    due_date: "—",
    teacher_name: teacherName,
    feedback: feedback || "No additional feedback.",
  };
}

export function buildStudentAssignmentTemplateParams({
  studentName,
  actionTitle,
  actionDescription,
  teacherName,
  courseCode,
  semester,
  targetCategory,
  dueAt,
}) {
  return {
    student_name: studentName,
    action_title: actionTitle,
    notification_title: "New action assigned",
    notification_message: `${teacherName} has assigned a new action to you.`,
    status: "Assigned",
    details_heading: "Action instructions",
    details: actionDescription || "No additional description.",
    course_code: courseCode,
    semester,
    target_category: targetCategory,
    due_date: new Date(dueAt).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }),
    teacher_name: teacherName,
    action_description: actionDescription || "No additional description.",
  };
}
