const BUILT_IN_ASSESSMENT_TYPES = [
  { type: "pre-mse", label: "Pre-MSE" },
  { type: "mse-1", label: "MSE-1" },
  { type: "mse-2", label: "MSE-2" },
  { type: "ese", label: "ESE" },
];

const ASSESSMENT_LABELS = new Map([
  ["pre-mse", "Pre-MSE"],
  ["mse-1", "MSE-1"],
  ["mse1", "MSE-1"],
  ["mse-2", "MSE-2"],
  ["mse2", "MSE-2"],
  ["ese", "ESE"],
]);

export function getBuiltInAssessmentTypes() {
  return BUILT_IN_ASSESSMENT_TYPES.map((assessment) => ({ ...assessment }));
}

export function normalizeAssessmentType(value) {
  const label = typeof value === "string" ? value.trim() : "";
  const normalized = label.toLowerCase().replace(/[\s_]+/g, "-");
  const compact = normalized.replace(/-/g, "");

  if (compact === "mse1") return "mse-1";
  if (compact === "mse2") return "mse-2";
  return normalized.replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

export function formatAssessmentLabel(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";

  const normalized = raw.toLowerCase().replace(/[\s_]+/g, "-");
  const knownLabel = ASSESSMENT_LABELS.get(normalized);
  if (knownLabel) return knownLabel;

  return raw
    .replace(/[-_]+/g, " ")
    .replace(/\b[a-z]/g, (character) => character.toUpperCase());
}

export function formatPersonName(prefix, name) {
  return [prefix, name]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean)
    .join(" ");
}
