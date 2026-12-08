import { NextResponse } from "next/server";
import { fromArrayBuffer, loadWorkbook } from "@office-kit/xlsx/io";
import { getSheetByIndex } from "@office-kit/xlsx/workbook";
import { iterRows } from "@office-kit/xlsx/worksheet";
import { getCellDisplayText } from "@office-kit/xlsx/styles";

import pool from "@/config/db.config";
import { getAdminSession } from "@/lib/adminAuth";
import {
  createManagedUser,
  normalizeBulkUsers,
} from "@/lib/adminUserService";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function unauthorized() {
  return NextResponse.json({ error: "Admin sign-in is required." }, { status: 401 });
}

function readRecords(workbook, sheet, requiredHeaders, label) {
  if (!sheet) throw new Error(`The workbook needs a ${label} sheet.`);
  const rows = Array.from(iterRows(sheet), (row) =>
    row.map((cell) => cell ? String(getCellDisplayText(workbook, cell) ?? "").trim() : "")
  );
  const headerRow = rows.findIndex((row) => row.some(Boolean));
  if (headerRow < 0) return [];

  const headers = rows[headerRow].map((header) => header.toLowerCase());
  const missing = requiredHeaders.filter((header) => !headers.includes(header.toLowerCase()));
  if (missing.length) {
    throw new Error(`${label} sheet is missing columns: ${missing.join(", ")}.`);
  }

  const column = Object.fromEntries(
    headers.map((header, index) => [header, index])
  );
  return rows.slice(headerRow + 1).flatMap((row, index) => {
    if (!row.some(Boolean)) return [];
    return [{
      excelRow: headerRow + index + 2,
      get: (name) => row[column[name.toLowerCase()]] ?? "",
    }];
  });
}

export async function POST(request) {
  const admin = await getAdminSession();
  if (!admin) return unauthorized();

  const formData = await request.formData();
  const file = formData.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json({ error: "Choose an Excel workbook to import." }, { status: 400 });
  }
  if (!file.name?.toLowerCase().endsWith(".xlsx")) {
    return NextResponse.json({ error: "Only .xlsx workbooks are supported." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "Workbook must be non-empty and no larger than 10 MB." }, { status: 400 });
  }

  let users;
  try {
    const workbook = await loadWorkbook(fromArrayBuffer(await file.arrayBuffer()));
    const userRows = readRecords(
      workbook,
      getSheetByIndex(workbook, 0),
      ["Role", "Name", "Email", "Password", "Department Code"],
      "Users"
    );
    const assignmentRows = readRecords(
      workbook,
      getSheetByIndex(workbook, 1),
      ["User Email", "Course Code", "Semester", "Section", "Academic Year"],
      "Assignments"
    );
    users = normalizeBulkUsers(userRows, assignmentRows);
  } catch (error) {
    return NextResponse.json({ error: error.message || "The workbook could not be read." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const { user, excelRow } of users) {
      try {
        await createManagedUser(client, user);
      } catch (error) {
        if (error?.code === "23505") {
          throw new Error(`Users row ${excelRow}: email, employee ID, or roll number already exists.`);
        }
        throw new Error(`Users row ${excelRow}: ${error.message}`);
      }
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, imported: users.length }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error?.code) console.error("Admin Excel import failed:", error);
    return NextResponse.json({ error: error.message || "Workbook import failed; no users were imported." }, { status: 400 });
  } finally {
    client.release();
  }
}
