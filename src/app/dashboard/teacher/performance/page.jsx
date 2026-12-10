"use client";

import Header from "@/components/dashboard/Header";
import UserWorkSpace from "@/components/dashboard/UserWorkSpace";
import DashboardFilters from "@/components/teacher/DashboardFilters";
import TeacherAssessmentAnalytics from "@/components/teacher/TeacherAssessmentAnalytics";
import PerformanceMatricSection from "@/components/teacher/PerformanceMatricSection";
import CheckpointComparison from "./CheckpointComparison";
import useTeacherStore from "@/store/useTeacherStore";
import exportStudents from "@/utils/exportStudents";
import useTeacherStudents from "@/hooks/useTeacherStudents";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";

export default function TeacherPerformancePage() {
  const filters = useTeacherStore((state) => state.filters);
  const assignedCourses = useTeacherStore((state) => state.assignedCourses);
  const studentData = useTeacherStudents();
  const { students } = studentData;

  const academicYear = assignedCourses.find(
    (course) =>
      course.course_code === filters.courses &&
      String(course.semester) === String(filters.semester) &&
      course.className === filters.className
  )?.academicYear;

  const handleExport = () => {
    return exportStudents(
      students,
      formatAssessmentLabel(filters.assessment),
      filters.courseName
    );
  };

  const cohortDescription = [
    filters.className,
    academicYear ? `Academic Year ${academicYear}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <div>
      <Header />
      <main className="p-5">
        <UserWorkSpace
          user="Faculty"
          pageTitle="Performance"
          description={cohortDescription || "Assessment analytics for your assigned classes"}
          showAction
          actionLabel="Export Performance"
          onAction={handleExport}
          showWelcome={false}
        />
        <DashboardFilters />
        <div className="mt-3">
          <PerformanceMatricSection {...studentData} />
        </div>
        <TeacherAssessmentAnalytics />
        <div className="py-5">
          <CheckpointComparison apiEndpoint="/api/teachers/checkpoint-comparison" />
        </div>
      </main>
    </div>
  );
}
