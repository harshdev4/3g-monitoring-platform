import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import pool from "@/config/db.config";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

export async function GET() {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(
    cookieStore.get(SESSION_COOKIE)?.value
  );
  if (!["admin", "dean", "teacher"].includes(session?.role)) {
    return NextResponse.json({ error: "Sign-in is required." }, { status: 401 });
  }

  try {
    const [assessmentTypes, settings] = await Promise.all([
      pool.query(
        `SELECT type, label
         FROM public.assessment_types
         ORDER BY CASE type
           WHEN 'pre-mse' THEN 1
           WHEN 'mse-1' THEN 2
           WHEN 'mse-2' THEN 3
           WHEN 'ese' THEN 4
           ELSE 5
         END, label, type`
      ),
      pool.query(
        `SELECT setting_value
         FROM public.app_settings
         WHERE setting_key = 'three_g_top_rank_limit'`
      ),
    ]);

    if (!settings.rows[0]) {
      throw new Error("The 3G top-rank setting is missing from the database.");
    }

    return NextResponse.json({
      assessmentTypes: assessmentTypes.rows,
      threeGTopRankLimit: settings.rows[0].setting_value,
    });
  } catch (error) {
    console.error("Assessment configuration fetch failed:", error);
    return NextResponse.json(
      { error: "Unable to load assessment configuration." },
      { status: 500 }
    );
  }
}
