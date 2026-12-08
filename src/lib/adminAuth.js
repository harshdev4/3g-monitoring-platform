import { cookies } from "next/headers";

import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

export async function getAdminSession() {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(
    cookieStore.get(SESSION_COOKIE)?.value
  );
  return session?.role === "admin" ? session : null;
}
