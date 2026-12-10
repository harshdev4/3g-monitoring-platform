import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowUpRight, UserRound } from "lucide-react";

import pool from "@/config/db.config";
import DeanDashboard from "@/components/dean/DeanDashboard";
import DeanProfileMenu from "@/components/dean/DeanProfileMenu";
import { getActiveSessionFromToken, SESSION_COOKIE } from "@/lib/sessionGuard";

function initials(name = "") {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "D"
  );
}

export default async function DeanDashboardPage() {
  const cookieStore = await cookies();
  const session = await getActiveSessionFromToken(
    cookieStore.get(SESSION_COOKIE)?.value
  );

  if (session?.role !== "dean") redirect("/login");

  const { rows } = await pool.query(
    `SELECT name, prefix
     FROM public.users
     WHERE LOWER(mail_id) = LOWER($1)
       AND role = 'dean'
     LIMIT 1`,
    [session.email]
  );
  const dean = rows[0] && {
    ...rows[0],
    displayName: [rows[0].prefix, rows[0].name].filter(Boolean).join(" "),
  };
  if (!dean) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-5 py-3 backdrop-blur sm:px-8">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-700">3G · Dean workspace</p>
          <p className="mt-0.5 hidden text-[11px] text-slate-500 sm:block">Student Success &amp; Talent Tracking</p>
        </div>
        <DeanProfileMenu name={dean.displayName} initials={initials(dean.displayName)} />
      </header>

      <div id="overview" className="mx-auto max-w-[1680px] px-4 py-6 sm:px-8 sm:py-8 xl:px-10">
        <section className="mb-8 flex flex-col justify-between gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-700">Academic performance</p>
          <h1 className="text-2xl font-semibold leading-tight tracking-tight text-slate-950 lg:text-[30px]">
            Academic overview
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Review student performance, attendance, and follow-up actions across programs.
          </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:min-w-[270px]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700"><UserRound size={18} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Signed in as</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{dean.displayName}</p>
            </div>
            <ArrowUpRight size={15} className="text-slate-400" aria-hidden="true" />
          </div>
        </section>

        <DeanDashboard />
      </div>
    </div>
  );
}
