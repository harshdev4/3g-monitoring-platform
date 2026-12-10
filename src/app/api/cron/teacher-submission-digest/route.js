import { NextResponse } from "next/server";
import pool from "@/config/db.config";
import {
  assertEmailJsConfigured,
  buildTeacherDigestTemplateParams,
  sendEmailJsTemplate,
} from "@/lib/emailNotifications.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isConfiguredSecret(secret) {
  return Boolean(secret && !/^YOUR_|^REPLACE_ME/i.test(secret.trim()));
}

function submissionKey(submissionId, submittedAt) {
  return `${submissionId}:${new Date(submittedAt).toISOString()}`;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!isConfiguredSecret(cronSecret)) {
    return NextResponse.json({ error: "Cron authentication is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    await pool.query(
      `DELETE FROM public.teacher_submission_email_notifications
       WHERE sent_at IS NULL
         AND claimed_at < NOW() - INTERVAL '30 minutes'`
    );

    const result = await pool.query(
      `SELECT sas.submission_id,
              sas.submitted_at,
              aa.assigned_by_emp_id AS teacher_emp_id,
              tu.mail_id AS teacher_email,
              CONCAT_WS(
                ' ',
                NULLIF(BTRIM(tu.prefix), ''),
                NULLIF(BTRIM(tu.name), '')
              ) AS teacher_name,
              at.title AS action_title,
              su.name AS student_name,
              s.university_roll_no,
              ce.semester,
              s.section
       FROM public.student_action_submissions sas
       JOIN public.action_assignments aa
         ON aa.assignment_id = sas.assignment_id
       JOIN public.action_templates at
         ON at.action_id = aa.action_id
       JOIN public.teachers t
         ON t.emp_id = aa.assigned_by_emp_id
       JOIN public.users tu
         ON tu.unique_id = t.user_id
        AND tu.role = 'teacher'
        AND tu.is_active = TRUE
       JOIN public.students s
         ON s.university_roll_no = sas.student_id
       JOIN public.users su
         ON su.unique_id = s.user_id
        AND su.role = 'student'
       JOIN public.course_enrollment ce
         ON ce.id = aa.enrollment_id
        AND ce.student_id = s.university_roll_no
       LEFT JOIN public.teacher_submission_email_notifications notification
         ON notification.submission_id = sas.submission_id
        AND notification.submitted_at = sas.submitted_at
       WHERE sas.submitted_at IS NOT NULL
         AND notification.submission_id IS NULL
       ORDER BY aa.assigned_by_emp_id, at.title, su.name, s.university_roll_no`
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ sent: 0, message: "No new student submissions." });
    }

    assertEmailJsConfigured(process.env.EMAILJS_TEACHER_DIGEST_TEMPLATE_ID);

    const submissionsByTeacher = new Map();
    for (const submission of result.rows) {
      const submissions = submissionsByTeacher.get(submission.teacher_emp_id) || [];
      submissions.push(submission);
      submissionsByTeacher.set(submission.teacher_emp_id, submissions);
    }

    let sent = 0;
    let failed = 0;

    for (const submissions of submissionsByTeacher.values()) {
      const teacher = submissions[0];
      const claimResult = await pool.query(
        `INSERT INTO public.teacher_submission_email_notifications (
           submission_id,
           submitted_at
         )
         SELECT pending.submission_id, pending.submitted_at
         FROM unnest($1::bigint[], $2::timestamptz[])
           AS pending(submission_id, submitted_at)
         ON CONFLICT (submission_id, submitted_at) DO NOTHING
         RETURNING submission_id, submitted_at`,
        [
          submissions.map((submission) => submission.submission_id),
          submissions.map((submission) => submission.submitted_at),
        ]
      );
      const claimedKeys = new Set(
        claimResult.rows.map((row) => submissionKey(row.submission_id, row.submitted_at))
      );
      const claimedSubmissions = submissions.filter((submission) =>
        claimedKeys.has(submissionKey(submission.submission_id, submission.submitted_at))
      );

      if (!claimedSubmissions.length) continue;

      if (sent + failed > 0) await delay(1100);

      try {
        await sendEmailJsTemplate({
          templateId: process.env.EMAILJS_TEACHER_DIGEST_TEMPLATE_ID,
          templateParams: {
            to_email: teacher.teacher_email,
            teacher_name: teacher.teacher_name,
            ...buildTeacherDigestTemplateParams(claimedSubmissions),
          },
        });
      } catch (error) {
        console.error(`Teacher submission digest email failed for ${teacher.teacher_emp_id}:`, error);
        await pool.query(
          `DELETE FROM public.teacher_submission_email_notifications notification
           USING unnest($1::bigint[], $2::timestamptz[])
             AS pending(submission_id, submitted_at)
           WHERE notification.submission_id = pending.submission_id
             AND notification.submitted_at = pending.submitted_at
             AND notification.sent_at IS NULL`,
          [
            claimedSubmissions.map((submission) => submission.submission_id),
            claimedSubmissions.map((submission) => submission.submitted_at),
          ]
        );
        failed += 1;
        continue;
      }

      await pool.query(
        `UPDATE public.teacher_submission_email_notifications notification
         SET sent_at = NOW()
         FROM unnest($1::bigint[], $2::timestamptz[])
           AS sent(submission_id, submitted_at)
         WHERE notification.submission_id = sent.submission_id
           AND notification.submitted_at = sent.submitted_at`,
        [
          claimedSubmissions.map((submission) => submission.submission_id),
          claimedSubmissions.map((submission) => submission.submitted_at),
        ]
      );
      sent += 1;
    }

    return NextResponse.json(
      { sent, failed },
      { status: failed ? 502 : 200 }
    );
  } catch (error) {
    console.error("Teacher submission digest failed:", error);
    return NextResponse.json(
      { error: "Unable to process the faculty submission digest." },
      { status: 500 }
    );
  }
}
