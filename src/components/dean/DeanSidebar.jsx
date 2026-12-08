"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FileBarChart2,
  LayoutDashboard,
  Users,
} from "lucide-react";

const menuItems = [
  { label: "Overview", shortLabel: "Home", icon: LayoutDashboard, href: "#overview" },
  { label: "Student Records", shortLabel: "Students", icon: Users, href: "#students" },
  { label: "Analytics", shortLabel: "Charts", icon: BarChart3, href: "#analytics" },
  { label: "Reports", shortLabel: "Reports", icon: FileBarChart2, href: "#reports" },
];

export default function DeanSidebar() {
  const pathname = usePathname();

  return (
    <>
      <aside className="fixed left-0 top-0 z-50 hidden h-screen w-64 border-r border-slate-800 bg-[#142844] px-5 py-7 text-white lg:block">
        <div className="mb-8">
          <Link
            href="/dashboard/dean"
            className="font-inter text-3xl font-semibold tracking-tight text-white no-underline"
          >
            3G
          </Link>
          <p className="mt-1 font-inter text-[10px] text-[#B8C7DD]">
            Student Success &amp; Talent Tracking
          </p>
        </div>

        <p className="mb-3 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9AAEC8]">
          Dean workspace
        </p>
        <nav aria-label="Dean dashboard">
          <ul>
            {menuItems.map((item, index) => {
              const Icon = item.icon;
              const active = pathname === "/dashboard/dean" && index === 0;
              return (
                <li className="pb-0.5" key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs transition-colors ${
                      active
                        ? "bg-[#294568] font-medium text-white"
                        : "text-[#B8C7DD] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.8} className="shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <p className="absolute inset-x-6 bottom-6 text-[10px] text-[#8297B3]">
          Academic oversight
        </p>
      </aside>

      <nav
        aria-label="Dean dashboard"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#E5EAF1] bg-white lg:hidden"
      >
        <div className="grid h-16 grid-cols-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-w-0 flex-col items-center justify-center gap-1 text-[#60708A] transition-colors hover:text-[#2563EB]"
              >
                <Icon size={17} strokeWidth={1.7} />
                <span className="max-w-full truncate text-[8px] font-medium">
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
