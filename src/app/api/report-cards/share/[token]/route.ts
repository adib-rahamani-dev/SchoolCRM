import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { STUDENTS } from "@/data/mockData";
const formatJalali = () => new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { pin?: string };

  const db = await readSchoolDb();
  const shareIdx = (db.reportCardShares ?? []).findIndex((s) => s.token === token);
  if (shareIdx === -1) {
    return NextResponse.json({ error: "لینک کارنامه معتبر نیست" }, { status: 404 });
  }

  const share = db.reportCardShares![shareIdx];
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: "اعتبار این لینک به پایان رسیده است" }, { status: 410 });
  }

  if (share.pinCode && body.pin?.trim() !== share.pinCode) {
    return NextResponse.json({ requiresPin: true, error: "کد تایید الزامی یا نادرست است" }, { status: 401 });
  }

  // Record live read receipt
  const viewedAt = formatJalali();
  db.reportCardShares![shareIdx] = {
    ...share,
    viewedAt,
    viewCount: (share.viewCount || 0) + 1,
  };
  await writeSchoolDb(db);

  const allStudents = [
    ...STUDENTS.filter((s) => !db.deletedStudentIds.includes(s.id)).map((s) => ({
      ...s,
      ...(db.studentOverrides[s.id] ?? {}),
    })),
    ...db.customStudents.filter((s) => !db.deletedStudentIds.includes(s.id)),
  ];
  const student = allStudents.find((s) => s.id === share.studentId);

  const examResults = db.examResults
    .filter((r) => r.studentId === share.studentId)
    .map((r) => ({
      examTitle: r.examTitle,
      subject: r.subject,
      earnedPoints: r.earnedPoints,
      totalPoints: r.totalPoints,
      submittedAt: r.submittedAt,
    }));

  const manualScores = db.studentScores
    .filter((s) => s.studentId === share.studentId)
    .map((s) => {
      const subj = db.subjects.find((sub) => sub.id === s.subjectId);
      const rec = s as unknown as Record<string, unknown>;
      return {
        subjectTitle: subj?.title || s.subjectId,
        title: String(rec.title ?? "ارزیابی"),
        score: Number(rec.score ?? 0),
        maxScore: Number(rec.maxScore ?? 20),
        term: s.term,
      };
    });

  return NextResponse.json({
    ok: true,
    share: db.reportCardShares![shareIdx],
    student: student
      ? {
          name: student.name,
          studentCode: student.studentCode,
          className: student.className,
          grade: student.grade,
          gpa: student.gpa,
          attendanceRate: student.attendanceRate,
          disciplineScore: student.disciplineScore,
        }
      : null,
    examResults,
    manualScores,
    schoolName: db.schoolSettings?.schoolName || "مدرسه هوشمند",
  });
}
