import { NextResponse } from "next/server";

import pool from "@/config/db.config";
import { getAdminSession } from "@/lib/adminAuth";
import { normalizeAssessmentType } from "@/lib/assessmentTypes.mjs";

function unauthorized() {
  return NextResponse.json({ error: "Admin sign-in is required." }, { status: 401 });
}

function requiredText(value, label, maxLength) {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result) throw new Error(`${label} is required.`);
  if (maxLength && result.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  }
  return result;
}

async function ensureUnused(client, sql, params, label) {
  const result = await client.query(sql, params);
  if (Number(result.rows[0].usage_count) > 0) {
    throw new Error(`${label} is in use and cannot be deleted.`);
  }
}

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  try {
    const [departments, courses, sections, offerings, assessmentTypes, settings] = await Promise.all([
      pool.query(
        `SELECT dept_code, dept_name
         FROM public.departments
         ORDER BY dept_name`
      ),
      pool.query(
        `SELECT c.course_code, c.course_name, c.course_type,
                COALESCE(
                  JSONB_AGG(
                    JSONB_BUILD_OBJECT(
                      'deptCode', d.dept_code,
                      'deptName', d.dept_name
                    ) ORDER BY d.dept_name
                  ) FILTER (WHERE d.dept_code IS NOT NULL),
                  '[]'::JSONB
                ) AS departments
         FROM public.courses c
         LEFT JOIN public.courses_offer co ON co.course_code = c.course_code
         LEFT JOIN public.departments d ON d.dept_code = co.dept_code
         GROUP BY c.course_code, c.course_name, c.course_type
         ORDER BY c.course_name`
      ),
      pool.query(
        `SELECT s.id, s.dept_code, d.dept_name, s.semester, s.section, s.academic_year
         FROM public.academic_sections s
         JOIN public.departments d ON d.dept_code = s.dept_code
         ORDER BY d.dept_name, s.semester, s.academic_year DESC, s.section`
      ),
      pool.query(
        `SELECT co.dept_code, d.dept_name, c.course_code, c.course_name
         FROM public.courses_offer co
         JOIN public.departments d ON d.dept_code = co.dept_code
         JOIN public.courses c ON c.course_code = co.course_code
         ORDER BY d.dept_name, c.course_name`
      ),
      pool.query(
        `SELECT type, label
         FROM public.assessment_types
         ORDER BY CASE type
           WHEN 'pre-mse' THEN 1
           WHEN 'mse-1' THEN 2
           WHEN 'mse-2' THEN 3
           WHEN 'ese' THEN 4
           ELSE 5
         END, label, type`
      ),
      pool.query(
        `SELECT setting_value
         FROM public.app_settings
         WHERE setting_key = 'three_g_top_rank_limit'`
      ),
    ]);

    return NextResponse.json({
      departments: departments.rows,
      courses: courses.rows,
      sections: sections.rows,
      offerings: offerings.rows,
      assessmentTypes: assessmentTypes.rows,
      threeGTopRankLimit: settings.rows[0]?.setting_value ?? 10,
    });
  } catch (error) {
    console.error("Admin catalog fetch failed:", error);
    return NextResponse.json({ error: "Unable to load catalog data." }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const body = await request.json();
  try {
    if (body.type === "department") {
      const code = requiredText(body.code, "Department code", 20).toUpperCase();
      const name = requiredText(body.name, "Department name", 150);
      await pool.query(
        `INSERT INTO public.departments (dept_code, dept_name)
         VALUES ($1, $2)`,
        [code, name]
      );
    } else if (body.type === "course") {
      const code = requiredText(body.code, "Subject code", 50).toUpperCase();
      const name = requiredText(body.name, "Subject name", 150);
      const courseType = requiredText(body.courseType || "regular", "Subject type", 20);
      await pool.query(
        `INSERT INTO public.courses (course_code, course_name, course_type)
         VALUES ($1, $2, $3)`,
        [code, name, courseType]
      );
    } else if (body.type === "section") {
      const deptCode = requiredText(body.deptCode, "Department", 20).toUpperCase();
      const section = requiredText(body.section, "Section", 10).toUpperCase();
      const semester = Number(body.semester);
      const academicYear = requiredText(body.academicYear, "Academic year", 20);
      if (!Number.isInteger(semester) || semester < 1 || semester > 20) {
        return NextResponse.json({ error: "Semester must be between 1 and 20." }, { status: 400 });
      }
      await pool.query(
        `INSERT INTO public.academic_sections
           (dept_code, semester, section, academic_year)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (dept_code, semester, section, academic_year) DO NOTHING`,
        [deptCode, semester, section, academicYear]
      );
    } else if (body.type === "offering") {
      const deptCode = requiredText(body.deptCode, "Department", 20).toUpperCase();
      const courseCode = requiredText(body.courseCode, "Subject", 50).toUpperCase();
      await pool.query(
        `INSERT INTO public.courses_offer (dept_code, course_code)
         VALUES ($1, $2)
         ON CONFLICT (dept_code, course_code) DO NOTHING`,
        [deptCode, courseCode]
      );
    } else if (body.type === "assessment") {
      const label = requiredText(body.label, "Assessment name", 100);
      const type = normalizeAssessmentType(label);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(type)) {
        return NextResponse.json(
          { error: "Assessment name must include at least one letter or number." },
          { status: 400 }
        );
      }
      await pool.query(
        `INSERT INTO public.assessment_types (type, label)
         VALUES ($1, $2)`,
        [type, label]
      );
    } else if (body.type === "3g-threshold") {
      const value = Number(body.value);
      if (!Number.isInteger(value) || value < 1 || value > 5000) {
        return NextResponse.json(
          { error: "The top-rank threshold must be a whole number between 1 and 5000." },
          { status: 400 }
        );
      }
      await pool.query(
        `INSERT INTO public.app_settings (setting_key, setting_value)
         VALUES ('three_g_top_rank_limit', $1)
         ON CONFLICT (setting_key) DO UPDATE
         SET setting_value = EXCLUDED.setting_value,
             updated_at = NOW()`,
        [value]
      );
    } else {
      return NextResponse.json({ error: "Choose a supported catalog item." }, { status: 400 });
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json(
        { error: body.type === "assessment" ? "That assessment type already exists." : "That catalog code already exists." },
        { status: 409 }
      );
    }
    if (error?.code === "23503") {
      return NextResponse.json({ error: "Choose an existing department and subject." }, { status: 400 });
    }
    if (error?.code) {
      console.error("Admin catalog create failed:", error);
      return NextResponse.json({ error: "Unable to create catalog item." }, { status: 500 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}

export async function PATCH(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const body = await request.json();
  try {
    if (body.type === "department") {
      await pool.query(
        `UPDATE public.departments SET dept_name = $2 WHERE dept_code = $1`,
        [requiredText(body.code, "Department code", 20).toUpperCase(), requiredText(body.name, "Department name", 150)]
      );
    } else if (body.type === "course") {
      await pool.query(
        `UPDATE public.courses
         SET course_name = $2, course_type = $3
         WHERE course_code = $1`,
        [
          requiredText(body.code, "Subject code", 50).toUpperCase(),
          requiredText(body.name, "Subject name", 150),
          requiredText(body.courseType || "regular", "Subject type", 20),
        ]
      );
    } else {
      return NextResponse.json({ error: "Only departments and subjects can be edited." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin catalog update failed:", error);
    return NextResponse.json({ error: "Unable to update catalog item." }, { status: 400 });
  }
}

export async function DELETE(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const body = await request.json();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (body.type === "department") {
      const code = requiredText(body.code, "Department code", 20).toUpperCase();
      await ensureUnused(
        client,
        `SELECT (
           (SELECT COUNT(*) FROM public.students WHERE dept_code = $1) +
           (SELECT COUNT(*) FROM public.teachers WHERE dept_code = $1) +
           (SELECT COUNT(*) FROM public.deans WHERE dept_code = $1) +
           (SELECT COUNT(*) FROM public.academic_sections WHERE dept_code = $1)
         )::INT AS usage_count`,
        [code],
        "Department"
      );
      await client.query(`DELETE FROM public.departments WHERE dept_code = $1`, [code]);
    } else if (body.type === "assessment") {
      const type = requiredText(body.assessmentType, "Assessment type", 50);
      await ensureUnused(
        client,
        `SELECT (
           (SELECT COUNT(*) FROM public.assessments WHERE type = $1) +
           (SELECT COUNT(*) FROM public.assessments2 WHERE type = $1) +
           (SELECT COUNT(*) FROM public.assessment_imports WHERE assessment_type = $1) +
           (SELECT COUNT(*) FROM public.action_templates WHERE assessment_type = $1) +
           (SELECT COUNT(*) FROM public.activities WHERE assessment_type = $1) +
           (SELECT COUNT(*) FROM public.teacher_action_submissions WHERE assessment_type = $1)
         )::INT AS usage_count`,
        [type],
        "Assessment type"
      );
      await client.query(
        `DELETE FROM public.assessment_types WHERE type = $1`,
        [type]
      );
    } else if (body.type === "course") {
      const code = requiredText(body.code, "Subject code", 50).toUpperCase();
      await ensureUnused(
        client,
        `SELECT (
           (SELECT COUNT(*) FROM public.course_enrollment WHERE course_id = $1) +
           (SELECT COUNT(*) FROM public.assigned_courses WHERE course_id = $1) +
           (SELECT COUNT(*) FROM public.activities WHERE course_code = $1)
         )::INT AS usage_count`,
        [code],
        "Subject"
      );
      await client.query(`DELETE FROM public.courses WHERE course_code = $1`, [code]);
    } else if (body.type === "section") {
      const { deptCode, semester, section, academicYear } = body;
      const normalizedDept = requiredText(deptCode, "Department", 20).toUpperCase();
      const normalizedSection = requiredText(section, "Section", 10).toUpperCase();
      const normalizedSemester = Number(semester);
      const academicYearValue = requiredText(academicYear, "Academic year", 20);
      if (!Number.isInteger(normalizedSemester) || normalizedSemester < 1 || normalizedSemester > 32767) {
        throw new Error("Semester must be a positive whole number.");
      }
      await ensureUnused(
        client,
        `SELECT (
           (SELECT COUNT(*) FROM public.students
            WHERE dept_code = $1 AND semester = $2 AND section = $3 AND academic_year = $4) +
           (SELECT COUNT(*) FROM public.assigned_courses ac
            JOIN public.teachers t ON t.emp_id = ac.emp_id
            WHERE t.dept_code = $1 AND ac.semester = $2
              AND ac.section = $3 AND ac.academic_year = $4)
         )::INT AS usage_count`,
        [normalizedDept, normalizedSemester, normalizedSection, academicYearValue],
        "Section"
      );
      await client.query(
        `DELETE FROM public.academic_sections
         WHERE dept_code = $1 AND semester = $2 AND section = $3 AND academic_year = $4`,
        [normalizedDept, normalizedSemester, normalizedSection, academicYearValue]
      );
    } else if (body.type === "offering") {
      const deptCode = requiredText(body.deptCode, "Department", 20).toUpperCase();
      const courseCode = requiredText(body.courseCode, "Subject", 50).toUpperCase();
      await ensureUnused(
        client,
        `SELECT (
           (SELECT COUNT(*) FROM public.course_enrollment ce
            JOIN public.students s ON s.university_roll_no = ce.student_id
            WHERE ce.course_id = $1 AND s.dept_code = $2) +
           (SELECT COUNT(*) FROM public.assigned_courses ac
            JOIN public.teachers t ON t.emp_id = ac.emp_id
            WHERE ac.course_id = $1 AND t.dept_code = $2)
         )::INT AS usage_count`,
        [courseCode, deptCode],
        "Subject offering"
      );
      await client.query(
        `DELETE FROM public.courses_offer
         WHERE dept_code = $1 AND course_code = $2`,
        [deptCode, courseCode]
      );
    } else {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Choose a supported catalog item." }, { status: 400 });
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error?.code === "23503") {
      return NextResponse.json({ error: "This item is referenced by existing data." }, { status: 409 });
    }
    if (error?.code) {
      console.error("Admin catalog delete failed:", error);
      return NextResponse.json({ error: "Unable to delete catalog item." }, { status: 500 });
    }
    return NextResponse.json({ error: error.message }, { status: 409 });
  } finally {
    client.release();
  }
}
