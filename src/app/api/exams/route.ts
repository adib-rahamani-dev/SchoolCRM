import { NextResponse } from "next/server";
import { z } from "zod";
import { ONLINE_EXAMS } from "@/data/mockData";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/rosterServer";
import type { OnlineExam } from "@/types/crm";

const createQuestionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["mcq", "essay", "upload"]),
  prompt: z.string().min(2).max(2000),
  options: z.array(z.string().max(400)).optional(),
  correctIndex: z.number().int().min(0).max(10).optional(),
  sampleAnswer: z.string().max(2000).optional(),
  points: z.number().min(0.25).max(100),
});

const createExamSchema = z.object({
  title: z.string().min(2).max(150),
  subject: z.string().min(2).max(80),
  classId: z.string().min(1).max(40),
  className: z.string().min(1).max(40),
  teacherName: z.string().min(2).max(80),
  durationMinutes: z.number().int().min(1).max(300),
  antiCheatStrict: z.boolean().default(true),
  randomizeQuestions: z.boolean().default(true),
  requireFullscreen: z.boolean().default(true),
  requireWebcam: z.boolean().default(false),
  maxTabSwitches: z.number().int().min(1).max(20).default(3),
  questions: z.array(createQuestionSchema).min(1).max(100),
});

const gradeSubmissionSchema = z.object({
  resultId: z.string().min(1),
  finalPoints: z.number().min(0).max(100),
});

export async function GET() {
  const db = await readSchoolDb();
  const exams = [...db.customExams, ...ONLINE_EXAMS];
  return NextResponse.json({
    ok: true,
    exams,
    results: db.examResults,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات تعریف آزمون نامعتبر است." },
        { status: 400 }
      );
    }

    const session = getSessionFromRequest(request);
    const totalPoints = parsed.data.questions.reduce(
      (sum, q) => sum + q.points,
      0
    );

    const newExam: OnlineExam = {
      id: `exm-${Date.now()}`,
      title: parsed.data.title,
      subject: parsed.data.subject,
      classId: parsed.data.classId,
      className: parsed.data.className,
      teacherName:
        session?.ghostMode || session?.isSupervisor
          ? "مدیریت سامانه"
          : parsed.data.teacherName,
      date: "فعال — تعریف‌شده توسط دبیر",
      durationMinutes: parsed.data.durationMinutes,
      totalPoints,
      status: "active",
      antiCheatStrict: parsed.data.antiCheatStrict,
      randomizeQuestions: parsed.data.randomizeQuestions,
      requireFullscreen: parsed.data.requireFullscreen,
      requireWebcam: parsed.data.requireWebcam,
      maxTabSwitches: parsed.data.maxTabSwitches,
      participantsCount: 0,
      questions: parsed.data.questions,
    };

    const db = await readSchoolDb();
    db.customExams = [newExam, ...db.customExams];
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, exam: newExam });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ذخیره آزمون جدید." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const parsed = gradeSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "نمره نهایی نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const idx = db.examResults.findIndex((r) => r.id === parsed.data.resultId);
    if (idx === -1) {
      return NextResponse.json(
        { ok: false, error: "برگه آزمون یافت نشد." },
        { status: 404 }
      );
    }

    db.examResults[idx] = {
      ...db.examResults[idx],
      earnedPoints: parsed.data.finalPoints,
      gradingStatus: "graded",
    };
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, result: db.examResults[idx] });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت نمره نهایی." },
      { status: 500 }
    );
  }
}
