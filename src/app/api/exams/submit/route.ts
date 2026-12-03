import { NextResponse } from "next/server";
import { ONLINE_EXAMS } from "@/data/mockData";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { examSubmissionSchema } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = examSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "فرمت پاسخ‌نامه نامعتبر است." },
        { status: 400 }
      );
    }

    const { examId, answers, tabSwitchCount, durationSeconds } = parsed.data;
    const exam = ONLINE_EXAMS.find((item) => item.id === examId);

    if (!exam) {
      return NextResponse.json({ error: "آزمون یافت نشد." }, { status: 404 });
    }

    let earnedPoints = 0;
    let correctCount = 0;

    for (const question of exam.questions) {
      if (answers[question.id] === question.correctIndex) {
        earnedPoints += question.points;
        correctCount += 1;
      }
    }

    const flaggedForReview = exam.antiCheatStrict && tabSwitchCount >= 3;
    const submittedAt = new Date().toISOString();

    const db = await readSchoolDb();
    db.examResults = [
      {
        id: `res-${Date.now()}`,
        examId: exam.id,
        examTitle: exam.title,
        subject: exam.subject,
        studentId: parsed.data.studentId,
        earnedPoints,
        totalPoints: exam.totalPoints,
        submittedAt,
      },
      ...db.examResults,
    ].slice(0, 500);
    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      examId,
      earnedPoints,
      totalPoints: exam.totalPoints,
      correctCount,
      totalQuestions: exam.questions.length,
      tabSwitchCount,
      durationSeconds,
      flaggedForReview,
      submittedAt,
    });
  } catch {
    return NextResponse.json(
      { error: "خطای سرور هنگام تصحیح آزمون." },
      { status: 500 }
    );
  }
}
