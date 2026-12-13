import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import { STUDENTS } from "@/data/mockData";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const classCode = req.nextUrl.searchParams.get("classCode");
  const grade = req.nextUrl.searchParams.get("grade");

  const db = await readSchoolDb();
  const allStudents = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];

  let filtered = allStudents;
  if (classCode) filtered = filtered.filter((s) => s.classCode === classCode);
  if (grade) filtered = filtered.filter((s) => s.grade === grade);

  const ranked = filtered
    .map((s) => {
      const studentExams = db.examResults.filter((r) => r.studentId === s.id);
      const examAvg =
        studentExams.length > 0
          ? studentExams.reduce(
              (acc, r) => acc + (r.totalPoints > 0 ? (r.earnedPoints / r.totalPoints) * 20 : 0),
              0
            ) / studentExams.length
          : s.gpa;

      const combinedScore = Number(((s.gpa * 0.6 + examAvg * 0.4)).toFixed(2));
      // Improvement delta: compare last exam vs previous
      let improvement = 0;
      if (studentExams.length >= 2) {
        const prev = studentExams[studentExams.length - 2];
        const curr = studentExams[studentExams.length - 1];
        const prevPct = prev.totalPoints > 0 ? (prev.earnedPoints / prev.totalPoints) * 100 : 0;
        const currPct = curr.totalPoints > 0 ? (curr.earnedPoints / curr.totalPoints) * 100 : 0;
        improvement = Math.round(currPct - prevPct);
      }

      return {
        studentId: s.id,
        studentName: s.name,
        classCode: s.classCode,
        className: s.className,
        grade: s.grade,
        gpa: s.gpa,
        examAvg: Number(examAvg.toFixed(2)),
        combinedScore,
        attendanceRate: s.attendanceRate,
        improvement,
      };
    })
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      return b.attendanceRate - a.attendanceRate;
    })
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const mostImproved =
    [...ranked].sort((a, b) => b.improvement - a.improvement)[0] ?? null;

  return NextResponse.json({
    ranks: ranked,
    top3: ranked.slice(0, 3),
    top10: ranked.slice(0, 10),
    mostImproved: mostImproved && mostImproved.improvement > 0 ? mostImproved : null,
  });
}
