import { formatAssessmentLabel } from "./assessmentTypes.mjs";

export const CATEGORY_ORDER = ["Gallant", "Gradual", "Growing"];

const CATEGORY_RANK = {
  Gradual: 1,
  Growing: 2,
  Gallant: 3,
};

const STAGE_DETAILS = {
  "pre-mse": { label: "Pre-MSE" },
  "mse-1": { label: "MSE-1" },
  "mse-2": { label: "MSE-2" },
  ese: { label: "ESE" },
};

const STAGE_COLORS = {
  "pre-mse": "#A9C3E8",
  "mse-1": "#4472C4",
  "mse-2": "#1F4E78",
  ese: "#7030A0",
};

const SCORE_BINS = [
  { label: "0–20%", min: 0, max: 20 },
  { label: "21–40%", min: 20, max: 40 },
  { label: "41–60%", min: 40, max: 60 },
  { label: "61–80%", min: 60, max: 80 },
  { label: "81–100%", min: 80, max: 100 },
];

function numberValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stageValue(record, stage) {
  return record.stage_history?.[stage] ?? record.stageHistory?.[stage] ?? null;
}

function scorePercent(stage) {
  if (!stage || stage.marksStatus) return null;
  const score = numberValue(stage.score);
  const maximum = numberValue(stage.maxMark);
  if (score === null || maximum === null || maximum <= 0) return null;
  return (score / maximum) * 100;
}

function average(values) {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;
}

function transitionLabel(from, to) {
  return `${STAGE_DETAILS[from]?.label ?? formatAssessmentLabel(from)} to ${
    STAGE_DETAILS[to]?.label ?? formatAssessmentLabel(to)
  }`;
}

function recordKey(record) {
  const studentId = record.student_id ?? record.university_roll_no ?? "";
  return `${studentId}-${record.course_code ?? ""}`;
}

function movementSummary(records) {
  let gradualInBoth = 0;
  let movedOutOfGradual = 0;
  let newlyGradual = 0;

  for (const record of records) {
    const first = stageValue(record, "mse-1")?.category;
    const second = stageValue(record, "mse-2")?.category;
    if (!first || !second) continue;
    if (first === "Gradual" && second === "Gradual") gradualInBoth += 1;
    if (first === "Gradual" && second !== "Gradual") movedOutOfGradual += 1;
    if (first !== "Gradual" && second === "Gradual") newlyGradual += 1;
  }

  return { gradualInBoth, movedOutOfGradual, newlyGradual };
}

export function buildAssessmentAnalytics(records = [], semester = 1, selectedAssessment = "mse-1") {
  const stageKeys = [
    ...(Number(semester) > 1 ? ["pre-mse"] : []),
    "mse-1",
    "mse-2",
    "ese",
  ];
  if (selectedAssessment && !stageKeys.includes(selectedAssessment)) {
    stageKeys.push(selectedAssessment);
  }
  const stages = stageKeys.map((key) => ({
    key,
    label: STAGE_DETAILS[key]?.label ?? formatAssessmentLabel(key),
  }));
  const categoryDistribution = {
    labels: CATEGORY_ORDER,
    datasets: stages.map((stage) => ({
      label: stage.label,
      data: CATEGORY_ORDER.map((category) =>
        records.reduce(
          (count, record) => count + (stageValue(record, stage.key)?.category === category ? 1 : 0),
          0
        )
      ),
      backgroundColor: STAGE_COLORS[stage.key] ?? "#8064A2",
      borderRadius: 2,
      maxBarThickness: 26,
    })),
  };

  const selectedShare = CATEGORY_ORDER.map((category) =>
    records.reduce(
      (count, record) => count + (stageValue(record, selectedAssessment)?.category === category ? 1 : 0),
      0
    )
  );
  const categoryShare = {
    labels: CATEGORY_ORDER,
    values: selectedShare,
    total: selectedShare.reduce((sum, count) => sum + count, 0),
  };

  const scoreTrend = {
    labels: stages.map((stage) => stage.label),
    datasets: [
      ...CATEGORY_ORDER.map((category) => ({
        label: category,
        color: {
          Gallant: "#548235",
          Gradual: "#C00000",
          Growing: "#C65911",
        }[category],
        data: stages.map((stage) => average(
          records
            .filter((record) => stageValue(record, stage.key)?.category === category)
            .map((record) => scorePercent(stageValue(record, stage.key)))
            .filter((value) => value !== null)
        )),
      })),
      {
        label: "All students",
        color: "#8064A2",
        data: stages.map((stage) => average(
          records
            .map((record) => scorePercent(stageValue(record, stage.key)))
            .filter((value) => value !== null)
        )),
      },
    ],
  };

  const attendanceStages = stages.filter((stage) => stage.key !== "pre-mse");
  const attendanceTrend = {
    labels: CATEGORY_ORDER,
    datasets: attendanceStages.map((stage, index) => ({
      label: stage.label,
      data: CATEGORY_ORDER.map((category) => average(
        records
          .filter((record) => stageValue(record, stage.key)?.category === category)
          .map((record) => numberValue(stageValue(record, stage.key)?.attendance))
          .filter((value) => value !== null)
      )),
      backgroundColor: ["#4472C4", "#1F4E78", "#7030A0"][index] ?? "#8064A2",
      borderRadius: 2,
      maxBarThickness: 32,
    })),
  };

  const transitions = stages.slice(1).map((stage, index) => ({
    from: stages[index].key,
    to: stage.key,
    label: transitionLabel(stages[index].key, stage.key),
  }));
  const movement = {
    labels: transitions.map((transition) => transition.label),
    datasets: [
      { label: "Moved up", color: "#548235", data: [] },
      { label: "No change", color: "#A6A6A6", data: [] },
      { label: "Moved down", color: "#C00000", data: [] },
    ],
  };
  for (const transition of transitions) {
    const counts = [0, 0, 0];
    for (const record of records) {
      const from = stageValue(record, transition.from)?.category;
      const to = stageValue(record, transition.to)?.category;
      if (!from || !to) continue;
      const difference = CATEGORY_RANK[to] - CATEGORY_RANK[from];
      if (difference > 0) counts[0] += 1;
      else if (difference === 0) counts[1] += 1;
      else counts[2] += 1;
    }
    movement.datasets.forEach((dataset, index) => dataset.data.push(counts[index]));
  }

  const scoreSpreadStages = stages.filter(
    (stage) => stage.key === "mse-1" || stage.key === "mse-2"
  );
  const scoreSpread = {
    labels: SCORE_BINS.map((bin) => bin.label),
    datasets: scoreSpreadStages.map((stage, index) => ({
      label: stage.label,
      data: SCORE_BINS.map((bin, binIndex) => {
        const count = records.reduce((total, record) => {
          const value = scorePercent(stageValue(record, stage.key));
          if (value === null) return total;
          const matches = binIndex === 0
            ? value <= bin.max
            : value > bin.min && value <= bin.max;
          return total + (matches ? 1 : 0);
        }, 0);
        return count;
      }),
      backgroundColor: ["#4472C4", "#1F4E78"][index],
      borderRadius: 2,
      maxBarThickness: 30,
    })),
  };

  const changes = records
    .map((record) => {
      const firstStage = stageValue(record, "mse-1");
      const secondStage = stageValue(record, "mse-2");
      const first = scorePercent(firstStage);
      const second = scorePercent(secondStage);
      if (first === null || second === null) return null;
      return {
        key: recordKey(record),
        studentId: record.student_id ?? record.university_roll_no ?? "",
        studentName: record.student_name ?? record.name ?? "Student",
        courseName: record.course_name ?? "",
        change: second - first,
        mse2Score: numberValue(secondStage.score),
        mse2Max: numberValue(secondStage.maxMark),
        category: secondStage.category,
      };
    })
    .filter(Boolean);
  const movers = changes
    .filter((item) => item.change > 0)
    .sort((a, b) => b.change - a.change)
    .slice(0, 5);
  const decliners = changes
    .filter((item) => item.change < 0)
    .sort((a, b) => a.change - b.change)
    .slice(0, 5);

  return {
    stages,
    categoryDistribution,
    categoryShare,
    scoreTrend,
    attendanceTrend,
    movement,
    scoreSpread,
    movers,
    decliners,
    movementSummary: movementSummary(records),
    totalRecords: records.length,
  };
}
