const ASSESSMENTS = new Set(["pre-mse", "mse-1", "mse-2", "ese"]);
const MARK_STATUSES = new Set(["absent", "detain"]);

function requiredText(value, label) {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${label} is required.`);
  return text;
}

export function normalizeIndividualMarkFilters(filters) {
  const semester = Number(filters?.semester);
  const className = requiredText(filters?.className, "Class");
  const section = className.replace(/^MCA-/i, "").trim();
  const courseCode = requiredText(filters?.courses ?? filters?.courseCode, "Course");
  const academicYear = requiredText(filters?.academicYear, "Academic year");
  const assessment = requiredText(filters?.assessment, "Assessment").toLowerCase();

  if (!Number.isInteger(semester) || semester < 1 || semester > 32767) {
    throw new Error("Choose a valid semester.");
  }
  if (!section) throw new Error("Choose a valid class section.");
  if (!ASSESSMENTS.has(assessment)) throw new Error("Choose a valid assessment.");

  return { semester, className, section, courseCode, academicYear, assessment };
}

export function normalizeIndividualMarksInput(input) {
  const filters = normalizeIndividualMarkFilters(input?.filters);
  const rollNo = requiredText(input?.rollNo, "Student");
  const maxMark = Number(input?.maxMark);
  const marksText = String(input?.marks ?? "").trim();
  const marksStatus = String(input?.marksStatus ?? "").trim().toLowerCase();
  const attendanceText = String(input?.attendance ?? "").trim();
  const attendance = attendanceText === "" ? null : Number(attendanceText);
  const facultyObservation = String(input?.facultyObservation ?? "").trim() || null;

  if (!Number.isFinite(maxMark) || maxMark <= 0 || maxMark > 9999.99) {
    throw new Error("Maximum marks must be between 0.01 and 9999.99.");
  }
  if (marksStatus && !MARK_STATUSES.has(marksStatus)) {
    throw new Error("Marks status must be Absent or Detain.");
  }

  const marksNeedStatus =
    marksText === "" ||
    marksText.toLowerCase() === "absent" ||
    Number(marksText) === 0;
  let obtainedMark = null;
  if (marksText !== "" && marksText.toLowerCase() !== "absent") {
    obtainedMark = Number(marksText);
    if (!Number.isFinite(obtainedMark) || obtainedMark < 0 || obtainedMark > maxMark) {
      throw new Error(`Marks must be a number between 0 and ${maxMark}.`);
    }
  }
  if (marksNeedStatus && !marksStatus) {
    throw new Error("Choose Absent or Detain when marks are blank or zero.");
  }
  if (!marksNeedStatus && marksStatus) {
    throw new Error("Absent or Detain status is only allowed when marks are blank or zero.");
  }
  if (attendance !== null && (!Number.isFinite(attendance) || attendance < 0 || attendance > 100)) {
    throw new Error("Attendance must be between 0 and 100.");
  }

  return {
    ...filters,
    rollNo,
    maxMark,
    obtainedMark,
    marksStatus: marksStatus || null,
    attendance,
    facultyObservation,
  };
}
