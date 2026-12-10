import {
  BookOpen,
  CalendarCheck2,
  ChartNoAxesColumnIncreasing,
  GraduationCap,
} from "lucide-react";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";

const ASSESSMENTS = [
  { label: "Pre-MSE", mark: "pre_mse_mark", max: "pre_mse_max_mark", status: "pre_mse_status" },
  { label: "MSE-1", mark: "mse_1_mark", max: "mse_1_max_mark", status: "mse_1_status" },
  { label: "MSE-2", mark: "mse_2_mark", max: "mse_2_max_mark", status: "mse_2_status" },
  { label: "ESE", mark: "ese_mark", max: "ese_max_mark", status: "ese_status" },
];

function numberValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    violet: "bg-violet-50 text-violet-700",
    emerald: "bg-emerald-50 text-emerald-700",
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E5EAF1] bg-white p-4 shadow-sm shadow-slate-950/[0.02]">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
        <Icon size={19} />
      </span>
      <div>
        <p className="text-xl font-semibold leading-none text-[#102746]">{value}</p>
        <p className="mt-1 text-[11px] text-[#71809A]">{label}</p>
      </div>
    </div>
  );
}

function AssessmentResult({ subject, assessment }) {
  const mark = numberValue(subject[assessment.mark]);
  const maxMark = numberValue(subject[assessment.max]);
  const status = subject[assessment.status];
  const percentage = mark !== null && maxMark > 0
    ? Math.max(0, Math.min(100, (mark / maxMark) * 100))
    : null;
  const resultLabel = status === "absent"
    ? "Absent"
    : status === "detain"
      ? "Detained"
      : mark !== null && maxMark !== null
        ? `${formatNumber(mark)} / ${formatNumber(maxMark)}`
        : "Not published";

  return (
    <div className="rounded-lg border border-[#E8EDF4] bg-white px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#71809A]">
          {assessment.label}
        </p>
        <p className={`text-[11px] font-semibold ${status ? "text-amber-700" : mark !== null ? "text-[#253B59]" : "text-slate-400"}`}>
          {resultLabel}
        </p>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
        role={percentage === null ? undefined : "progressbar"}
        aria-label={percentage === null ? undefined : `${assessment.label} score`}
        aria-valuemin={percentage === null ? undefined : 0}
        aria-valuemax={percentage === null ? undefined : 100}
        aria-valuenow={percentage === null ? undefined : percentage}
      >
        {percentage !== null && (
          <div
            className={`h-full rounded-full ${percentage < 40 ? "bg-amber-400" : "bg-blue-500"}`}
            style={{ width: `${percentage}%` }}
          />
        )}
      </div>
    </div>
  );
}

function SubjectCard({ subject }) {
  const attendance = numberValue(subject.attendance_pct);
  const attendanceWidth = attendance === null ? 0 : Math.max(0, Math.min(100, attendance));

  return (
    <article className="overflow-hidden rounded-xl border border-[#E5EAF1] bg-white shadow-sm shadow-slate-950/[0.02] transition hover:border-blue-200 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF1F5] px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF5FF] text-blue-700">
            <BookOpen size={19} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[#102746]">{subject.course_name}</p>
            <p className="mt-0.5 truncate text-[11px] text-[#71809A]">{subject.course_code}</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-50 px-3 py-1 text-[10px] font-medium text-slate-600">
          Semester {subject.semester} · {subject.academic_year}
        </span>
      </div>

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div>
          <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71809A]">
            Assessment results
          </p>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {ASSESSMENTS.map((assessment) => (
              <AssessmentResult
                key={assessment.mark}
                subject={subject}
                assessment={assessment}
              />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E8EDF4] bg-[#F8FAFD] p-4">
          <div className="flex items-center gap-2 text-[#60708A]">
            <CalendarCheck2 size={16} className="text-emerald-600" />
            <p className="text-[10px] font-semibold uppercase tracking-wide">Latest attendance</p>
          </div>
          {attendance === null ? (
            <p className="mt-4 text-[12px] text-[#71809A]">No attendance recorded yet.</p>
          ) : (
            <>
              <p className={`mt-3 text-2xl font-semibold ${attendance < 75 ? "text-amber-700" : "text-emerald-700"}`}>
                {formatNumber(attendance)}%
              </p>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"
                role="progressbar"
                aria-label={`Attendance in ${subject.course_name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={attendanceWidth}
              >
                <div
                  className={`h-full rounded-full ${attendance < 75 ? "bg-amber-400" : "bg-emerald-500"}`}
                  style={{ width: `${attendanceWidth}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] leading-4 text-[#71809A]">
                Latest value from {formatAssessmentLabel(subject.attendance_assessment) || "an assessment"}.
                {attendance < 75 && " Below the 75% attendance guideline."}
              </p>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default function StudentAcademicOverview({ subjects }) {
  const publishedAssessments = subjects.reduce(
    (total, subject) => total + ASSESSMENTS.filter((assessment) => (
      subject[assessment.mark] !== null && subject[assessment.mark] !== undefined ||
      subject[assessment.status]
    )).length,
    0
  );
  const attendanceSubjects = subjects.filter(
    (subject) => numberValue(subject.attendance_pct) !== null
  ).length;

  return (
    <section id="marks-attendance" className="mb-7 scroll-mt-24 font-inter">
      <div className="mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-[#142844] via-[#18365D] to-[#1D4B7A] p-5 text-white shadow-lg shadow-blue-950/10 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-200">
              Academic progress
            </p>
            <h2 className="mt-2 text-xl font-semibold sm:text-2xl">Marks &amp; attendance</h2>
            <p className="mt-2 max-w-xl text-[12px] leading-5 text-blue-100/80">
              Follow your assessment results and the latest attendance recorded for each subject.
            </p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-blue-100">
            <GraduationCap size={24} />
          </span>
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={BookOpen} label="Enrolled subjects" value={subjects.length} tone="blue" />
        <SummaryCard icon={ChartNoAxesColumnIncreasing} label="Results published" value={publishedAssessments} tone="violet" />
        <SummaryCard icon={CalendarCheck2} label="Subjects with attendance" value={attendanceSubjects} tone="emerald" />
      </div>

      {subjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <GraduationCap size={22} />
          </span>
          <h3 className="mt-3 text-[13px] font-semibold text-[#102746]">No subjects found</h3>
          <p className="mx-auto mt-1 max-w-md text-[12px] leading-5 text-[#71809A]">
            Your current subject enrollments will appear here. Contact your department if you think this is unexpected.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {subjects.map((subject) => (
            <SubjectCard key={`${subject.course_code}-${subject.semester}-${subject.academic_year}`} subject={subject} />
          ))}
        </div>
      )}
      <p className="mt-3 text-[10px] leading-4 text-[#8A97A9]">
        Results appear here after faculty members publish them. Attendance shows the latest value recorded for each subject.
      </p>
    </section>
  );
}
