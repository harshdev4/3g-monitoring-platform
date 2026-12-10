import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActiveTeacherEmailFromSession, SESSION_COOKIE } from "@/lib/sessionGuard";
import getUser from "@/app/api/users/getUser";
import Header from "@/components/dashboard/Header";
import UserWorkSpace from "@/components/dashboard/UserWorkSpace";
import DashboardFilters from "@/components/teacher/DashboardFilters";
import DashboardMatricSection from "@/components/teacher/DashboardMatricSection";
import TeacherAssessmentAnalytics from "@/components/teacher/TeacherAssessmentAnalytics";
import ActionEvidenceMonitoring from "@/components/teacher/ActionEvidenceMonitoring";
import StudentPageStudentTableSection from "@/components/teacher/StudentPageTableSection";
import TeacherStoreInitializer from "@/components/mapper/TeacherStoreInitializer";
import BackButton from "@/components/dashboard/BackButton";

const page = async () => {
  const cookieStore = await cookies();
  const teacherEmail = await getActiveTeacherEmailFromSession(
    cookieStore.get(SESSION_COOKIE)?.value,
  );
  const teacher = teacherEmail ? await getUser(teacherEmail) : null;

  if (!teacher) {
    redirect("/login");
  }

  return (
    <div>
      <TeacherStoreInitializer teacher={teacher} />
      <Header></Header>
      <BackButton/>
      <div className="p-5">
        <UserWorkSpace
          user={`${(teacher.role == "teacher" && "Faculty") || (teacher.role == "student" && "Student") || teacher.role == "dean" || "Dean"}`}
          name={teacher.name}
          designation={teacher.designation}
          pageTitle="Dashboard"
          description={`${teacher.dept} · Assigned academic year`}
          welcomeDescription="Track your students, support their progress and review today's priorities."
        />

        <DashboardFilters />

        {/* Metrics */}
        <div className="mt-3">
          <DashboardMatricSection />
        </div>

        <TeacherAssessmentAnalytics />

        {/* Students */}
        <div className="mt-3">
          <StudentPageStudentTableSection />
        </div>

        {/* Bottom cards */}
        <div className="mt-3">
          <ActionEvidenceMonitoring />
        </div>
      </div>
      <div className="lg:hidden w-screen h-16"></div>
    </div>
  );
};

export default page;
