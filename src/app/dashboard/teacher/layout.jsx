import getAssignedCourses from "@/app/api/teachers/getAssignedCourses";
import getUser from "@/app/api/users/getUser";
import InitializeAssignedCourses from "@/components/mapper/InitializeAssignedCourses";
import Sidebar from "@/components/teacher/Sidebar";
import TeacherStoreInitializer from "@/components/mapper/TeacherStoreInitializer";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

const TeacherDashboardLayout = async ({ children }) => {
    const cookieStore = await cookies();
    const session = await getActiveSessionFromToken(cookieStore.get(SESSION_COOKIE)?.value);
    if (!session) redirect("/login");
    if (session?.role === "student") redirect("/dashboard/student");
    if (session?.role === "dean") redirect("/dashboard/dean");
    if (session?.role === "admin") redirect("/dashboard/admin");
    const teacherEmail = session?.email ?? null;
    const teacher = teacherEmail ? await getUser(teacherEmail) : null;
    if (!teacher) redirect("/login");
    const assignedCourses = await getAssignedCourses(teacher.empId);
    return (
        <>
            <TeacherStoreInitializer teacher={teacher} />
            <InitializeAssignedCourses assignedCourses={assignedCourses} />
            <div className="min-h-screen">
                <Sidebar />

                <main className="min-h-screen pb-20 lg:ml-64 lg:pb-0">
                    {children}
                </main>
            </div>
        </>
    );
};

export default TeacherDashboardLayout;
