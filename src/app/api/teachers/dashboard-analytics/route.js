import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import getUser from "@/app/api/users/getUser";
import pool from "@/config/db.config";
import { getActiveTeacherEmailFromSession, SESSION_COOKIE } from "@/lib/sessionGuard";

async function getTeacher() {
  const cookieStore = await cookies();
  const email = await getActiveTeacherEmailFromSession(
    cookieStore.get(SESSION_COOKIE)?.value
  );
  const teacher = email ? await getUser(email) : null;
  return teacher?.role === "teacher" && teacher.empId ? teacher : null;
}

export async function POST(request) {
  try {
    const teacher = await getTeacher();
    if (!teacher) {
      return NextResponse.json(
        { error: "You must be signed in as faculty to view assessment analytics." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const filters = body?.filters;
    const semester = Number(filters?.semester);
    const className = String(filters?.className ?? "").trim();
    const courseCode = String(filters?.courses ?? "").trim();
    const academicYear = String(filters?.academicYear ?? "").trim();

    if (
      !Number.isInteger(semester) ||
      semester < 1 ||
      !className ||
      !courseCode ||
      !academicYear
    ) {
      return NextResponse.json(
        { error: "Select a semester, class, course, and academic year." },
        { status: 400 }
      );
    }

    const section = className.replace(/^MCA-/, "");
    const assignment = await pool.query(
      `
        SELECT 1
        FROM public.assigned_courses
        WHERE emp_id = $1
          AND course_id = $2
          AND semester = $3
          AND section = $4
          AND academic_year = $5
        LIMIT 1
      `,
      [teacher.empId, courseCode, semester, section, academicYear]
    );
    if (assignment.rowCount === 0) {
      return NextResponse.json(
        { error: "You are not assigned to this course, class, semester, and academic year." },
        { status: 403 }
      );
    }

    const { rows } = await pool.query(
      `
        WITH eligible_students AS (
          SELECT
            ce.student_id,
            ce.course_id,
            ce.semester,
            ce.academic_year,
            s.section,
            u.name AS student_name,
            c.course_name
          FROM public.course_enrollment ce
          JOIN public.students s
            ON s.university_roll_no = ce.student_id
           AND s.semester = ce.semester
           AND s.academic_year = ce.academic_year
          JOIN public.users u
            ON u.unique_id = s.user_id
          JOIN public.courses c
            ON c.course_code = ce.course_id
          WHERE ce.course_id = $2
            AND ce.semester = $1
            AND ce.academic_year = $4
            AND s.section = $3
        ),
        assessment_stages AS (
          SELECT *
          FROM (
            VALUES
              ('mse-1'::VARCHAR, 1),
              ('mse-2'::VARCHAR, 2),
              ('ese'::VARCHAR, 3)
          ) AS stages(stage_type, sort_order)
        ),
        assessment_rows AS (
          SELECT
            e.*,
            stages.stage_type,
            a.obtained_mark AS score,
            a.max_mark,
            a.marks_status,
            a.attendance_pct,
            FALSE AS backlog
          FROM eligible_students e
          CROSS JOIN assessment_stages stages
          LEFT JOIN LATERAL (
            SELECT
              a.obtained_mark,
              a.max_mark,
              a.marks_status,
              a.attendance_pct
            FROM public.assessments a
            WHERE a.student_id = e.student_id
              AND a.course_id = e.course_id
              AND a.semester = e.semester
              AND a.academic_year = e.academic_year
              AND a.type = stages.stage_type
            ORDER BY a.id DESC
            LIMIT 1
          ) a ON TRUE
        ),
        pre_mse_rows AS (
          SELECT
            e.*,
            'pre-mse'::VARCHAR AS stage_type,
            previous_record.sgpa AS score,
            10::NUMERIC AS max_mark,
            NULL::VARCHAR AS marks_status,
            NULL::NUMERIC AS attendance_pct,
            COALESCE(previous_record.backlog, FALSE) AS backlog
          FROM eligible_students e
          LEFT JOIN LATERAL (
            SELECT sar.sgpa, sar.backlog
            FROM public.student_academic_records sar
            WHERE sar.student_id = e.student_id
              AND sar.semester = e.semester - 1
              AND ($4::VARCHAR IS NULL OR sar.academic_year = $4)
            ORDER BY sar.created_at DESC, sar.id DESC
            LIMIT 1
          ) previous_record ON TRUE
          WHERE e.semester > 1
        ),
        all_stages AS (
          SELECT * FROM assessment_rows
          UNION ALL
          SELECT * FROM pre_mse_rows
        ),
        ranked_stages AS (
          SELECT
            *,
            CASE
              WHEN score IS NULL OR marks_status IS NOT NULL THEN NULL
              ELSE DENSE_RANK() OVER (
                PARTITION BY course_id, section, stage_type
                ORDER BY score DESC NULLS LAST
              )
            END AS marks_rank
          FROM all_stages
        ),
        categorized_stages AS (
          SELECT
            *,
            CASE
              WHEN stage_type = 'pre-mse' AND backlog THEN 'Gradual'
              WHEN marks_status IS NOT NULL THEN 'Gradual'
              WHEN score IS NULL
                OR max_mark IS NULL
                OR max_mark <= 0
                THEN NULL
              WHEN marks_rank <= (
                SELECT setting_value
                FROM public.app_settings
                WHERE setting_key = 'three_g_top_rank_limit'
              ) THEN 'Gallant'
              WHEN score::NUMERIC / NULLIF(max_mark, 0) < 0.40
                THEN 'Gradual'
              ELSE 'Growing'
            END AS category
          FROM ranked_stages
        )
        SELECT
          student_id,
          student_name,
          course_id AS course_code,
          course_name,
          JSONB_OBJECT_AGG(
            stage_type,
            JSONB_BUILD_OBJECT(
              'score', score,
              'maxMark', max_mark,
              'attendance', attendance_pct,
              'marksStatus', marks_status,
              'category', category
            )
          ) AS stage_history
        FROM categorized_stages
        GROUP BY student_id, student_name, course_id, course_name
        ORDER BY
          CASE WHEN student_id ~ '^[0-9]+$' THEN 0 ELSE 1 END,
          CASE
            WHEN student_id ~ '^[0-9]+$' THEN student_id::NUMERIC
            ELSE NULL
          END,
          student_id
      `,
      [semester, courseCode, section, academicYear]
    );

    return NextResponse.json({ records: rows });
  } catch (error) {
    console.error("Teacher assessment analytics fetch failed:", error);
    return NextResponse.json(
      { error: "Unable to load assessment analytics." },
      { status: 500 }
    );
  }
}
