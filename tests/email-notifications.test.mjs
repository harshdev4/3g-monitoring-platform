import assert from "node:assert/strict";
import test from "node:test";

import {
  assertEmailJsConfigured,
  buildStudentReviewTemplateParams,
  buildTeacherDigestTemplateParams,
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
    status: "Resubmission required",
    feedback: "Please add the missing page.",
    teacher_name: "Dr. Teacher",
  });
});

test("EmailJS refuses mock credentials instead of sending", () => {
  const original = {
    serviceId: process.env.EMAILJS_SERVICE_ID,
    publicKey: process.env.EMAILJS_PUBLIC_KEY,
    privateKey: process.env.EMAILJS_PRIVATE_KEY,
    senderEmail: process.env.EMAILJS_SENDER_EMAIL,
  };
  process.env.EMAILJS_SERVICE_ID = "YOUR_EMAILJS_SERVICE_ID";
  process.env.EMAILJS_PUBLIC_KEY = "YOUR_EMAILJS_PUBLIC_KEY";
  process.env.EMAILJS_PRIVATE_KEY = "YOUR_EMAILJS_PRIVATE_KEY";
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
      EMAILJS_PRIVATE_KEY: original.privateKey,
      EMAILJS_SENDER_EMAIL: original.senderEmail,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
