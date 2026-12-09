import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb, type StoredExamResult } from "@/lib/db";
import {
  appendDbAuditLog,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  resolveExamsList,
  resolveStudentsList,
} from "@/lib/rosterServer";

const telemetryEventSchema = z.object({
  type: z.enum([
    "exam_started",
    "tab_switch",
    "window_blur",
    "fullscreen_exit",
    "copy_attempt",
    "paste_attempt",
    "context_menu",
    "devtools_shortcut",
    "print_screen",
    "webcam_snapshot",
    "webcam_lost",
    "auto_submit_violation",
    "exam_submitted",
  ]),
  at: z.string().max(60),
  tehranTime: z.string().max(40),
  detail: z.string().max(250).optional(),
});

const submitPayloadSchema = z.object({
  examId: z.string().min(1).max(60),
  attemptId: z.string().max(80).optional(),
  studentId: z.string().min(1).max(60).optional(),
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
  tabSwitchCount: z.number().int().min(0).max(200).default(0),
  fullscreenExitCount: z.number().int().min(0).max(200).default(0),
  proctorSnapshots: z
    .array(
      z.object({
        capturedAt: z.string(),
        dataUrl: z.string().max(400_000),
      })
    )
    .max(12)
    .default([]),
  telemetryLogs: z.array(telemetryEventSchema).max(200).default([]),
  deviceInfo: z.string().max(200).optional(),
  durationSeconds: z.number().int().min(0).max(18000).default(0),
});

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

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
      attemptId,
      answers,
      essayAnswers,
      uploadedFiles,
      tabSwitchCount,
      fullscreenExitCount,
      telemetryLogs,
      deviceInfo,
      durationSeconds,
    } = parsed.data;

    const db = await readSchoolDb();
    const allExams = resolveExamsList(db);
    const exam = allExams.find((item) => item.id === examId);

    if (!exam) {
      return NextResponse.json({ error: "آزمون یافت نشد." }, { status: 404 });
    }

    // Enforce deadline with 2-minute grace period for auto-submissions
    const nowMs = Date.now();
    if (exam.endsAt) {
      const endMs = new Date(exam.endsAt).getTime();
      if (!Number.isNaN(endMs) && nowMs > endMs + 120_000) {
        return NextResponse.json(
          { error: "مهلت ارسال پاسخ‌نامه این آزمون به پایان رسیده است." },
          { status: 403 }
        );
      }
    }

    const students = resolveStudentsList(db);
    const effectiveStudentId =
      session.role === "student"
        ? session.userId
        : parsed.data.studentId || session.userId;
    const studentObj = students.find((s) => s.id === effectiveStudentId);

    const realStudentName =
      studentObj?.name ||
      (session.role === "student" ? session.name : parsed.data.studentName || session.name);
    const realClassCode =
      studentObj?.classCode || session.classCode || exam.className;
    const realClassName =
      studentObj?.className || studentObj?.classCode || exam.className;

    // Duplicate attempt protection
    if (
      session.role === "student" &&
      !session.ghostMode &&
      !exam.allowMultipleAttempts &&
      db.examResults.some(
        (r) => r.examId === exam.id && r.studentId === effectiveStudentId
      )
    ) {
      return NextResponse.json(
        { error: "پاسخ‌نامه شما قبلاً برای این آزمون ثبت شده است." },
        { status: 409 }
      );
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
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);

    if (!session.ghostMode && !session.isSupervisor) {
      const stored: StoredExamResult = {
        id: `res-${Date.now()}`,
        examId: exam.id,
        examTitle: exam.title,
        subject: exam.subject,
        studentId: effectiveStudentId,
        studentName: realStudentName,
        classCode: realClassCode,
        className: realClassName,
        earnedPoints,
        totalPoints: exam.totalPoints,
        durationSeconds,
        mcqAnswers: answers,
        essayAnswers,
        uploadedFiles,
        tabSwitchCount,
        fullscreenExitCount,
        proctorSnapshots: parsed.data.proctorSnapshots,
        telemetryLogs,
        deviceInfo: deviceInfo || userAgent,
        ip,
        flaggedForReview,
        gradingStatus: gradingStatus as "auto_graded" | "pending_manual",
        submittedAt,
      };

      db.examResults = [stored, ...db.examResults].slice(0, 800);

      // Mark attempt session as submitted
      if (db.examAttemptSessions) {
        db.examAttemptSessions = db.examAttemptSessions.map((a) =>
          a.id === attemptId ||
          (a.examId === exam.id && a.studentId === effectiveStudentId)
            ? { ...a, status: "submitted" as const }
            : a
        );
      }

      appendDbAuditLog(
        db,
        session,
        flaggedForReview
          ? "ثبت آزمون با هشدار تقلب"
          : "ثبت نهایی برگه آزمون",
        `${realStudentName} (کلاس ${realClassCode}) آزمون «${exam.title}» را ثبت کرد — نمره اولیه: ${earnedPoints}/${exam.totalPoints} • خروج تب: ${tabSwitchCount} • خروج تمام‌صفحه: ${fullscreenExitCount}`,
        flaggedForReview ? "critical" : "info",
        ip,
        {
          actorId: effectiveStudentId,
          actorName: realStudentName,
          targetUserId: effectiveStudentId,
          category: "exam",
          userAgent,
        }
      );

      await writeSchoolDb(db);
    }

    return NextResponse.json({
      ok: true,
      examId,
      studentName: realStudentName,
      classCode: realClassCode,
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
