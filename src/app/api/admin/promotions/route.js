import { NextResponse } from "next/server";

import pool from "@/config/db.config";
import { getAdminSession } from "@/lib/adminAuth";
import { normalizePromotionRequest } from "@/lib/studentPromotion.mjs";

function unauthorized() {
  return NextResponse.json({ error: "Admin sign-in is required." }, { status: 401 });
}

function normalizedSemester(value) {
  const semester = Number(value);
  return Number.isInteger(semester) && semester > 0 && semester < 32767
    ? semester
    : null;
}

export async function GET(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const { searchParams } = new URL(request.url);
  const deptCode = searchParams.get("deptCode")?.trim().toUpperCase();
  const sourceSemester = normalizedSemester(searchParams.get("sourceSemester"));
  const sourceAcademicYear = searchParams.get("sourceAcademicYear")?.trim();
  if (!deptCode || !sourceSemester || !sourceAcademicYear) {
    return NextResponse.json(
      { error: "Choose a department, source semester, and source academic year." },
      { status: 400 }
    );
  }

  try {
    const [students, targetPlans] = await Promise.all([
      pool.query(
        `SELECT s.university_roll_no AS roll_no,
                u.name,
                s.section,
                s.program_name
         FROM public.students s
         JOIN public.users u ON u.unique_id = s.user_id
         WHERE s.dept_code = $1
           AND s.semester = $2
           AND s.academic_year = $3
         ORDER BY s.section, u.name, s.university_roll_no`,
        [deptCode, sourceSemester, sourceAcademicYear]
      ),
      pool.query(
        `SELECT section.section,
                section.academic_year,
                COALESCE(
                  ARRAY_AGG(DISTINCT assignment.course_id)
                    FILTER (WHERE teacher.emp_id IS NOT NULL),
                  ARRAY[]::VARCHAR[]
                ) AS course_codes
         FROM public.academic_sections section
         LEFT JOIN public.assigned_courses assignment
           ON assignment.semester = section.semester
          AND assignment.section = section.section
          AND assignment.academic_year = section.academic_year
         LEFT JOIN public.teachers teacher
           ON teacher.emp_id = assignment.emp_id
          AND teacher.dept_code = section.dept_code
         WHERE section.dept_code = $1
           AND section.semester = $2
         GROUP BY section.section, section.academic_year
         ORDER BY section.academic_year, section.section`,
        [deptCode, sourceSemester + 1]
      ),
    ]);

    return NextResponse.json({
      students: students.rows,
      targetPlans: targetPlans.rows,
    });
  } catch (error) {
    console.error("Admin promotion preview failed:", error);
    return NextResponse.json({ error: "Unable to load promotion candidates." }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  let promotion;
  try {
    promotion = normalizePromotionRequest(await request.json());
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Promotion details are invalid." },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const values = [
      promotion.deptCode,
      promotion.sourceSemester,
      promotion.sourceAcademicYear,
    ];
    let scopeFilter = "";
    if (promotion.scope === "section") {
      values.push(promotion.section);
      scopeFilter = `AND s.section = $${values.length}`;
    } else if (promotion.scope === "individual") {
      values.push(promotion.rollNo);
      scopeFilter = `AND s.university_roll_no = $${values.length}`;
    }

    const cohort = await client.query(
      `SELECT s.university_roll_no AS roll_no, s.section
       FROM public.students s
       WHERE s.dept_code = $1
         AND s.semester = $2
         AND s.academic_year = $3
         ${scopeFilter}
       ORDER BY s.university_roll_no
       FOR UPDATE`,
      values
    );
    if (!cohort.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "No students match the selected source cohort." }, { status: 404 });
    }

    const candidateRollNumbers = new Set(cohort.rows.map((student) => student.roll_no));
    const unknownFailedStudents = promotion.failedRollNumbers.filter(
      (rollNo) => !candidateRollNumbers.has(rollNo)
    );
    if (unknownFailedStudents.length) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: `Failed-student list includes a roll number outside this promotion scope: ${unknownFailedStudents[0]}.` },
        { status: 400 }
      );
    }

    const failedRollNumbers = new Set(promotion.failedRollNumbers);
    const studentsToPromote = cohort.rows.filter(
      (student) => !failedRollNumbers.has(student.roll_no)
    );
    if (!studentsToPromote.length) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "There are no students to promote after excluding the failed students." },
        { status: 400 }
      );
    }

    const targetSections = [...new Set(studentsToPromote.map((student) => student.section))];
    const sectionResult = await client.query(
      `SELECT section
       FROM public.academic_sections
       WHERE dept_code = $1
         AND semester = $2
         AND academic_year = $3
         AND section = ANY($4::VARCHAR[])
       FOR KEY SHARE`,
      [
        promotion.deptCode,
        promotion.targetSemester,
        promotion.targetAcademicYear,
        targetSections,
      ]
    );
    const availableSections = new Set(sectionResult.rows.map((row) => row.section));
    const missingSections = targetSections.filter((section) => !availableSections.has(section));
    if (missingSections.length) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error: `Create target semester ${promotion.targetSemester}, year ${promotion.targetAcademicYear}, section ${missingSections[0]} in the academic catalog first.`,
        },
        { status: 409 }
      );
    }

    const targetCourses = await client.query(
      `SELECT assignment.section, assignment.course_id
       FROM public.assigned_courses assignment
       JOIN public.teachers teacher ON teacher.emp_id = assignment.emp_id
       WHERE teacher.dept_code = $1
         AND assignment.semester = $2
         AND assignment.academic_year = $3
         AND assignment.section = ANY($4::VARCHAR[])
       FOR SHARE OF assignment, teacher`,
      [
        promotion.deptCode,
        promotion.targetSemester,
        promotion.targetAcademicYear,
        targetSections,
      ]
    );
    const coursesBySection = new Map(targetSections.map((section) => [section, new Set()]));
    for (const assignment of targetCourses.rows) {
      coursesBySection.get(assignment.section)?.add(assignment.course_id);
    }
    const sectionsWithoutCourses = targetSections.filter(
      (section) => coursesBySection.get(section)?.size === 0
    );
    if (sectionsWithoutCourses.length) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          error: `Assign at least one target-semester course to section ${sectionsWithoutCourses[0]} for academic year ${promotion.targetAcademicYear} before promotion.`,
        },
        { status: 409 }
      );
    }

    const moved = await client.query(
      `UPDATE public.students
       SET semester = $1, academic_year = $2
       WHERE university_roll_no = ANY($3::VARCHAR[])
         AND dept_code = $4
         AND semester = $5
         AND academic_year = $6
       RETURNING university_roll_no, section`,
      [
        promotion.targetSemester,
        promotion.targetAcademicYear,
        studentsToPromote.map((student) => student.roll_no),
        promotion.deptCode,
        promotion.sourceSemester,
        promotion.sourceAcademicYear,
      ]
    );
    if (moved.rowCount !== studentsToPromote.length) {
      throw new Error("The cohort changed while promotion was in progress. Refresh the roster and try again.");
    }

    const enrollments = await client.query(
      `INSERT INTO public.course_enrollment
         (course_id, student_id, semester, academic_year)
       SELECT DISTINCT assignment.course_id,
              promoted.student_id,
              $3,
              $4
       FROM UNNEST($1::VARCHAR[], $2::VARCHAR[]) AS promoted(student_id, section)
       JOIN public.assigned_courses assignment
         ON assignment.section = promoted.section
        AND assignment.semester = $3
        AND assignment.academic_year = $4
       JOIN public.teachers teacher
         ON teacher.emp_id = assignment.emp_id
        AND teacher.dept_code = $5
       ON CONFLICT (course_id, student_id, semester, academic_year) DO NOTHING
       RETURNING id`,
      [
        moved.rows.map((student) => student.university_roll_no),
        moved.rows.map((student) => student.section),
        promotion.targetSemester,
        promotion.targetAcademicYear,
        promotion.deptCode,
      ]
    );

    await client.query("COMMIT");
    return NextResponse.json({
      ok: true,
      promoted: moved.rowCount,
      excluded: promotion.failedRollNumbers.length,
      enrollmentsCreated: enrollments.rowCount,
      targetSemester: promotion.targetSemester,
      targetAcademicYear: promotion.targetAcademicYear,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Admin student promotion failed:", error);
    return NextResponse.json(
      { error: error.message || "Unable to promote students." },
      { status: error?.code ? 500 : 400 }
    );
  } finally {
    client.release();
  }
}
