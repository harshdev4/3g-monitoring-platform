import { cookies } from "next/headers";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";
import { getStudentSubjectProgressByEmail } from "@/lib/student";
import StudentAcademicOverview from "@/components/student/StudentAcademicOverview";
import StudentAssignments from "@/components/student/StudentAssignments";

export default async function StudentDashboardPage() {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(cookieStore.get(SESSION_COOKIE)?.value);
  const subjects = await getStudentSubjectProgressByEmail(session?.email);

  return (
    <>
      <StudentAcademicOverview subjects={subjects} />
      <StudentAssignments view="dashboard" />
    </>
  );
}