import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import { STUDENTS } from "@/data/mockData";
import type { AiCounselingPlan } from "@/types/platform";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const studentId = req.nextUrl.searchParams.get("studentId") || session.userId;
  if (session.role === "student" && studentId !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readSchoolDb();
  const plans = (db.aiCounselingPlans ?? []).filter((p) => p.studentId === studentId);
  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    studentId?: string;
    weekLabel?: string;
    toggleGoal?: { planId: string; goalId: string };
  };

  const db = await readSchoolDb();

  if (body.toggleGoal) {
    const { planId, goalId } = body.toggleGoal;
    db.aiCounselingPlans = (db.aiCounselingPlans ?? []).map((p) => {
      if (p.id !== planId) return p;
      return {
        ...p,
        goals: p.goals.map((g) =>
          g.id === goalId ? { ...g, completed: !g.completed } : g
        ),
      };
    });
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  }

  const targetStudentId =
    session.role === "student" ? session.userId : body.studentId || session.userId;

  const allStudents = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];
  const student = allStudents.find((s) => s.id === targetStudentId);
  const studentName = student?.name || session.name;

  // Analyze real exam results
  const results = db.examResults.filter((r) => r.studentId === targetStudentId);
  const subjectStats = new Map<string, { earned: number; total: number }>();
  for (const r of results) {
    const prev = subjectStats.get(r.subject) ?? { earned: 0, total: 0 };
    subjectStats.set(r.subject, {
      earned: prev.earned + r.earnedPoints,
      total: prev.total + r.totalPoints,
    });
  }

  const weakSubjects: string[] = [];
  for (const [subj, stat] of subjectStats.entries()) {
    const pct = stat.total > 0 ? (stat.earned / stat.total) * 100 : 100;
    if (pct < 70) weakSubjects.push(subj);
  }
  if (weakSubjects.length === 0) {
    weakSubjects.push("ریاضی ۱", "فیزیک ۱");
  }

  // Analyze attendance
  const sheets = (db.manualAttendanceSheets ?? []).filter(
    (s) => !student || s.classId === student.classId
  );
  let presentCount = 0;
  let absentCount = 0;
  for (const s of sheets) {
    const rec = s.records.find((r) => r.studentId === targetStudentId);
    if (rec?.status === "present") presentCount++;
    else if (rec?.status === "absent_unexcused" || rec?.status === "absent_excused") absentCount++;
  }
  const attendanceSummary =
    sheets.length > 0
      ? `حضور: ${presentCount} جلسه | غیبت: ${absentCount} جلسه`
      : `نرخ حضور ثبت‌شده: ${student?.attendanceRate ?? 96}%`;

  const days = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه"];
  const dailySchedule = days.map((day, idx) => ({
    day,
    blocks: [
      {
        time: "۱۶:۰۰ - ۱۶:۴۵",
        subject: weakSubjects[idx % weakSubjects.length],
        task: "مرور جزوه و حل ۱۰ تمرین تشریحی",
        durationMin: 45,
      },
      {
        time: "۱۷:۰۰ - ۱۷:۴۵",
        subject: weakSubjects[(idx + 1) % weakSubjects.length],
        task: "تست‌زنی زمان‌دار و تحلیل پاسخ‌ها",
        durationMin: 45,
      },
    ],
  }));

  const newPlan: AiCounselingPlan = {
    id: `plan-${Date.now()}`,
    studentId: targetStudentId,
    studentName,
    weekLabel: body.weekLabel || "برنامه هفتگی هوشمند",
    weakSubjects,
    attendanceSummary,
    dailySchedule,
    goals: [
      { id: "g-1", text: `تسلط بر مباحث پایه درس ${weakSubjects[0]}`, completed: false },
      { id: "g-2", text: "تکمیل حداقل ۲ آزمون تمرینی در هفته", completed: false },
      { id: "g-3", text: "حضور منظم در تمامی زنگ‌های آنلاین", completed: false },
    ],
    counselorNote: `بر اساس تحلیل ${results.length} آزمون و وضعیت حضور، تمرکز ویژه روی ${weakSubjects.join(" و ")} پیشنهاد می‌شود.`,
    createdAt: new Date().toISOString(),
  };

  db.aiCounselingPlans = [newPlan, ...(db.aiCounselingPlans ?? [])].slice(0, 100);
  await writeSchoolDb(db);

  return NextResponse.json({ ok: true, plan: newPlan });
}
