import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb } from "@/lib/db";
import { requireSession } from "@/lib/rbac";
import { SCHOOL_CLASSES, STAFF_MEMBERS, STUDENTS } from "@/data/mockData";

export async function GET(req: NextRequest) {
  const auth = requireSession(req, ["admin", "deputy"]);
  if (!auth.ok) return auth.response;

  const db = await readSchoolDb();
  const students = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];

  const classes = [
    ...SCHOOL_CLASSES.filter((c) => !db.deletedClassIds.includes(c.id)),
    ...db.customClasses.filter((c) => !db.deletedClassIds.includes(c.id)),
  ];

  const teachers = [
    ...STAFF_MEMBERS.filter((m) => m.role === "teacher" && !db.deletedStaffIds.includes(m.id)),
    ...db.customStaff.filter((m) => m.role === "teacher" && !db.deletedStaffIds.includes(m.id)),
  ];

  const avgAttendance =
    students.length > 0
      ? Math.round(students.reduce((a, s) => a + s.attendanceRate, 0) / students.length)
      : 0;

  const examResults = db.examResults ?? [];
  const examAvgPct =
    examResults.length > 0
      ? Math.round(
          examResults.reduce(
            (a, r) => a + (r.totalPoints > 0 ? (r.earnedPoints / r.totalPoints) * 100 : 0),
            0
          ) / examResults.length
        )
      : 0;

  const payments = db.tuitionPayments ?? [];
  const collectedAmount = payments
    .filter((p) => p.status === "approved")
    .reduce((a, p) => a + p.amount, 0);
  const pendingAmount = payments
    .filter((p) => p.status === "pending_review")
    .reduce((a, p) => a + p.amount, 0);

  const openTickets = (db.tickets ?? []).filter((t) => t.status !== "closed").length;

  // At-Risk Students
  const atRiskStudents = students
    .map((s) => {
      const reasons: string[] = [];
      if (s.attendanceRate < 85) reasons.push(`نرخ حضور پایین (${s.attendanceRate}%)`);
      if (s.gpa < 14) reasons.push(`معدل پایین (${s.gpa})`);
      if (s.tuitionStatus === "overdue") reasons.push("شهریه معوق");
      const flaggedExams = examResults.filter(
        (r) => r.studentId === s.id && (r.tabSwitchCount ?? 0) >= 3
      ).length;
      if (flaggedExams > 0) reasons.push(`${flaggedExams} هشدار تقلب در آزمون`);
      return { ...s, reasons };
    })
    .filter((s) => s.reasons.length > 0);

  // Teacher Matrix
  const teacherMatrix = teachers.map((t) => {
    const tClasses = classes.filter((c) => c.homeroomTeacher === t.name);
    const avgClassAttendance =
      tClasses.length > 0
        ? Math.round(tClasses.reduce((a, c) => a + c.attendanceRate, 0) / tClasses.length)
        : 95;
    return {
      id: t.id,
      name: t.name,
      department: t.department,
      classCount: tClasses.length,
      avgClassAttendance,
    };
  });

  // Anti-cheat incidents
  const antiCheatIncidents = examResults
    .filter((r) => (r.tabSwitchCount ?? 0) > 0 || (r.fullscreenExitCount ?? 0) > 0)
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      examTitle: r.examTitle,
      studentName: r.studentName || r.studentId,
      classCode: r.classCode || "-",
      tabSwitchCount: r.tabSwitchCount ?? 0,
      fullscreenExitCount: r.fullscreenExitCount ?? 0,
      submittedAt: r.submittedAt,
    }));

  return NextResponse.json({
    kpis: {
      totalStudents: students.length,
      avgAttendance,
      examAvgPct,
      collectedAmount,
      pendingAmount,
      openTickets,
      aiSessionsCount: (db.aiStudySessions ?? []).length,
    },
    atRiskStudents,
    teacherMatrix,
    antiCheatIncidents,
  });
}
