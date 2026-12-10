"use client";

import { useEffect, useState } from "react";

export default function useAssessmentConfig() {
  const [config, setConfig] = useState({
    assessmentTypes: [],
    threeGTopRankLimit: null,
    loading: true,
    error: "",
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadConfig() {
      try {
        const response = await fetch("/api/assessment-config", {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Unable to load assessment configuration.");
        }
        if (
          !Array.isArray(result.assessmentTypes) ||
          !Number.isInteger(Number(result.threeGTopRankLimit)) ||
          Number(result.threeGTopRankLimit) < 1
        ) {
          throw new Error("The assessment configuration returned invalid data.");
        }
        setConfig({
          assessmentTypes: result.assessmentTypes,
          threeGTopRankLimit: Number(result.threeGTopRankLimit),
          loading: false,
          error: "",
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setConfig((current) => ({
          ...current,
          loading: false,
          error: error.message || "Unable to load assessment configuration.",
        }));
      }
    }

    loadConfig();
    return () => controller.abort();
  }, []);

  return config;
}
