import pool from "@/config/db.config";

export async function getStudentProfileByEmail(email) {
  if (!email) return null;

  const { rows } = await pool.query(
    `SELECT
       u.name,
       u.mail_id,
       u.phone_number,
       u.prefix,
       s.university_roll_no,
       s.semester,
       s.section,
       s.program_name,
       s.academic_year,
       d.dept_name,
       category_record.category
     FROM public.users u
     JOIN public.students s ON s.user_id = u.unique_id
     JOIN public.departments d ON d.dept_code = s.dept_code
     LEFT JOIN LATERAL (
       SELECT sar.category
       FROM public.student_academic_records sar
       WHERE sar.student_id = s.university_roll_no
         AND sar.semester = s.semester
         AND sar.academic_year = s.academic_year
       ORDER BY sar.created_at DESC
       LIMIT 1
     ) category_record ON TRUE
     WHERE u.role = 'student'
       AND LOWER(u.mail_id) = LOWER($1)
     LIMIT 1`,
    [email.trim()]
  );

  return rows[0] ?? null;
}

export async function getStudentSubjectProgressByEmail(email) {
  if (!email) return [];

  const { rows } = await pool.query(
    `WITH student_cohort AS (
       SELECT s.university_roll_no, s.semester, s.academic_year
       FROM public.users u
       JOIN public.students s ON s.user_id = u.unique_id
       WHERE u.role = 'student'
         AND u.is_active = TRUE
         AND LOWER(u.mail_id) = LOWER($1)
       LIMIT 1
     ),
     latest_assessments AS (
       SELECT DISTINCT ON (a.course_id, a.type)
              a.course_id,
              a.type,
              a.id,
              a.obtained_mark,
              a.max_mark,
              a.marks_status
       FROM public.assessments a
       JOIN student_cohort cohort
         ON cohort.university_roll_no = a.student_id
        AND cohort.semester = a.semester
        AND cohort.academic_year = a.academic_year
       ORDER BY a.course_id, a.type, a.id DESC
     ),
     assessment_summary AS (
       SELECT
         course_id,
         MAX(obtained_mark) FILTER (WHERE type = 'pre-mse') AS pre_mse_mark,
         MAX(max_mark) FILTER (WHERE type = 'pre-mse') AS pre_mse_max_mark,
         MAX(marks_status) FILTER (WHERE type = 'pre-mse') AS pre_mse_status,
         MAX(obtained_mark) FILTER (WHERE type = 'mse-1') AS mse_1_mark,
         MAX(max_mark) FILTER (WHERE type = 'mse-1') AS mse_1_max_mark,
         MAX(marks_status) FILTER (WHERE type = 'mse-1') AS mse_1_status,
         MAX(obtained_mark) FILTER (WHERE type = 'mse-2') AS mse_2_mark,
         MAX(max_mark) FILTER (WHERE type = 'mse-2') AS mse_2_max_mark,
         MAX(marks_status) FILTER (WHERE type = 'mse-2') AS mse_2_status,
         MAX(obtained_mark) FILTER (WHERE type = 'ese') AS ese_mark,
         MAX(max_mark) FILTER (WHERE type = 'ese') AS ese_max_mark,
         MAX(marks_status) FILTER (WHERE type = 'ese') AS ese_status
       FROM latest_assessments
       GROUP BY course_id
     ),
     latest_attendance AS (
       SELECT DISTINCT ON (a.course_id)
              a.course_id,
              a.attendance_pct,
              a.type AS attendance_assessment
       FROM public.assessments a
       JOIN student_cohort cohort
         ON cohort.university_roll_no = a.student_id
        AND cohort.semester = a.semester
        AND cohort.academic_year = a.academic_year
       WHERE a.attendance_pct IS NOT NULL
       ORDER BY a.course_id, a.id DESC
     )
     SELECT
       ce.course_id AS course_code,
       COALESCE(c.course_name, ce.course_id) AS course_name,
       ce.semester,
       ce.academic_year,
       summary.pre_mse_mark,
       summary.pre_mse_max_mark,
       summary.pre_mse_status,
       summary.mse_1_mark,
       summary.mse_1_max_mark,
       summary.mse_1_status,
       summary.mse_2_mark,
       summary.mse_2_max_mark,
       summary.mse_2_status,
       summary.ese_mark,
       summary.ese_max_mark,
       summary.ese_status,
       attendance.attendance_pct,
       attendance.attendance_assessment
     FROM student_cohort cohort
     JOIN public.course_enrollment ce
       ON ce.student_id = cohort.university_roll_no
      AND ce.semester = cohort.semester
      AND ce.academic_year = cohort.academic_year
     LEFT JOIN public.courses c
       ON c.course_code = ce.course_id
     LEFT JOIN assessment_summary summary
       ON summary.course_id = ce.course_id
     LEFT JOIN latest_attendance attendance
       ON attendance.course_id = ce.course_id
     ORDER BY course_name, ce.course_id`,
    [email.trim()]
  );

  return rows;
}
