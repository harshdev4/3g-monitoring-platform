import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeBulkUsers,
  normalizeUserPayload,
} from "../src/lib/adminUserService.js";
import { normalizePromotionRequest } from "../src/lib/studentPromotion.mjs";
import { hashPassword, verifyPassword } from "../src/lib/password.js";

function row(values, excelRow) {
  return {
    excelRow,
    get: (name) => String(values[name] ?? "").trim(),
  };
}

test("normalizes user identity and validates role-specific student fields", () => {
  const student = normalizeUserPayload({
    role: "Student",
    name: "  Alex Student ",
    email: "ALEX@example.edu ",
    password: "student-password",
    deptCode: "mca",
    universityRollNo: " 26MCA001 ",
    programName: "MCA",
    semester: "1",
    section: "a",
    academicYear: "2026-27",
    courseCodes: ["26ca201", "26CA201"],
  });

  assert.equal(student.email, "alex@example.edu");
  assert.equal(student.deptCode, "MCA");
  assert.equal(student.section, "A");
  assert.deepEqual(student.courseCodes, ["26CA201"]);
  assert.throws(
    () => normalizeUserPayload({ role: "admin", name: "Admin", email: "admin@example.edu", password: "long-password", deptCode: "MCA" }),
    /Choose student, teacher, or dean/
  );
});

test("bulk assignment rows attach to their user and reject unmatched rows", () => {
  const users = [
    row({
      Role: "teacher",
      Name: "Faculty Member",
      Email: "faculty@example.edu",
      Password: "faculty-password",
      "Department Code": "mca",
      "Employee ID": "EMP-1",
      Designation: "Assistant Professor",
    }, 2),
  ];
  const assignments = [
    row({
      "User Email": "faculty@example.edu",
      "Course Code": "26ca201",
      Semester: "1",
      Section: "a",
      "Academic Year": "2026-27",
    }, 2),
  ];

  const [entry] = normalizeBulkUsers(users, assignments);
  assert.deepEqual(entry.user.assignments, [{
    courseCode: "26CA201",
    semester: 1,
    section: "A",
    academicYear: "2026-27",
  }]);

  assert.throws(
    () => normalizeBulkUsers(users, [row({
      "User Email": "missing@example.edu",
      "Course Code": "26CA201",
      Semester: "1",
      Section: "A",
      "Academic Year": "2026-27",
    }, 3)]),
    /no user row exists/
  );
});

test("bulk student subject rows must match the student's cohort", () => {
  const users = [
    row({
      Role: "student",
      Name: "Student Example",
      Email: "student@example.edu",
      Password: "student-password",
      "Department Code": "MCA",
      "Roll Number": "26MCA002",
      "Program Name": "MCA",
      Semester: "1",
      Section: "A",
      "Academic Year": "2026-27",
    }, 2),
  ];
  const assignments = [
    row({
      "User Email": "student@example.edu",
      "Course Code": "26CA201",
      Semester: "3",
      Section: "A",
      "Academic Year": "2026-27",
    }, 2),
  ];

  assert.throws(
    () => normalizeBulkUsers(users, assignments),
    /must match that student's current semester/
  );
});

test("new passwords are stored as verifiable salted hashes", async () => {
  const storedPassword = await hashPassword("admin-strong-password");
  assert.notEqual(storedPassword, "admin-strong-password");
  assert.equal(await verifyPassword("admin-strong-password", storedPassword), true);
  assert.equal(await verifyPassword("wrong-password", storedPassword), false);
  assert.equal(await verifyPassword("legacy-password", "legacy-password"), true);
});

test("normalizes next-semester promotion scope and failed-student exclusions", () => {
  const promotion = normalizePromotionRequest({
    deptCode: "mca",
    sourceSemester: "2",
    sourceAcademicYear: "2026-27",
    targetAcademicYear: "2027-28",
    scope: "section",
    section: "B",
    failedRollNumbers: ["26MCA001", "26MCA001", "26MCA002"],
  });

  assert.equal(promotion.deptCode, "MCA");
  assert.equal(promotion.sourceSemester, 2);
  assert.equal(promotion.targetSemester, 3);
  assert.equal(promotion.scope, "section");
  assert.equal(promotion.section, "B");
  assert.deepEqual(promotion.failedRollNumbers, ["26MCA001", "26MCA002"]);
});

test("requires a target student for individual promotion and rejects invalid semester bounds", () => {
  const base = {
    deptCode: "MCA",
    sourceSemester: "2",
    sourceAcademicYear: "2026-27",
    targetAcademicYear: "2027-28",
    failedRollNumbers: [],
  };

  assert.throws(
    () => normalizePromotionRequest({ ...base, scope: "individual" }),
    /Student roll number is required/
  );
  assert.throws(
    () => normalizePromotionRequest({ ...base, sourceSemester: "32767", scope: "semester" }),
    /following semester/
  );
});
