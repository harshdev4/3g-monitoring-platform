import pool from "@/config/db.config";

import { getSessionFromToken, SESSION_COOKIE } from "./auth.js";

export async function getActiveSessionFromToken(token) {
  const session = getSessionFromToken(token);
  if (!session) return null;

  const result = await pool.query(
    `SELECT 1
     FROM public.users
     WHERE LOWER(mail_id) = LOWER($1)
       AND role = $2
       AND is_active = TRUE
     LIMIT 1`,
    [session.email, session.role]
  );
  return result.rowCount ? session : null;
}

export async function getActiveTeacherEmailFromSession(token) {
  const session = await getActiveSessionFromToken(token);
  return session?.role === "teacher" ? session.email : null;
}

export { SESSION_COOKIE };
