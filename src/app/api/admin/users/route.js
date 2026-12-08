import { NextResponse } from "next/server";

import pool from "@/config/db.config";
import { getAdminSession } from "@/lib/adminAuth";
import {
  createManagedUser,
  normalizeUserPayload,
  updateManagedUser,
} from "@/lib/adminUserService";

function unauthorized() {
  return NextResponse.json({ error: "Admin sign-in is required." }, { status: 401 });
}

function databaseError(error) {
  if (error?.code === "23505") {
    return NextResponse.json(
      { error: "That email, employee ID, or roll number is already in use." },
      { status: 409 }
    );
  }
  if (error?.code === "23503" || error?.code === "23514") {
    return NextResponse.json(
      { error: "The selected department, subject, or section is not valid." },
      { status: 400 }
    );
  }
  if (error?.code) {
    console.error("Admin user operation failed:", error);
    return NextResponse.json({ error: "Unable to save user changes." }, { status: 500 });
  }
  return NextResponse.json({ error: error.message }, { status: 400 });
}

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  try {
    const { rows } = await pool.query(
      `SELECT
         u.unique_id,
         u.role,
         u.mail_id,
         u.phone_number,
         u.name,
         u.prefix,
         u.is_active,
         COALESCE(d.dept_code, s.dept_code, t.dept_code) AS dept_code,
         dep.dept_name,
         s.university_roll_no,
         s.program_name,
         s.semester AS student_semester,
         s.section AS student_section,
         s.academic_year AS student_academic_year,
         t.emp_id,
         t.designation,
         COALESCE(
           (
             SELECT JSONB_AGG(
               JSONB_BUILD_OBJECT(
                 'courseCode', ce.course_id,
                 'semester', ce.semester,
                 'section', s2.section,
                 'academicYear', ce.academic_year
               ) ORDER BY ce.semester, ce.academic_year, ce.course_id
             )
             FROM public.course_enrollment ce
             JOIN public.students s2
               ON s2.university_roll_no = ce.student_id
             WHERE ce.student_id = s.university_roll_no
           ),
           '[]'::JSONB
         ) AS student_courses,
         COALESCE(
           (
             SELECT JSONB_AGG(
               JSONB_BUILD_OBJECT(
                 'courseCode', ac.course_id,
                 'semester', ac.semester,
                 'section', ac.section,
                 'academicYear', ac.academic_year
               ) ORDER BY ac.semester, ac.academic_year, ac.section, ac.course_id
             )
             FROM public.assigned_courses ac
             WHERE ac.emp_id = t.emp_id
           ),
           '[]'::JSONB
         ) AS teacher_assignments
       FROM public.users u
       LEFT JOIN public.students s ON s.user_id = u.unique_id
       LEFT JOIN public.teachers t ON t.user_id = u.unique_id
       LEFT JOIN public.deans d ON d.user_id = u.unique_id
       LEFT JOIN public.departments dep
         ON dep.dept_code = COALESCE(d.dept_code, s.dept_code, t.dept_code)
       WHERE u.role <> 'admin'
       ORDER BY u.role, u.name, u.unique_id`
    );
    return NextResponse.json({ users: rows });
  } catch (error) {
    console.error("Admin user list failed:", error);
    return NextResponse.json({ error: "Unable to load users." }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const client = await pool.connect();
  try {
    const input = normalizeUserPayload(await request.json());
    await client.query("BEGIN");
    const userId = await createManagedUser(client, input);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, userId }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return databaseError(error);
  } finally {
    client.release();
  }
}

export async function PUT(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const client = await pool.connect();
  try {
    const body = await request.json();
    const userId = Number(body.userId);
    if (!Number.isSafeInteger(userId) || userId < 1) {
      return NextResponse.json({ error: "A valid user ID is required." }, { status: 400 });
    }

    const input = normalizeUserPayload(body, { passwordRequired: false });
    await client.query("BEGIN");
    await updateManagedUser(client, userId, input);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return databaseError(error);
  } finally {
    client.release();
  }
}

export async function PATCH(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const { userId: rawUserId, isActive } = await request.json();
  const userId = Number(rawUserId);
  if (!Number.isSafeInteger(userId) || userId < 1 || typeof isActive !== "boolean") {
    return NextResponse.json({ error: "A valid user ID and status are required." }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT unique_id, role, mail_id
       FROM public.users
       WHERE unique_id = $1
       FOR UPDATE`,
      [userId]
    );
    if (!target.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "User was not found." }, { status: 404 });
    }
    if (admin.email.toLowerCase() === target.rows[0].mail_id?.toLowerCase()) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "You cannot deactivate your own account." }, { status: 400 });
    }
    if (!isActive && target.rows[0].role === "admin") {
      const activeAdmins = await client.query(
        `SELECT unique_id
         FROM public.users
         WHERE role = 'admin' AND is_active = TRUE
         FOR UPDATE`
      );
      if (activeAdmins.rowCount <= 1) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "The last active admin cannot be deactivated." }, { status: 409 });
      }
    }
    await client.query(
      `UPDATE public.users SET is_active = $1 WHERE unique_id = $2`,
      [isActive, userId]
    );
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Admin user status update failed:", error);
    return NextResponse.json({ error: "Unable to update user status." }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const { userId: rawUserId, mode } = await request.json();
  const userId = Number(rawUserId);
  if (!Number.isSafeInteger(userId) || userId < 1 || !["deactivate", "permanent"].includes(mode)) {
    return NextResponse.json({ error: "Choose a valid user and delete mode." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT u.unique_id, u.mail_id, u.role, u.is_active, t.emp_id
       FROM public.users u
       LEFT JOIN public.teachers t ON t.user_id = u.unique_id
       WHERE u.unique_id = $1
       FOR UPDATE OF u`,
      [userId]
    );
    if (!target.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "User was not found." }, { status: 404 });
    }
    const user = target.rows[0];
    if (admin.email.toLowerCase() === user.mail_id.toLowerCase()) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
    }
    if (user.role === "admin" && user.is_active) {
      const activeAdmins = await client.query(
        `SELECT unique_id
         FROM public.users
         WHERE role = 'admin' AND is_active = TRUE
         FOR UPDATE`
      );
      if (activeAdmins.rowCount <= 1) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "The last active admin cannot be deleted." }, { status: 409 });
      }
    }

    if (mode === "deactivate") {
      await client.query(
        `UPDATE public.users SET is_active = FALSE WHERE unique_id = $1`,
        [userId]
      );
    } else {
      if (user.emp_id) {
        await client.query(
          `DELETE FROM public.action_assignments
           WHERE activity_id IN (
             SELECT activity_id FROM public.activities WHERE created_by_emp_id = $1
           )`,
          [user.emp_id]
        );
        await client.query(
          `DELETE FROM public.activities WHERE created_by_emp_id = $1`,
          [user.emp_id]
        );
        await client.query(
          `DELETE FROM public.assigned_courses WHERE emp_id = $1`,
          [user.emp_id]
        );
      }
      await client.query(`DELETE FROM public.users WHERE unique_id = $1`, [userId]);
    }

    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Admin user deletion failed:", error);
    return databaseError(error);
  } finally {
    client.release();
  }
}
