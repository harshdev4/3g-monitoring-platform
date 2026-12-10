"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
} from "react-chartjs-2";
import "chart.js/auto";
import {
  AlertCircle,
  ArrowDownToLine,
  BookmarkPlus,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";
import useAssessmentConfig from "@/hooks/useAssessmentConfig";

import MetricCards from "@/components/teacher/MetricCards";
import AssessmentAnalytics from "@/components/dashboard/AssessmentAnalytics";
import {
  getAttentionReasons,
  isCompletedAction,
  isOverdueAction,
  matchesAttentionFilter,
} from "@/lib/deanDashboard.mjs";

const PAGE_SIZE = 10;
const SAVED_VIEWS_KEY = "dean-dashboard-saved-views-v1";

const categoryColors = {
  Gallant: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Growing: "bg-amber-50 text-amber-700 ring-amber-200",
  Gradual: "bg-rose-50 text-rose-700 ring-rose-200",
  Absent: "bg-orange-50 text-orange-700 ring-orange-200",
  Detain: "bg-red-50 text-red-700 ring-red-200",
  Unclassified: "bg-slate-100 text-slate-600 ring-slate-200",
};

function numberValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatNumber(value, digits = 1) {
  const parsed = numberValue(value);
  return parsed === null ? "—" : parsed.toFixed(digits);
}

function formatPercent(value) {
  const parsed = numberValue(value);
  return parsed === null ? "—" : `${parsed.toFixed(1)}%`;
}

function displayCategory(record) {
  return record.three_g_category || "Unclassified";
}

function displayMarks(record) {
  if (record.marks_status) {
    return record.marks_status[0].toUpperCase() + record.marks_status.slice(1);
  }
  if (record.obtained_mark === null || record.obtained_mark === undefined) {
    return "No marks uploaded";
  }
  return `${formatNumber(record.obtained_mark)} / ${formatNumber(record.max_mark)}`;
}

function normalizeStatus(status = "") {
  const normalized = status.replaceAll("_", " ").trim();
  return normalized ? normalized[0].toUpperCase() + normalized.slice(1) : "Assigned";
}

function getActions(record, facultyId = "") {
  const actions = Array.isArray(record.actions) ? record.actions : [];
  return facultyId
    ? actions.filter((action) => action.facultyId === facultyId)
    : actions;
}

function matchesAttendance(record, filter) {
  if (!filter) return true;
  const attendance = numberValue(record.attendance_pct);
  if (filter === "missing") return attendance === null;
  if (attendance === null) return false;
  if (filter === "below-75") return attendance < 75;
  if (filter === "75-84") return attendance >= 75 && attendance < 85;
  if (filter === "85-94") return attendance >= 85 && attendance < 95;
  return attendance >= 95;
}

function matchesCategory(record, filter) {
  if (!filter) return true;
  if (filter === "Absent" || filter === "Detain") {
    return record.marks_status?.toLowerCase() === filter.toLowerCase();
  }
  return displayCategory(record).toLowerCase() === filter.toLowerCase();
}

function actionMatchesStatus(action, filter) {
  if (!filter) return true;
  if (filter === "completed") return isCompletedAction(action.status);
  if (filter === "overdue") return isOverdueAction(action);
  if (filter === "open") return !isCompletedAction(action.status) && !isOverdueAction(action);
  return true;
}

function getColumnLetter(columnNumber) {
  let number = columnNumber;
  let result = "";
  while (number > 0) {
    const remainder = (number - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    number = Math.floor((number - 1) / 26);
  }
  return result;
}

function categoryBadge(category) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded px-2 py-1 text-[10px] font-medium ring-1 ring-inset ${
        categoryColors[category] || categoryColors.Unclassified
      }`}
    >
      {category}
    </span>
  );
}

function attentionReasonList(record, assessment, facultyId, filter) {
  const reasons = getAttentionReasons(record, assessment, facultyId);
  const selectedReason = {
    "missing-marks": "Missing marks",
    "low-attendance": "Low attendance",
    "persistent-gradual": "Gradual in current and previous assessment",
    backlog: "Backlog from previous semester",
    "overdue-actions": "Overdue follow-up action",
  }[filter];
  return selectedReason
    ? reasons.filter((reason) => reason.startsWith(selectedReason))
    : reasons;
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  emptyLabel,
  loading = false,
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium text-slate-700"
      >
        <span className="inline-flex items-center gap-1">
          {label}
          {loading && <LoaderCircle size={12} className="animate-spin" aria-label="Loading options" />}
        </span>
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 w-full appearance-none rounded-lg border border-slate-300 bg-white px-3 pr-8 text-[13px] text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <option value="">{emptyLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {loading ? (
          <LoaderCircle
            size={12}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 animate-spin text-[#71809A]"
            aria-label="Loading assessment types"
          />
        ) : (
          <ChevronDown
            size={12}
            strokeWidth={1.8}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#71809A]"
          />
        )}
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, children }) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h3 className="text-sm font-semibold tracking-tight text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-600">{subtitle}</p>
      {children}
    </section>
  );
}

export default function DeanDashboard() {
  const assessmentConfig = useAssessmentConfig();
  const [mode, setMode] = useState("subject");
  const [filters, setFilters] = useState({
    semester: "1",
    academicYear: "",
    assessment: "mse-1",
    program: "",
    section: "",
  });
  const [facultyId, setFacultyId] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("");
  const [attentionFilter, setAttentionFilter] = useState("");
  const [actionStatusFilter, setActionStatusFilter] = useState("");
  const [actionCategoryFilter, setActionCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [savedViews, setSavedViews] = useState([]);
  const [savedViewsReady, setSavedViewsReady] = useState(false);
  const [savedViewsError, setSavedViewsError] = useState("");
  const [savedViewName, setSavedViewName] = useState("");
  const [selectedSavedViewId, setSelectedSavedViewId] = useState("");
  const [savedViewNotice, setSavedViewNotice] = useState("");
  const [payload, setPayload] = useState({
    options: { academicYears: [], programs: [], sections: [], subjects: [], faculties: [], assessments: [] },
    records: [],
  });
  const [requestResult, setRequestResult] = useState({ key: "", error: "" });
  const [retryCount, setRetryCount] = useState(0);
  const [reportError, setReportError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const availableAssessments = assessmentConfig.assessmentTypes
    .filter((assessment) =>
      !(filters.semester === "1" && assessment.type === "pre-mse")
    )
    .map((assessment) => ({
      value: assessment.type,
      label: formatAssessmentLabel(assessment.label || assessment.type),
    }));
  const selectedAssessment = availableAssessments.some(
    (assessment) => assessment.value === filters.assessment
  )
    ? filters.assessment
    : availableAssessments[0]?.value || "";

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(SAVED_VIEWS_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (!Array.isArray(parsed)) {
            throw new Error("Saved dashboard views have an invalid format.");
          }
          setSavedViews(parsed.filter((view) =>
            view &&
            typeof view.id === "string" &&
            typeof view.name === "string" &&
            view.filters &&
            typeof view.filters === "object"
          ));
        }
      } catch {
        setSavedViewsError("Saved views could not be read from this browser.");
      } finally {
        setSavedViewsReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const requestKey = JSON.stringify({
    filters: { ...filters, assessment: selectedAssessment },
    retryCount,
  });
  const assessmentReady = !assessmentConfig.loading &&
    !assessmentConfig.error &&
    Boolean(selectedAssessment);
  const loading = assessmentConfig.loading ||
    (assessmentReady && requestResult.key !== requestKey);
  const error = assessmentConfig.error ||
    (!assessmentConfig.loading && !selectedAssessment
      ? "No assessment types are available."
      : loading
        ? ""
        : requestResult.error);

  const fetchDashboard = useCallback(async (signal, key) => {
    const params = new URLSearchParams({
      semester: filters.semester,
      assessment: selectedAssessment,
    });
    if (filters.academicYear) params.set("academicYear", filters.academicYear);
    if (filters.program) params.set("program", filters.program);
    if (filters.section) params.set("section", filters.section);

    try {
      const response = await fetch(`/api/dean/dashboard?${params.toString()}`, {
        signal,
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to load the dashboard.");
      }
      if (!Array.isArray(result.records) || !result.options) {
        throw new Error("The dashboard returned an invalid response.");
      }

      setPayload(result);
      setRequestResult({ key, error: "" });
      setFilters((current) => (
        current.academicYear === (result.filters.academicYear || "")
          ? current
          : { ...current, academicYear: result.filters.academicYear || "" }
      ));
    } catch (fetchError) {
      if (!signal.aborted) {
        setRequestResult({
          key,
          error: fetchError.message || "Unable to load the dean dashboard.",
        });
        setPayload((current) => ({ ...current, records: [] }));
      }
    }
  }, [filters, selectedAssessment]);

  useEffect(() => {
    if (assessmentConfig.loading || assessmentConfig.error || !selectedAssessment) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        fetchDashboard(controller.signal, requestKey);
      }
    });
    return () => controller.abort();
  }, [
    assessmentConfig.error,
    assessmentConfig.loading,
    fetchDashboard,
    requestKey,
    selectedAssessment,
  ]);

  const allRecords = payload.records;
  const selectedFacultyId = payload.options.faculties.some(
    (faculty) => faculty.empId === facultyId
  ) ? facultyId : "";
  const availableSubjects = useMemo(() => {
    const subjects = payload.options.subjects || [];
    if (mode !== "faculty" || !selectedFacultyId) return subjects;
    const facultyCourses = new Set(
      allRecords
        .filter((record) => record.faculties?.some((faculty) => faculty.empId === selectedFacultyId))
        .map((record) => record.course_code)
    );
    return subjects.filter((subject) => facultyCourses.has(subject.courseCode));
  }, [allRecords, mode, payload.options.subjects, selectedFacultyId]);
  const selectedCourseCode = availableSubjects.some(
    (subject) => subject.courseCode === courseCode
  ) ? courseCode : "";
  const filtersReady = assessmentReady && (
    mode !== "faculty" || Boolean(filters.program && filters.section && selectedFacultyId)
  );

  const scopedRecords = useMemo(() => {
    if (!filtersReady || loading) return [];
    return allRecords.filter((record) => {
      if (selectedCourseCode && record.course_code !== selectedCourseCode) return false;
      if (
        mode === "faculty" &&
        !record.faculties?.some((faculty) => faculty.empId === selectedFacultyId)
      ) {
        return false;
      }
      return true;
    });
  }, [allRecords, selectedCourseCode, selectedFacultyId, filtersReady, loading, mode]);

  const filteredRecords = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return scopedRecords.filter((record) => {
      if (!matchesCategory(record, categoryFilter)) return false;
      if (!matchesAttendance(record, attendanceFilter)) return false;
      if (!matchesAttentionFilter(
        record,
        attentionFilter,
        selectedAssessment,
        mode === "faculty" ? selectedFacultyId : ""
      )) return false;
      const actions = getActions(record, mode === "faculty" ? selectedFacultyId : "");
      if (
        (actionStatusFilter || actionCategoryFilter) &&
        !actions.some((action) =>
          actionMatchesStatus(action, actionStatusFilter) &&
          (!actionCategoryFilter || (action.category || "Uncategorized") === actionCategoryFilter)
        )
      ) return false;
      if (!searchTerm) return true;
      const facultyNames = (record.faculties || [])
        .map((faculty) => faculty.name)
        .join(" ");
      return [
        record.university_roll_no,
        record.student_name,
        record.program_name,
        record.section,
        record.course_code,
        record.course_name,
        facultyNames,
        ...actions.flatMap((action) => [action.title, action.category, normalizeStatus(action.status)]),
      ].some((value) => String(value || "").toLowerCase().includes(searchTerm));
    });
  }, [
    scopedRecords,
    categoryFilter,
    attendanceFilter,
    attentionFilter,
    selectedAssessment,
    mode,
    selectedFacultyId,
    actionStatusFilter,
    actionCategoryFilter,
    search,
  ]);

  const studentIds = useMemo(
    () => new Set(filteredRecords.map((record) => record.university_roll_no)),
    [filteredRecords]
  );
  const tableRecords = useMemo(
    () => attentionFilter
      ? filteredRecords
      : scopedRecords.filter((record) => studentIds.has(record.university_roll_no)),
    [attentionFilter, filteredRecords, scopedRecords, studentIds]
  );

  const subjectColumns = useMemo(() => {
    const subjects = availableSubjects;
    return selectedCourseCode
      ? subjects.filter((subject) => subject.courseCode === selectedCourseCode)
      : subjects;
  }, [availableSubjects, selectedCourseCode]);

  const subjectStudents = useMemo(() => {
    const byStudent = new Map();
    for (const record of tableRecords) {
      let student = byStudent.get(record.university_roll_no);
      if (!student) {
        student = {
          roll: record.university_roll_no,
          name: record.student_name,
          program: record.program_name,
          section: record.section,
          subjects: new Map(),
        };
        byStudent.set(record.university_roll_no, student);
      }
      student.subjects.set(record.course_code, record);
    }
    return [...byStudent.values()].sort((a, b) =>
      a.roll.localeCompare(b.roll, undefined, { numeric: true })
    );
  }, [tableRecords]);

  const totalPages = Math.max(
    1,
    Math.ceil((mode === "subject" ? subjectStudents.length : filteredRecords.length) / PAGE_SIZE)
  );
  const pageItems = mode === "subject"
    ? subjectStudents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    : filteredRecords.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const metricData = useMemo(() => {
    const uniqueStudents = new Set(
      filteredRecords.map((record) => record.university_roll_no)
    ).size;
    const scored = filteredRecords
      .filter((record) => !record.marks_status)
      .map((record) => {
        const mark = numberValue(record.obtained_mark);
        const max = numberValue(record.max_mark);
        return mark !== null && max > 0 ? (mark / max) * 100 : null;
      })
      .filter((value) => value !== null);
    const attendance = filteredRecords
      .map((record) => numberValue(record.attendance_pct))
      .filter((value) => value !== null);
    const actions = filteredRecords.flatMap((record) =>
      getActions(record, mode === "faculty" ? selectedFacultyId : "")
        .filter((action) =>
          actionMatchesStatus(action, actionStatusFilter) &&
          (!actionCategoryFilter || (action.category || "Uncategorized") === actionCategoryFilter)
        )
    );
    const completed = actions.filter((action) => isCompletedAction(action.status)).length;

    return {
      uniqueStudents,
      averageMarks: scored.length
        ? scored.reduce((sum, value) => sum + value, 0) / scored.length
        : null,
      averageAttendance: attendance.length
        ? attendance.reduce((sum, value) => sum + value, 0) / attendance.length
        : null,
      actionCount: actions.length,
      completedActions: completed,
      overdueActions: actions.filter((action) => isOverdueAction(action)).length,
    };
  }, [filteredRecords, selectedFacultyId, mode, actionStatusFilter, actionCategoryFilter]);

  const attentionCounts = useMemo(() => {
    const studentIdsFor = (filter) => new Set(
      scopedRecords
        .filter((record) => matchesAttentionFilter(
          record,
          filter,
          selectedAssessment,
          mode === "faculty" ? selectedFacultyId : ""
        ))
        .map((record) => record.university_roll_no)
    );
    const missing = studentIdsFor("missing-marks");
    const lowAttendance = studentIdsFor("low-attendance");
    const persistentGradual = studentIdsFor("persistent-gradual");
    const backlog = studentIdsFor("backlog");
    const overdue = studentIdsFor("overdue-actions");
    const atRisk = new Set([
      ...missing,
      ...lowAttendance,
      ...persistentGradual,
      ...backlog,
      ...overdue,
    ]);
    return {
      missing: missing.size,
      lowAttendance: lowAttendance.size,
      persistentGradual: persistentGradual.size,
      backlog: backlog.size,
      overdue: overdue.size,
      atRisk: atRisk.size,
    };
  }, [scopedRecords, selectedAssessment, selectedFacultyId, mode]);

  const actionChart = useMemo(() => {
    const byCategory = new Map();
    for (const record of filteredRecords) {
      for (const action of getActions(record, mode === "faculty" ? selectedFacultyId : "")
        .filter((item) =>
          actionMatchesStatus(item, actionStatusFilter) &&
          (!actionCategoryFilter || (item.category || "Uncategorized") === actionCategoryFilter)
        )) {
        const category = action.category || "Uncategorized";
        const current = byCategory.get(category) || { assigned: 0, completed: 0, overdue: 0 };
        current.assigned += 1;
        if (isCompletedAction(action.status)) current.completed += 1;
        if (isOverdueAction(action)) current.overdue += 1;
        byCategory.set(category, current);
      }
    }
    const entries = [...byCategory.entries()].slice(0, 8);
    return {
      labels: entries.map(([label]) => label),
      datasets: [
        {
          label: "Assigned",
          data: entries.map(([, value]) => value.assigned),
          backgroundColor: "#93C5FD",
          borderRadius: 4,
        },
        {
          label: "Completed",
          data: entries.map(([, value]) => value.completed),
          backgroundColor: "#10B981",
          borderRadius: 4,
        },
        {
          label: "Overdue",
          data: entries.map(([, value]) => value.overdue),
          backgroundColor: "#EF4444",
          borderRadius: 4,
        },
      ],
    };
  }, [
    filteredRecords,
    selectedFacultyId,
    mode,
    actionStatusFilter,
    actionCategoryFilter,
  ]);

  const chartOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 10 } },
      },
      tooltip: {
        bodyFont: { size: 12 },
        titleFont: { size: 12 },
      },
    },
    scales: {
      x: {
        ticks: { color: "#71809A", font: { size: 10 }, maxRotation: 0 },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: { color: "#71809A", font: { size: 10 }, precision: 0 },
        grid: { color: "#EEF1F5" },
      },
    },
  }), []);

  const scrollToStudents = () => {
    document.getElementById("students")?.scrollIntoView({ behavior: "smooth" });
  };
  const applyAttentionFilter = (filter) => {
    setPage(1);
    setAttentionFilter(filter);
    setCategoryFilter("");
    setAttendanceFilter("");
    setActionStatusFilter("");
    setActionCategoryFilter("");
    setSearch("");
    window.requestAnimationFrame(scrollToStudents);
  };
  const applyCategoryFilter = (category) => {
    setPage(1);
    setCategoryFilter(category);
    setAttentionFilter("");
    setActionStatusFilter("");
    setActionCategoryFilter("");
    scrollToStudents();
  };
  const applyActionCategoryFilter = (category) => {
    setPage(1);
    setActionCategoryFilter(category);
    setAttentionFilter("");
    scrollToStudents();
  };
  const applyActionStatusFilter = (status) => {
    setPage(1);
    setActionStatusFilter(status);
    setAttentionFilter("");
    setCategoryFilter("");
    setAttendanceFilter("");
    scrollToStudents();
  };

  const saveCurrentView = () => {
    if (!savedViewsReady) return;
    const name = savedViewName.trim();
    if (!name) {
      setSavedViewNotice("Enter a name before saving this view.");
      return;
    }
    const view = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      filters: { ...filters },
      mode,
      facultyId,
      courseCode,
      categoryFilter,
      attendanceFilter,
      attentionFilter,
      actionStatusFilter,
      actionCategoryFilter,
      search,
    };
    const nextViews = [...savedViews, view];
    try {
      window.localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(nextViews));
    } catch {
      setSavedViewsError("Saved views could not be stored in this browser.");
      return;
    }
    setSavedViewsError("");
    setSavedViews(nextViews);
    setSelectedSavedViewId(view.id);
    setSavedViewName("");
    setSavedViewNotice(`Saved "${name}" in this browser.`);
  };

  const applySavedView = (id) => {
    const view = savedViews.find((item) => item.id === id);
    if (!view) {
      setSelectedSavedViewId("");
      return;
    }
    setFilters((current) => ({ ...current, ...view.filters }));
    setMode(view.mode === "faculty" ? "faculty" : "subject");
    setFacultyId(view.facultyId || "");
    setCourseCode(view.courseCode || "");
    setCategoryFilter(view.categoryFilter || "");
    setAttendanceFilter(view.attendanceFilter || "");
    setAttentionFilter(view.attentionFilter || "");
    setActionStatusFilter(view.actionStatusFilter || "");
    setActionCategoryFilter(view.actionCategoryFilter || "");
    setSearch(view.search || "");
    setPage(1);
    setSelectedSavedViewId(id);
    setSavedViewNotice(`Applied "${view.name}".`);
  };

  const deleteSelectedSavedView = () => {
    if (!savedViewsReady || !selectedSavedViewId) return;
    const nextViews = savedViews.filter((view) => view.id !== selectedSavedViewId);
    try {
      window.localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(nextViews));
    } catch {
      setSavedViewsError("Saved views could not be stored in this browser.");
      return;
    }
    setSavedViewsError("");
    setSavedViews(nextViews);
    setSelectedSavedViewId("");
    setSavedViewNotice("Saved view removed.");
  };

  const actionCategoryOptions = [...new Set(
    scopedRecords.flatMap((record) =>
      getActions(record, mode === "faculty" ? selectedFacultyId : "")
        .map((action) => action.category || "Uncategorized")
    )
  )].sort().map((category) => ({ value: category, label: category }));
  const actionStatusOptions = [
    { value: "open", label: "Open / in progress" },
    { value: "overdue", label: "Overdue" },
    { value: "completed", label: "Completed" },
  ];
  const attentionCards = [
    { key: "missing-marks", label: "Missing marks", count: attentionCounts.missing, detail: `No ${formatAssessmentLabel(selectedAssessment)} mark or status uploaded` },
    { key: "low-attendance", label: "Low attendance", count: attentionCounts.lowAttendance, detail: "Below 75% in the selected assessment" },
    { key: "persistent-gradual", label: "Persistent Gradual", count: attentionCounts.persistentGradual, detail: "Gradual in the current and previous assessment" },
    { key: "backlog", label: "Backlog", count: attentionCounts.backlog, detail: "Backlog recorded from the previous semester" },
    { key: "overdue-actions", label: "Overdue actions", count: attentionCounts.overdue, detail: "Unfinished follow-up actions past due date" },
  ];

  const metrics = [
    {
      label: "Students in view",
      value: metricData.uniqueStudents.toLocaleString(),
      description: `${filteredRecords.length.toLocaleString()} student-course records`,
      type: "students",
      iconClassName: "text-[#2563EB]",
      onClick: scrollToStudents,
      actionLabel: "Scroll to student records",
    },
    {
      label: "Average marks",
      value: metricData.averageMarks === null
        ? "—"
        : `${metricData.averageMarks.toFixed(1)}%`,
      description: "Of assessed student-course records",
      type: "growing",
      iconClassName: "text-[#10B981]",
      onClick: () => document.getElementById("analytics")?.scrollIntoView({ behavior: "smooth" }),
      actionLabel: "View assessment trends",
    },
    {
      label: "Average attendance",
      value: metricData.averageAttendance === null
        ? "—"
        : `${metricData.averageAttendance.toFixed(1)}%`,
      description: "Excludes records without attendance",
      type: "stable",
      iconClassName: "text-[#2563EB]",
    },
    {
      label: "Actions completed",
      value: `${metricData.completedActions} / ${metricData.actionCount}`,
      description: "Completed or approved follow-ups",
      type: "stable",
      iconClassName: "text-[#10B981]",
      onClick: () => applyActionStatusFilter("completed"),
      actionLabel: "Filter to completed actions",
    },
  ];

  const resetFilters = () => {
    setPage(1);
    setFilters((current) => ({
      ...current,
      academicYear: "",
      program: "",
      section: "",
    }));
    setFacultyId("");
    setCourseCode("");
    setCategoryFilter("");
    setAttendanceFilter("");
    setAttentionFilter("");
    setActionStatusFilter("");
    setActionCategoryFilter("");
    setSearch("");
    setSelectedSavedViewId("");
  };

  const updateSemester = (semester) => {
    setPage(1);
    setFilters({
      semester,
      academicYear: "",
      assessment: "mse-1",
      program: "",
      section: "",
    });
    setFacultyId("");
    setCourseCode("");
    setCategoryFilter("");
    setAttendanceFilter("");
    setAttentionFilter("");
    setActionStatusFilter("");
    setActionCategoryFilter("");
    setSearch("");
    setSelectedSavedViewId("");
  };

  const updateProgram = (program) => {
    setPage(1);
    setFilters((current) => ({
      ...current,
      academicYear: "",
      program,
      section: "",
    }));
    setFacultyId("");
    setCourseCode("");
  };

  const updateSection = (section) => {
    setPage(1);
    setFilters((current) => ({ ...current, section }));
    setFacultyId("");
    setCourseCode("");
  };

  const downloadReport = async () => {
    setReportError("");
    setDownloading(true);
    try {
      const [
        { createWorkbook, addWorksheet },
        { workbookToBytes },
        { mergeCells, setCell, setColumnWidths, setFreezePanes },
        { makeAlignment, makeColor, makeFont, makePatternFill, registerCellStyle },
      ] = await Promise.all([
        import("@office-kit/xlsx/workbook"),
        import("@office-kit/xlsx/io"),
        import("@office-kit/xlsx/worksheet"),
        import("@office-kit/xlsx/styles"),
      ]);

      const workbook = createWorkbook();
      const worksheet = addWorksheet(workbook, "Dean Report");
      const subjectMode = mode === "subject";
      const reportSubjects = subjectColumns;
      const headers = subjectMode
        ? [
            "Roll Number",
            "Student Name",
            "Program",
            "Section",
            ...reportSubjects.map((subject) => `${subject.courseName} (${subject.courseCode})`),
          ]
        : [
            "Roll Number",
            "Student Name",
            "Program",
            "Semester",
            "Section",
            "Subject",
            "Faculty",
            "Assessment",
            "Marks",
            "Maximum Marks",
            "Marks Status",
            "Category",
            "Attendance (%)",
            "Actions Assigned",
            "Actions Completed",
            "Action Details",
          ];
      const reportRows = subjectMode
        ? subjectStudents.map((student) => [
            student.roll,
            student.name,
            student.program,
            student.section,
            ...reportSubjects.map((subject) => {
              const record = student.subjects.get(subject.courseCode);
              if (!record) return "";
              const actionText = getActions(record)
                .map((action) => `${action.title} [${action.category}] - ${normalizeStatus(action.status)}`)
                .join("; ");
              return [
                `Marks: ${displayMarks(record)}`,
                `Category: ${displayCategory(record)}`,
                `Attendance: ${formatPercent(record.attendance_pct)}`,
                `Faculty: ${record.faculty_names || "Unassigned"}`,
                `Actions: ${actionText || "None"}`,
              ].join("\n");
            }),
          ])
        : filteredRecords.map((record) => {
            const actions = getActions(record, selectedFacultyId);
            return [
              record.university_roll_no,
              record.student_name,
              record.program_name,
              record.semester,
              record.section,
              `${record.course_name} (${record.course_code})`,
              record.faculties
                ?.filter((faculty) => faculty.empId === selectedFacultyId)
                .map((faculty) => faculty.name)
                .join(", ") || "",
              record.assessment_type,
              record.marks_status
                ? ""
                : numberValue(record.obtained_mark) ?? "",
              numberValue(record.max_mark) ?? "",
              record.marks_status || "",
              record.three_g_category || "",
              numberValue(record.attendance_pct) ?? "",
              actions.length,
              actions.filter((action) =>
                ["completed", "complete", "approved", "done"].includes(
                  String(action.status || "").toLowerCase()
                )
              ).length,
              actions
                .map((action) => `${action.title} [${action.category}] - ${normalizeStatus(action.status)}`)
                .join("\n"),
            ];
          });

      const lastColumn = getColumnLetter(headers.length);
      const titleStyle = registerCellStyle(workbook, {
        font: makeFont({
          name: "Calibri",
          size: 16,
          bold: true,
          color: makeColor({ rgb: "FF17365D" }),
        }),
        alignment: makeAlignment({ horizontal: "center", vertical: "center" }),
      });
      const metadataStyle = registerCellStyle(workbook, {
        font: makeFont({ name: "Calibri", size: 10, color: makeColor({ rgb: "FF52627A" }) }),
        alignment: makeAlignment({ vertical: "center", wrapText: true }),
      });
      const headerStyle = registerCellStyle(workbook, {
        font: makeFont({ name: "Calibri", size: 10, bold: true, color: makeColor({ rgb: "FFFFFFFF" }) }),
        fill: makePatternFill({
          patternType: "solid",
          fgColor: makeColor({ rgb: "FF1F4E78" }),
        }),
        alignment: makeAlignment({ horizontal: "center", vertical: "center", wrapText: true }),
      });
      const bodyStyle = registerCellStyle(workbook, {
        font: makeFont({ name: "Calibri", size: 10, color: makeColor({ rgb: "FF253B59" }) }),
        alignment: makeAlignment({ vertical: "center", wrapText: true }),
      });

      setCell(worksheet, 1, 1, "Dean Academic Overview", titleStyle);
      mergeCells(worksheet, `A1:${lastColumn}1`);
      setCell(
        worksheet,
        2,
        1,
        `Semester ${filters.semester} · ${filters.academicYear || "Academic year"} · ${filters.program || "All programs"} · ${filters.section || "All sections"} · ${formatAssessmentLabel(selectedAssessment)} · ${subjectMode ? "Subject-wise" : "Faculty-wise"}`,
        metadataStyle
      );
      mergeCells(worksheet, `A2:${lastColumn}2`);
      headers.forEach((header, index) => {
        setCell(worksheet, 4, index + 1, header, headerStyle);
      });
      reportRows.forEach((row, rowIndex) => {
        row.forEach((value, columnIndex) => {
          setCell(worksheet, rowIndex + 5, columnIndex + 1, value, bodyStyle);
        });
      });

      const widths = subjectMode
        ? [18, 26, 22, 12, ...reportSubjects.map(() => 34)]
        : [18, 26, 22, 12, 12, 30, 26, 14, 14, 15, 15, 18, 17, 16, 17, 45];
      setColumnWidths(worksheet, widths);
      setFreezePanes(worksheet, "A5");

      const bytes = await workbookToBytes(workbook);
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      );
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const fileProgram = filters.program || "all-programs";
      link.href = url;
      link.download = `Dean-Overview-S${filters.semester}-${fileProgram}-${filters.academicYear || "all-years"}.xlsx`
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
        .replace(/\s+/g, "-");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setReportError(downloadError.message || "Unable to create the Excel report.");
    } finally {
      setDownloading(false);
    }
  };

  const categoryOptions = [
    { value: "Gallant", label: "Gallant" },
    { value: "Growing", label: "Growing" },
    { value: "Gradual", label: "Gradual" },
    { value: "Absent", label: "Absent" },
    { value: "Detain", label: "Detain" },
    { value: "Unclassified", label: "Unclassified" },
  ];
  const attendanceOptions = [
    { value: "below-75", label: "Below 75%" },
    { value: "75-84", label: "75–84%" },
    { value: "85-94", label: "85–94%" },
    { value: "95-100", label: "95–100%" },
    { value: "missing", label: "Not recorded" },
  ];
  const facultyOptions = payload.options.faculties.map((faculty) => ({
    value: faculty.empId,
    label: faculty.designation
      ? `${faculty.name} · ${faculty.designation}`
      : faculty.name,
  }));
  const subjectOptions = availableSubjects.map((subject) => ({
    value: subject.courseCode,
    label: `${subject.courseName} (${subject.courseCode})`,
  }));
  const facultyName = payload.options.faculties.find(
    (faculty) => faculty.empId === selectedFacultyId
  )?.name;
  const showingCount = mode === "subject"
    ? subjectStudents.length
    : filteredRecords.length;
  const canDownload = filtersReady && showingCount > 0 && !loading;
  const assessmentOptions = availableAssessments;
  const activeFilterChips = [
    attentionFilter && {
      key: "attention",
      label: attentionFilter.replaceAll("-", " "),
      clear: () => {
        setPage(1);
        setAttentionFilter("");
      },
    },
    categoryFilter && {
      key: "category",
      label: `Category: ${categoryFilter}`,
      clear: () => {
        setPage(1);
        setCategoryFilter("");
      },
    },
    attendanceFilter && {
      key: "attendance",
      label: `Attendance: ${attendanceOptions.find((option) => option.value === attendanceFilter)?.label || attendanceFilter}`,
      clear: () => {
        setPage(1);
        setAttendanceFilter("");
      },
    },
    actionStatusFilter && {
      key: "action-status",
      label: `Action: ${actionStatusOptions.find((option) => option.value === actionStatusFilter)?.label || actionStatusFilter}`,
      clear: () => {
        setPage(1);
        setActionStatusFilter("");
      },
    },
    actionCategoryFilter && {
      key: "action-category",
      label: `Action category: ${actionCategoryFilter}`,
      clear: () => {
        setPage(1);
        setActionCategoryFilter("");
      },
    },
    search.trim() && {
      key: "search",
      label: `Search: ${search.trim()}`,
      clear: () => {
        setPage(1);
        setSearch("");
      },
    },
  ].filter(Boolean);

  return (
      <div className="space-y-8 font-inter">
      <section aria-labelledby="reporting-scope-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-blue-700">Dashboard filters</p>
            <h2 id="reporting-scope-heading" className="text-base font-semibold tracking-tight text-slate-900">
              Reporting scope
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Select a cohort and assessment to update the table, charts, and report.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-500 hover:text-blue-700"
          >
            <RefreshCw size={12} />
            Reset filters
          </button>
        </div>

        <div className="mb-5 flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Dashboard view">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "subject"}
            onClick={() => {
              setPage(1);
              setMode("subject");
            }}
            className={`rounded-md px-4 py-2 text-xs font-medium transition ${
              mode === "subject" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Subject-wise
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "faculty"}
            onClick={() => {
              setPage(1);
              setMode("faculty");
            }}
            className={`rounded-md px-4 py-2 text-xs font-medium transition ${
              mode === "faculty" ? "bg-white text-[#102746] shadow-sm" : "text-[#71809A] hover:text-[#102746]"
            }`}
          >
            Faculty-wise
          </button>
        </div>

        <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <FilterSelect
            id="dean-semester"
            label="Semester"
            value={filters.semester}
            options={[1, 3].map((semester) => ({
              value: String(semester),
              label: `Semester ${semester}`,
            }))}
            emptyLabel="All semesters"
            onChange={updateSemester}
          />
          <FilterSelect
            id="dean-academic-year"
            label="Academic year"
            value={filters.academicYear}
            options={payload.options.academicYears.map((year) => ({
              value: year,
              label: year,
            }))}
            emptyLabel="All academic years"
            onChange={(academicYear) => {
              setPage(1);
              setFilters((current) => ({ ...current, academicYear }));
            }}
          />
          <FilterSelect
            id="dean-program"
            label="Class / program"
            value={filters.program}
            options={payload.options.programs.map((program) => ({
              value: program,
              label: program,
            }))}
            emptyLabel="All classes / programs"
            onChange={updateProgram}
          />
          <FilterSelect
            id="dean-section"
            label="Section"
            value={filters.section}
            options={payload.options.sections.map((section) => ({
              value: section,
              label: section,
            }))}
            emptyLabel="All sections"
            onChange={updateSection}
            disabled={!filters.program}
          />
          {mode === "faculty" && (
            <FilterSelect
              id="dean-faculty"
              label="Faculty"
              value={selectedFacultyId}
              options={facultyOptions}
              emptyLabel="Choose faculty"
              onChange={(value) => {
                setPage(1);
                setFacultyId(value);
                setCourseCode("");
              }}
              disabled={!filters.program || !filters.section}
            />
          )}
          <FilterSelect
            id="dean-subject"
            label="Subject"
            value={selectedCourseCode}
            options={subjectOptions}
            emptyLabel="All subjects"
            onChange={(value) => {
              setPage(1);
              setCourseCode(value);
            }}
          />
          <FilterSelect
            id="dean-assessment"
            label="Assessment"
            value={selectedAssessment}
            options={assessmentOptions}
            disabled={assessmentConfig.loading || Boolean(assessmentConfig.error)}
            emptyLabel={assessmentConfig.loading ? "Loading assessments..." : "Select assessment"}
            loading={assessmentConfig.loading}
            onChange={(assessment) => {
              setPage(1);
              setFilters((current) => ({ ...current, assessment }));
            }}
          />
          <FilterSelect
            id="dean-category"
            label="Category / status"
            value={categoryFilter}
            options={categoryOptions}
            onChange={(value) => {
              setPage(1);
              setCategoryFilter(value);
            }}
            emptyLabel="All categories / statuses"
          />
          <FilterSelect
            id="dean-attendance"
            label="Attendance"
            value={attendanceFilter}
            options={attendanceOptions}
            emptyLabel="All attendance levels"
            onChange={(value) => {
              setPage(1);
              setAttendanceFilter(value);
            }}
          />
          <FilterSelect
            id="dean-action-status"
            label="Action status"
            value={actionStatusFilter}
            options={actionStatusOptions}
            emptyLabel="All action statuses"
            onChange={(value) => {
              setPage(1);
              setActionStatusFilter(value);
            }}
          />
          <FilterSelect
            id="dean-action-category"
            label="Action category"
            value={actionCategoryFilter}
            options={actionCategoryOptions}
            emptyLabel="All action categories"
            onChange={(value) => {
              setPage(1);
              setActionCategoryFilter(value);
            }}
          />
        </div>

        <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-5">
          <label className="min-w-[220px] flex-1 text-xs font-medium text-slate-600">
            Saved dashboard views
            <select
              value={selectedSavedViewId}
              onChange={(event) => applySavedView(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="">Choose a saved view</option>
              {savedViews.map((view) => (
                <option key={view.id} value={view.id}>{view.name}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[220px] flex-1 text-xs font-medium text-slate-600">
            Save current filters as
            <input
              value={savedViewName}
              onChange={(event) => setSavedViewName(event.target.value)}
              maxLength={60}
              placeholder="e.g. MCA low attendance"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </label>
          <button
            type="button"
            onClick={saveCurrentView}
            disabled={!savedViewsReady}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700"
          >
            <BookmarkPlus size={13} />
            Save view
          </button>
          <button
            type="button"
            onClick={deleteSelectedSavedView}
            disabled={!savedViewsReady || !selectedSavedViewId}
            aria-label="Delete selected saved view"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 px-3 text-slate-500 hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={13} />
          </button>
        </div>
        {(savedViewsError || savedViewNotice) && (
          <p
            role={savedViewsError ? "alert" : "status"}
            className={`mt-2 text-[10px] ${savedViewsError ? "text-red-600" : "text-[#52627A]"}`}
          >
            {savedViewsError || savedViewNotice}
          </p>
        )}
        {activeFilterChips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold text-[#52627A]">Active refinements:</span>
            {activeFilterChips.map((filter) => (
              <button
                key={filter.key}
                type="button"
                onClick={filter.clear}
                className="inline-flex items-center gap-1 rounded-full bg-[#EEF5FF] px-2 py-1 text-[9px] font-medium text-[#1557B0] hover:bg-[#DCEBFF]"
                aria-label={`Clear ${filter.label} filter`}
              >
                {filter.label} <span aria-hidden="true">×</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setAttentionFilter("");
                setCategoryFilter("");
                setAttendanceFilter("");
                setActionStatusFilter("");
                setActionCategoryFilter("");
                setSearch("");
                setPage(1);
              }}
              className="ml-1 text-[9px] font-medium text-[#71809A] underline hover:text-[#2563EB]"
            >
              Clear refinements
            </button>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-700"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button
            type="button"
            onClick={() => {
              setRetryCount((current) => current + 1);
            }}
            className="inline-flex items-center gap-1 font-medium hover:underline"
          >
            <RefreshCw size={12} />
            Retry
          </button>
        </div>
      )}

      {mode === "faculty" && !filtersReady && (
        <div className="rounded-md border border-dashed border-[#DCE4EE] bg-[#F8FAFC] px-4 py-3 text-[12px] text-[#71809A]">
          Choose a class/program and section, then select an available faculty member to view their students.
        </div>
      )}

      <section aria-label="Academic metrics" className="space-y-5">
        <MetricCards metrics={metrics} columns={4} />
        <div id="analytics" className="space-y-5">
          <AssessmentAnalytics
            records={filteredRecords}
            coverageRecords={scopedRecords}
            semester={filters.semester}
            selectedAssessment={selectedAssessment}
            loading={loading}
            onCategorySelect={applyCategoryFilter}
            subtitle={[
              `Semester ${filters.semester}`,
              filters.academicYear,
              filters.program,
              filters.section ? `Section ${filters.section}` : "",
              facultyName ? `Faculty: ${facultyName}` : "",
            ].filter(Boolean).join(" · ")}
          />
        </div>

        <ChartCard
          title="Action follow-up by category"
          subtitle="Click a category to filter actions in the student table. Includes overdue follow-ups."
        >
          {actionChart.labels.length ? (
            <div className="relative mt-3 h-[220px]">
              <Bar
                data={actionChart}
                options={{
                  ...chartOptions,
                  indexAxis: "y",
                  scales: {
                    ...chartOptions.scales,
                    x: { ...chartOptions.scales.x, beginAtZero: true },
                    y: { ...chartOptions.scales.y, beginAtZero: true },
                  },
                  onClick: (_event, elements, chart) => {
                    const element = elements[0];
                    const category = element
                      ? chart.data.labels?.[element.index]
                      : null;
                    if (category) applyActionCategoryFilter(category);
                  },
                }}
              />
            </div>
          ) : (
            <div className="flex min-h-[220px] items-center justify-center text-xs text-[#8A98AB]">
              No actions have been assigned to this cohort.
            </div>
          )}
        </ChartCard>
      </section>

      <section
        aria-labelledby="dean-attention-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-700">Student follow-up</p>
            <h2 id="dean-attention-heading" className="mt-1 text-sm font-semibold tracking-tight text-slate-900">
              Needs attention
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Choose an alert to focus the table. Counts represent unique students in this cohort.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
              {loading ? "Updating…" : `${attentionCounts.atRisk.toLocaleString()} students flagged`}
            </span>
            {attentionFilter && (
              <button
                type="button"
                onClick={() => setAttentionFilter("")}
                className="text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
              >
                Clear alert
              </button>
            )}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {attentionCards.map((card) => {
            const selected = attentionFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                aria-pressed={selected}
                onClick={() => applyAttentionFilter(card.key)}
                disabled={loading || !filtersReady || card.count === 0}
                className={`group min-h-[112px] rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-55 ${
                  selected
                    ? "border-blue-600 bg-blue-50 shadow-sm ring-1 ring-blue-600"
                    : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                }`}
              >
                <span className="block text-xs font-semibold text-slate-800">{card.label}</span>
                <span className="mt-2.5 block text-xl font-semibold leading-none tracking-tight text-slate-950">
                  {loading ? "—" : card.count.toLocaleString()}
                </span>
                <span className="mt-2 block text-[10px] leading-4 text-slate-600">{card.detail}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="students" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#102746]">
              {mode === "subject" ? "Subject-wise student overview" : "Faculty student overview"}
            </h2>
            <p className="mt-1 text-xs text-[#71809A]">
              {mode === "subject"
                ? "Each subject has its own column with marks, category, attendance, faculty, and actions."
                : facultyName
                  ? `Showing students assigned to ${facultyName}.`
                  : "Select a class, section, and faculty to view the associated students."}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="relative block">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A98AB]"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search roll no. or name"
                className="h-8 w-full rounded border border-[#DCE3EC] bg-white pl-8 pr-2 text-[11px] text-[#253B59] outline-none placeholder:text-[#9AA7B8] focus:border-[#2563EB] sm:w-48"
              />
            </label>
            <button
              type="button"
              disabled={!canDownload || downloading}
              onClick={downloadReport}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-[#2563EB] px-3 text-[11px] font-medium text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#A9BCE1]"
            >
              {downloading ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <ArrowDownToLine size={13} />
              )}
              {downloading ? "Creating..." : "Create & download report"}
            </button>
          </div>
        </div>

        {reportError && (
          <p role="alert" className="mt-2 text-[11px] text-red-600">
            {reportError}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-[#EEF1F5] py-2 text-[10px] text-[#71809A]">
          <span className="inline-flex items-center gap-1"><CalendarDays size={12} />Semester {filters.semester} · {filters.academicYear || "Choose academic year"}</span>
          {filters.program && <span className="inline-flex items-center gap-1"><GraduationCap size={12} />{filters.program}{filters.section ? ` · Section ${filters.section}` : ""}</span>}
          {selectedCourseCode && <span className="inline-flex items-center gap-1"><BookOpen size={12} />{subjectOptions.find((item) => item.value === selectedCourseCode)?.label}</span>}
          <span className="inline-flex items-center gap-1"><Users size={12} />{showingCount} {mode === "subject" ? "students" : "records"}</span>
        </div>

        <div className="mt-3 overflow-x-auto rounded-md border border-[#E5EAF1]">
          {loading && !error ? (
            <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-xs text-[#71809A]">
              <RefreshCw size={14} className="animate-spin" />
              Loading student records...
            </div>
          ) : !filtersReady ? (
            <div className="flex min-h-48 items-center justify-center px-4 text-center text-xs text-[#8A98AB]">
              Complete the faculty selection above to see student records.
            </div>
          ) : mode === "subject" ? (
            <table className="w-full min-w-max border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#F7F9FC]">
                <tr>
                  <th className="sticky left-0 z-20 min-w-36 border-b border-[#E5EAF1] bg-[#F7F9FC] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#52627A]">
                    Student
                  </th>
                  <th className="min-w-28 border-b border-[#E5EAF1] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#52627A]">
                    Program / section
                  </th>
                  {subjectColumns.map((subject) => (
                    <th
                      key={subject.courseCode}
                      className="min-w-[220px] border-b border-[#E5EAF1] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#52627A]"
                    >
                      <span className="block normal-case text-[11px] font-semibold text-[#253B59]">
                        {subject.courseName}
                      </span>
                      <span className="mt-0.5 block normal-case font-normal text-[#8A98AB]">
                        {subject.courseCode}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((student) => (
                  <tr key={student.roll} className="align-top transition hover:bg-[#FAFCFF]">
                    <td className="sticky left-0 z-[1] border-b border-[#EEF1F5] bg-white px-3 py-3">
                      <p className="text-[11px] font-semibold text-[#253B59]">{student.name}</p>
                      <p className="mt-1 text-[10px] text-[#71809A]">{student.roll}</p>
                    </td>
                    <td className="border-b border-[#EEF1F5] px-3 py-3">
                      <p className="text-[10px] font-medium text-[#52627A]">{student.program}</p>
                      <p className="mt-1 text-[10px] text-[#8A98AB]">Section {student.section}</p>
                    </td>
                    {subjectColumns.map((subject) => {
                      const record = student.subjects.get(subject.courseCode);
                      if (!record) {
                        return (
                          <td key={subject.courseCode} className="border-b border-[#EEF1F5] px-3 py-3 text-[10px] text-[#A0AAB8]">
                            {attentionFilter ? "No matching alert" : "Not enrolled"}
                          </td>
                        );
                      }
                      const actions = getActions(record);
                      return (
                        <td key={subject.courseCode} className="border-b border-[#EEF1F5] px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-[#253B59]">
                              {displayMarks(record)}
                            </span>
                            {categoryBadge(displayCategory(record))}
                          </div>
                          <p className="mt-2 text-[10px] text-[#60708A]">
                            Attendance <span className="font-medium text-[#253B59]">{formatPercent(record.attendance_pct)}</span>
                          </p>
                          <p className="mt-1 text-[10px] text-[#71809A]">
                            Faculty: {record.faculty_names || "Unassigned"}
                          </p>
                          {attentionFilter && (
                            <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2">
                              <p className="text-[9px] font-semibold uppercase tracking-wide text-amber-800">Why flagged</p>
                              <ul className="mt-1 space-y-0.5 text-[10px] text-amber-900">
                                {attentionReasonList(record, selectedAssessment, "", attentionFilter).map((reason) => (
                                  <li key={reason}>{reason}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div className="mt-2 border-t border-[#EEF1F5] pt-2">
                            <p className="text-[9px] font-semibold uppercase tracking-wide text-[#8A98AB]">
                              Actions · target category
                            </p>
                            {actions.length ? (
                              <ul className="mt-1 space-y-1">
                                {actions.slice(0, 3).map((action, index) => (
                                  <li key={`${action.title}-${index}`} className="text-[10px] text-[#52627A]">
                                    <span className="font-medium text-[#253B59]">{action.title}</span>
                                    <span> · {action.category} · {normalizeStatus(action.status)}</span>
                                  </li>
                                ))}
                                {actions.length > 3 && (
                                  <li className="text-[9px] text-[#71809A]">+{actions.length - 3} more</li>
                                )}
                              </ul>
                            ) : (
                              <p className="mt-1 text-[10px] text-[#A0AAB8]">No actions assigned</p>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {pageItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={Math.max(2, subjectColumns.length + 2)}
                      className="px-4 py-12 text-center text-xs text-[#8A98AB]"
                    >
                      No students match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#F7F9FC]">
                <tr>
                  {[
                    "Student",
                    "Program / section",
                    "Subject",
                    "Marks / status",
                    "Category",
                    "Attendance",
                    "Actions · target category",
                  ...(attentionFilter ? ["Why flagged"] : []),
                  ].map((heading) => (
                    <th key={heading} className="border-b border-[#E5EAF1] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#52627A]">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((record) => {
                  const actions = getActions(record, selectedFacultyId);
                  const faculty = record.faculties?.find((person) => person.empId === selectedFacultyId);
                  return (
                    <tr key={`${record.enrollment_id}-${record.course_code}`} className="align-top transition hover:bg-[#FAFCFF]">
                      <td className="border-b border-[#EEF1F5] px-3 py-3">
                        <p className="text-[11px] font-semibold text-[#253B59]">{record.student_name}</p>
                        <p className="mt-1 text-[10px] text-[#71809A]">{record.university_roll_no}</p>
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3">
                        <p className="text-[10px] font-medium text-[#52627A]">{record.program_name}</p>
                        <p className="mt-1 text-[10px] text-[#8A98AB]">Section {record.section}</p>
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3">
                        <p className="text-[10px] font-medium text-[#253B59]">{record.course_name}</p>
                        <p className="mt-1 text-[10px] text-[#8A98AB]">{record.course_code}</p>
                        <p className="mt-1 text-[9px] text-[#8A98AB]">{faculty?.name || "Faculty unavailable"}</p>
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3 text-[10px] font-medium text-[#253B59]">
                        {displayMarks(record)}
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3">
                        {categoryBadge(displayCategory(record))}
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3 text-[10px] text-[#52627A]">
                        {formatPercent(record.attendance_pct)}
                      </td>
                      <td className="border-b border-[#EEF1F5] px-3 py-3">
                        {actions.length ? (
                          <ul className="space-y-1">
                            {actions.map((action, index) => (
                              <li key={`${action.title}-${index}`} className="text-[10px] text-[#52627A]">
                                <span className="font-medium text-[#253B59]">{action.title}</span>
                                <span> · {action.category} · {normalizeStatus(action.status)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[10px] text-[#A0AAB8]">No actions assigned</span>
                        )}
                      </td>
                      {attentionFilter && (
                        <td className="border-b border-[#EEF1F5] px-3 py-3">
                          <ul className="space-y-1 text-[10px] text-amber-900">
                            {attentionReasonList(record, selectedAssessment, selectedFacultyId, attentionFilter).map((reason) => (
                              <li key={reason} className="rounded bg-amber-50 px-2 py-1">{reason}</li>
                            ))}
                          </ul>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {pageItems.length === 0 && (
                  <tr>
                    <td colSpan={attentionFilter ? 8 : 7} className="px-4 py-12 text-center text-xs text-[#8A98AB]">
                      No students match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {!loading && filtersReady && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-[#71809A]">
              Showing {showingCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, showingCount)} of {showingCount}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[#DCE3EC] text-[#52627A] hover:bg-[#F7F9FC] disabled:opacity-40"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 text-[10px] text-[#71809A]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                className="flex h-7 w-7 items-center justify-center rounded border border-[#DCE3EC] text-[#52627A] hover:bg-[#F7F9FC] disabled:opacity-40"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      <section id="reports" className="flex flex-col gap-3 rounded-lg border border-[#E5EAF1] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#EEF5FF] text-[#2563EB]">
            {reportError ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-[#102746]">Create dean report</h2>
            <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[#71809A]">
              Download the current filtered view as an Excel workbook. Subject-wise reports include one column per subject; faculty-wise reports include action categories and completion status.
            </p>
            {reportError && (
              <p role="alert" className="mt-1 text-[11px] text-red-600">{reportError}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={!canDownload || downloading}
          onClick={downloadReport}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded bg-[#2563EB] px-3.5 text-[11px] font-medium text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#A9BCE1]"
        >
          {downloading ? <RefreshCw size={14} className="animate-spin" /> : <ArrowDownToLine size={14} />}
          {downloading ? "Preparing report..." : "Download Excel report"}
        </button>
      </section>
    </div>
  );
}
