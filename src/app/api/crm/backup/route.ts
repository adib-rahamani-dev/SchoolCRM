import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { readSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";

export async function GET(request: Request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/schoolcrm_session=([^;]+)/);
  const session = match?.[1]
    ? verifySessionToken(decodeURIComponent(match[1]))
    : null;

  if (!session || (session.role !== "admin" && session.role !== "deputy")) {
    return NextResponse.json(
      { ok: false, error: "دسترسی پشتیبان‌گیری فقط برای مدیر یا معاون مجاز است." },
      { status: 403 }
    );
  }

  const db = await readSchoolDb();
  let liveAttendance: unknown[] = [];
  try {
    const dataDir = process.env.VERCEL
      ? "/tmp/schoolcrm-data"
      : path.join(process.cwd(), ".data");
    const raw = await fs.readFile(
      path.join(dataDir, "live-attendance.json"),
      "utf8"
    );
    liveAttendance = JSON.parse(raw);
  } catch {
    liveAttendance = [];
  }

  // Strip passwordHashes from downloadable backup for safety
  const safeDb = {
    exportedAt: new Date().toISOString(),
    schoolSettings: db.schoolSettings,
    subjects: db.subjects,
    customExams: db.customExams,
    examResults: db.examResults,
    studentScores: db.studentScores,
    parentAlerts: db.parentAlerts,
    announcements: db.announcements,
    scheduleSlots: db.scheduleSlots,
    assignments: db.assignments,
    staffOverrides: db.staffOverrides,
    customStaff: db.customStaff,
    studentOverrides: db.studentOverrides,
    customStudents: db.customStudents,
    classOverrides: db.classOverrides,
    customClasses: db.customClasses,
    liveAttendance,
  };

  return new NextResponse(JSON.stringify(safeDb, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="schoolcrm-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}
