
"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    ClipboardList,
    X,
    LoaderCircle,
    AlertCircle,
    CheckCircle2,
    ArrowRight,
} from "lucide-react";

import TeacherSubmissionForm from "@/components/teacher/TeacherSubmissionForm";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";

function getApiError(error, fallback) {
    const data = error?.response?.data;

    if (typeof data === "string" && data.trim().startsWith("<")) {
        return `The API returned HTML instead of JSON (HTTP ${error.response.status
            }). Check the API route: ${error.config?.url ?? ""}`;
    }

    if (data?.error) return data.error;
    if (data?.message) return data.message;

    if (error?.response) {
        return `${fallback} (HTTP ${error.response.status})`;
    }

    if (error?.request) {
        return "Unable to reach the server. Check your connection and API route.";
    }

    return error?.message || fallback;
}

function getLocalDateTimeValue(date = new Date()) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
}

function ActionModal({ action, filters, onClose, onAssigned }) {
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [dueAt, setDueAt] = useState("");

    if (!action) return null;

    const isTeacherSubmission = action.submitter_type === "teacher";

    const handleAssign = async (event) => {
        event.preventDefault();

        if (!filters.program || !filters.semester || !filters.courses) {
            setError("Select a program, semester, and course before assigning.");
            return;
        }

        if (!filters.section) {
            setError("Select a section in the filters before assigning.");
            return;
        }

        const dueDate = new Date(dueAt);
        if (!dueAt || Number.isNaN(dueDate.getTime())) {
            setError("Choose a valid due date and time.");
            return;
        }
        if (dueDate <= new Date()) {
            setError("Choose a due date and time in the future.");
            return;
        }

        setSubmitting(true);
        setError("");
        setMessage("");

        try {
            const response = await axios.post(
                `/api/teachers/actions/${encodeURIComponent(
                    action.action_id
                )}/assign`,
                {
                    action_id: action.action_id,
                    target_category: action.target_category,
                    assessment_type: action.assessment_type,
                    program: filters.program,
                    semester: filters.semester,
                    course_code: filters.courses,
                    section: String(filters.section || "").replace(/^MCA-/, ""),
                    due_at: dueDate.toISOString(),
                }
            );

            if (response.data?.success === false) {
                setError(
                    response.data.message || "No eligible students were found."
                );
                return;
            }

            if (response.data?.notificationWarning) {
                toast.error(response.data.notificationWarning);
            }
            setMessage(response.data?.message || "Action assigned successfully.");
            onAssigned?.();
        } catch (err) {
            setError(getApiError(err, "The action could not be assigned."));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !submitting) {
                    onClose();
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="action-modal-title"
                className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-blue-600">
                            {action.target_category} · {formatAssessmentLabel(action.assessment_type)}
                        </p>

                        <h2
                            id="action-modal-title"
                            className="text-lg font-semibold text-[#102746]"
                        >
                            {action.title}
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        aria-label="Close modal"
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                        <X size={19} />
                    </button>
                </div>

                {action.description && (
                    <p className="mb-5 text-sm leading-6 text-slate-600">
                        {action.description}
                    </p>
                )}

                {isTeacherSubmission ? (
                    <TeacherSubmissionForm
                        action={action}
                        filters={filters}
                        onSubmitted={(submission) => {
                            setMessage(
                                submission?.message || "Faculty submission uploaded successfully."
                            );
                        }}
                    />
                ) : message ? (
                    <div
                        role="status"
                        className="rounded-lg border border-green-200 bg-green-50 p-4"
                    >
                        <div className="flex items-center gap-2 text-sm font-medium text-green-800">
                            <CheckCircle2 size={17} />
                            {message}
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleAssign}>
                        <div className="mb-5 rounded-lg border border-blue-100 bg-blue-50 p-4">
                            <p className="text-sm font-medium text-[#102746]">
                                Assign to {action.target_category} students
                            </p>

                            <p className="mt-1 text-xs leading-5 text-slate-600">
                                {filters.section
                                    ? `Section ${filters.section} · ${filters.program} · Semester ${filters.semester}`
                                    : "Select a section from the filters before assigning."}
                                {" · "}
                                Eligible students are determined by the selected
                                assessment and category. Duplicate assignments are blocked.
                            </p>
                        </div>

                        <label
                            htmlFor="action-due-at"
                            className="mb-5 block text-sm font-medium text-slate-700"
                        >
                            Due date and time
                            <input
                                id="action-due-at"
                                type="datetime-local"
                                required
                                min={getLocalDateTimeValue()}
                                value={dueAt}
                                onChange={(event) => setDueAt(event.target.value)}
                                disabled={submitting}
                                className="mt-1.5 block h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>

                        {error && (
                            <div
                                role="alert"
                                className="mb-4 flex items-start gap-2 rounded-md bg-red-50 p-3 text-sm text-red-700"
                            >
                                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={submitting}
                                className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {submitting && (
                                    <LoaderCircle size={15} className="animate-spin" />
                                )}
                                {submitting
                                    ? "Assigning..."
                                    : "Assign to category students"}
                            </button>
                        </div>
                    </form>
                )}
            </section>
        </div>
    );
}

export default function ActionList({ filters, onAssigned }) {
    const [actions, setActions] = useState([]);
    const [selectedAction, setSelectedAction] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const assessment = filters?.assessment ?? "";
    const category = filters?.category3G ?? "";

    useEffect(() => {
        if (!assessment || !category) {
            return;
        }

        const controller = new AbortController();

        async function loadActions() {
            setLoading(true);
            setError("");
            setActions([]);
            setSelectedAction(null);

            try {
                const response = await axios.get("/api/teachers/actions", {
                    params: { assessment, category },
                    signal: controller.signal,
                });

                setActions(
                    Array.isArray(response.data?.actions)
                        ? response.data.actions
                        : []
                );
            } catch (err) {
                if (
                    controller.signal.aborted ||
                    axios.isCancel(err) ||
                    err.code === "ERR_CANCELED"
                ) {
                    return;
                }

                setError(getApiError(err, "Failed to load actions."));
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadActions();

        return () => controller.abort();
    }, [assessment, category]);

    return (
        <>
            <section className="mt-4 rounded-lg border border-[#E5EAF1] bg-white p-4">
                <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold text-[#102746]">
                            Available Actions
                        </h2>

                        <p className="mt-1 text-xs text-slate-500">
                            Actions for {category || "the selected category"} ·{" "}
                            {formatAssessmentLabel(assessment) || "the selected assessment"}
                        </p>
                    </div>

                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                        {actions.length} actions
                    </span>
                </div>

                {!assessment || !category ? (
                    <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
                        <ClipboardList
                            size={28}
                            className="mx-auto mb-2 text-slate-400"
                        />
                        <p className="text-sm font-medium text-slate-700">
                            Select an assessment and 3G category
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            Available action templates will appear here.
                        </p>
                    </div>
                ) : loading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                        <LoaderCircle size={18} className="animate-spin" />
                        Loading actions...
                    </div>
                ) : error ? (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700"
                    >
                        <AlertCircle size={17} className="mt-0.5 shrink-0" />
                        <span>{error}</span>
                    </div>
                ) : actions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
                        <ClipboardList
                            size={28}
                            className="mx-auto mb-2 text-slate-400"
                        />
                        <p className="text-sm font-medium text-slate-700">
                            No actions available
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            Try selecting another assessment or 3G category.
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                        {actions.map((action) => {
                            const unavailable = (action.title || "")
                                .trim()
                                .toLowerCase()
                                .includes("any other academic support");

                            return (
                            <button
                                key={action.action_id}
                                type="button"
                                disabled={unavailable}
                                onClick={() => setSelectedAction(action)}
                                className={`group rounded-lg border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                                    unavailable
                                        ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                                        : "border-slate-200 hover:border-blue-300 hover:bg-blue-50/30"
                                }`}
                            >
                                <div className="mb-3 flex items-start justify-between gap-3">
                                    <h3 className="text-sm font-semibold leading-5 text-[#102746] group-hover:text-blue-700">
                                        {action.title}
                                    </h3>

                                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium capitalize text-slate-600">
                                        {action.submitter_type} submission
                                    </span>
                                </div>

                                <p className="line-clamp-2 text-xs leading-5 text-slate-500">
                                    {action.description}
                                </p>

                                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                                    <span className="text-[11px] text-slate-500">
                                        {action.target_category} · {formatAssessmentLabel(action.assessment_type)}
                                    </span>

                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                                        {unavailable ? "Currently unavailable" : "View action"}
                                        {!unavailable && <ArrowRight size={14} />}
                                    </span>
                                </div>
                            </button>
                            );
                        })}
                    </div>
                )}
            </section>

            {selectedAction && (
                <ActionModal
                    key={selectedAction.action_id}
                    action={selectedAction}
                    filters={filters}
                    onClose={() => setSelectedAction(null)}
                    onAssigned={onAssigned}
                />
            )}
        </>
    );
}
