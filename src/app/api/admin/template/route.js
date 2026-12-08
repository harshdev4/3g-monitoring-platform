import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/adminAuth";

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Admin sign-in is required." }, { status: 401 });
  }

  try {
    const [
      { createWorkbook, addWorksheet },
      { appendRow },
      { workbookToBytes },
    ] = await Promise.all([
      import("@office-kit/xlsx/workbook"),
      import("@office-kit/xlsx/worksheet"),
      import("@office-kit/xlsx/io"),
    ]);

    const workbook = createWorkbook();
    const users = addWorksheet(workbook, "Users");
    const assignments = addWorksheet(workbook, "Assignments");

    appendRow(users, [
      "Role",
      "Name",
      "Email",
      "Password",
      "Phone",
      "Prefix",
      "Employee ID",
      "Roll Number",
      "Department Code",
      "Program Name",
      "Designation",
      "Semester",
      "Section",
      "Academic Year",
    ]);
    appendRow(assignments, [
      "User Email",
      "Course Code",
      "Semester",
      "Section",
      "Academic Year",
    ]);

    const bytes = await workbookToBytes(workbook);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="admin-users-template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Admin workbook template generation failed:", error);
    return NextResponse.json(
      { error: "Unable to generate the Excel template." },
      { status: 500 }
    );
  }
}
