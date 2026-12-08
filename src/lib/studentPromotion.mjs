function requiredText(value, label, maxLength) {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result || result.length > maxLength) {
    throw new Error(`${label} is required and must be ${maxLength} characters or fewer.`);
  }
  return result;
}

export function normalizePromotionRequest(input) {
  const deptCode = requiredText(input?.deptCode, "Department code", 20).toUpperCase();
  const sourceSemester = Number(input?.sourceSemester);
  if (!Number.isInteger(sourceSemester) || sourceSemester < 1 || sourceSemester >= 32767) {
    throw new Error("Source semester must be a positive whole number with a following semester.");
  }

  const sourceAcademicYear = requiredText(input?.sourceAcademicYear, "Source academic year", 20);
  const targetAcademicYear = requiredText(input?.targetAcademicYear, "Target academic year", 20);
  const scope = requiredText(input?.scope, "Promotion scope", 20);
  if (!["individual", "section", "semester"].includes(scope)) {
    throw new Error("Choose an individual, section, or entire-semester promotion.");
  }

  const section = scope === "section"
    ? requiredText(input?.section, "Source section", 10)
    : null;
  const rollNo = scope === "individual"
    ? requiredText(input?.rollNo, "Student roll number", 50)
    : null;
  const failedRollNumbers = input?.failedRollNumbers;
  if (!Array.isArray(failedRollNumbers) || failedRollNumbers.length > 5000) {
    throw new Error("Failed student roll numbers must be a list of at most 5,000 students.");
  }

  const normalizedFailedRollNumbers = [...new Set(
    failedRollNumbers.map((rollNo) => requiredText(rollNo, "Failed student roll number", 50))
  )];

  return {
    deptCode,
    sourceSemester,
    sourceAcademicYear,
    targetSemester: sourceSemester + 1,
    targetAcademicYear,
    scope,
    section,
    rollNo,
    failedRollNumbers: normalizedFailedRollNumbers,
  };
}
