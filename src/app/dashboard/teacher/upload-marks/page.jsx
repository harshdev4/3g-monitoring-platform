"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, RefreshCw, Save, X } from "lucide-react";
import DashboardFilters from "@/components/teacher/DashboardFilters";
import useTeacherStore from "@/store/useTeacherStore";
// Import modular fragments
import UploadHeader from "./fragments/UploadHeader";
import UploadSection from "./fragments/UploadSection";
import ValidationTable from "./fragments/ValidationTable";
import Header from "@/components/dashboard/Header";
import ViewUploadHistory from "./fragments/ViewUploadHistory";
import axios from "axios";
import { Toaster, toast } from 'sonner';
import useAssessmentConfig from "@/hooks/useAssessmentConfig";
import { formatAssessmentLabel } from "@/lib/assessmentTypes.mjs";


const MAX_FILE_SIZE = 10 * 1024 * 1024;

const UploadMarks = () => {
  // Core States
  const [file, setFile] = useState(null);
  const [maxMarks, setMaxMarks] = useState("100");
  const [currentPhase, setCurrentPhase] = useState(1); // Stepper Phases: 1 to 4
  const [parsedData, setParsedData] = useState([]);
  const [errorCount, setErrorCount] = useState(0);
  const [activeView, setActiveView] = useState('upload');

  // History State
  const [historyData, setHistoryData] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionWarning, setSubmissionWarning] = useState("");
  const [individualMarksOpen, setIndividualMarksOpen] = useState(false);
  const [individualStudents, setIndividualStudents] = useState([]);
  const [individualStudentsLoading, setIndividualStudentsLoading] = useState(false);
  const [individualStudentsError, setIndividualStudentsError] = useState("");
  const [individualMarksSaving, setIndividualMarksSaving] = useState(false);
  const [individualForm, setIndividualForm] = useState({
    rollNo: "",
    maxMark: "100",
    marks: "",
    marksStatus: "",
    attendance: "",
    facultyObservation: "",
  });

  const activeFilters = useTeacherStore((state) => state.filters);
  const {
    threeGTopRankLimit,
    loading: assessmentConfigLoading,
    error: assessmentConfigError,
  } = useAssessmentConfig();
  const individualFiltersReady = Boolean(
    activeFilters.semester &&
    activeFilters.className &&
    activeFilters.courses &&
    activeFilters.academicYear &&
    activeFilters.assessment
  );
  const selectedIndividualStudent = individualStudents.find(
    (student) => student.university_roll_no === individualForm.rollNo
  );

  useEffect(() => {
    if (!individualMarksOpen || !individualFiltersReady) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({
      semester: String(activeFilters.semester),
      className: activeFilters.className,
      courseCode: activeFilters.courses,
      academicYear: activeFilters.academicYear,
      assessment: activeFilters.assessment,
    });
    fetch(`/api/marks/individual?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Unable to load enrolled students.");
        }
        setIndividualStudents(Array.isArray(result.students) ? result.students : []);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setIndividualStudents([]);
          setIndividualStudentsError(error.message || "Unable to load enrolled students.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIndividualStudentsLoading(false);
      });
    return () => controller.abort();
  }, [
    individualMarksOpen,
    individualFiltersReady,
    activeFilters.semester,
    activeFilters.className,
    activeFilters.courses,
    activeFilters.academicYear,
    activeFilters.assessment,
  ]);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await fetch("/api/marks/");
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load upload history.");
        }
        setHistoryData(data.history ?? []);
      } catch (error) {
        setHistoryError(error.message || "Unable to load upload history.");
      } finally {
        setHistoryLoading(false);
      }
    };
    fetchHistory();
  }, []);

  // File Validation Logic
  const runValidation = (rows, overrideMax = maxMarks) => {
    if (!Number.isInteger(threeGTopRankLimit)) {
      throw new Error("Wait for the 3G category criteria to finish loading before validating marks.");
    }

    let errors = 0;
    const rollCounts = {};
    rows.forEach(r => {
      if (r.roll) rollCounts[r.roll] = (rollCounts[r.roll] || 0) + 1;


    });



    const validatedRows = rows.map((row) => {
      const max = Number(row.maxMarks) || Number(overrideMax);
      const marksText = String(row.marks ?? "").trim();
      const numericMarks = marksText === "" ? Number.NaN : Number(marksText);
      const numericAtt = Number(row.attendance);
      const marksStatus = String(row.marksStatus ?? "").trim().toLowerCase();
      const marksNeedStatus =
        marksText === "" ||
        marksText.toLowerCase() === "absent" ||
        numericMarks === 0;
      const absent = marksStatus === "absent" ? "Yes" : "No";
      let status = 'valid';
      let statusText = 'Valid';
      let correctedMarks = null;

      if (marksStatus && !["absent", "detain"].includes(marksStatus)) {
        status = 'error';
        statusText = 'Marks status must be Detain or Absent';
        errors++;
      } else if (marksNeedStatus && !marksStatus) {
        status = 'error';
        statusText = 'Enter Detain or Absent for blank or zero marks';
        errors++;
      } else if (!marksNeedStatus && marksStatus) {
        status = 'error';
        statusText = 'Marks status is only for blank or zero marks';
        errors++;
      } else if (
        marksText !== "" &&
        marksText.toLowerCase() !== "absent" &&
        !Number.isFinite(numericMarks)
      ) {
        status = 'error';
        statusText = 'Marks must be a number or blank';
        errors++;
      } else if (rollCounts[row.roll] > 1) {
        status = 'error';
        statusText = 'Duplicate roll · Remove/Edit';
        errors++;
      } else if (!marksStatus && absent === 'No' && (isNaN(numericAtt) || numericAtt < 0 || numericAtt > 100)) {
        status = 'error';
        statusText = 'Attendance must be 0-100%';
        errors++;
      } else if (!marksStatus && absent === 'No' && numericMarks > max) {
        status = 'corrected';
        statusText = `Exceeds max (${max}) · Corrected to ${max}`;
        correctedMarks = max.toString();
        errors++;
      } else if (!marksStatus && absent === 'No' && numericMarks < 0) {
        status = 'corrected';
        statusText = `Negative max detected (marks<0)`;
        correctedMarks = "Not allow";
        errors++;
      } else if (marksStatus) {
        statusText = `Valid · ${marksStatus === "absent" ? "Absent" : "Detain"}`;
      }
      return {
        ...row,
        marksStatus,
        absent,
        validationStatus: status,
        validationText: statusText,
        correctedMarks,
        three_g_category: ["absent", "detain"].includes(marksStatus)
          ? "Gradual"
          : null,
      };
    });

    const rankedRows = validatedRows
      .map((row, index) => {
        const max = Number(row.maxMarks) || Number(overrideMax);
        const marks = Number(row.marks);
        if (
          row.validationStatus !== "valid" ||
          row.marksStatus ||
          row.absent === "Yes" ||
          !Number.isFinite(marks) ||
          !Number.isFinite(max) ||
          max <= 0
        ) {
          return null;
        }

        return { index, percentage: (marks / max) * 100 };
      })
      .filter(Boolean)
      .sort((a, b) => b.percentage - a.percentage);

    let rank = 0;
    let previousPercentage;
    rankedRows.forEach(({ index, percentage }, position) => {
      if (position === 0 || percentage !== previousPercentage) {
        rank += 1;
      }
      validatedRows[index].three_g_category =
        rank <= threeGTopRankLimit
          ? "Gallant"
          : percentage < 40
            ? "Gradual"
            : "Growing";
      previousPercentage = percentage;
    });

    setParsedData(validatedRows);
    setErrorCount(errors);
  };

  const processExcel = async () => {
    if (!file) return;
    try {
      const [
        { fromBlob, loadWorkbook },
        { getSheetByIndex },
        { iterRows },
        { getCellDisplayText },
      ] = await Promise.all([
        import("@office-kit/xlsx/io"),
        import("@office-kit/xlsx/workbook"),
        import("@office-kit/xlsx/worksheet"),
        import("@office-kit/xlsx/styles"),
      ]);
      const workbook = await loadWorkbook(fromBlob(file));
      const worksheet = getSheetByIndex(workbook, 0);
      if (!worksheet) {
        throw new Error("The Excel file does not contain a worksheet.");
      }

      const rows = Array.from(iterRows(worksheet), (row) =>
        row.map((cell) => cell ? getCellDisplayText(workbook, cell).trim() : "")
      );
      const normalizeHeader = (value) =>
        value.toLowerCase().replace(/[^a-z0-9]/g, "");
      const columnAliases = {
        roll: ["rollnumber", "universityrollno", "rollno"],
        name: ["studentname", "name"],
        maxMarks: ["maxmarks", "maximummarks"],
        marks: ["marksobtained", "obtainedmarks"],
        attendance: ["attendancepercentage", "attendance"],
        marksStatus: ["marksstatus", "status", "label"],
        facultyObservation: ["facultyobservation", "observation"],
      };
      const getColumnIndexes = (headerRow) => Object.fromEntries(
        Object.entries(columnAliases).map(([key, aliases]) => [
          key,
          headerRow.findIndex((value) => aliases.includes(normalizeHeader(value))),
        ])
      );
      const headerRowIndex = rows.findIndex((row) => {
        const columns = getColumnIndexes(row);
        return ["roll", "name", "maxMarks", "marks", "attendance"]
          .every((key) => columns[key] >= 0);
      });

      if (headerRowIndex < 0) {
        throw new Error(
          "The Excel file must include Roll Number, Student Name, Max Marks, Marks Obtained, and Attendance Percentage columns."
        );
      }

      const columns = getColumnIndexes(rows[headerRowIndex]);
      const rawRows = rows
        .slice(headerRowIndex + 1)
        .filter((row) => row.some((value) => value !== ""))
        .map((row) => ({
          roll: row[columns.roll] ?? "",
          name: row[columns.name] ?? "",
          maxMarks: row[columns.maxMarks] ?? "",
          marks: row[columns.marks] ?? "",
          attendance: row[columns.attendance] ?? "",
          marksStatus: columns.marksStatus >= 0
            ? row[columns.marksStatus] ?? ""
            : "",
          facultyObservation: columns.facultyObservation >= 0
            ? row[columns.facultyObservation] ?? ""
            : "",
        }));

      if (rawRows.length === 0) {
        throw new Error("The Excel file does not contain any student records.");
      }

      runValidation(rawRows, maxMarks);
      setCurrentPhase(3); // Move to Phase 3: Validate & preview
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(`Unable to validate Excel file: ${message}`);
    }
  };

  const handleFile = (selectedFile) => {
    if (!selectedFile) return;
    if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) {
      toast.error("Please upload an .xlsx file.");
      return false;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      toast.error("The maximum workbook size is 10 MB.");
      return false;
    }
    setFile(selectedFile);
    setCurrentPhase(2); // Selecting a file moves active step to 2 (Upload File)
    return true;
  };

  const handleDrop = (e) => {
    e.preventDefault();
    handleFile(e.dataTransfer.files?.[0]);
  };



const downloadTemplate = async () => {
  try {
    const response = await axios.post(
      "/api/teachers/getStudentForMarks",
      { filters: activeFilters }
    );

    const students = response.data.students ?? [];

    // Dynamically import only the required library modules
    const [
      { createWorkbook, addWorksheet },
      { workbookToBytes },
      {
        setCell,
        mergeCells,
        appendRow,
        setColumnWidths,
        setFreezePanes,
      },
      {
        registerCellStyle,
        makeFont,
        makeColor,
        makePatternFill,
        makeAlignment,
        makeBorder,
        makeSide,
      },
    ] = await Promise.all([
      import("@office-kit/xlsx/workbook"),
      import("@office-kit/xlsx/io"),
      import("@office-kit/xlsx/worksheet"),
      import("@office-kit/xlsx/styles"),
    ]);

    const workbook = createWorkbook();
    const worksheet = addWorksheet(workbook, "Student List");

    // Shared border styles
    const thinBorder = makeSide({ style: "thin" });

    const headerBorder = makeBorder({
      top: thinBorder,
      bottom: thinBorder,
      left: thinBorder,
      right: thinBorder,
    });

    const bodyBorder = makeBorder({
      bottom: makeSide({ style: "thin", color: makeColor({ rgb: "FFD9E2F3" }) }),
    });

    // Title style
    const titleStyle = registerCellStyle(workbook, {
      font: makeFont({
        name: "Calibri",
        size: 16,
        bold: true,
      }),
      alignment: makeAlignment({
        horizontal: "center",
        vertical: "center",
      }),
    });

    // Subject style
    const subjectStyle = registerCellStyle(workbook, {
      font: makeFont({
        name: "Calibri",
        size: 12,
        bold: true,
      }),
      alignment: makeAlignment({
        horizontal: "center",
        vertical: "center",
      }),
    });

    // Table header style
    const tableHeaderStyle = registerCellStyle(workbook, {
      font: makeFont({
        name: "Calibri",
        size: 11,
        bold: true,
        color: makeColor({ rgb: "FFFFFFFF" }),
      }),
      fill: makePatternFill({
        patternType: "solid",
        fgColor: makeColor({ rgb: "FF1F4E78" }),
      }),
      alignment: makeAlignment({
        horizontal: "center",
        vertical: "center",
        wrapText: true,
      }),
      border: headerBorder,
    });

    // Body styles
    const rollNumberStyle = registerCellStyle(workbook, {
      alignment: makeAlignment({
        horizontal: "center",
        vertical: "center",
      }),
      border: bodyBorder,
    });

    const studentNameStyle = registerCellStyle(workbook, {
      alignment: makeAlignment({
        horizontal: "left",
        vertical: "center",
      }),
      border: bodyBorder,
    });

    const marksStyle = registerCellStyle(workbook, {
      alignment: makeAlignment({
        horizontal: "center",
        vertical: "center",
      }),
      border: bodyBorder,
    });

    // Row 1: Main heading
    setCell(
      worksheet,
      1,
      1,
      `Student List for ${formatAssessmentLabel(activeFilters.assessment)}`,
      titleStyle
    );

    mergeCells(worksheet, "A1:F1");

    // Row 2: Subject details
    setCell(
      worksheet,
      2,
      1,
      `Subject: ${activeFilters.courses ?? ""} - ${activeFilters.courseName ?? ""}`,
      subjectStyle
    );

    mergeCells(worksheet, "A2:F2");

    // Row 3: Spacer
    setCell(worksheet, 3, 1, "");

    // Row 4: Column headers
    appendRow(
      worksheet,
      [
        "Roll Number",
        "Student Name",
        "Max Marks",
        "Marks Obtained",
        "Attendance Percentage",
        "Marks Status",
      ],
      {
        styleIds: Array(6).fill(tableHeaderStyle),
      }
    );

    // Rows 5 onward: Student data
    students.forEach((student) => {
      appendRow(
        worksheet,
        [
          String(student.university_roll_no ?? ""),
          student.name ?? "",
          null,
          null,
          null,
          null,
        ],
        {
          styleIds: [
            rollNumberStyle,
            studentNameStyle,
            marksStyle,
            marksStyle,
            marksStyle,
            marksStyle,
          ],
        }
      );
    });

    // Column widths
    setColumnWidths(worksheet, [
      22, // Roll Number
      32, // Student Name
      16, // Max Marks
      20, // Marks Obtained
      26, // Attendance Percentage
      20, // Marks Status
    ]);

    // Keep title, subject, spacer and headers visible while scrolling
    setFreezePanes(worksheet, "A5");

    // Generate XLSX bytes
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

    const safeFileName = (
      activeFilters.courseName || "student-list"
    ).replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");

    link.href = url;
    link.download = `${safeFileName}-studentList.xlsx`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    // Delay revocation so the browser can begin the download
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error("Failed to download marks template:", error);

    toast.error(
      error.response?.data?.message ||
        "Failed to download marks template. Please try again."
    );
  }
};




  const handleConfirmSubmission = async () => {
    if (errorCount > 0) {
      return toast.warning("Please fix all errors before submitting.");

    }
    try {
      setIsSubmitting(true);


      if (
        !activeFilters.className ||
        !activeFilters.courses ||
        !activeFilters.semester ||
        !activeFilters.assessment ||
        !activeFilters.academicYear
      ) {
        toast.error("Select a class, course, academic year, semester, and assessment before uploading.");
        return;
      }

      const formData = new FormData();
      formData.append("marksData", JSON.stringify(parsedData));
      formData.append(
        "filters",
        JSON.stringify({
          className: activeFilters.className,
          courseCode: activeFilters.courses,
          semester: activeFilters.semester,
          assessment: activeFilters.assessment,
          academicYear: activeFilters.academicYear,
        })
      );
      formData.append("errorCount", String(errorCount));
      if (file) {
        formData.append("file", file);
      }

      const response = await fetch("/api/marks/", {
        method: "POST",
        body: formData,
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || `Failed to submit marks (HTTP ${response.status}).`
        );
      }
      if (!result) {
        throw new Error("The server returned an invalid response while submitting marks.");
      }
      setHistoryData((current) => [result.newRecord, ...current]);
      setHistoryError("");
      setSubmissionWarning(result.warning || "");
      setCurrentPhase(4); // Move to Phase 4: Confirm Submission / Success
    }
    catch (err) {
      toast.error("Submission Error: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const openIndividualMarksModal = () => {
    if (!individualFiltersReady) {
      toast.error("Select a class, course, semester, academic year, and assessment first.");
      return;
    }
    setIndividualForm({
      rollNo: "",
      maxMark: maxMarks,
      marks: "",
      marksStatus: "",
      attendance: "",
      facultyObservation: "",
    });
    setIndividualStudents([]);
    setIndividualStudentsLoading(true);
    setIndividualStudentsError("");
    setIndividualMarksOpen(true);
  };

  const submitIndividualMarks = async (event) => {
    event.preventDefault();
    const marksText = individualForm.marks.trim();
    const marksStatus = individualForm.marksStatus.trim().toLowerCase();
    const marksNeedStatus =
      marksText === "" ||
      marksText.toLowerCase() === "absent" ||
      Number(marksText) === 0;
    if (marksNeedStatus && !marksStatus) {
      toast.error("Choose Absent or Detain when marks are blank or zero.");
      return;
    }
    if (!marksNeedStatus && marksStatus) {
      toast.error("Absent or Detain status is only allowed when marks are blank or zero.");
      return;
    }

    setIndividualMarksSaving(true);
    try {
      const response = await fetch("/api/marks/individual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filters: activeFilters,
          ...individualForm,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to save individual marks.");
      }

      toast.success(
        result.updated
          ? "Student marks updated."
          : "Student marks added."
      );
      setIndividualMarksOpen(false);
      try {
        const historyResponse = await fetch("/api/marks/", { cache: "no-store" });
        const historyResult = await historyResponse.json();
        if (!historyResponse.ok) {
          throw new Error(historyResult.error || "Unable to refresh upload history.");
        }
        setHistoryData(historyResult.history ?? []);
        setHistoryError("");
      } catch {
        setHistoryError("Marks were saved, but upload history could not be refreshed.");
        toast.warning("Marks were saved, but upload history could not be refreshed.");
      }
    } catch (error) {
      toast.error(error.message || "Unable to save individual marks.");
    } finally {
      setIndividualMarksSaving(false);
    }
  };

  // Route to History View
  if (activeView === 'history') {
    return (
      <ViewUploadHistory
        onBackToUpload={() => setActiveView('upload')}
        historyData={historyData}
        loading={historyLoading}
        error={historyError}
      />
    );
  }

  return (
    <>
      <Toaster position="top-right" richColors />
      <Header />
      <div className="min-h-screen text-[#0f172a] pb-12 font-sans not-italic">
        <main className="mx-auto max-w-[1400px] p-5 md:p-5 space-y-5">

          {/* Modular Header & Stepper */}
          <UploadHeader currentPhase={currentPhase} onViewHistory={() => setActiveView('history')} />

          {/* Global Filters */}
          <div
            onFocus={() => setCurrentPhase(1)} // Highlights "1 Select assessment" when focusing filters
            onClick={() => setCurrentPhase(1)}   // Highlights "1 Select assessment" when clicking filters
            className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1 w-full">
              <DashboardFilters />
            </div>
          </div>
          {assessmentConfigLoading && (
            <p className="flex items-center gap-2 text-[11px] text-slate-500">
              <LoaderCircle size={13} className="animate-spin" />
              Loading assessment criteria...
            </p>
          )}
          {assessmentConfigError && (
            <p role="alert" className="text-[11px] text-red-600">
              {assessmentConfigError}
            </p>
          )}

          {/* Phases 1 & 2: Upload Section */}
          {(currentPhase === 1 || currentPhase === 2) && (
            <UploadSection
              file={file}
              handleDrop={handleDrop}
              handleFile={handleFile}
              processExcel={processExcel}
              maxMarks={maxMarks}
              downloadTemplate={downloadTemplate}
              onAddIndividual={openIndividualMarksModal}
              individualDisabled={!individualFiltersReady}
              currentPhase={currentPhase}
              setCurrentPhase={setCurrentPhase}
            />
          )}

          {/* Phase 3: Validation Table */}
          {currentPhase === 3 && (
            <ValidationTable
              file={file}
              setFile={setFile}
              parsedData={parsedData}
              setParsedData={setParsedData}
              errorCount={errorCount}
              setCurrentPhase={setCurrentPhase}
              runValidation={runValidation}
              maxMarks={maxMarks}
              onConfirm={handleConfirmSubmission}
              isSubmitting={isSubmitting}
            />
          )}

          {/* Phase 4: Success / Confirmation */}

          {currentPhase === 4 && (
            <div className="bg-white rounded-xl shadow-sm border border-emerald-200 p-6 font-sans not-italic">
              <h2 className="text-base font-semibold text-slate-800 mb-1">Successful upload</h2>
              <p className="text-xs font-normal text-slate-500 mb-4">Confirmation after submission</p>

              <div className="border-l-4 border-[#22c55e] p-4 rounded-r-lg mb-6 flex gap-3 bg-[#f0fdf4]">
                <CheckCircle2 className="w-5 h-5 text-[#22c55e] flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-semibold text-[#15803d]">Marks uploaded successfully</h3>
                  <p className="text-xs font-normal text-slate-600 mt-1">{parsedData.length} student records saved to the database.</p>
                </div>
              </div>

              {submissionWarning && (
                <p
                  role="status"
                  className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
                >
                  {submissionWarning}
                </p>
              )}

              <div className="flex gap-3">
                {/* Resets file data and sets phase to 1 (Select assessment) */}
                <button
                  onClick={() => {
                    setFile(null);
                    setParsedData([]);
                    setErrorCount(0);
                    setSubmissionWarning("");
                    setCurrentPhase(1); // Explicitly sets stepper back to '1 Select assessment'
                  }}
                  className="bg-white border border-slate-300 text-slate-700 font-medium px-4 py-2 rounded-lg text-xs shadow-sm hover:bg-slate-50 transition"
                >
                  Upload Another Assessment
                </button>

                <button
                  onClick={() => setActiveView('history')}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-medium px-4 py-2 rounded-lg text-xs shadow-sm transition"
                >
                  View Updated History
                </button>
              </div>
            </div>
          )}

        </main>
      </div>
      {individualMarksOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="individual-marks-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="individual-marks-title" className="text-base font-semibold text-slate-800">
                  Add marks for one student
                </h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  {activeFilters.courseName || activeFilters.courses} · Semester {activeFilters.semester} · {activeFilters.className} · {activeFilters.academicYear} · {formatAssessmentLabel(activeFilters.assessment)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIndividualMarksOpen(false)}
                disabled={individualMarksSaving}
                aria-label="Close individual marks form"
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {individualStudentsLoading ? (
              <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-xs text-slate-500">
                <RefreshCw size={14} className="animate-spin" />
                Loading enrolled students…
              </div>
            ) : individualStudentsError ? (
              <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {individualStudentsError}
              </p>
            ) : individualStudents.length === 0 ? (
              <p role="status" className="mt-4 rounded-md bg-slate-50 p-4 text-center text-xs text-slate-500">
                No enrolled students were found for the selected course and class.
              </p>
            ) : (
              <form onSubmit={submitIndividualMarks} className="mt-4 space-y-3">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Student
                  <select
                    value={individualForm.rollNo}
                    onChange={(event) => {
                      const student = individualStudents.find(
                        (item) => item.university_roll_no === event.target.value
                      );
                      setIndividualForm({
                        rollNo: event.target.value,
                        maxMark: student?.max_mark != null ? String(student.max_mark) : maxMarks,
                        marks: student?.obtained_mark != null ? String(student.obtained_mark) : "",
                        marksStatus: student?.marks_status || "",
                        attendance: student?.attendance_pct != null ? String(student.attendance_pct) : "",
                        facultyObservation: student?.faculty_observation || "",
                      });
                    }}
                    required
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select an enrolled student</option>
                    {individualStudents.map((student) => {
                      const existingMark = student.marks_status
                        ? student.marks_status[0].toUpperCase() + student.marks_status.slice(1)
                        : student.obtained_mark != null
                          ? `${student.obtained_mark} / ${student.max_mark}`
                          : "No marks";
                      return (
                        <option key={student.university_roll_no} value={student.university_roll_no}>
                          {student.name} · {student.university_roll_no} · {existingMark}
                        </option>
                      );
                    })}
                  </select>
                </label>

                {selectedIndividualStudent?.assessment_id && (
                  <p role="status" className="rounded-md border border-blue-100 bg-blue-50 p-2.5 text-[10px] text-blue-800">
                    This student already has an assessment record. Saving here updates the latest record.
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Maximum marks
                    <input
                      type="number"
                      min="0.01"
                      max="9999.99"
                      step="0.01"
                      value={individualForm.maxMark}
                      onChange={(event) => setIndividualForm((form) => ({ ...form, maxMark: event.target.value }))}
                      required
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </label>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Marks obtained
                    <input
                      type="number"
                      min="0"
                      max={individualForm.maxMark || undefined}
                      step="0.01"
                      value={individualForm.marks}
                      onChange={(event) => setIndividualForm((form) => ({ ...form, marks: event.target.value }))}
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </label>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Marks status <span className="font-normal text-slate-400">(required for blank or zero marks)</span>
                    <select
                      value={individualForm.marksStatus}
                      onChange={(event) => setIndividualForm((form) => ({ ...form, marksStatus: event.target.value }))}
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">No status</option>
                      <option value="absent">Absent</option>
                      <option value="detain">Detain</option>
                    </select>
                  </label>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Attendance percentage
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={individualForm.attendance}
                      onChange={(event) => setIndividualForm((form) => ({ ...form, attendance: event.target.value }))}
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </label>
                </div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Faculty observation
                  <textarea
                    value={individualForm.facultyObservation}
                    onChange={(event) => setIndividualForm((form) => ({ ...form, facultyObservation: event.target.value }))}
                    rows={3}
                    maxLength={2000}
                    className="mt-1 w-full resize-y rounded-md border border-slate-300 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </label>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setIndividualMarksOpen(false)}
                    disabled={individualMarksSaving}
                    className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={individualMarksSaving || !individualForm.rollNo}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {individualMarksSaving ? (
                      <RefreshCw size={13} className="animate-spin" />
                    ) : (
                      <Save size={13} />
                    )}
                    {individualMarksSaving ? "Saving…" : "Save marks"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
};

export default UploadMarks; 
