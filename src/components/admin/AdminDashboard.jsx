"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Building2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  LoaderCircle,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { formatPersonName } from "@/lib/assessmentTypes.mjs";

const inputClass =
  "mt-1 w-full rounded-md border border-[#D8E0EB] bg-white px-3 py-2 text-[12px] text-[#102746] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]";
const buttonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2563EB] px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-wait disabled:opacity-60";

const emptyUser = () => ({
  role: "student",
  name: "",
  email: "",
  password: "",
  phone: "",
  prefix: "",
  deptCode: "",
  universityRollNo: "",
  programName: "",
  semester: "1",
  section: "",
  academicYear: "",
  courseCodes: [],
  lockedCourseCodes: [],
  empId: "",
  designation: "",
  assignments: [],
});

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

async function fetchAdminData() {
  const [userResult, catalogResult] = await Promise.all([
    requestJson("/api/admin/users"),
    requestJson("/api/admin/catalog"),
  ]);
  return { users: userResult.users, catalog: catalogResult };
}

function Field({ label, children }) {
  return (
    <label className="block text-[11px] font-semibold text-[#52627A]">
      {label}
      {children}
    </label>
  );
}

function Input({ value, onChange, ...props }) {
  return (
    <input
      {...props}
      value={value}
      onChange={onChange}
      className={`${inputClass} ${props.className || ""}`}
    />
  );
}

function Select({ value, onChange, children, ...props }) {
  return (
    <select
      {...props}
      value={value}
      onChange={onChange}
      className={`${inputClass} ${props.className || ""}`}
    >
      {children}
    </select>
  );
}

export default function AdminDashboard() {
  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [catalog, setCatalog] = useState({
    departments: [],
    courses: [],
    sections: [],
    offerings: [],
    assessmentTypes: [],
    threeGTopRankLimit: 10,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [editingUserId, setEditingUserId] = useState(null);
  const [userFormOpen, setUserFormOpen] = useState(false);
  const [userForm, setUserForm] = useState(emptyUser);
  const [confirmation, setConfirmation] = useState(null);
  const [confirmationBusy, setConfirmationBusy] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [departmentForm, setDepartmentForm] = useState({ code: "", name: "" });
  const [courseForm, setCourseForm] = useState({ code: "", name: "", courseType: "regular" });
  const [sectionForm, setSectionForm] = useState({
    deptCode: "",
    semester: "1",
    section: "",
    academicYear: "",
  });
  const [offeringForm, setOfferingForm] = useState({ deptCode: "", courseCode: "" });
  const [assessmentForm, setAssessmentForm] = useState({ label: "" });
  const [rankLimitValue, setRankLimitValue] = useState("10");
  const [promotionForm, setPromotionForm] = useState({
    deptCode: "",
    sourceSemester: "",
    sourceAcademicYear: "",
    scope: "semester",
    section: "",
    rollNo: "",
    targetAcademicYear: "",
  });
  const [promotionPreview, setPromotionPreview] = useState(null);
  const [promotionLoading, setPromotionLoading] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [failedRollNumbers, setFailedRollNumbers] = useState([]);
  const [promotionSearch, setPromotionSearch] = useState("");
  const [promotionRefreshKey, setPromotionRefreshKey] = useState(0);
  const router = useRouter();

  const loadData = useCallback(async () => {
    try {
      const data = await fetchAdminData();
      setUsers(data.users);
      setCatalog(data.catalog);
      setRankLimitValue(String(data.catalog.threeGTopRankLimit));
    } catch (error) {
      toast.error(error.message || "Unable to load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      toast.error(error.message || "Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchAdminData()
      .then((data) => {
        if (!active) return;
        setUsers(data.users);
        setCatalog(data.catalog);
        setRankLimitValue(String(data.catalog.threeGTopRankLimit));
      })
      .catch((error) => {
        if (active) toast.error(error.message || "Unable to load admin data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      !promotionForm.deptCode ||
      !promotionForm.sourceSemester ||
      !promotionForm.sourceAcademicYear
    ) {
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({
      deptCode: promotionForm.deptCode,
      sourceSemester: promotionForm.sourceSemester,
      sourceAcademicYear: promotionForm.sourceAcademicYear,
    });
    requestJson(`/api/admin/promotions?${params.toString()}`, { signal: controller.signal })
      .then((result) => setPromotionPreview(result))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setPromotionPreview(null);
          toast.error(error.message || "Unable to load promotion candidates.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPromotionLoading(false);
      });

    return () => controller.abort();
  }, [
    promotionForm.deptCode,
    promotionForm.sourceSemester,
    promotionForm.sourceAcademicYear,
    promotionRefreshKey,
  ]);

  const visibleUsers = useMemo(() => {
    const search = query.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (!search) return true;
      return [
        formatPersonName(user.prefix, user.name),
        user.mail_id,
        user.university_roll_no,
        user.emp_id,
        user.dept_name,
        user.dept_code,
      ].some((value) => String(value || "").toLowerCase().includes(search));
    });
  }, [users, query, roleFilter]);

  const promotionStudents = useMemo(
    () => users.filter((user) =>
      user.role === "student" && user.dept_code === promotionForm.deptCode
    ),
    [users, promotionForm.deptCode]
  );
  const promotionSemesters = useMemo(
    () => [...new Set(promotionStudents
      .map((user) => String(user.student_semester))
      .filter((semester) => Number(semester) < 32767))].sort((a, b) => Number(a) - Number(b)),
    [promotionStudents]
  );
  const promotionAcademicYears = useMemo(
    () => [...new Set(promotionStudents
      .filter((user) => String(user.student_semester) === promotionForm.sourceSemester)
      .map((user) => user.student_academic_year)
      .filter(Boolean))].sort(),
    [promotionStudents, promotionForm.sourceSemester]
  );
  const promotionSections = useMemo(
    () => [...new Set((promotionPreview?.students || []).map((student) => student.section))].sort(),
    [promotionPreview]
  );
  const promotionCandidates = useMemo(() => {
    const students = promotionPreview?.students || [];
    if (promotionForm.scope === "section") {
      return students.filter((student) => student.section === promotionForm.section);
    }
    if (promotionForm.scope === "individual") {
      return students.filter((student) => student.roll_no === promotionForm.rollNo);
    }
    return students;
  }, [promotionPreview, promotionForm.scope, promotionForm.section, promotionForm.rollNo]);
  const visiblePromotionCandidates = useMemo(() => {
    const search = promotionSearch.trim().toLowerCase();
    if (!search) return promotionCandidates;
    return promotionCandidates.filter((student) =>
      [student.name, student.roll_no].some((value) =>
        String(value || "").toLowerCase().includes(search)
      )
    );
  }, [promotionCandidates, promotionSearch]);
  const promotionStudentsToMove = useMemo(
    () => promotionCandidates.filter((student) => !failedRollNumbers.includes(student.roll_no)),
    [promotionCandidates, failedRollNumbers]
  );
  const promotionTargetYears = useMemo(() => {
    const targetPlans = promotionPreview?.targetPlans || [];
    const sectionsNeeded = [...new Set(promotionStudentsToMove.map((student) => student.section))];
    return [...new Set(targetPlans.map((plan) => plan.academic_year))]
      .filter((year) => sectionsNeeded.length > 0 && sectionsNeeded.every((section) =>
        targetPlans.some((plan) =>
          plan.section === section &&
          plan.academic_year === year &&
          plan.course_codes?.length > 0
        )
      ))
      .sort();
  }, [promotionPreview, promotionStudentsToMove]);
  const promotionDisabledReason = (() => {
    if (promoting) return "Promotion is in progress.";
    if (promotionLoading) return "Loading the promotion roster and destination course assignments.";
    if (!promotionPreview || !promotionForm.sourceAcademicYear || !promotionCandidates.length) {
      return "";
    }
    if (!promotionStudentsToMove.length) {
      return "All selected students are marked failed. Unmark at least one student to promote.";
    }
    if (!promotionTargetYears.length) {
      return "No destination academic year has sections and assigned courses for every selected student section. Set up the next-semester sections and faculty course assignments first.";
    }
    if (!promotionForm.targetAcademicYear) {
      return "Choose a target academic year to enable promotion.";
    }
    if (!promotionTargetYears.includes(promotionForm.targetAcademicYear)) {
      return "The selected target year does not have assigned courses for every section being promoted.";
    }
    return "";
  })();

  const coursesForDepartment = useMemo(
    () => catalog.courses.filter((course) =>
      course.departments.some((department) => department.deptCode === userForm.deptCode)
    ),
    [catalog.courses, userForm.deptCode]
  );

  function openCreateUser() {
    setEditingUserId(null);
    setUserForm(emptyUser());
    setUserFormOpen(true);
  }

  function openEditUser(user) {
    const studentCourses = (user.student_courses || [])
      .filter((course) =>
        Number(course.semester) === Number(user.student_semester) &&
        course.academicYear === user.student_academic_year
      )
      .map((course) => course.courseCode);
    setEditingUserId(user.unique_id);
    setUserForm({
      ...emptyUser(),
      role: user.role,
      name: user.name || "",
      email: user.mail_id || "",
      phone: user.phone_number || "",
      prefix: user.prefix || "",
      deptCode: user.dept_code || "",
      universityRollNo: user.university_roll_no || "",
      programName: user.program_name || "",
      semester: String(user.student_semester || "1"),
      section: user.student_section || "",
      academicYear: user.student_academic_year || "",
      courseCodes: studentCourses,
      lockedCourseCodes: studentCourses,
      empId: user.emp_id || "",
      designation: user.designation || "",
      assignments: (user.teacher_assignments || []).map((assignment) => ({
        courseCode: assignment.courseCode,
        semester: String(assignment.semester),
        section: assignment.section,
        academicYear: assignment.academicYear,
      })),
    });
    setUserFormOpen(true);
  }

  function changeUserField(field, value) {
    setUserForm((current) => ({ ...current, [field]: value }));
  }

  function toggleStudentCourse(courseCode, checked) {
    setUserForm((current) => ({
      ...current,
      courseCodes: checked
        ? [...new Set([...current.courseCodes, courseCode])]
        : current.courseCodes.filter((code) => code !== courseCode),
    }));
  }

  async function submitUser(event) {
    event.preventDefault();
    setSaving(true);
    const payload = {
      ...userForm,
      semester: Number(userForm.semester),
      assignments: userForm.assignments.map((assignment) => ({
        ...assignment,
        semester: Number(assignment.semester),
      })),
    };
    try {
      await requestJson(
        "/api/admin/users",
        {
          method: editingUserId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, userId: editingUserId }),
        }
      );
      toast.success(editingUserId ? "User updated." : "User created.");
      setUserFormOpen(false);
      await loadData();
    } catch (error) {
      toast.error(error.message || "Unable to save the user.");
    } finally {
      setSaving(false);
    }
  }

  async function persistUserStatus(user, isActive) {
    try {
      await requestJson("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.unique_id, isActive }),
      });
      toast.success(isActive ? "Account reactivated." : "Account deactivated.");
      await loadData();
    } catch (error) {
      toast.error(error.message || "Unable to update account status.");
    }
  }

  function changeUserStatus(user, isActive) {
    if (isActive) {
      persistUserStatus(user, true);
      return;
    }
    setConfirmation({
      title: `Deactivate ${user.name}?`,
      description: "They will no longer be able to sign in, and their history will be preserved.",
      confirmLabel: "Deactivate account",
      onConfirm: () => persistUserStatus(user, false),
    });
  }

  async function deleteUser(user, mode) {
    const consequences = user.role === "student"
      ? "Their course enrollments, marks, academic records, and submissions may also be removed."
      : user.role === "teacher"
        ? "Their course assignments and faculty-created activities may also be removed."
        : "Their department association will be removed.";
    const permanent = mode === "permanent";
    setConfirmation({
      title: permanent ? `Permanently delete ${user.name}?` : `Deactivate ${user.name}?`,
      description: permanent
        ? `${consequences} This cannot be undone.`
        : "They will no longer be able to sign in, and their history will be preserved.",
      confirmLabel: permanent ? "Delete permanently" : "Deactivate account",
      onConfirm: async () => {
        try {
          await requestJson("/api/admin/users", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user.unique_id, mode }),
          });
          toast.success(permanent ? "User permanently deleted." : "User deactivated.");
          await loadData();
        } catch (error) {
          toast.error(error.message || "Unable to delete user.");
        }
      },
    });
  }

  async function downloadTemplate() {
    try {
      const response = await fetch("/api/admin/template");
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Unable to download template.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "admin-users-template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message || "Unable to download template.");
    }
  }

  async function importWorkbook(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!importFile) {
      toast.error("Choose an .xlsx workbook first.");
      return;
    }
    const formData = new FormData();
    formData.set("file", importFile);
    setSaving(true);
    try {
      const result = await requestJson("/api/admin/import", {
        method: "POST",
        body: formData,
      });
      toast.success(`Imported ${result.imported} user${result.imported === 1 ? "" : "s"}.`);
      setImportFile(null);
      form.reset();
      await loadData();
    } catch (error) {
      toast.error(error.message || "Excel import failed.");
    } finally {
      setSaving(false);
    }
  }

  async function submitCatalog(event, type, form, isEditing = false) {
    event.preventDefault();
    setSaving(true);
    try {
      await requestJson("/api/admin/catalog", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, ...form }),
      });
      toast.success(
        type === "3g-threshold"
          ? "3G category threshold saved."
          : isEditing
            ? "Catalog item updated."
            : type === "assessment"
              ? "Assessment type added."
              : "Catalog item added."
      );
      if (type === "department") setDepartmentForm({ code: "", name: "" });
      if (type === "course") setCourseForm({ code: "", name: "", courseType: "regular" });
      if (type === "section") setSectionForm({
        deptCode: "",
        semester: "1",
        section: "",
        academicYear: "",
      });
      if (type === "offering") setOfferingForm({ deptCode: "", courseCode: "" });
      if (type === "assessment") setAssessmentForm({ label: "" });
      await loadData();
    } catch (error) {
      toast.error(error.message || "Unable to save catalog data.");
    } finally {
      setSaving(false);
    }
  }

  function deleteCatalogItem(item) {
    setConfirmation({
      title: `Delete ${item.label}?`,
      description: "This catalog item will be removed. Items already in use by students or faculty cannot be deleted.",
      confirmLabel: "Delete item",
      onConfirm: async () => {
        setSaving(true);
        try {
          await requestJson("/api/admin/catalog", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item),
          });
          toast.success("Catalog item deleted.");
          await loadData();
        } catch (error) {
          toast.error(error.message || "Unable to delete catalog item.");
        } finally {
          setSaving(false);
        }
      },
    });
  }

  async function confirmSensitiveOperation() {
    if (!confirmation || confirmationBusy) return;
    setConfirmationBusy(true);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } finally {
      setConfirmationBusy(false);
    }
  }

  function changePromotionDepartment(deptCode) {
    setPromotionForm({
      deptCode,
      sourceSemester: "",
      sourceAcademicYear: "",
      scope: "semester",
      section: "",
      rollNo: "",
      targetAcademicYear: "",
    });
    setPromotionPreview(null);
    setPromotionLoading(false);
    setFailedRollNumbers([]);
    setPromotionSearch("");
  }

  function changePromotionSemester(sourceSemester) {
    setPromotionForm((current) => ({
      ...current,
      sourceSemester,
      sourceAcademicYear: "",
      section: "",
      rollNo: "",
      targetAcademicYear: "",
    }));
    setPromotionPreview(null);
    setPromotionLoading(false);
    setFailedRollNumbers([]);
    setPromotionSearch("");
  }

  function changePromotionSourceYear(sourceAcademicYear) {
    setPromotionForm((current) => ({ ...current, sourceAcademicYear, targetAcademicYear: "" }));
    setPromotionPreview(null);
    setPromotionLoading(Boolean(sourceAcademicYear));
    setFailedRollNumbers([]);
    setPromotionSearch("");
  }

  function changePromotionScope(scope) {
    setPromotionForm((current) => ({
      ...current,
      scope,
      section: "",
      rollNo: "",
      targetAcademicYear: "",
    }));
    setFailedRollNumbers([]);
    setPromotionSearch("");
  }

  function changePromotionSection(section) {
    setPromotionForm((current) => ({ ...current, section, targetAcademicYear: "" }));
    setFailedRollNumbers([]);
  }

  function changePromotionStudent(rollNo) {
    setPromotionForm((current) => ({ ...current, rollNo, targetAcademicYear: "" }));
    setFailedRollNumbers([]);
  }

  function toggleFailedStudent(rollNo) {
    setFailedRollNumbers((current) =>
      current.includes(rollNo)
        ? current.filter((value) => value !== rollNo)
        : [...current, rollNo]
    );
    setPromotionForm((current) => ({ ...current, targetAcademicYear: "" }));
  }

  async function promoteStudents(event) {
    event?.preventDefault();
    if (!promotionTargetYears.includes(promotionForm.targetAcademicYear)) {
      toast.error("Choose a target academic year with sections and course assignments for every student being promoted.");
      return;
    }

    const confirmed = window.confirm(
      `Promote ${promotionStudentsToMove.length} student(s) from semester ${promotionForm.sourceSemester} to semester ${Number(promotionForm.sourceSemester) + 1}? ${failedRollNumbers.length} failed student(s) will remain in the current semester.`
    );
    if (!confirmed) return;

    setPromoting(true);
    try {
      const result = await requestJson("/api/admin/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deptCode: promotionForm.deptCode,
          sourceSemester: Number(promotionForm.sourceSemester),
          sourceAcademicYear: promotionForm.sourceAcademicYear,
          targetAcademicYear: promotionForm.targetAcademicYear,
          scope: promotionForm.scope,
          section: promotionForm.section,
          rollNo: promotionForm.rollNo,
          failedRollNumbers,
        }),
      });
      toast.success(
        `Promoted ${result.promoted} student(s); enrolled ${result.enrollmentsCreated} course record(s). ${result.excluded} failed student(s) stayed in the current semester.`
      );
      setFailedRollNumbers([]);
      setPromotionLoading(true);
      setPromotionRefreshKey((current) => current + 1);
      await loadData();
    } catch (error) {
      toast.error(error.message || "Unable to promote students.");
    } finally {
      setPromoting(false);
    }
  }

  const filteredSections = catalog.sections.filter((section) =>
    section.dept_code === userForm.deptCode &&
    Number(section.semester) === Number(userForm.semester) &&
    section.academic_year === userForm.academicYear
  );

  return (
    <div className="min-h-screen bg-[#F5F8FC] px-4 py-5 font-inter text-[#102746] sm:px-6 lg:px-8">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71809A]">
            Administration
          </p>
          <h1 className="mt-1 text-[24px] font-semibold">People &amp; academic setup</h1>
          <p className="mt-1 text-[12px] text-[#71809A]">
            Manage accounts, academic assignments, and the department catalog.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadData();
            }}
            className={buttonClass}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EB] px-3 py-2 text-[11px] font-semibold text-[#52627A] hover:bg-white disabled:opacity-60"
          >
            <LogOut size={13} />
            {signingOut ? "Signing out…" : "Logout"}
          </button>
        </div>
      </header>

      <div className="mb-4 flex gap-2 border-b border-[#DDE5EF]">
        {[
          ["users", "Users & assignments", Users],
          ["catalog", "Academic catalog", BookOpen],
          ["promotions", "Student promotion", GraduationCap],
        ].map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors ${
              tab === value
                ? "border-[#2563EB] text-[#2563EB]"
                : "border-transparent text-[#66758D] hover:text-[#102746]"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {tab === "users" ? (
        <div className="space-y-4">
          <section className="rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14px] font-semibold">Excel bulk submission</h2>
                <p className="mt-1 text-[11px] text-[#71809A]">
                  Use the Users and Assignments sheets. The entire workbook is validated before any records are saved.
                </p>
              </div>
              <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EB] px-3 py-2 text-[11px] font-semibold text-[#344966] hover:bg-[#F5F8FC]">
                <Download size={14} />
                Download template
              </button>
            </div>
            <form onSubmit={importWorkbook} className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => setImportFile(event.target.files?.[0] || null)}
                className="max-w-full text-[11px] text-[#52627A] file:mr-2 file:rounded-md file:border-0 file:bg-[#EEF5FF] file:px-3 file:py-2 file:text-[11px] file:font-semibold file:text-[#1557B0]"
              />
              <button type="submit" className={buttonClass} disabled={saving}>
                <FileSpreadsheet size={14} />
                {saving ? "Importing…" : "Import workbook"}
              </button>
              <span className="text-[10px] text-[#8491A4]">.xlsx only · max 10 MB</span>
            </form>
          </section>

          <section className="rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[14px] font-semibold">User accounts</h2>
                <p className="mt-1 text-[11px] text-[#71809A]">
                  {users.length.toLocaleString()} student, faculty, and dean accounts
                </p>
              </div>
              <button type="button" onClick={openCreateUser} className={buttonClass}>
                <UserPlus size={14} />
                Add user
              </button>
            </div>
            <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_180px]">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email, roll no, employee ID, or department"
                aria-label="Search users"
              />
              <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} aria-label="Filter by role">
                <option value="all">All roles</option>
                <option value="student">Students</option>
                <option value="teacher">Faculty</option>
                <option value="dean">Deans</option>
              </Select>
            </div>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-[12px] text-[#71809A]">
                <RefreshCw size={15} className="animate-spin" />
                Loading accounts…
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] border-collapse text-left">
                  <thead>
                    <tr className="bg-[#F3F6FB] text-[10px] uppercase tracking-wide text-[#71809A]">
                      <th className="px-3 py-2.5">User</th>
                      <th className="px-3 py-2.5">Role / ID</th>
                      <th className="px-3 py-2.5">Department / assignment</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9EEF4]">
                    {visibleUsers.map((user) => (
                      <tr key={user.unique_id} className="text-[11px]">
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[#102746]">{formatPersonName(user.prefix, user.name)}</p>
                          <p className="mt-0.5 text-[#71809A]">{user.mail_id}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="capitalize text-[#344966]">{user.role}</p>
                          <p className="mt-0.5 text-[#71809A]">
                            {user.university_roll_no || user.emp_id || "—"}
                          </p>
                        </td>
                        <td className="max-w-[320px] px-3 py-3">
                          <p>{user.dept_name || user.dept_code || "—"}</p>
                          <p className="mt-0.5 truncate text-[#71809A]">
                            {user.role === "student"
                              ? `${user.program_name || ""} · Sem ${user.student_semester || "—"} · ${user.student_section || "—"}`
                              : user.role === "teacher"
                                ? `${(user.teacher_assignments || []).length} subject / section assignments`
                                : "Department dean"}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${
                            user.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                          }`}>
                            {user.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => openEditUser(user)} className="rounded border border-[#D8E0EB] px-2 py-1 text-[10px] font-semibold text-[#344966] hover:bg-[#F5F8FC]">
                              Edit
                            </button>
                            <button type="button" onClick={() => changeUserStatus(user, !user.is_active)} className="rounded border border-[#D8E0EB] px-2 py-1 text-[10px] font-semibold text-[#344966] hover:bg-[#F5F8FC]">
                              {user.is_active ? "Deactivate" : "Reactivate"}
                            </button>
                            <button type="button" onClick={() => deleteUser(user, "permanent")} className="rounded border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50">
                              Delete forever
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!visibleUsers.length && (
                      <tr>
                        <td colSpan="5" className="px-3 py-10 text-center text-[11px] text-[#8491A4]">
                          No users match the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : tab === "catalog" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="space-y-3 rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex items-center gap-2">
              <Building2 size={16} className="text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">Departments / classes</h2>
                <p className="text-[10px] text-[#71809A]">Department codes are used to scope classes, subjects, users, and dean access.</p>
              </div>
            </div>
            <form onSubmit={(event) => submitCatalog(event, "department", departmentForm, Boolean(departmentForm.editing))} className="grid gap-2 sm:grid-cols-[120px_1fr_auto]">
              <Input value={departmentForm.code} onChange={(event) => setDepartmentForm((form) => ({ ...form, code: event.target.value }))} placeholder="Code" required disabled={departmentForm.editing} aria-label="Department code" />
              <Input value={departmentForm.name} onChange={(event) => setDepartmentForm((form) => ({ ...form, name: event.target.value }))} placeholder="Department name" required aria-label="Department name" />
              <button className={buttonClass} disabled={saving}>{departmentForm.editing ? "Save" : "Add"}</button>
            </form>
            <div className="divide-y divide-[#E9EEF4]">
              {catalog.departments.map((department) => (
                <div key={department.dept_code} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                  <span><b>{department.dept_code}</b> · {department.dept_name}</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => setDepartmentForm({ code: department.dept_code, name: department.dept_name, editing: true })} className="font-semibold text-[#2563EB]">Edit</button>
                    <button type="button" onClick={() => deleteCatalogItem({ type: "department", code: department.dept_code, label: department.dept_name })} className="font-semibold text-red-600">Delete</button>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex items-center gap-2">
              <BookOpen size={16} className="text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">Subjects / courses</h2>
                <p className="text-[10px] text-[#71809A]">Only offered subjects can be assigned to students and faculty.</p>
              </div>
            </div>
            <form onSubmit={(event) => submitCatalog(event, "course", courseForm, Boolean(courseForm.editing))} className="grid gap-2 sm:grid-cols-[120px_1fr_110px_auto]">
              <Input value={courseForm.code} onChange={(event) => setCourseForm((form) => ({ ...form, code: event.target.value }))} placeholder="Code" required disabled={courseForm.editing} aria-label="Subject code" />
              <Input value={courseForm.name} onChange={(event) => setCourseForm((form) => ({ ...form, name: event.target.value }))} placeholder="Subject name" required aria-label="Subject name" />
              <Input value={courseForm.courseType} onChange={(event) => setCourseForm((form) => ({ ...form, courseType: event.target.value }))} placeholder="Type" aria-label="Subject type" />
              <button className={buttonClass} disabled={saving}>{courseForm.editing ? "Save" : "Add"}</button>
            </form>
            <div className="max-h-64 divide-y divide-[#E9EEF4] overflow-y-auto">
              {catalog.courses.map((course) => (
                <div key={course.course_code} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                  <span><b>{course.course_code}</b> · {course.course_name}</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => setCourseForm({ code: course.course_code, name: course.course_name, courseType: course.course_type, editing: true })} className="font-semibold text-[#2563EB]">Edit</button>
                    <button type="button" onClick={() => deleteCatalogItem({ type: "course", code: course.course_code, label: course.course_name })} className="font-semibold text-red-600">Delete</button>
                  </span>
                </div>
              ))}
            </div>
            <form onSubmit={(event) => submitCatalog(event, "offering", offeringForm)} className="grid gap-2 border-t border-[#E9EEF4] pt-3 sm:grid-cols-[1fr_1fr_auto]">
              <Select value={offeringForm.deptCode} onChange={(event) => setOfferingForm((form) => ({ ...form, deptCode: event.target.value }))} required aria-label="Offering department">
                <option value="">Department</option>
                {catalog.departments.map((department) => <option key={department.dept_code} value={department.dept_code}>{department.dept_name}</option>)}
              </Select>
              <Select value={offeringForm.courseCode} onChange={(event) => setOfferingForm((form) => ({ ...form, courseCode: event.target.value }))} required aria-label="Offered subject">
                <option value="">Subject</option>
                {catalog.courses.map((course) => <option key={course.course_code} value={course.course_code}>{course.course_code} · {course.course_name}</option>)}
              </Select>
              <button className={buttonClass} disabled={saving}>Offer subject</button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {catalog.offerings.map((offering) => (
                <span key={`${offering.dept_code}-${offering.course_code}`} className="inline-flex items-center gap-1 rounded-full bg-[#F2F6FC] px-2 py-1 text-[9px] text-[#52627A]">
                  {offering.dept_code} · {offering.course_code}
                  <button type="button" aria-label={`Remove ${offering.course_code} from ${offering.dept_code}`} onClick={() => deleteCatalogItem({ type: "offering", deptCode: offering.dept_code, courseCode: offering.course_code, label: `${offering.course_code} offering` })} className="ml-1 text-red-600">×</button>
                </span>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[#E1E8F0] bg-white p-4 xl:col-span-2">
            <div className="flex items-center gap-2">
              <Shield size={16} className="text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">Sections by academic year</h2>
                <p className="text-[10px] text-[#71809A]">Create each department, semester, section, and year combination before assigning users.</p>
              </div>
            </div>
            <form onSubmit={(event) => submitCatalog(event, "section", sectionForm)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <Select value={sectionForm.deptCode} onChange={(event) => setSectionForm((form) => ({ ...form, deptCode: event.target.value }))} required aria-label="Section department">
                <option value="">Department</option>
                {catalog.departments.map((department) => <option key={department.dept_code} value={department.dept_code}>{department.dept_name}</option>)}
              </Select>
              <Input type="number" min="1" value={sectionForm.semester} onChange={(event) => setSectionForm((form) => ({ ...form, semester: event.target.value }))} required aria-label="Section semester" />
              <Input value={sectionForm.section} onChange={(event) => setSectionForm((form) => ({ ...form, section: event.target.value }))} placeholder="Section, e.g. A" required aria-label="Section name" />
              <Input value={sectionForm.academicYear} onChange={(event) => setSectionForm((form) => ({ ...form, academicYear: event.target.value }))} placeholder="Academic year" required aria-label="Section academic year" />
              <button className={buttonClass} disabled={saving}><Plus size={13} />Add section</button>
            </form>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-left text-[11px]">
                <thead className="bg-[#F3F6FB] text-[10px] uppercase text-[#71809A]">
                  <tr>
                    <th className="px-3 py-2">Department</th>
                    <th className="px-3 py-2">Semester</th>
                    <th className="px-3 py-2">Section</th>
                    <th className="px-3 py-2">Academic year</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EEF4]">
                  {catalog.sections.map((section) => (
                    <tr key={section.id}>
                      <td className="px-3 py-2">{section.dept_name}</td>
                      <td className="px-3 py-2">{section.semester}</td>
                      <td className="px-3 py-2">{section.section}</td>
                      <td className="px-3 py-2">{section.academic_year}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => deleteCatalogItem({
                          type: "section",
                          deptCode: section.dept_code,
                          semester: section.semester,
                          section: section.section,
                          academicYear: section.academic_year,
                          label: `${section.dept_code} Sem ${section.semester} ${section.section} (${section.academic_year})`,
                        })} className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600">
                          <Trash2 size={12} />Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex items-center gap-2">
              <FileSpreadsheet size={16} className="text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">Assessment types</h2>
                <p className="text-[10px] text-[#71809A]">Assessment filters use this database list. Types with saved marks or actions cannot be deleted.</p>
              </div>
            </div>
            <form
              onSubmit={(event) => submitCatalog(event, "assessment", assessmentForm)}
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
            >
              <Input
                value={assessmentForm.label}
                onChange={(event) => setAssessmentForm({ label: event.target.value })}
                placeholder="Assessment name, e.g. Quiz 1"
                required
                maxLength="100"
                aria-label="Assessment name"
              />
              <button className={buttonClass} disabled={saving}>
                {saving ? <LoaderCircle size={13} className="animate-spin" /> : <Plus size={13} />}
                Add assessment
              </button>
            </form>
            <div className="max-h-64 divide-y divide-[#E9EEF4] overflow-y-auto">
              {catalog.assessmentTypes.map((assessment) => (
                <div key={assessment.type} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                  <span>{assessment.label}</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => deleteCatalogItem({
                      type: "assessment",
                      assessmentType: assessment.type,
                      label: assessment.label,
                    })}
                    className="inline-flex items-center gap-1 font-semibold text-red-600 disabled:opacity-50"
                  >
                    {saving ? <LoaderCircle size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    Delete
                  </button>
                </div>
              ))}
              {catalog.assessmentTypes.length === 0 && (
                <p className="py-2 text-[11px] text-[#71809A]">No assessment types have been configured.</p>
              )}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex items-center gap-2">
              <Shield size={16} className="text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">3G category criteria</h2>
                <p className="text-[10px] text-[#71809A]">Gallant is based on the top X dense-rank positions; equal marks share a rank.</p>
              </div>
            </div>
            <form
              onSubmit={(event) => submitCatalog(event, "3g-threshold", { value: rankLimitValue })}
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
            >
              <Field label="Top rank threshold">
                <Input
                  type="number"
                  min="1"
                  max="5000"
                  step="1"
                  value={rankLimitValue}
                  onChange={(event) => setRankLimitValue(event.target.value)}
                  required
                  aria-label="Top rank threshold"
                />
              </Field>
              <button className={`${buttonClass} self-end`} disabled={saving}>
                {saving && <LoaderCircle size={13} className="animate-spin" />}
                Save criteria
              </button>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <section className="rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="flex items-start gap-2">
              <GraduationCap size={17} className="mt-0.5 text-[#2563EB]" />
              <div>
                <h2 className="text-[14px] font-semibold">Promote students to the next semester</h2>
                <p className="mt-1 max-w-3xl text-[11px] leading-5 text-[#71809A]">
                  Promote one student, a section, or the entire semester. Mark completely failed students to leave them in their current semester. Others keep their section label and are enrolled in the next-semester courses assigned to that section.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Department / class">
                <Select
                  value={promotionForm.deptCode}
                  onChange={(event) => changePromotionDepartment(event.target.value)}
                  required
                >
                  <option value="">Choose department</option>
                  {catalog.departments.map((department) => (
                    <option key={department.dept_code} value={department.dept_code}>
                      {department.dept_code} · {department.dept_name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Current semester">
                <Select
                  value={promotionForm.sourceSemester}
                  onChange={(event) => changePromotionSemester(event.target.value)}
                  required
                  disabled={!promotionForm.deptCode}
                >
                  <option value="">Choose semester</option>
                  {promotionSemesters.map((semester) => (
                    <option key={semester} value={semester}>Semester {semester}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Current academic year">
                <Select
                  value={promotionForm.sourceAcademicYear}
                  onChange={(event) => changePromotionSourceYear(event.target.value)}
                  required
                  disabled={!promotionForm.sourceSemester}
                >
                  <option value="">Choose academic year</option>
                  {promotionAcademicYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </Select>
              </Field>
              <Field label="Promotion scope">
                <Select
                  value={promotionForm.scope}
                  onChange={(event) => changePromotionScope(event.target.value)}
                >
                  <option value="individual">Individual student</option>
                  <option value="section">Entire section</option>
                  <option value="semester">Entire semester</option>
                </Select>
              </Field>
              {promotionForm.scope === "section" && (
                <Field label="Current section">
                  <Select
                    value={promotionForm.section}
                    onChange={(event) => changePromotionSection(event.target.value)}
                    required
                    disabled={!promotionPreview}
                  >
                    <option value="">Choose section</option>
                    {promotionSections.map((section) => <option key={section} value={section}>{section}</option>)}
                  </Select>
                </Field>
              )}
              {promotionForm.scope === "individual" && (
                <Field label="Student">
                  <Select
                    value={promotionForm.rollNo}
                    onChange={(event) => changePromotionStudent(event.target.value)}
                    required
                    disabled={!promotionPreview}
                  >
                    <option value="">Choose student</option>
                    {(promotionPreview?.students || []).map((student) => (
                      <option key={student.roll_no} value={student.roll_no}>
                        {student.name} · {student.roll_no} · Section {student.section}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label={`Target academic year (semester ${Number(promotionForm.sourceSemester || 0) + 1})`}>
                <Select
                  value={promotionForm.targetAcademicYear}
                  onChange={(event) => setPromotionForm((current) => ({
                    ...current,
                    targetAcademicYear: event.target.value,
                  }))}
                  required
                  disabled={!promotionCandidates.length || promotionLoading}
                >
                  <option value="">Choose target year</option>
                  {promotionTargetYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </Select>
              </Field>
            </div>
            <p className="mt-3 rounded-md bg-[#F3F7FC] p-3 text-[10px] leading-5 text-[#52627A]">
              Target semester is calculated automatically. The destination year is chosen by the admin. Failed-student exclusions apply to this promotion only and are not saved as a permanent account status.
            </p>
          </section>

          <section className="rounded-lg border border-[#E1E8F0] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold">Promotion roster</h2>
                <p className="mt-1 text-[10px] text-[#71809A]">
                  Select the completely failed students from the official list to keep them in the current semester.
                </p>
              </div>
              <span className="rounded-full bg-[#EEF5FF] px-2.5 py-1 text-[10px] font-semibold text-[#1557B0]">
                {promotionStudentsToMove.length} to promote · {failedRollNumbers.length} excluded
              </span>
            </div>
            {promotionLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-[11px] text-[#71809A]">
                <RefreshCw size={14} className="animate-spin" />
                Loading cohort and next-semester course assignments…
              </div>
            ) : !promotionForm.sourceAcademicYear ? (
              <p className="py-8 text-center text-[11px] text-[#8491A4]">
                Choose the current department, semester, and year to load the promotion roster.
              </p>
            ) : !promotionPreview?.students.length ? (
              <p className="py-8 text-center text-[11px] text-[#8491A4]">
                No students are registered in this source cohort.
              </p>
            ) : !promotionCandidates.length ? (
              <p className="py-8 text-center text-[11px] text-[#8491A4]">
                Choose a section or student to show the promotion roster.
              </p>
            ) : (
              <>
                <div className="relative mb-3 max-w-sm">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8491A4]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={promotionSearch}
                    onChange={(event) => setPromotionSearch(event.target.value)}
                    placeholder="Search by student name or roll number"
                    aria-label="Search promotion roster by name or roll number"
                    className="w-full rounded-md border border-[#D8E0EB] bg-white py-2 pl-9 pr-3 text-[11px] text-[#102746] outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="bg-[#F3F6FB] text-[10px] uppercase tracking-wide text-[#71809A]">
                        <th className="px-3 py-2.5">Student</th>
                        <th className="px-3 py-2.5">Roll number</th>
                        <th className="px-3 py-2.5">Section</th>
                        <th className="px-3 py-2.5">Failed?</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9EEF4]">
                      {visiblePromotionCandidates.map((student) => {
                        const failed = failedRollNumbers.includes(student.roll_no);
                        return (
                          <tr key={student.roll_no}>
                            <td className="px-3 py-3 font-semibold">{student.name}</td>
                            <td className="px-3 py-3 text-[#52627A]">{student.roll_no}</td>
                            <td className="px-3 py-3">{student.section}</td>
                            <td className="px-3 py-3">
                              <label className={`inline-flex items-center gap-2 text-[10px] ${
                                failed ? "font-semibold text-red-700" : "text-[#52627A]"
                              }`}>
                                <input
                                  type="checkbox"
                                  checked={failed}
                                  onChange={() => toggleFailedStudent(student.roll_no)}
                                  aria-label={`${failed ? "Unmark" : "Mark"} ${student.name} as failed`}
                                  className="accent-[#DC2626]"
                                />
                                {failed ? "Failed — keep in current semester" : "Failed"}
                              </label>
                            </td>
                          </tr>
                        );
                      })}
                      {!visiblePromotionCandidates.length && (
                        <tr>
                          <td colSpan="4" className="px-3 py-8 text-center text-[11px] text-[#8491A4]">
                            No students match this search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {promotionForm.targetAcademicYear && promotionStudentsToMove.length > 0 && (
              <div className="mt-3 rounded-md border border-[#E1E8F0] p-3 text-[10px] text-[#52627A]">
                <p className="font-semibold">Target courses by preserved section</p>
                <div className="mt-1 space-y-1">
                  {[...new Set(promotionStudentsToMove.map((student) => student.section))].map((section) => {
                    const plan = promotionPreview?.targetPlans.find((candidate) =>
                      candidate.section === section &&
                      candidate.academic_year === promotionForm.targetAcademicYear
                    );
                    return (
                      <p key={section}>
                        Section {section}: {plan?.course_codes?.length
                          ? plan.course_codes.join(", ")
                          : "No faculty-assigned courses; promotion is unavailable"}
                      </p>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9EEF4] pt-3">
              <p className="text-[10px] text-[#71809A]">
                Promotion preserves previous enrollments and marks; target-semester enrollments are added atomically.
              </p>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                {promotionDisabledReason && (
                  <p role="status" className="max-w-xl text-right text-[10px] leading-4 text-amber-800">
                    {promotionDisabledReason}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => promoteStudents()}
                  disabled={
                    promoting ||
                    promotionLoading ||
                    !promotionStudentsToMove.length ||
                    !promotionTargetYears.includes(promotionForm.targetAcademicYear)
                  }
                  className={buttonClass}
                >
                  <GraduationCap size={14} />
                  {promoting ? "Promoting…" : `Promote ${promotionStudentsToMove.length} student(s)`}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {userFormOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#102746]/45 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="user-form-title" className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="user-form-title" className="text-[17px] font-semibold">
                  {editingUserId ? "Edit user and assignments" : "Add user"}
                </h2>
                <p className="mt-1 text-[11px] text-[#71809A]">
                  Deans are scoped to one department. Course assignments must match that department&apos;s subject offerings.
                </p>
              </div>
              <button type="button" onClick={() => setUserFormOpen(false)} aria-label="Close user form" className="rounded-md px-2 py-1 text-[20px] leading-none text-[#66758D] hover:bg-slate-100">×</button>
            </div>
            <form onSubmit={submitUser} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Role">
                  <Select value={userForm.role} onChange={(event) => setUserForm((current) => ({ ...emptyUser(), role: event.target.value, deptCode: current.deptCode }))} disabled={Boolean(editingUserId)} required>
                    <option value="student">Student</option>
                    <option value="teacher">Faculty</option>
                    <option value="dean">Dean</option>
                  </Select>
                </Field>
                <Field label="Full name">
                  <Input value={userForm.name} onChange={(event) => changeUserField("name", event.target.value)} maxLength="150" required />
                </Field>
                <Field label="Email">
                  <Input type="email" value={userForm.email} onChange={(event) => changeUserField("email", event.target.value)} maxLength="255" required />
                </Field>
                <Field label={editingUserId ? "New password (leave blank to keep current)" : "Initial password"}>
                  <Input type="password" autoComplete="new-password" value={userForm.password} onChange={(event) => changeUserField("password", event.target.value)} minLength="8" required={!editingUserId} />
                </Field>
                <Field label="Phone">
                  <Input value={userForm.phone} onChange={(event) => changeUserField("phone", event.target.value)} maxLength="20" />
                </Field>
                <Field label="Prefix / title">
                  <Input value={userForm.prefix} onChange={(event) => changeUserField("prefix", event.target.value)} maxLength="30" placeholder="Dr., Prof., etc." />
                </Field>
                <Field label="Department / class">
                  <Select value={userForm.deptCode} onChange={(event) => changeUserField("deptCode", event.target.value)} required>
                    <option value="">Choose department</option>
                    {catalog.departments.map((department) => <option key={department.dept_code} value={department.dept_code}>{department.dept_code} · {department.dept_name}</option>)}
                  </Select>
                </Field>

                {userForm.role === "student" && (
                  <>
                    <Field label="University roll number">
                      <Input value={userForm.universityRollNo} onChange={(event) => changeUserField("universityRollNo", event.target.value)} required disabled={Boolean(editingUserId)} />
                    </Field>
                    <Field label="Program / class name">
                      <Input value={userForm.programName} onChange={(event) => changeUserField("programName", event.target.value)} required />
                    </Field>
                    <Field label="Semester">
                      <Input type="number" min="1" value={userForm.semester} onChange={(event) => changeUserField("semester", event.target.value)} required />
                    </Field>
                    <Field label="Academic year">
                      <Input value={userForm.academicYear} onChange={(event) => changeUserField("academicYear", event.target.value)} placeholder="2026-27" required />
                    </Field>
                    <Field label="Section">
                      <Select value={userForm.section} onChange={(event) => changeUserField("section", event.target.value)} required>
                        <option value="">Choose section</option>
                        {filteredSections.map((section) => <option key={section.id} value={section.section}>{section.section}</option>)}
                      </Select>
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <p className="text-[11px] font-semibold text-[#52627A]">Enrolled subjects</p>
                      <div className="mt-2 grid gap-2 rounded-md border border-[#E1E8F0] p-3 sm:grid-cols-2">
                        {coursesForDepartment.map((course) => {
                          const locked = userForm.lockedCourseCodes.includes(course.course_code);
                          return (
                            <label key={course.course_code} className="flex items-start gap-2 text-[11px] text-[#344966]">
                              <input
                                type="checkbox"
                                checked={userForm.courseCodes.includes(course.course_code)}
                                disabled={locked}
                                onChange={(event) => toggleStudentCourse(course.course_code, event.target.checked)}
                                className="mt-0.5 accent-[#2563EB]"
                              />
                              <span>{course.course_code} · {course.course_name}{locked ? " (existing)" : ""}</span>
                            </label>
                          );
                        })}
                        {!coursesForDepartment.length && (
                          <p className="text-[10px] text-[#8491A4]">Add subject offerings in the Academic catalog first.</p>
                        )}
                      </div>
                      {editingUserId && <p className="mt-1 text-[10px] text-[#71809A]">Existing enrollments are preserved to protect marks and submissions.</p>}
                    </div>
                  </>
                )}

                {userForm.role === "teacher" && (
                  <>
                    <Field label="Employee ID">
                      <Input value={userForm.empId} onChange={(event) => changeUserField("empId", event.target.value)} maxLength="30" required disabled={Boolean(editingUserId)} />
                    </Field>
                    <Field label="Designation">
                      <Input value={userForm.designation} onChange={(event) => changeUserField("designation", event.target.value)} maxLength="100" required />
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[11px] font-semibold text-[#52627A]">Subject / section assignments</p>
                        <button type="button" onClick={() => changeUserField("assignments", [...userForm.assignments, { courseCode: "", semester: "1", section: "", academicYear: "" }])} className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2563EB]">
                          <Plus size={12} />Add assignment
                        </button>
                      </div>
                      <div className="space-y-2">
                        {userForm.assignments.map((assignment, index) => {
                          const options = catalog.sections.filter((section) =>
                            section.dept_code === userForm.deptCode &&
                            Number(section.semester) === Number(assignment.semester) &&
                            section.academic_year === assignment.academicYear
                          );
                          return (
                            <div key={`assignment-${index}`} className="grid gap-2 rounded-md border border-[#E1E8F0] p-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_.6fr_1fr_.7fr_auto]">
                              <Select value={assignment.courseCode} onChange={(event) => changeUserField("assignments", userForm.assignments.map((item, i) => i === index ? { ...item, courseCode: event.target.value } : item))} required aria-label="Assignment subject">
                                <option value="">Subject</option>
                                {coursesForDepartment.map((course) => <option key={course.course_code} value={course.course_code}>{course.course_code} · {course.course_name}</option>)}
                              </Select>
                              <Input type="number" min="1" value={assignment.semester} onChange={(event) => changeUserField("assignments", userForm.assignments.map((item, i) => i === index ? { ...item, semester: event.target.value } : item))} required aria-label="Assignment semester" />
                              <Input value={assignment.academicYear} onChange={(event) => changeUserField("assignments", userForm.assignments.map((item, i) => i === index ? { ...item, academicYear: event.target.value } : item))} placeholder="Academic year" required aria-label="Assignment academic year" />
                              <Select value={assignment.section} onChange={(event) => changeUserField("assignments", userForm.assignments.map((item, i) => i === index ? { ...item, section: event.target.value } : item))} required aria-label="Assignment section">
                                <option value="">Section</option>
                                {options.map((section) => <option key={section.id} value={section.section}>{section.section}</option>)}
                              </Select>
                              <button
                                type="button"
                                aria-label="Remove assignment"
                                onClick={() => setConfirmation({
                                  title: "Remove this faculty assignment?",
                                  description: "The assignment will be removed from this form. Save the user changes to apply it.",
                                  confirmLabel: "Remove assignment",
                                  onConfirm: () => changeUserField(
                                    "assignments",
                                    userForm.assignments.filter((_, i) => i !== index)
                                  ),
                                })}
                                className="rounded-md px-2 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                        {!userForm.assignments.length && <p className="text-[10px] text-[#8491A4]">No subject assignments. Add at least one to give this faculty member course access.</p>}
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E9EEF4] pt-3">
                <button type="button" onClick={() => setUserFormOpen(false)} className="rounded-md border border-[#D8E0EB] px-3 py-2 text-[11px] font-semibold text-[#52627A]">Cancel</button>
                <button type="submit" className={buttonClass} disabled={saving}>
                  {saving ? "Saving…" : editingUserId ? "Save changes" : "Create account"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {confirmation && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#102746]/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-confirmation-title"
            aria-describedby="admin-confirmation-description"
            className="w-full max-w-md rounded-xl border border-[#E1E8F0] bg-white p-5 shadow-2xl"
          >
            <h2 id="admin-confirmation-title" className="text-[15px] font-semibold text-[#102746]">
              {confirmation.title}
            </h2>
            <p id="admin-confirmation-description" className="mt-2 text-[12px] leading-5 text-[#60708A]">
              {confirmation.description}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmationBusy}
                onClick={() => setConfirmation(null)}
                className="rounded-md border border-[#D8E0EB] px-3 py-2 text-[11px] font-semibold text-[#52627A] hover:bg-[#F5F8FC] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmationBusy}
                onClick={confirmSensitiveOperation}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-[11px] font-semibold text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-60"
              >
                {confirmationBusy && <RefreshCw size={12} className="animate-spin" />}
                {confirmationBusy ? "Working…" : confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
