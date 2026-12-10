import assert from "node:assert/strict";
import { test } from "node:test";

import { buildAssessmentAnalytics } from "../src/lib/assessmentAnalytics.mjs";
import {
  hasBacklog,
  isCompletedAction,
  isMissingAssessment,
  isOverdueAction,
  isPersistentGradual,
  matchesAttentionFilter,
} from "../src/lib/deanDashboard.mjs";
import { normalizeIndividualMarksInput } from "../src/lib/individualMarks.mjs";
import {
  formatAssessmentLabel,
  formatPersonName,
  normalizeAssessmentType,
} from "../src/lib/assessmentTypes.mjs";

test("normalizes assessment names and consistently formats legacy MSE-1 labels", () => {
  assert.equal(normalizeAssessmentType("MSE1"), "mse-1");
  assert.equal(normalizeAssessmentType("Quiz 1"), "quiz-1");
  assert.equal(formatAssessmentLabel("mse1"), "MSE-1");
  assert.equal(formatAssessmentLabel("MSE_1"), "MSE-1");
  assert.equal(formatPersonName("Dr.", "Ada Teacher"), "Dr. Ada Teacher");
  assert.equal(formatPersonName("", "Ada Teacher"), "Ada Teacher");
});

test("builds category, movement, score-spread, and mover data from assessment history", () => {
  const records = [
    {
      student_id: "1001",
      student_name: "A. Student",
      course_code: "CS101",
      course_name: "Foundations",
      stage_history: {
        "mse-1": {
          score: 24,
          maxMark: 30,
          attendance: 90,
          category: "Gallant",
        },
        "mse-2": {
          score: 18,
          maxMark: 30,
          attendance: 80,
          category: "Growing",
        },
      },
    },
    {
      student_id: "1002",
      student_name: "B. Student",
      course_code: "CS101",
      course_name: "Foundations",
      stage_history: {
        "mse-1": {
          score: 6,
          maxMark: 30,
          attendance: 70,
          category: "Gradual",
        },
        "mse-2": {
          score: 12,
          maxMark: 30,
          attendance: 75,
          category: "Gradual",
        },
      },
    },
    {
      student_id: "1003",
      student_name: "C. Student",
      course_code: "CS101",
      course_name: "Foundations",
      stage_history: {
        "mse-1": {
          score: 0,
          maxMark: 30,
          marksStatus: "absent",
          category: null,
        },
      },
    },
  ];

  const result = buildAssessmentAnalytics(records, 1, "mse-1");

  assert.deepEqual(result.categoryDistribution.labels, ["Gallant", "Gradual", "Growing"]);
  assert.deepEqual(result.categoryDistribution.datasets[0].data, [1, 1, 0]);
  assert.deepEqual(result.categoryDistribution.datasets[1].data, [0, 1, 1]);
  assert.equal(result.categoryShare.total, 2);
  assert.deepEqual(
    result.movement.datasets.map((dataset) => dataset.data),
    [[0, 0], [1, 0], [1, 0]]
  );
  assert.deepEqual(result.scoreSpread.datasets[0].data, [1, 0, 0, 1, 0]);
  assert.deepEqual(result.scoreSpread.datasets[1].data, [0, 1, 1, 0, 0]);
  assert.equal(result.movers[0].studentId, "1002");
  assert.equal(result.decliners[0].studentId, "1001");
  assert.equal(result.movementSummary.gradualInBoth, 1);
});

test("adds the pre-MSE stage for later semesters and ignores absent scores in movers", () => {
  const result = buildAssessmentAnalytics(
    [{
      student_id: "2001",
      student_name: "D. Student",
      stage_history: {
        "pre-mse": { score: 5, maxMark: 10, category: "Gradual", backlog: true },
        "mse-1": { score: 0, maxMark: 30, marksStatus: "detain", category: null },
        "mse-2": { score: 15, maxMark: 30, category: "Growing" },
      },
    }],
    3,
    "mse-1"
  );

  assert.deepEqual(result.stages.map((stage) => stage.key), [
    "pre-mse",
    "mse-1",
    "mse-2",
    "ese",
  ]);
  assert.equal(result.categoryDistribution.datasets[0].data[1], 1);
  assert.equal(result.categoryShare.total, 0);
  assert.equal(result.movers.length, 0);
  assert.equal(result.decliners.length, 0);
});

test("keeps MSE-1 score spread available when MSE-2 has no scores", () => {
  const result = buildAssessmentAnalytics(
    [{
      student_id: "3001",
      stage_history: {
        "mse-1": { score: 18, maxMark: 30 },
      },
    }],
    1,
    "mse-1"
  );
  const mse1 = result.scoreSpread.datasets.find((dataset) => dataset.label === "MSE-1");
  const mse2 = result.scoreSpread.datasets.find((dataset) => dataset.label === "MSE-2");

  assert.equal(mse1.data.reduce((sum, count) => sum + count, 0), 1);
  assert.equal(mse2.data.reduce((sum, count) => sum + count, 0), 0);
});

test("classifies dean attention signals without treating an absent mark as missing", () => {
  const record = {
    marks_status: null,
    obtained_mark: null,
    attendance_pct: 68,
    stage_history: {
      "pre-mse": { category: "Gradual", backlog: true },
      "mse-1": { category: "Gradual" },
      "mse-2": { category: "Gradual" },
    },
    actions: [{ status: "Assigned", dueDate: "2020-01-01T00:00:00.000Z" }],
  };

  assert.equal(isMissingAssessment(record), true);
  assert.equal(isPersistentGradual(record, "mse-2"), true);
  assert.equal(hasBacklog(record), true);
  assert.equal(isOverdueAction(record.actions[0], Date.parse("2021-01-01")), true);
  assert.equal(matchesAttentionFilter(record, "at-risk", "mse-2"), true);
  assert.equal(isMissingAssessment({ marks_status: "absent", obtained_mark: null }), false);
  assert.equal(isCompletedAction("approved"), true);
  assert.equal(isOverdueAction({ status: "Completed", dueDate: "2020-01-01" }), false);
});

test("validates individual marks and requires absent or detain for blank or zero marks", () => {
  const base = {
    filters: {
      semester: "1",
      className: "MCA-A",
      courses: "CA206B",
      academicYear: "2026-27",
      assessment: "mse-1",
    },
    rollNo: "2628MCA00228",
    maxMark: "30",
    attendance: "82",
  };

  assert.equal(normalizeIndividualMarksInput({
    ...base,
    marks: "0",
    marksStatus: "absent",
  }).obtainedMark, 0);
  assert.throws(
    () => normalizeIndividualMarksInput({ ...base, marks: "0" }),
    /Choose Absent or Detain/
  );
  assert.equal(normalizeIndividualMarksInput({
    ...base,
    marks: "24",
  }).obtainedMark, 24);
  assert.equal(normalizeIndividualMarksInput({
    ...base,
    filters: { ...base.filters, assessment: "quiz-1" },
    marks: "24",
  }).assessment, "quiz-1");
  assert.throws(
    () => normalizeIndividualMarksInput({
      ...base,
      filters: { ...base.filters, assessment: "Quiz 1" },
      marks: "24",
    }),
    /Choose a valid assessment/
  );
});
