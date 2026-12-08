"use client";

import { useMemo } from "react";
import {
  Bar,
  Doughnut,
  Line,
} from "react-chartjs-2";
import "chart.js/auto";
import { AlertCircle, RefreshCw } from "lucide-react";

import { buildAssessmentAnalytics } from "@/lib/assessmentAnalytics.mjs";

const CATEGORY_COLORS = ["#548235", "#C00000", "#C65911"];

function ChartCard({ title, subtitle, children }) {
  return (
    <section className="min-w-0 rounded-lg border border-[#E5EAF1] bg-white p-4">
      <h3 className="text-[13px] font-semibold text-[#102746]">{title}</h3>
      {subtitle && (
        <p className="mt-1 text-[11px] text-[#71809A]">{subtitle}</p>
      )}
      {children}
    </section>
  );
}

function SectionHeading({ children }) {
  return (
    <h2 className="rounded-sm bg-[#DCE5F5] px-2.5 py-1.5 text-[12px] font-semibold text-[#17365D]">
      {children}
    </h2>
  );
}

function NoChartData({ children = "No matching assessment records." }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center px-4 text-center text-[11px] text-[#8A98AB]">
      {children}
    </div>
  );
}

function ProgressTable({ title, rows, positive }) {
  return (
    <section className="overflow-hidden rounded-md border border-[#D5D5D5] bg-white">
      <h3
        className={`px-3 py-1.5 text-center text-[11px] font-semibold text-white ${
          positive ? "bg-[#548235]" : "bg-[#C00000]"
        }`}
      >
        {title}
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead className="bg-[#F3F6FB]">
            <tr>
              {["Rank", "Student", "Change (pp)", "MSE-2 score", "Category now"].map((heading) => (
                <th
                  key={heading}
                  className="border border-[#D5D5D5] px-2 py-1.5 text-[9px] font-semibold text-[#52627A]"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row, index) => (
              <tr key={row.key} className="h-7">
                <td className="border border-[#D5D5D5] px-2 text-[9px] text-[#52627A]">
                  {index + 1}
                </td>
                <td className="border border-[#D5D5D5] px-2 text-[9px] text-[#253B59]">
                  <>
                    <span className="font-medium">{row.studentName}</span>
                    <span className="block text-[8px] text-[#8A98AB]">
                      {row.studentId}
                      {row.courseName ? ` · ${row.courseName}` : ""}
                    </span>
                  </>
                </td>
                <td
                  className={`border border-[#D5D5D5] px-2 text-[9px] font-medium ${
                    positive ? "text-[#548235]" : "text-[#C00000]"
                  }`}
                >
                  {`${row.change > 0 ? "+" : ""}${row.change.toFixed(1)}`}
                </td>
                <td className="border border-[#D5D5D5] px-2 text-[9px] text-[#52627A]">
                  {row.mse2Score !== null && row.mse2Max !== null
                    ? `${row.mse2Score} / ${row.mse2Max}`
                    : "—"}
                </td>
                <td className="border border-[#D5D5D5] px-2 text-[9px] text-[#52627A]">
                  {row.category || "—"}
                </td>
              </tr>
            )) : (
              <tr className="h-12">
                <td colSpan={5} className="border border-[#D5D5D5] px-3 text-center text-[10px] text-[#8A98AB]">
                  {positive
                    ? "No students improved between these assessments."
                    : "No students declined between these assessments."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function AssessmentAnalytics({
  records = [],
  coverageRecords = records,
  semester = 1,
  selectedAssessment = "mse-1",
  loading = false,
  error = "",
  onRetry,
  onCategorySelect,
  subtitle = "Assessment scores and categories are compared within the selected cohort.",
}) {
  const analytics = useMemo(
    () => buildAssessmentAnalytics(records, semester, selectedAssessment),
    [records, semester, selectedAssessment]
  );
  const hasData = analytics.totalRecords > 0;
  const mse2EnteredRecords = coverageRecords.filter((record) => {
    const stage = record.stage_history?.["mse-2"] ?? record.stageHistory?.["mse-2"];
    return stage && (
      (stage.score !== null && stage.score !== undefined && stage.score !== "") ||
      stage.marksStatus
    );
  }).length;
  const mse2Pending = coverageRecords.length > 0 && mse2EnteredRecords === 0;
  const mse2Partial = mse2EnteredRecords > 0 && mse2EnteredRecords < coverageRecords.length;
  const mse1Spread = analytics.scoreSpread.datasets.find((dataset) => dataset.label === "MSE-1");
  const mse2Spread = analytics.scoreSpread.datasets.find((dataset) => dataset.label === "MSE-2");
  const hasMse1Scores = mse1Spread?.data.some((count) => count > 0) || false;
  const hasMse2Scores = mse2Spread?.data.some((count) => count > 0) || false;
  const hasScoreSpread = hasMse1Scores || hasMse2Scores;
  const labelsForAssessment = {
    "pre-mse": "Pre-MSE",
    "mse-1": "MSE-1",
    "mse-2": "MSE-2",
    ese: "ESE",
  };

  const countOptions = {
    responsive: true,
    maintainAspectRatio: false,
    devicePixelRatio: 2,
    animation: false,
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11 } },
      },
      tooltip: { bodyFont: { size: 12 }, titleFont: { size: 12 } },
    },
    scales: {
      x: {
        ticks: { color: "#52627A", font: { size: 11 }, maxRotation: 0 },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: { color: "#52627A", font: { size: 11 }, precision: 0 },
        grid: { color: "#EEF1F5" },
      },
    },
  };
  const percentageOptions = {
    ...countOptions,
    scales: {
      ...countOptions.scales,
      y: {
        ...countOptions.scales.y,
        max: 100,
        ticks: {
          ...countOptions.scales.y.ticks,
          callback: (value) => `${value}%`,
        },
      },
    },
  };

  return (
    <section className="mt-3 space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-[#102746]">
            Assessment progression and student movement
          </h2>
          <p className="mt-1 text-[11px] text-[#71809A]">{subtitle}</p>
        </div>
        <p className="text-[10px] text-[#71809A]">
          {analytics.totalRecords.toLocaleString()} student-course records
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700"
        >
          <AlertCircle size={14} className="shrink-0" />
          <span className="flex-1">{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 font-medium hover:underline"
            >
              <RefreshCw size={11} />
              Retry
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="flex min-h-[280px] items-center justify-center gap-2 rounded-lg border border-[#E5EAF1] bg-white text-[11px] text-[#71809A]"
        >
          <RefreshCw size={14} className="animate-spin" />
          Loading assessment history...
        </div>
      ) : (
        <>
          {mse2Pending && (
            <div role="status" className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-900">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>
                MSE-2 has not been entered for this cohort yet. The MSE-1 vs MSE-2 comparison will appear after marks are uploaded.
              </span>
            </div>
          )}
          {mse2Partial && (
            <div role="status" className="rounded-md border border-blue-100 bg-blue-50 px-3 py-2.5 text-[11px] text-blue-900">
              MSE-2 marks or attendance status are recorded for {mse2EnteredRecords} of {coverageRecords.length} student-course records.
            </div>
          )}
          <div className="space-y-2">
            <SectionHeading>1. Category distribution across stages</SectionHeading>
            <div className="grid gap-3 lg:grid-cols-2">
              <ChartCard
                title="Students per category at each stage"
                subtitle={onCategorySelect
                  ? "Click a category to filter the student table. Absent and detained students are included in Gradual."
                  : "Absent and detained students are included in Gradual; ungraded records are excluded."}
              >
                {hasData ? (
                  <div className="relative mt-2 h-[260px]">
                    <Bar
                      data={analytics.categoryDistribution}
                      options={{
                        ...countOptions,
                        onClick: (_event, elements, chart) => {
                          const element = elements[0];
                          const category = element
                            ? chart.data.labels?.[element.index]
                            : null;
                          if (category) onCategorySelect?.(category);
                        },
                      }}
                    />
                  </div>
                ) : <NoChartData />}
              </ChartCard>

              <ChartCard
                title={`Category share at ${labelsForAssessment[selectedAssessment] || selectedAssessment}`}
                subtitle={onCategorySelect
                  ? "Click a category to filter the student table."
                  : "Share is based on records with an assigned 3G category."}
              >
                {analytics.categoryShare.total ? (
                  <div className="relative mt-2 h-[260px]">
                    <Doughnut
                      data={{
                        labels: analytics.categoryShare.labels,
                        datasets: [{
                          data: analytics.categoryShare.values,
                          backgroundColor: CATEGORY_COLORS,
                          borderWidth: 0,
                        }],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        devicePixelRatio: 2,
                        animation: false,
                        cutout: 0,
                        onClick: (_event, elements, chart) => {
                          const element = elements[0];
                          const category = element
                            ? chart.data.labels?.[element.index]
                            : null;
                          if (category) onCategorySelect?.(category);
                        },
                        plugins: {
                          legend: {
                            display: true,
                            position: "bottom",
                            labels: { boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11 } },
                          },
                        },
                      }}
                    />
                  </div>
                ) : <NoChartData>There are no categorized records at this stage.</NoChartData>}
              </ChartCard>
            </div>
          </div>

          <div className="space-y-2">
            <SectionHeading>2. Performance and attendance trend</SectionHeading>
            <div className="grid gap-3 lg:grid-cols-2">
              <ChartCard
                title="Average score % by category across stages"
                subtitle="Scores are normalized to each assessment’s maximum."
              >
                {hasData ? (
                  <div className="relative mt-2 h-[260px]">
                    <Line
                      data={{
                        labels: analytics.scoreTrend.labels,
                        datasets: analytics.scoreTrend.datasets.map((dataset) => ({
                          label: dataset.label,
                          data: dataset.data,
                          borderColor: dataset.color,
                          backgroundColor: dataset.color,
                          borderWidth: 2.5,
                          pointRadius: 3.5,
                          pointHoverRadius: 5,
                          tension: 0.25,
                          spanGaps: false,
                        })),
                      }}
                      options={percentageOptions}
                    />
                  </div>
                ) : <NoChartData />}
              </ChartCard>

              <ChartCard
                title="Average attendance % by category"
                subtitle="Attendance is shown for stages where attendance was recorded."
              >
                {analytics.attendanceTrend.datasets.length ? (
                  <div className="relative mt-2 h-[260px]">
                    <Bar data={analytics.attendanceTrend} options={percentageOptions} />
                  </div>
                ) : <NoChartData>Attendance history is unavailable.</NoChartData>}
              </ChartCard>
            </div>
          </div>

          <div className="space-y-2">
            <SectionHeading>3. Movement between categories and score spread</SectionHeading>
            <div className="grid gap-3 lg:grid-cols-2">
              <ChartCard
                title="Students moving between categories"
                subtitle="Category transitions require a classified record at both stages."
              >
                {analytics.movement.labels.length ? (
                  <div className="relative mt-2 h-[260px]">
                    <Bar
                      data={{
                        labels: analytics.movement.labels,
                        datasets: analytics.movement.datasets.map((dataset) => ({
                          label: dataset.label,
                          data: dataset.data,
                          backgroundColor: dataset.color,
                          borderRadius: 2,
                          maxBarThickness: 30,
                        })),
                      }}
                      options={countOptions}
                    />
                  </div>
                ) : <NoChartData>There are no comparable assessment stages.</NoChartData>}
              </ChartCard>

              <ChartCard
                title="Marks spread: MSE-1 vs MSE-2"
                subtitle="Score ranges are percentages of each assessment’s maximum. A stage with no recorded marks appears as zero."
              >
                {hasScoreSpread ? (
                  <div className="relative mt-2 h-[260px]">
                    <Bar data={analytics.scoreSpread} options={countOptions} />
                  </div>
                ) : (
                  <NoChartData>
                    {mse2Pending
                      ? "No MSE-1 marks are available yet. The chart will show as soon as either assessment has marks."
                      : "There are no MSE-1 or MSE-2 scores available for this view."}
                  </NoChartData>
                )}
              </ChartCard>
            </div>
          </div>

          <div className="space-y-2">
            <SectionHeading>4. Progress tracker — biggest movers (MSE-2 vs MSE-1)</SectionHeading>
            {!hasMse2Scores ? (
              <div role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-[11px] text-amber-900">
                {mse2Pending
                  ? `MSE-2 is pending for ${coverageRecords.length} student-course records. No improver or decliner ranking is available yet.`
                  : "No comparable MSE-1 and MSE-2 scores are available for this view."}
              </div>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                <ProgressTable
                  title="Top 5 improvers (MSE-2 minus MSE-1)"
                  rows={analytics.movers}
                  positive
                />
                <ProgressTable
                  title="Top 5 decliners (MSE-2 minus MSE-1)"
                  rows={analytics.decliners}
                />
              </div>
            )}
            <p className="text-[10px] leading-5 text-[#C65911]">
              Gradual in both MSE-1 and MSE-2: {analytics.movementSummary.gradualInBoth}
              {"  |  "}
              Moved out of Gradual by MSE-2: {analytics.movementSummary.movedOutOfGradual}
              {"  |  "}
              Newly Gradual at MSE-2: {analytics.movementSummary.newlyGradual}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
