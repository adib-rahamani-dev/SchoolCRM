import { NextRequest, NextResponse } from "next/server";
import { authenticateAiAgentRequest } from "@/lib/aiAgentAuth";
import { readSchoolDb } from "@/lib/db";
import { SCHOOL_CLASSES, SCHEDULE_SLOTS, STUDENTS } from "@/data/mockData";

export async function GET(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const studentId = req.nextUrl.searchParams.get("studentId")?.trim();
  if (!studentId) {
    return NextResponse.json({ error: "studentId query parameter is required" }, { status: 400 });
  }

  // If session-authenticated as a student, only allow own context
  if (
    auth.mode === "session" &&
    auth.session?.role === "student" &&
    auth.session.userId !== studentId
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readSchoolDb();
  const allStudents = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];

  const student = allStudents.find((s) => s.id === studentId || s.studentCode === studentId);
  if (!student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const allClasses = [
    ...SCHOOL_CLASSES.filter((c) => !db.deletedClassIds.includes(c.id)).map((c) => ({
      ...c,
      ...(db.classOverrides[c.id] ?? {}),
    })),
    ...db.customClasses.filter((c) => !db.deletedClassIds.includes(c.id)),
  ];
  const enrolledClass = allClasses.find((c) => c.id === student.classId || c.code === student.classCode);

  const schedule = (db.scheduleSlots ?? SCHEDULE_SLOTS).filter(
    (slot) => slot.classId === student.classId
  );

  const examScores = db.examResults
    .filter((r) => r.studentId === student.id)
    .slice(-15)
    .map((r) => ({
      examId: r.examId,
      examTitle: r.examTitle,
      subject: r.subject,
      earnedPoints: r.earnedPoints,
      totalPoints: r.totalPoints,
      percentage: r.totalPoints > 0 ? Math.round((r.earnedPoints / r.totalPoints) * 100) : 0,
      submittedAt: r.submittedAt,
    }));

  const manualGrades = db.studentScores
    .filter((s) => s.studentId === student.id)
    .slice(-20)
    .map((s) => {
      const rec = s as unknown as Record<string, unknown>;
      return {
        subjectId: s.subjectId,
        score: Number(rec.score ?? 0),
        maxScore: Number(rec.maxScore ?? 20),
        term: s.term,
        title: String(rec.title ?? "ارزیابی"),
      };
    });

  const recentAttendance = (db.manualAttendanceSheets ?? [])
    .filter((sheet) => sheet.classId === student.classId)
    .slice(-15)
    .map((sheet) => {
      const rec = sheet.records.find((r) => r.studentId === student.id);
      return {
        date: sheet.persianDate || sheet.sessionDate,
        period: sheet.period,
        subject: sheet.subject,
        status: rec?.status ?? "unknown",
        lateMinutes: rec?.lateMinutes,
      };
    });

  const studyGoals = (db.aiCounselingPlans ?? [])
    .filter((p) => p.studentId === student.id)
    .slice(-2)
    .flatMap((p) => p.goals);

  return NextResponse.json({
    student: {
      id: student.id,
      studentCode: student.studentCode,
      name: student.name,
      grade: student.grade,
      classCode: student.classCode,
      className: student.className,
      gpa: student.gpa,
      attendanceRate: student.attendanceRate,
    },
    enrolledClass: enrolledClass
      ? {
          id: enrolledClass.id,
          code: enrolledClass.code,
          title: enrolledClass.title,
          homeroomTeacher: enrolledClass.homeroomTeacher,
        }
      : null,
    upcomingSchedule: schedule,
    examScores,
    manualGrades,
    recentAttendance,
    studyGoals,
  });
}
