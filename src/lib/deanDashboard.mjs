const PREVIOUS_STAGE = {
  "mse-1": "pre-mse",
  "mse-2": "mse-1",
  ese: "mse-2",
};

const COMPLETED_STATUSES = new Set(["completed", "complete", "approved", "done"]);

function stageFor(record, stage) {
  return record.stage_history?.[stage] ?? record.stageHistory?.[stage] ?? null;
}

function numberValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isCompletedAction(status) {
  return COMPLETED_STATUSES.has(String(status || "").trim().toLowerCase());
}

export function isOverdueAction(action, now = Date.now()) {
  const dueAt = Date.parse(action?.dueDate || "");
  return Number.isFinite(dueAt) &&
    dueAt < now &&
    !isCompletedAction(action?.status);
}

export function isMissingAssessment(record) {
  return !record.marks_status &&
    (record.obtained_mark === null ||
      record.obtained_mark === undefined ||
      record.obtained_mark === "");
}

export function isPersistentGradual(record, assessment) {
  const previousStage = PREVIOUS_STAGE[assessment];
  if (!previousStage) return false;
  const currentCategory = stageFor(record, assessment)?.category ?? record.three_g_category;
  return currentCategory === "Gradual" &&
    stageFor(record, previousStage)?.category === "Gradual";
}

export function hasBacklog(record) {
  const backlog = stageFor(record, "pre-mse")?.backlog;
  return backlog === true || String(backlog).toLowerCase() === "true";
}

export function getAttentionReasons(record, assessment, facultyId = "") {
  const reasons = [];
  const attendance = numberValue(record.attendance_pct);

  if (isMissingAssessment(record)) reasons.push("Missing marks");
  if (attendance !== null && attendance < 75) reasons.push(`Low attendance (${attendance}%)`);
  if (isPersistentGradual(record, assessment)) reasons.push("Gradual in current and previous assessment");
  if (hasBacklog(record)) reasons.push("Backlog from previous semester");
  if (actionsFor(record, facultyId).some((action) => isOverdueAction(action))) {
    reasons.push("Overdue follow-up action");
  }

  return reasons;
}

function actionsFor(record, facultyId) {
  const actions = Array.isArray(record.actions) ? record.actions : [];
  return facultyId
    ? actions.filter((action) => action.facultyId === facultyId)
    : actions;
}

export function matchesAttentionFilter(record, filter, assessment, facultyId = "") {
  switch (filter) {
    case "missing-marks":
      return isMissingAssessment(record);
    case "low-attendance": {
      const attendance = numberValue(record.attendance_pct);
      return attendance !== null && attendance < 75;
    }
    case "persistent-gradual":
      return isPersistentGradual(record, assessment);
    case "backlog":
      return hasBacklog(record);
    case "overdue-actions":
      return actionsFor(record, facultyId).some((action) => isOverdueAction(action));
    case "at-risk":
      return isMissingAssessment(record) ||
        hasBacklog(record) ||
        isPersistentGradual(record, assessment) ||
        (numberValue(record.attendance_pct) !== null && numberValue(record.attendance_pct) < 75) ||
        actionsFor(record, facultyId).some((action) => isOverdueAction(action));
    default:
      return true;
  }
}
