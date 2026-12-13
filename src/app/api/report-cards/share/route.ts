import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import { STUDENTS } from "@/data/mockData";
import type { ReportCardShare } from "@/types/platform";

const createShareSchema = z.object({
  studentId: z.string().min(1),
  termLabel: z.string().default("نوبت اول ۱۴۰۵"),
  pinCode: z.string().optional(),
  expiresInDays: z.number().int().min(1).max(365).default(30),
});

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readSchoolDb();
  return NextResponse.json({ shares: db.reportCardShares ?? [] });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createShareSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "اطلاعات نامعتبر است" }, { status: 400 });
  }

  const db = await readSchoolDb();
  const allStudents = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];
  const student = allStudents.find((s) => s.id === parsed.data.studentId);
  if (!student) {
    return NextResponse.json({ error: "دانش‌آموز یافت نشد" }, { status: 404 });
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const share: ReportCardShare = {
    id: `rcs-${Date.now()}`,
    token,
    studentId: student.id,
    studentName: student.name,
    termLabel: parsed.data.termLabel,
    pinCode: parsed.data.pinCode?.trim() || undefined,
    expiresAt,
    createdById: session.userId,
    createdByName: session.name,
    createdAt: new Date().toISOString(),
    viewCount: 0,
  };

  db.reportCardShares = [share, ...(db.reportCardShares ?? [])];
  await writeSchoolDb(db);

  return NextResponse.json({
    ok: true,
    share,
    shareUrl: `/report-cards/share/${token}`,
  });
}

export async function DELETE(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const db = await readSchoolDb();
  db.reportCardShares = (db.reportCardShares ?? []).filter((s) => s.id !== id);
  await writeSchoolDb(db);
  return NextResponse.json({ ok: true });
}
