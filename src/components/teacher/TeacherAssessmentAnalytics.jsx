"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import AssessmentAnalytics from "@/components/dashboard/AssessmentAnalytics";
import useTeacherStore from "@/store/useTeacherStore";

export default function TeacherAssessmentAnalytics() {
  const filters = useTeacherStore((state) => state.filters);
  const [records, setRecords] = useState([]);
  const [requestResult, setRequestResult] = useState({ key: "", error: "" });
  const [retryCount, setRetryCount] = useState(0);

  const queryFilters = useMemo(() => ({
    semester: filters.semester,
    className: filters.className,
    courses: filters.courses,
    academicYear: filters.academicYear,
  }), [
    filters.semester,
    filters.className,
    filters.courses,
    filters.academicYear,
  ]);
  const filtersReady = Boolean(
    queryFilters.semester &&
    queryFilters.className &&
    queryFilters.courses &&
    queryFilters.academicYear
  );
  const requestKey = JSON.stringify({ ...queryFilters, retryCount });
  const loading = filtersReady && requestResult.key !== requestKey;
  const error = requestResult.key === requestKey ? requestResult.error : "";

  const fetchAnalytics = useCallback(async (signal, key) => {
    try {
      const response = await fetch("/api/teachers/dashboard-analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters: queryFilters }),
        signal,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to load assessment history.");
      }
      if (!Array.isArray(result.records)) {
        throw new Error("The assessment analytics response was invalid.");
      }
      setRecords(result.records);
      setRequestResult({ key, error: "" });
    } catch (fetchError) {
      if (!signal.aborted) {
        setRecords([]);
        setRequestResult({
          key,
          error: fetchError.message || "Unable to load assessment history.",
        });
      }
    }
  }, [queryFilters]);

  useEffect(() => {
    if (!filtersReady) return undefined;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        fetchAnalytics(controller.signal, requestKey);
      }
    });
    return () => controller.abort();
  }, [fetchAnalytics, filtersReady, requestKey]);

  if (!filtersReady) {
    return (
      <section className="mt-3 rounded-lg border border-dashed border-[#DCE4EE] bg-[#F8FAFC] px-4 py-8 text-center">
        <h2 className="text-sm font-medium text-[#102746]">
          Assessment progression and student movement
        </h2>
        <p className="mt-1 text-[11px] text-[#71809A]">
          Select a semester, class, subject, and academic year to compare assessment stages.
        </p>
      </section>
    );
  }

  return (
    <AssessmentAnalytics
      records={records}
      semester={queryFilters.semester}
      selectedAssessment={filters.assessment || "mse-1"}
      loading={loading}
      error={error}
      onRetry={() => setRetryCount((current) => current + 1)}
      subtitle={`${queryFilters.className} · ${filters.courseName || queryFilters.courses} · ${queryFilters.academicYear}`}
    />
  );
}
