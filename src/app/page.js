import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  if (session.role === "admin") redirect("/dashboard/admin");
  if (session?.role === "student") redirect("/dashboard/student");
  if (session?.role === "dean") redirect("/dashboard/dean");
  if (session) redirect("/dashboard/teacher");
  redirect("/login");
}