import { NextResponse } from "next/server";
import { z } from "zod";
import { ONLINE_EXAMS } from "@/data/mockData";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";

const submitPayloadSchema = z.object({
  examId: z.string().min(1).max(60),
  studentId: z.string().min(1).max(60),
  studentName: z.string().max(100).optional(),
  answers: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
  essayAnswers: z.record(z.string(), z.string().max(5000)).default({}),
  uploadedFiles: z
    .record(
      z.string(),
      z.object({
        fileName: z.string().max(150),
        sizeKb: z.number().min(0).max(10240),
        dataUrl: z.string().max(2_500_000).optional(),
      })
    )
    .default({}),
  tabSwitchCount: z.number().int().min(0).max(100).default(0),
  fullscreenExitCount: z.number().int().min(0).max(100).default(0),
  proctorSnapshots: z
    .array(
      z.object({
        capturedAt: z.string(),
        dataUrl: z.string().max(400_000),
      })
    )
    .max(12)
    .default([]),
  durationSeconds: z.number().int().min(0).max(18000).default(0),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = submitPayloadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "فرمت پاسخ‌نامه نامعتبر است." },
        { status: 400 }
      );
    }

    const {
      examId,
      answers,
      essayAnswers,
      uploadedFiles,
      tabSwitchCount,
      fullscreenExitCount,
    } = parsed.data;

    const db = await readSchoolDb();
    const allExams = [...db.customExams, ...ONLINE_EXAMS];
    const exam = allExams.find((item) => item.id === examId);

    if (!exam) {
      return NextResponse.json({ error: "آزمون یافت نشد." }, { status: 404 });
    }

    let earnedPoints = 0;
    let correctCount = 0;
    let mcqTotalCount = 0;
    let hasManualQuestions = false;

    for (const question of exam.questions) {
      const qType = question.type || "mcq";
      if (qType === "mcq") {
        mcqTotalCount += 1;
        if (answers[question.id] === question.correctIndex) {
          earnedPoints += question.points;
          correctCount += 1;
        }
      } else {
        hasManualQuestions = true;
      }
    }

    const maxAllowed = exam.maxTabSwitches ?? 3;
    const totalViolations = tabSwitchCount + fullscreenExitCount;
    const flaggedForReview =
      exam.antiCheatStrict && totalViolations >= maxAllowed;

    const submittedAt = new Date().toISOString();
    const gradingStatus = hasManualQuestions ? "pending_manual" : "auto_graded";

    const stored = {
      id: `res-${Date.now()}`,
      examId: exam.id,
      examTitle: exam.title,
      subject: exam.subject,
      studentId: parsed.data.studentId,
      studentName: parsed.data.studentName,
      earnedPoints,
      totalPoints: exam.totalPoints,
      mcqAnswers: answers,
      essayAnswers,
      uploadedFiles,
      tabSwitchCount,
      fullscreenExitCount,
      proctorSnapshots: parsed.data.proctorSnapshots,
      flaggedForReview,
      gradingStatus: gradingStatus as "auto_graded" | "pending_manual",
      submittedAt,
    };

    db.examResults = [stored, ...db.examResults].slice(0, 500);
    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      examId,
      earnedPoints,
      totalPoints: exam.totalPoints,
      correctCount,
      totalQuestions: mcqTotalCount || exam.questions.length,
      hasManualQuestions,
      gradingStatus,
      tabSwitchCount,
      fullscreenExitCount,
      proctorSnapshots: parsed.data.proctorSnapshots,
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
