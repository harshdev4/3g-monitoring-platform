
"use client";

import { useEffect } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import useTeacherStore from "@/store/useTeacherStore";
import { usePathname } from "next/navigation";
import useAssessmentConfig from "@/hooks/useAssessmentConfig";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";


const DashboardFilters = () => {
  const program = useTeacherStore((state) => state.program);
  const pathname = usePathname();
  const storedCourses = useTeacherStore(
    (state) => state.assignedCourses
  );

  const filters = useTeacherStore((state) => state.filters);
  const setFilters = useTeacherStore((state) => state.setFilters);
  const assessmentConfig = useAssessmentConfig();

  useEffect(() => {
    if (program && filters.program !== program) {
      setFilters({
        program,
        semester: "",
        className: "",
        courses: "",
      });
    }
  }, [program, filters.program, setFilters]);

  const unique = (values) =>
    [...new Set(values.filter((value) => value != null && value !== ""))];

  const programs = program
    ? [{ value: program, label: program }]
    : [];


  const semesters = unique(
    storedCourses
      .filter((course) => course.program === filters.program)
      .map((course) => course.semester)
  ).sort((a, b) => a - b).map((value) => ({
    value: String(value),
    label: `Semester ${value}`,
  }));

  const classes = unique(
    storedCourses
      .filter(
        (course) =>
          course.program === filters.program &&
          String(course.semester) === String(filters.semester)
      )
      .map((course) => course.className)
  ).map((value) => ({
    value,
    label: value,
  }));

  const courses = unique(
    storedCourses
      .filter(
        (course) =>
          course.program === filters.program &&
          String(course.semester) === String(filters.semester) &&
          course.className === filters.className
      )
      .map((course) => ({ courseName: course.course, value: course.course_code, label: course.course })));


  const updateFilter = (key, label, value) => {
    if (key === "program") {
      setFilters({
        program: value,
        semester: "",
        className: "",
        courses: "",
        academicYear: "",
      });
    } else if (key === "semester") {
      setFilters({
        semester: value,
        className: "",
        courses: "",
        academicYear: "",
      });
    } else if (key === "className") {
      setFilters({
        className: value,
        courses: "",
        academicYear: "",
      });
    } else {
      if (key == "courses") {
        setFilters({ courseName: label })
        setFilters({ academicYear: "" });
      }
      setFilters({ [key]: value });
    }
  };


  const isFirstSemester = Number(filters.semester) === 1;

  const filteredAssessments = assessmentConfig.assessmentTypes
    .filter((assessment) =>
      !((pathname.includes("/teacher/upload-marks") || isFirstSemester) &&
        assessment.type === "pre-mse")
    )
    .map((assessment) => ({
      value: assessment.type,
      label: formatAssessmentLabel(assessment.label || assessment.type),
    }));

  const academicYears = unique(
    storedCourses
      .filter(
        (course) =>
          course.program === filters.program &&
          String(course.semester) === String(filters.semester) &&
          course.className === filters.className &&
          course.course_code === filters.courses
      )
      .map((course) => String(course.academicYear ?? ""))
  ).sort();

  const fields = [
    { key: "program", label: "Program", options: programs },
    { key: "semester", label: "Semester", options: semesters },
    { key: "className", label: "Class", options: classes },
    { key: "courses", label: "Courses", options: courses },
    {
      key: "academicYear",
      label: "Academic Year",
      options: academicYears.map((value) => ({ value, label: value })),
    },
    {
      key: "assessment",
      label: "Assessment",
      options: filteredAssessments,
    },
  ];
  useEffect(() => {
    if (program && filters.program !== program) {
      return;
    }

    fields.forEach((filter) => {
      if (
        filter.key === "assessment" &&
        (assessmentConfig.loading || assessmentConfig.error)
      ) {
        return;
      }

      const currentValue = filters[filter.key] ?? "";

      const hasCurrentValue = filter.options.some(
        (option) =>
          String(option.value) === String(currentValue)
      );

      if (filter.options.length > 0 && !hasCurrentValue) {
        if (filter.key == "courses") {
          setFilters({ courseName: filter.options[0].courseName });
        }
        setFilters({
          [filter.key]: filter.options[0].value,
        });
      } else if (
        filter.options.length === 0 &&
        currentValue !== ""
      ) {
        setFilters({
          [filter.key]: "",
        });
        setFilters({ courseName: "" });
      }
    });

  }, [
    program,
    filters,
    fields,
    setFilters,
    assessmentConfig.loading,
    assessmentConfig.error,
  ]);


  return (
    <section className="mt-3 rounded-md border border-[#E5EAF1] bg-white p-3 font-inter">
      <p className="mb-2 text-[13px] font-medium text-[#102746]">
        Filters
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {fields.map((filter) => (
          <div key={filter.key} className="min-w-0">
            <label
              htmlFor={`filter-${filter.key}`}
              className="mb-1 block text-[11px] font-medium text-[#52627A]"
            >
              <span className="inline-flex items-center gap-1">
                {filter.label}
                {filter.key === "assessment" && assessmentConfig.loading && (
                  <LoaderCircle size={11} className="animate-spin" aria-label="Loading assessment types" />
                )}
              </span>
            </label>

            <div className="relative w-full lg:max-w-32">
              <select
                id={`filter-${filter.key}`}
                value={filters[filter.key] ?? ""}
                onChange={(event) =>
                  updateFilter(filter.key, filter.label, event.target.value)
                }
                disabled={filter.key === "assessment" && (
                  assessmentConfig.loading || Boolean(assessmentConfig.error)
                )}
                className="h-8 w-full appearance-none rounded border border-[#DCE3EC] bg-white px-2 pr-7 text-[12px] text-[#253B59] outline-none transition focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 disabled:cursor-wait disabled:bg-slate-50"
              >
                <option value="">
                  {filter.key === "assessment" && assessmentConfig.loading
                    ? "Loading assessments..."
                    : filter.key === "assessment" && assessmentConfig.error
                      ? "Assessment list unavailable"
                      : `Select ${filter.label}`}
                </option>

                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={12}
                strokeWidth={1.8}
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#71809A]"
              />
            </div>
          </div>
        ))}
      </div>
      {assessmentConfig.error && (
        <p role="alert" className="mt-2 text-[11px] text-red-600">
          {assessmentConfig.error}
        </p>
      )}
    </section>
  );
};

export default DashboardFilters;
