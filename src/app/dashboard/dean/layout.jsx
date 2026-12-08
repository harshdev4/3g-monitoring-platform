import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import DeanSidebar from "@/components/dean/DeanSidebar";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

export default async function DeanDashboardLayout({ children }) {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(
    cookieStore.get(SESSION_COOKIE)?.value
  );

  if (session?.role !== "dean") {
    if (session?.role === "admin") redirect("/dashboard/admin");
    if (session?.role === "teacher") redirect("/dashboard/teacher");
    if (session?.role === "student") redirect("/dashboard/student");
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50 font-inter text-slate-900">
      <DeanSidebar />
      <main className="min-h-screen pb-20 font-inter lg:ml-64 lg:pb-0">
        {children}
      </main>
    </div>
  );
}
