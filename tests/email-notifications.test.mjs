import assert from "node:assert/strict";
import test from "node:test";

import {
  assertEmailJsConfigured,
  buildStudentAssignmentTemplateParams,
  buildStudentReviewTemplateParams,
  buildTeacherDigestTemplateParams,
  sendEmailJsTemplate,
} from "../src/lib/emailNotifications.mjs";

test("teacher digest includes every student's identity and escapes HTML values", () => {
  const params = buildTeacherDigestTemplateParams([
    {
      action_title: "<Lab & report>",
      student_name: "Alex <Student>",
      university_roll_no: "26MCA001",
      semester: 2,
      section: "A",
    },
    {
      action_title: "Presentation",
      student_name: "Jamie",
      university_roll_no: "26MCA002",
      semester: 2,
      section: "B",
    },
  ]);

  assert.equal(params.submission_count, 2);
  assert.match(params.submissions_html, /&lt;Lab &amp; report&gt;/);
  assert.match(params.submissions_html, /Alex &lt;Student&gt;/);
  assert.match(params.submissions_text, /26MCA001/);
  assert.match(params.submissions_text, /26MCA002/);
});

test("student review template uses a readable status and feedback", () => {
  const params = buildStudentReviewTemplateParams({
    studentName: "Alex",
    actionTitle: "Lab report",
    status: "resubmission_required",
    feedback: "Please add the missing page.",
    teacherName: "Dr. Teacher",
  });

  assert.deepEqual(params, {
    student_name: "Alex",
    action_title: "Lab report",
    notification_title: "Submission reviewed",
    notification_message: "Your teacher has responded to your submission.",
    status: "Resubmission required",
    details_heading: "Teacher feedback",
    details: "Please add the missing page.",
    course_code: "—",
    semester: "—",
    target_category: "—",
    due_date: "—",
    teacher_name: "Dr. Teacher",
    feedback: "Please add the missing page.",
  });
});

test("student assignment template includes action details and a localized due date", () => {
  const params = buildStudentAssignmentTemplateParams({
    studentName: "Alex",
    actionTitle: "Lab report",
    actionDescription: "Submit the report PDF.",
    teacherName: "Dr. Teacher",
    courseCode: "26CA201",
    semester: 2,
    targetCategory: "Growing",
    dueAt: "2026-12-10T11:30:00.000Z",
  });

  assert.deepEqual(params, {
    student_name: "Alex",
    action_title: "Lab report",
    notification_title: "New action assigned",
    notification_message: "Dr. Teacher has assigned a new action to you.",
    status: "Assigned",
    details_heading: "Action instructions",
    details: "Submit the report PDF.",
    course_code: "26CA201",
    semester: 2,
    target_category: "Growing",
    due_date: "10 Dec 2026, 5:00 pm",
    teacher_name: "Dr. Teacher",
    action_description: "Submit the report PDF.",
  });
});

test("EmailJS refuses mock credentials instead of sending", () => {
  const original = {
    serviceId: process.env.EMAILJS_SERVICE_ID,
    publicKey: process.env.EMAILJS_PUBLIC_KEY,
    senderEmail: process.env.EMAILJS_SENDER_EMAIL,
  };
  process.env.EMAILJS_SERVICE_ID = "YOUR_EMAILJS_SERVICE_ID";
  process.env.EMAILJS_PUBLIC_KEY = "YOUR_EMAILJS_PUBLIC_KEY";
  process.env.EMAILJS_SENDER_EMAIL = "your-google-account@gmail.com";

  try {
    assert.throws(
      () => assertEmailJsConfigured("YOUR_EMAILJS_TEMPLATE_ID"),
      /still uses placeholders/
    );
  } finally {
    for (const [key, value] of Object.entries({
      EMAILJS_SERVICE_ID: original.serviceId,
      EMAILJS_PUBLIC_KEY: original.publicKey,
      EMAILJS_SENDER_EMAIL: original.senderEmail,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("EmailJS sends with the public key only and does not include a private key", async () => {
  const original = {
    serviceId: process.env.EMAILJS_SERVICE_ID,
    publicKey: process.env.EMAILJS_PUBLIC_KEY,
    privateKey: process.env.EMAILJS_PRIVATE_KEY,
    senderEmail: process.env.EMAILJS_SENDER_EMAIL,
    fetch: globalThis.fetch,
  };
  let requestBody;
  process.env.EMAILJS_SERVICE_ID = "service_test";
  process.env.EMAILJS_PUBLIC_KEY = "public_test";
  process.env.EMAILJS_PRIVATE_KEY = "must_not_be_sent";
  process.env.EMAILJS_SENDER_EMAIL = "sender@example.com";
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response("OK", { status: 200 });
  };

  try {
    await sendEmailJsTemplate({
      templateId: "template_test",
      templateParams: { to_email: "student@example.com" },
    });

    assert.equal(requestBody.user_id, "public_test");
    assert.equal("accessToken" in requestBody, false);
    assert.equal(JSON.stringify(requestBody).includes("must_not_be_sent"), false);
  } finally {
    globalThis.fetch = original.fetch;
    for (const [key, value] of Object.entries({
      EMAILJS_SERVICE_ID: original.serviceId,
      EMAILJS_PUBLIC_KEY: original.publicKey,
      EMAILJS_PRIVATE_KEY: original.privateKey,
      EMAILJS_SENDER_EMAIL: original.senderEmail,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
