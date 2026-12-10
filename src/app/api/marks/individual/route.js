import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import getUser from "@/app/api/users/getUser";
import pool from "@/config/db.config";
import { getActiveTeacherEmailFromSession, SESSION_COOKIE } from "@/lib/sessionGuard";
import {
  normalizeIndividualMarkFilters,
  normalizeIndividualMarksInput,
} from "@/lib/individualMarks.mjs";

export const runtime = "nodejs";

async function getTeacher() {
  const cookieStore = await cookies();
  const email = await getActiveTeacherEmailFromSession(
    cookieStore.get(SESSION_COOKIE)?.value
  );
  const teacher = email ? await getUser(email) : null;
  return teacher?.role === "teacher" && teacher.empId ? teacher : null;
}

async function hasCourseAssignment(queryable, teacherId, filters) {
  const result = await queryable.query(
    `SELECT 1
     FROM public.assigned_courses
     WHERE emp_id = $1
       AND course_id = $2
       AND semester = $3
       AND section = $4
       AND academic_year = $5
     LIMIT 1`,
    [
      teacherId,
      filters.courseCode,
      filters.semester,
      filters.section,
      filters.academicYear,
    ]
  );
  return result.rowCount > 0;
}

function invalidInput(error) {
  return NextResponse.json(
    { error: error.message || "The individual marks details are invalid." },
    { status: 400 }
  );
}

export async function GET(request) {
  try {
    const teacher = await getTeacher();
    if (!teacher) {
      return NextResponse.json(
        { error: "Faculty sign-in is required." },
        { status: 401 }
      );
    }

    const params = new URL(request.url).searchParams;
    const filters = normalizeIndividualMarkFilters({
      semester: params.get("semester"),
      className: params.get("className"),
      courseCode: params.get("courseCode"),
      academicYear: params.get("academicYear"),
      assessment: params.get("assessment"),
    });
    const assessmentType = await pool.query(
      `SELECT 1 FROM public.assessment_types WHERE type = $1`,
      [filters.assessment]
    );
    if (assessmentType.rowCount === 0) {
      return NextResponse.json(
        { error: "Select an assessment type that is currently available." },
        { status: 400 }
      );
    }
    if (!await hasCourseAssignment(pool, teacher.empId, filters)) {
      return NextResponse.json(
        { error: "You are not assigned to this course, class, semester, and academic year." },
        { status: 403 }
      );
    }

    const { rows } = await pool.query(
      `SELECT
         s.university_roll_no,
         u.name,
         current_mark.id AS assessment_id,
         current_mark.obtained_mark,
         current_mark.max_mark,
         current_mark.marks_status,
         current_mark.attendance_pct,
         current_mark.faculty_observation
       FROM public.course_enrollment ce
       JOIN public.students s
         ON s.university_roll_no = ce.student_id
        AND s.semester = ce.semester
        AND s.academic_year = ce.academic_year
       JOIN public.users u ON u.unique_id = s.user_id
       LEFT JOIN LATERAL (
         SELECT a.id, a.obtained_mark, a.max_mark, a.marks_status,
                a.attendance_pct, a.faculty_observation
         FROM public.assessments a
         WHERE a.course_id = ce.course_id
           AND a.student_id = ce.student_id
           AND a.semester = ce.semester
           AND a.academic_year = ce.academic_year
           AND a.type = $5
         ORDER BY a.id DESC
         LIMIT 1
       ) current_mark ON TRUE
       WHERE ce.course_id = $1
         AND ce.semester = $2
         AND ce.academic_year = $3
         AND s.section = $4
       ORDER BY s.university_roll_no`,
      [
        filters.courseCode,
        filters.semester,
        filters.academicYear,
        filters.section,
        filters.assessment,
      ]
    );
    return NextResponse.json({ students: rows });
  } catch (error) {
    if (error instanceof Error && /required|valid|choose/i.test(error.message)) {
      return invalidInput(error);
    }
    console.error("Individual marks roster fetch failed:", error);
    return NextResponse.json(
      { error: "Unable to load students for individual marks entry." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  let client;
  let transactionStarted = false;
  try {
    const teacher = await getTeacher();
    if (!teacher) {
      return NextResponse.json(
        { error: "Faculty sign-in is required." },
        { status: 401 }
      );
    }

    let input;
    try {
      input = normalizeIndividualMarksInput(await request.json());
    } catch (error) {
      return invalidInput(error);
    }

    const assessmentType = await pool.query(
      `SELECT 1 FROM public.assessment_types WHERE type = $1`,
      [input.assessment]
    );
    if (assessmentType.rowCount === 0) {
      return NextResponse.json(
        { error: "Select an assessment type that is currently available." },
        { status: 400 }
      );
    }

    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    if (!await hasCourseAssignment(client, teacher.empId, input)) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json(
        { error: "You are not assigned to this course, class, semester, and academic year." },
        { status: 403 }
      );
    }

    const enrollment = await client.query(
      `SELECT ce.id
       FROM public.course_enrollment ce
       JOIN public.students s
         ON s.university_roll_no = ce.student_id
        AND s.semester = ce.semester
        AND s.academic_year = ce.academic_year
       WHERE ce.course_id = $1
         AND ce.student_id = $2
         AND ce.semester = $3
         AND ce.academic_year = $4
         AND s.section = $5
       FOR UPDATE OF ce`,
      [
        input.courseCode,
        input.rollNo,
        input.semester,
        input.academicYear,
        input.section,
      ]
    );
    if (!enrollment.rowCount) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json(
        { error: "The selected student is not enrolled in this course and cohort." },
        { status: 404 }
      );
    }

    const existing = await client.query(
      `SELECT id
       FROM public.assessments
       WHERE course_id = $1
         AND student_id = $2
         AND semester = $3
         AND academic_year = $4
         AND type = $5
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
      [
        input.courseCode,
        input.rollNo,
        input.semester,
        input.academicYear,
        input.assessment,
      ]
    );

    const importResult = await client.query(
      `INSERT INTO public.assessment_imports (
         file_name, uploaded_by_emp_id, course_code, semester, academic_year,
         target_sections, assessment_type, total_rows, error_count, status
       )
       VALUES ('Manual individual entry', $1, $2, $3, $4, $5, $6, 1, 0, 'Success')
       RETURNING import_id`,
      [
        teacher.empId,
        input.courseCode,
        input.semester,
        input.academicYear,
        input.className,
        input.assessment,
      ]
    );
    const importId = importResult.rows[0].import_id;
    const values = [
      input.maxMark,
      input.obtainedMark,
      input.marksStatus,
      input.attendance,
      input.facultyObservation,
      importId,
    ];

    if (existing.rowCount) {
      await client.query(
        `UPDATE public.assessments
         SET max_mark = $1,
             obtained_mark = $2,
             marks_status = $3,
             attendance_pct = $4,
             faculty_observation = $5,
             import_id = $6
         WHERE id = $7`,
        [...values, existing.rows[0].id]
      );
    } else {
      await client.query(
        `INSERT INTO public.assessments (
           type, max_mark, obtained_mark, marks_status, attendance_pct,
           faculty_observation, course_id, student_id, semester, academic_year, import_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          input.assessment,
          input.maxMark,
          input.obtainedMark,
          input.marksStatus,
          input.attendance,
          input.facultyObservation,
          input.courseCode,
          input.rollNo,
          input.semester,
          input.academicYear,
          importId,
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;
    return NextResponse.json({
      success: true,
      updated: existing.rowCount > 0,
      importId,
    });
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Failed to roll back individual marks entry:", rollbackError);
      });
    }
    console.error("Individual marks save failed:", error);
    return NextResponse.json(
      { error: "Unable to save individual student marks." },
      { status: 500 }
    );
  } finally {
    client?.release();
  }
}
