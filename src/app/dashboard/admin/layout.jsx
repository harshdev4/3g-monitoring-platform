import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE, getActiveSessionFromToken } from "@/lib/sessionGuard";

export default async function AdminDashboardLayout({ children }) {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(
    cookieStore.get(SESSION_COOKIE)?.value
  );

  if (session?.role !== "admin") {
    if (session?.role === "dean") redirect("/dashboard/dean");
    if (session?.role === "teacher") redirect("/dashboard/teacher");
    if (session?.role === "student") redirect("/dashboard/student");
    redirect("/login");
  }

  return <div className="min-h-screen bg-[#F5F8FC]">{children}</div>;
}
