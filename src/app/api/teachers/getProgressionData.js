
import pool from "@/config/db.config";

const getProgressionData = async (filter) => {
  const { semester, className, courses, academicYear } = filter ?? {};

  if (
    semester == null ||
    !className ||
    !courses ||
    (Array.isArray(courses) && courses.length === 0)
  ) {
    throw new Error("Missing required dashboard filters");
  }

  if (Array.isArray(courses)) {
    throw new Error("getProgressionData expects a single course ID");
  }

  const currentSemester = Number(semester);

  if (!Number.isInteger(currentSemester) || currentSemester < 1) {
    throw new Error("Invalid semester");
  }

  const section = className.replace(/^MCA-/, "");

  const query = `
    WITH pre_mse_students AS (
      SELECT
        'pre-mse'::VARCHAR AS type,
        s.university_roll_no AS student_id,
        sar.backlog,
        sar.sgpa AS score,
        10::NUMERIC AS max_mark
      FROM public.students s
      JOIN public.course_enrollment ce
        ON ce.student_id = s.university_roll_no
        AND ce.course_id = $3
        AND ce.semester = s.semester
      LEFT JOIN LATERAL (
        SELECT sar.sgpa, sar.backlog
        FROM public.student_academic_records sar
        WHERE sar.student_id = s.university_roll_no
          AND sar.semester = s.semester - 1
          AND ($4::VARCHAR IS NULL OR sar.academic_year = $4)
        ORDER BY sar.created_at DESC, sar.id DESC
        LIMIT 1
      ) sar ON TRUE

      WHERE s.semester = $1
        AND s.section = $2
    ),

    pre_mse_ranked AS (
      SELECT
        *,
        CASE
          WHEN score IS NULL THEN NULL
          ELSE DENSE_RANK() OVER (ORDER BY score DESC NULLS LAST)
        END AS marks_rank
      FROM pre_mse_students
    ),

    assessment_ranked AS (
      SELECT
        a.type,
        a.student_id,
        FALSE AS backlog,
        a.obtained_mark AS score,
        a.max_mark,

        CASE
          WHEN a.obtained_mark IS NULL THEN NULL
          ELSE DENSE_RANK() OVER (
            PARTITION BY a.type
            ORDER BY a.obtained_mark DESC NULLS LAST
          )
        END AS marks_rank

      FROM public.assessments a

      JOIN public.students s
        ON s.university_roll_no = a.student_id

      WHERE s.semester = $1
        AND s.section = $2
        AND a.semester = $1
        AND a.course_id = $3
        AND a.type IN ('mse-1', 'mse-2', 'ese')
    ),

    all_ranked AS (
      SELECT * FROM pre_mse_ranked
      UNION ALL
      SELECT * FROM assessment_ranked
    ),

    categorized AS (
      SELECT
        type,
        student_id,
        backlog,

        CASE
          WHEN type = 'pre-mse' AND backlog THEN 'Gradual'
          WHEN marks_rank IS NULL THEN NULL
          WHEN marks_rank <= (
            SELECT setting_value
            FROM public.app_settings
            WHERE setting_key = 'three_g_top_rank_limit'
          ) THEN 'Gallant'
          WHEN score / NULLIF(max_mark, 0) < 0.40 THEN 'Gradual'
          ELSE 'Growing'
        END AS three_g_category

      FROM all_ranked
    ),

    assessment_categories AS (
      SELECT
        type,
        three_g_category,
        COUNT(DISTINCT student_id)::INT AS student_count

      FROM categorized

      WHERE three_g_category IS NOT NULL

      GROUP BY type, three_g_category
    )

    SELECT
      assessment_types.type,
      categories.three_g_category,
      COALESCE(ac.student_count, 0)::INT AS student_count

    FROM (
      VALUES
        ('pre-mse', 1),
        ('mse-1', 2),
        ('mse-2', 3),
        ('ese', 4)
    ) AS assessment_types(type, sort_order)

    CROSS JOIN (
      VALUES
        ('Gradual'),
        ('Growing'),
        ('Gallant')
    ) AS categories(three_g_category)

    LEFT JOIN assessment_categories ac
      ON ac.type = assessment_types.type
      AND ac.three_g_category = categories.three_g_category

    ORDER BY
      assessment_types.sort_order,
      CASE categories.three_g_category
        WHEN 'Gradual' THEN 1
        WHEN 'Growing' THEN 2
        WHEN 'Gallant' THEN 3
      END;
  `;

  const { rows } = await pool.query(query, [
    currentSemester,
    section,
    courses,
    academicYear ?? null,
  ]);

  return rows;
};

//  New Code
export const getStudentProgressionHistory = async (filter) => {
  const { semester, className, courses, rollNo } = filter ?? {};

  if (!semester || !className || !courses || !rollNo) {
    throw new Error("Missing required student progression filters");
  }

  if (Array.isArray(courses)) {
    throw new Error("Expected a single course ID");
  }

  const section = className.replace(/^MCA-/, "");
  const semesterNumber = Number(semester);

  const query = `
    WITH ranked_assessments AS (
      SELECT
        a.type,
        a.course_id,
        a.student_id,
        a.obtained_mark,
        a.max_mark,
        a.marks_status,
        CASE
          WHEN a.obtained_mark IS NULL OR a.marks_status IS NOT NULL THEN NULL
          ELSE DENSE_RANK() OVER (
            PARTITION BY a.type, a.course_id
            ORDER BY a.obtained_mark DESC NULLS LAST
        ) 
        END AS marks_rank

      FROM public.assessments a

      JOIN public.students s
        ON s.university_roll_no = a.student_id

      WHERE s.semester = $1
        AND s.section = $2
        AND a.semester = $1
        AND a.course_id = $3
    ),

    categorized_assessments AS (
      SELECT
        type,
        student_id,
        obtained_mark,
        max_mark,
        marks_status,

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
          WHEN obtained_mark::numeric / NULLIF(max_mark, 0) < 0.40
            THEN 'Gradual'
          ELSE 'Growing'
        END AS category

      FROM ranked_assessments
    ),

    checkpoints AS (
  SELECT *
  FROM (
    VALUES
      ('mse-1', 'MSE-1', 1),
      ('mse-2', 'MSE-2', 2),
      ('ese', 'ESE', 3)
  ) AS cp(type, checkpoint, sort_order)
  WHERE $4 <> 1 OR type <> 'pre-mse'
)

    SELECT
      cp.checkpoint,
      ca.category,
      ca.obtained_mark AS marks,
      ca.max_mark,
      ca.marks_status,
      cp.sort_order

    FROM checkpoints cp

    LEFT JOIN categorized_assessments ca
      ON ca.type = cp.type
      AND ca.student_id = $5

    ORDER BY cp.sort_order;
  `;

  const { rows } = await pool.query(query, [
    semesterNumber,
    section,
    courses,
    semesterNumber,
    rollNo,
  ]);

  return rows;
};

export default getProgressionData;
