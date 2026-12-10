import { hashPassword } from "./password.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 32767) {
    throw new Error(`${label} must be a positive whole number.`);
  }
  return number;
}

function normalizeAssignment(assignment, label = "Assignment") {
  const courseCode = text(assignment?.courseCode).toUpperCase();
  const section = text(assignment?.section).toUpperCase();
  const academicYear = text(assignment?.academicYear);
  if (
    !courseCode || courseCode.length > 50 ||
    !section || section.length > 10 ||
    !academicYear || academicYear.length > 20
  ) {
    throw new Error(`${label} requires a course, section, and academic year.`);
  }
  return {
    courseCode,
    section,
    semester: positiveInteger(assignment.semester, `${label} semester`),
    academicYear,
  };
}

export function normalizeUserPayload(input, { passwordRequired = true } = {}) {
  const role = text(input?.role).toLowerCase();
  const name = text(input?.name);
  const email = text(input?.email).toLowerCase();
  const password = typeof input?.password === "string" ? input.password : "";
  const phone = text(input?.phone);
  const prefix = text(input?.prefix);
  const deptCode = text(input?.deptCode).toUpperCase();

  if (!["student", "teacher", "dean"].includes(role)) {
    throw new Error("Choose student, faculty, or dean as the account role.");
  }
  if (!name || name.length > 150) {
    throw new Error("Name is required and must be 150 characters or fewer.");
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 255) {
    throw new Error("Enter a valid email address (maximum 255 characters).");
  }
  if (phone.length > 20 || prefix.length > 30) {
    throw new Error("Phone or prefix is longer than the supported limit.");
  }
  if (!deptCode || deptCode.length > 20) {
    throw new Error("Department is required and must be 20 characters or fewer.");
  }
  if (passwordRequired && password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }
  if (!passwordRequired && password && password.length < 8) {
    throw new Error("A new password must contain at least 8 characters.");
  }

  const common = {
    role,
    name,
    email,
    password,
    phone: phone || null,
    prefix: prefix || null,
    deptCode,
  };

  if (role === "student") {
    const universityRollNo = text(input.universityRollNo);
    const programName = text(input.programName);
    const section = text(input.section).toUpperCase();
    const academicYear = text(input.academicYear);
    if (
      !universityRollNo || universityRollNo.length > 50 ||
      !programName || programName.length > 150 ||
      !section || section.length > 10 ||
      !academicYear || academicYear.length > 20
    ) {
      throw new Error("Students require a roll number, class, section, and academic year.");
    }
    return {
      ...common,
      universityRollNo,
      programName,
      semester: positiveInteger(input.semester, "Semester"),
      section,
      academicYear,
      courseCodes: [...new Set(
        (Array.isArray(input.courseCodes) ? input.courseCodes : [])
          .map((courseCode) => text(courseCode).toUpperCase())
          .filter(Boolean)
      )],
    };
  }

  if (role === "teacher") {
    const empId = text(input.empId);
    const designation = text(input.designation);
    if (!empId || empId.length > 30 || !designation || designation.length > 100) {
      throw new Error("Faculty members require an employee ID and designation.");
    }
    if (!Array.isArray(input.assignments)) {
      throw new Error("Faculty course assignments must be a list.");
    }
    if (input.assignments.length > 1000) {
      throw new Error("A faculty member may have at most 1,000 assignments per update.");
    }
    return {
      ...common,
      empId,
      designation,
      assignments: input.assignments
        .filter((assignment) => assignment && typeof assignment === "object")
        .map((assignment, index) => normalizeAssignment(assignment, `Assignment ${index + 1}`)),
    };
  }

  return common;
}

export function normalizeBulkUsers(userRows, assignmentRows) {
  const maxUsers = 1000;
  const maxAssignments = 10000;
  if (!userRows.length) throw new Error("The Users sheet has no user rows.");
  if (userRows.length > maxUsers || assignmentRows.length > maxAssignments) {
    throw new Error(`The workbook limit is ${maxUsers} users and ${maxAssignments} assignments.`);
  }

  const usersByEmail = new Map();
  for (const row of userRows) {
    const email = row.get("Email").toLowerCase();
    if (!email) throw new Error(`Users row ${row.excelRow}: email is required.`);
    if (usersByEmail.has(email)) {
      throw new Error(`Users row ${row.excelRow}: duplicate email ${email}.`);
    }

    const raw = {
      role: row.get("Role"),
      name: row.get("Name"),
      email,
      password: row.get("Password"),
      phone: row.get("Phone"),
      prefix: row.get("Prefix"),
      empId: row.get("Employee ID"),
      universityRollNo: row.get("Roll Number"),
      deptCode: row.get("Department Code"),
      programName: row.get("Program Name"),
      designation: row.get("Designation"),
      semester: row.get("Semester"),
      section: row.get("Section"),
      academicYear: row.get("Academic Year"),
      courseCodes: [],
      assignments: [],
    };
    try {
      usersByEmail.set(email, {
        user: normalizeUserPayload(raw),
        excelRow: row.excelRow,
      });
    } catch (error) {
      throw new Error(`Users row ${row.excelRow}: ${error.message}`);
    }
  }

  for (const row of assignmentRows) {
    const email = row.get("User Email").toLowerCase();
    const entry = usersByEmail.get(email);
    if (!entry) {
      throw new Error(`Assignments row ${row.excelRow}: no user row exists for ${email || "blank email"}.`);
    }
    const courseCode = row.get("Course Code").toUpperCase();
    const semester = Number(row.get("Semester"));
    const section = row.get("Section").toUpperCase();
    const academicYear = row.get("Academic Year");
    if (!courseCode || !Number.isInteger(semester) || semester < 1 || !section || !academicYear) {
      throw new Error(`Assignments row ${row.excelRow}: course, semester, section, and academic year are required.`);
    }

    if (entry.user.role === "teacher") {
      entry.user.assignments.push({ courseCode, semester, section, academicYear });
    } else if (entry.user.role === "student") {
      if (
        entry.user.semester !== semester ||
        entry.user.section !== section ||
        entry.user.academicYear !== academicYear
      ) {
        throw new Error(`Assignments row ${row.excelRow}: student assignments must match that student's current semester, section, and year.`);
      }
      entry.user.courseCodes.push(courseCode);
    } else {
      throw new Error(`Assignments row ${row.excelRow}: deans do not receive subject assignments.`);
    }
  }

  return [...usersByEmail.values()];
}

async function ensureDepartment(client, deptCode) {
  const result = await client.query(
    `SELECT 1 FROM public.departments WHERE dept_code = $1`,
    [deptCode]
  );
  if (!result.rowCount) throw new Error(`Unknown department code: ${deptCode}.`);
}

async function ensureOfferedCourse(client, deptCode, courseCode) {
  const result = await client.query(
    `SELECT 1
     FROM public.courses_offer
     WHERE dept_code = $1 AND course_code = $2`,
    [deptCode, courseCode]
  );
  if (!result.rowCount) {
    throw new Error(`Subject ${courseCode} is not offered by department ${deptCode}.`);
  }
}

async function ensureSection(client, deptCode, assignment) {
  const result = await client.query(
    `SELECT 1
     FROM public.academic_sections
     WHERE dept_code = $1 AND semester = $2 AND section = $3 AND academic_year = $4`,
    [deptCode, assignment.semester, assignment.section, assignment.academicYear]
  );
  if (!result.rowCount) {
    throw new Error(
      `Section ${assignment.section} for semester ${assignment.semester} and year ${assignment.academicYear} is not in the catalog.`
    );
  }
}

async function saveStudentAssignments(client, user) {
  const studentAssignment = {
    semester: user.semester,
    section: user.section,
    academicYear: user.academicYear,
  };
  await ensureSection(client, user.deptCode, studentAssignment);

  for (const courseCode of user.courseCodes) {
    await ensureOfferedCourse(client, user.deptCode, courseCode);
    await client.query(
      `INSERT INTO public.course_enrollment
         (course_id, student_id, semester, academic_year)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (course_id, student_id, semester, academic_year) DO NOTHING`,
      [courseCode, user.universityRollNo, user.semester, user.academicYear]
    );
  }
}

async function saveTeacherAssignments(client, user) {
  for (const assignment of user.assignments) {
    await ensureOfferedCourse(client, user.deptCode, assignment.courseCode);
    await ensureSection(client, user.deptCode, assignment);
    await client.query(
      `INSERT INTO public.assigned_courses
         (course_id, emp_id, section, semester, academic_year)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (course_id, emp_id, section, semester, academic_year) DO NOTHING`,
      [
        assignment.courseCode,
        user.empId,
        assignment.section,
        assignment.semester,
        assignment.academicYear,
      ]
    );
  }
}

export async function createManagedUser(client, user) {
  await ensureDepartment(client, user.deptCode);
  const passwordHash = await hashPassword(user.password);
  const result = await client.query(
    `INSERT INTO public.users
       (role, mail_id, phone_number, name, prefix, password)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING unique_id`,
    [user.role, user.email, user.phone, user.name, user.prefix, passwordHash]
  );
  const userId = result.rows[0].unique_id;

  if (user.role === "student") {
    await client.query(
      `INSERT INTO public.students
         (university_roll_no, semester, section, user_id, program_name, dept_code, academic_year)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        user.universityRollNo,
        user.semester,
        user.section,
        userId,
        user.programName,
        user.deptCode,
        user.academicYear,
      ]
    );
    await saveStudentAssignments(client, user);
  } else if (user.role === "teacher") {
    await client.query(
      `INSERT INTO public.teachers (emp_id, user_id, dept_code, designation)
       VALUES ($1, $2, $3, $4)`,
      [user.empId, userId, user.deptCode, user.designation]
    );
    await saveTeacherAssignments(client, user);
  } else {
    await client.query(
      `INSERT INTO public.deans (user_id, dept_code) VALUES ($1, $2)`,
      [userId, user.deptCode]
    );
  }

  return userId;
}

export async function updateManagedUser(client, userId, user) {
  const existing = await client.query(
    `SELECT u.role, s.university_roll_no, t.emp_id
     FROM public.users u
     LEFT JOIN public.students s ON s.user_id = u.unique_id
     LEFT JOIN public.teachers t ON t.user_id = u.unique_id
     WHERE u.unique_id = $1
     FOR UPDATE OF u`,
    [userId]
  );
  if (!existing.rowCount) throw new Error("User was not found.");
  if (existing.rows[0].role !== user.role) {
    throw new Error("An account's role cannot be changed after it is created.");
  }

  if (user.password) {
    const passwordHash = await hashPassword(user.password);
    await client.query(
      `UPDATE public.users
       SET mail_id = $1, name = $2, phone_number = $3, prefix = $4, password = $5
       WHERE unique_id = $6`,
      [user.email, user.name, user.phone, user.prefix, passwordHash, userId]
    );
  } else {
    await client.query(
      `UPDATE public.users
       SET mail_id = $1, name = $2, phone_number = $3, prefix = $4
       WHERE unique_id = $5`,
      [user.email, user.name, user.phone, user.prefix, userId]
    );
  }
  await ensureDepartment(client, user.deptCode);

  if (user.role === "student") {
    await client.query(
      `UPDATE public.students
       SET semester = $1, section = $2, program_name = $3, dept_code = $4, academic_year = $5
       WHERE user_id = $6`,
      [
        user.semester,
        user.section,
        user.programName,
        user.deptCode,
        user.academicYear,
        userId,
      ]
    );
    await saveStudentAssignments(client, user);
  } else if (user.role === "teacher") {
    const empId = existing.rows[0].emp_id;
    await client.query(
      `UPDATE public.teachers SET dept_code = $1, designation = $2 WHERE user_id = $3`,
      [user.deptCode, user.designation, userId]
    );
    const currentAssignments = await client.query(
      `SELECT course_id, semester, section, academic_year
       FROM public.assigned_courses
       WHERE emp_id = $1
       FOR UPDATE`,
      [empId]
    );
    for (const assignment of currentAssignments.rows) {
      const retained = user.assignments.some((candidate) =>
        candidate.courseCode === assignment.course_id &&
        candidate.semester === assignment.semester &&
        candidate.section === assignment.section &&
        candidate.academicYear === assignment.academic_year
      );
      if (!retained) {
        await client.query(
          `DELETE FROM public.assigned_courses
           WHERE emp_id = $1 AND course_id = $2 AND semester = $3
             AND section = $4 AND academic_year = $5`,
          [
            empId,
            assignment.course_id,
            assignment.semester,
            assignment.section,
            assignment.academic_year,
          ]
        );
      }
    }
    await saveTeacherAssignments(client, { ...user, empId });
  } else {
    await client.query(
      `INSERT INTO public.deans (user_id, dept_code)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET dept_code = EXCLUDED.dept_code`,
      [userId, user.deptCode]
    );
  }
}
