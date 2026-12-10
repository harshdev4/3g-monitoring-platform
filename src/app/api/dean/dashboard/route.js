import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import pool from "@/config/db.config";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

const SEMESTERS = new Set([1, 3]);

function uniqueBy(items, key) {
  const values = new Map();
  for (const item of items) {
    if (item[key]) values.set(item[key], item);
  }
  return [...values.values()];
}

export async function GET(request) {
  try {
    const cookieStore = await cookies();
    const session = await getActiveSessionFromToken(
      cookieStore.get(SESSION_COOKIE)?.value
    );

    if (session?.role !== "dean") {
      return NextResponse.json(
        { error: "Dean sign-in is required to view academic data." },
        { status: 401 }
      );
    }

    const deanResult = await pool.query(
      `SELECT d.dept_code
       FROM public.users u
       JOIN public.deans d ON d.user_id = u.unique_id
       WHERE LOWER(u.mail_id) = LOWER($1)
         AND u.role = 'dean'
         AND u.is_active = TRUE
       LIMIT 1`,
      [session.email]
    );
    if (deanResult.rowCount === 0) {
      return NextResponse.json(
        { error: "The signed-in dean has no department assigned." },
        { status: 403 }
      );
    }
    const departmentCode = deanResult.rows[0].dept_code;

    const { searchParams } = new URL(request.url);
    const semester = Number(searchParams.get("semester") || 1);
    const assessment = searchParams.get("assessment") || "mse-1";
    const requestedYear = searchParams.get("academicYear")?.trim() || null;
    const program = searchParams.get("program")?.trim() || null;
    const section = searchParams.get("section")?.trim() || null;

    const assessmentTypesResult = await pool.query(
      `SELECT type AS value, label
       FROM public.assessment_types
       ORDER BY CASE type
         WHEN 'pre-mse' THEN 1
         WHEN 'mse-1' THEN 2
         WHEN 'mse-2' THEN 3
         WHEN 'ese' THEN 4
         ELSE 5
       END, label, type`
    );
    const assessmentTypes = assessmentTypesResult.rows;

    if (
      !SEMESTERS.has(semester) ||
      !assessmentTypes.some((type) => type.value === assessment) ||
      (semester === 1 && assessment === "pre-mse")
    ) {
      return NextResponse.json(
        { error: "Choose semester 1 or 3 and a valid assessment." },
        { status: 400 }
      );
    }

    const yearResult = await pool.query(
      `
        SELECT DISTINCT ce.academic_year
        FROM public.course_enrollment ce
        JOIN public.students s
          ON s.university_roll_no = ce.student_id
         AND s.semester = ce.semester
         AND s.academic_year = ce.academic_year
        WHERE ce.semester = $1
          AND s.dept_code = $3
          AND ($2::VARCHAR IS NULL OR s.program_name = $2)
        ORDER BY ce.academic_year DESC
      `,
      [semester, program, departmentCode]
    );
    const academicYears = yearResult.rows.map((row) => row.academic_year);
    const academicYear = academicYears.includes(requestedYear)
      ? requestedYear
      : academicYears[0] ?? null;

    if (!academicYear) {
      return NextResponse.json({
        filters: { semester, academicYear: null, assessment, program, section },
        options: {
          academicYears,
          programs: [],
          sections: [],
          subjects: [],
          faculties: [],
          assessments: assessmentTypes,
        },
        records: [],
      });
    }

    const scopeResult = await pool.query(
      `
        SELECT DISTINCT
          s.program_name,
          s.section,
          c.course_code,
          c.course_name,
          ac.emp_id,
          t.designation,
          t.dept_code,
          COALESCE(
            CONCAT_WS(
              ' ',
              NULLIF(BTRIM(u.prefix), ''),
              NULLIF(BTRIM(u.name), '')
            ),
            ac.emp_id
          ) AS faculty_name
        FROM public.course_enrollment ce
        JOIN public.students s
          ON s.university_roll_no = ce.student_id
         AND s.semester = ce.semester
         AND s.academic_year = ce.academic_year
        JOIN public.courses c
          ON c.course_code = ce.course_id
        LEFT JOIN public.assigned_courses ac
          ON ac.course_id = ce.course_id
         AND ac.semester = ce.semester
         AND ac.section = s.section
         AND ac.academic_year = ce.academic_year
        LEFT JOIN public.teachers t
          ON t.emp_id = ac.emp_id
        LEFT JOIN public.users u
          ON u.unique_id = t.user_id
        WHERE ce.semester = $1
          AND ce.academic_year = $2
          AND s.dept_code = $3
        ORDER BY s.program_name, s.section, c.course_name, faculty_name
      `,
      [semester, academicYear, departmentCode]
    );
    const scopeRows = scopeResult.rows;

    const programs = [...new Set(
      scopeRows.map((row) => row.program_name).filter(Boolean)
    )].sort();
    const selectedProgramRows = scopeRows.filter(
      (row) => !program || row.program_name === program
    );
    const sections = [...new Set(
      selectedProgramRows.map((row) => row.section).filter(Boolean)
    )].sort();
    const selectedSectionRows = selectedProgramRows.filter(
      (row) => !section || row.section === section
    );
    const subjects = uniqueBy(
      selectedSectionRows.map((row) => ({
        courseCode: row.course_code,
        courseName: row.course_name,
      })),
      "courseCode"
    ).sort((a, b) => a.courseName.localeCompare(b.courseName));
    const faculties = uniqueBy(
      selectedSectionRows
        .filter((row) => row.emp_id)
        .map((row) => ({
          empId: row.emp_id,
          name: row.faculty_name,
          designation: row.designation,
          department: row.dept_code,
        })),
      "empId"
    ).sort((a, b) => a.name.localeCompare(b.name));

    const { rows } = await pool.query(
      `
        WITH eligible_enrollments AS (
          SELECT
            ce.id AS enrollment_id,
            ce.student_id,
            ce.course_id,
            ce.semester,
            ce.academic_year,
            s.program_name,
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
          WHERE ce.semester = $1
            AND ce.academic_year = $2
            AND ($3::VARCHAR IS NULL OR s.program_name = $3)
            AND ($4::VARCHAR IS NULL OR s.section = $4)
            AND s.dept_code = $6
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
        assessment_stage_rows AS (
          SELECT
            e.enrollment_id,
            e.student_id,
            e.course_id,
            e.semester,
            e.academic_year,
            e.program_name,
            e.section,
            stages.stage_type,
            a.obtained_mark AS score,
            a.max_mark,
            a.marks_status,
            a.attendance_pct,
            FALSE AS backlog
          FROM eligible_enrollments e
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
        pre_mse_stage_rows AS (
          SELECT
            e.enrollment_id,
            e.student_id,
            e.course_id,
            e.semester,
            e.academic_year,
            e.program_name,
            e.section,
            'pre-mse'::VARCHAR AS stage_type,
            previous_record.sgpa AS score,
            10::NUMERIC AS max_mark,
            NULL::VARCHAR AS marks_status,
            NULL::NUMERIC AS attendance_pct,
            COALESCE(previous_record.backlog, FALSE) AS backlog
          FROM eligible_enrollments e
          LEFT JOIN LATERAL (
            SELECT sar.sgpa, sar.backlog
            FROM public.student_academic_records sar
            WHERE sar.student_id = e.student_id
              AND sar.semester = e.semester - 1
              AND sar.academic_year = e.academic_year
            ORDER BY sar.created_at DESC, sar.id DESC
            LIMIT 1
          ) previous_record ON TRUE
          WHERE e.semester > 1
        ),
        all_stage_rows AS (
          SELECT * FROM assessment_stage_rows
          UNION ALL
          SELECT * FROM pre_mse_stage_rows
        ),
        ranked_stage_rows AS (
          SELECT
            *,
            CASE
              WHEN score IS NULL OR marks_status IS NOT NULL THEN NULL
              ELSE DENSE_RANK() OVER (
                PARTITION BY course_id, program_name, section, stage_type
                ORDER BY score DESC NULLS LAST
              )
            END AS marks_rank
          FROM all_stage_rows
        ),
        categorized_stage_rows AS (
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
          FROM ranked_stage_rows
        ),
        stage_history AS (
          SELECT
            enrollment_id,
            JSONB_OBJECT_AGG(
              stage_type,
              JSONB_BUILD_OBJECT(
                'score', score,
                'maxMark', max_mark,
                'attendance', attendance_pct,
                'marksStatus', marks_status,
                'category', category,
                'backlog', backlog
              )
            ) AS stages
          FROM categorized_stage_rows
          GROUP BY enrollment_id
        ),
        assessed_enrollments AS (
          SELECT
            e.*,
            $5::VARCHAR AS assessment_type,
            a.obtained_mark,
            a.max_mark,
            a.marks_status,
            a.attendance_pct
          FROM eligible_enrollments e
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
              AND a.type = $5
            ORDER BY a.id DESC
            LIMIT 1
          ) a ON TRUE
        ),
        ranked_enrollments AS (
          SELECT
            *,
            CASE
              WHEN obtained_mark IS NULL OR marks_status IS NOT NULL THEN NULL
              ELSE DENSE_RANK() OVER (
                PARTITION BY course_id, program_name, section
                ORDER BY obtained_mark DESC NULLS LAST
              )
            END AS marks_rank
          FROM assessed_enrollments
        ),
        categorized_enrollments AS (
          SELECT
            *,
            CASE
              WHEN marks_status IS NOT NULL THEN 'Gradual'
              WHEN obtained_mark IS NULL
                OR max_mark IS NULL
                OR max_mark <= 0
                THEN NULL
              WHEN marks_rank <= (
                SELECT setting_value
                FROM public.app_settings
                WHERE setting_key = 'three_g_top_rank_limit'
              ) THEN 'Gallant'
              WHEN obtained_mark::NUMERIC / NULLIF(max_mark, 0) < 0.40
                THEN 'Gradual'
              ELSE 'Growing'
            END AS three_g_category
          FROM ranked_enrollments
        )
        SELECT
          cohort.enrollment_id,
          cohort.student_id AS university_roll_no,
          cohort.student_name,
          cohort.program_name,
          cohort.semester,
          cohort.section,
          cohort.academic_year,
          cohort.course_id AS course_code,
          cohort.course_name,
          cohort.assessment_type,
          cohort.obtained_mark,
          cohort.max_mark,
          cohort.marks_status,
          cohort.attendance_pct,
          cohort.three_g_category,
          history.stages AS stage_history,
          faculty_data.faculties,
          COALESCE(faculty_data.faculty_names, '') AS faculty_names,
          action_data.actions,
          action_data.action_count,
          action_data.completed_action_count
        FROM categorized_enrollments cohort
        JOIN stage_history history
          ON history.enrollment_id = cohort.enrollment_id
        LEFT JOIN LATERAL (
          SELECT
            COALESCE(
              JSONB_AGG(
                JSONB_BUILD_OBJECT(
                  'empId', faculty.emp_id,
                  'name', faculty.faculty_name,
                  'designation', faculty.designation,
                  'department', faculty.dept_code
                )
                ORDER BY faculty.faculty_name
              ),
              '[]'::JSONB
            ) AS faculties,
            STRING_AGG(
              faculty.faculty_name,
              ', ' ORDER BY faculty.faculty_name
            ) AS faculty_names
          FROM (
            SELECT DISTINCT
              ac.emp_id,
              COALESCE(
                CONCAT_WS(
                  ' ',
                  NULLIF(BTRIM(u.prefix), ''),
                  NULLIF(BTRIM(u.name), '')
                ),
                ac.emp_id
              ) AS faculty_name,
              t.designation,
              t.dept_code
            FROM public.assigned_courses ac
            JOIN public.teachers t
              ON t.emp_id = ac.emp_id
            JOIN public.users u
              ON u.unique_id = t.user_id
            WHERE ac.course_id = cohort.course_id
              AND ac.semester = cohort.semester
              AND ac.section = cohort.section
              AND ac.academic_year = cohort.academic_year
          ) faculty
        ) faculty_data ON TRUE
        LEFT JOIN LATERAL (
          SELECT
            COUNT(DISTINCT aa.assignment_id)::INT AS action_count,
            COUNT(DISTINCT aa.assignment_id) FILTER (
              WHERE LOWER(BTRIM(COALESCE(sas.status, aa.status, ''))) IN (
                'completed', 'complete', 'approved', 'done'
              )
            )::INT AS completed_action_count,
            COALESCE(
              JSONB_AGG(
                JSONB_BUILD_OBJECT(
                  'title', at.title,
                  'category', COALESCE(
                    NULLIF(BTRIM(at.target_category), ''),
                    NULLIF(BTRIM(activity.target_category), ''),
                    'Uncategorized'
                  ),
                  'status', COALESCE(
                    NULLIF(BTRIM(sas.status), ''),
                    NULLIF(BTRIM(aa.status), ''),
                    'Assigned'
                  ),
                  'facultyId', aa.assigned_by_emp_id,
                  'dueDate', activity.due_date
                )
                ORDER BY aa.created_at DESC
              ) FILTER (WHERE aa.assignment_id IS NOT NULL),
              '[]'::JSONB
            ) AS actions
          FROM public.action_assignments aa
          JOIN public.action_templates at
            ON at.action_id = aa.action_id
          LEFT JOIN public.activities activity
            ON activity.activity_id = aa.activity_id
          LEFT JOIN LATERAL (
            SELECT sas.status
            FROM public.student_action_submissions sas
            WHERE sas.assignment_id = aa.assignment_id
              AND sas.student_id = cohort.student_id
            ORDER BY sas.updated_at DESC, sas.submission_id DESC
            LIMIT 1
          ) sas ON TRUE
          WHERE aa.enrollment_id = cohort.enrollment_id
        ) action_data ON TRUE
        ORDER BY
          CASE WHEN cohort.student_id ~ '^[0-9]+$' THEN 0 ELSE 1 END,
          CASE
            WHEN cohort.student_id ~ '^[0-9]+$'
              THEN cohort.student_id::NUMERIC
            ELSE NULL
          END,
          cohort.student_id,
          cohort.course_name
      `,
      [semester, academicYear, program, section, assessment, departmentCode]
    );

    return NextResponse.json({
      filters: { semester, academicYear, assessment, program, section },
      options: { academicYears, programs, sections, subjects, faculties, assessments: assessmentTypes },
      records: rows,
    });
  } catch (error) {
    console.error("Dean dashboard data fetch failed:", error);
    return NextResponse.json(
      { error: "Unable to load the dean dashboard." },
      { status: 500 }
    );
  }
}
