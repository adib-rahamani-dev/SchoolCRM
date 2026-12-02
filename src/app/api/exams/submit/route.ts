import { NextResponse } from "next/server";
import { ONLINE_EXAMS } from "@/data/mockData";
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
      submittedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "خطای سرور هنگام تصحیح آزمون." },
      { status: 500 }
    );
  }
}
