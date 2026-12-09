import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  computeEffectiveExamStatus,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveExamsList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { formatTehranDateTime } from "@/lib/tehranTime";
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
  description: z.string().max(600).optional(),
  classId: z.string().min(1).max(40),
  className: z.string().min(1).max(40),
  teacherName: z.string().min(2).max(80).optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  durationMinutes: z.number().int().min(1).max(300),
  antiCheatStrict: z.boolean().default(true),
  randomizeQuestions: z.boolean().default(true),
  requireFullscreen: z.boolean().default(true),
  requireWebcam: z.boolean().default(false),
  maxTabSwitches: z.number().int().min(1).max(20).default(3),
  allowMultipleAttempts: z.boolean().default(false),
  autoSubmitOnViolation: z.boolean().default(false),
  watermarkEnabled: z.boolean().default(true),
  questions: z.array(createQuestionSchema).min(1).max(100),
});

const startAttemptSchema = z.object({
  action: z.literal("start_attempt"),
  examId: z.string().min(1).max(60),
});

const heartbeatAttemptSchema = z.object({
  action: z.literal("heartbeat_attempt"),
  attemptId: z.string().min(1).max(80),
  tabSwitchCount: z.number().int().min(0).max(200),
  fullscreenExitCount: z.number().int().min(0).max(200),
});

const patchSchema = z.union([
  z.object({
    action: z.literal("update_exam"),
    examId: z.string().min(1).max(60),
    title: z.string().min(2).max(150).optional(),
    subject: z.string().min(2).max(80).optional(),
    description: z.string().max(600).optional(),
    status: z.enum(["active", "upcoming", "completed"]).optional(),
    startsAt: z.string().nullable().optional(),
    endsAt: z.string().nullable().optional(),
    durationMinutes: z.number().int().min(1).max(300).optional(),
    requireFullscreen: z.boolean().optional(),
    requireWebcam: z.boolean().optional(),
    maxTabSwitches: z.number().int().min(1).max(20).optional(),
    allowMultipleAttempts: z.boolean().optional(),
    autoSubmitOnViolation: z.boolean().optional(),
  }),
  z.object({
    resultId: z.string().min(1),
    finalPoints: z.number().min(0).max(500),
    teacherFeedback: z.string().max(1000).optional(),
  }),
]);

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "احراز هویت انجام نشده است." },
      { status: 401 }
    );
  }

  const db = await readSchoolDb();
  const allExams = resolveExamsList(db);
  const classes = resolveClassesList(db);
  const students = resolveStudentsList(db);
  const studentMap = new Map(students.map((s) => [s.id, s]));

  // Enrich results with real student name & classCode if missing
  const enrichedResults = db.examResults.map((r) => {
    const st = studentMap.get(r.studentId);
    return {
      ...r,
      studentName: st?.name || r.studentName || r.studentId,
      classCode: st?.classCode || r.classCode || "—",
      className: st?.className || r.className || st?.classCode || "—",
    };
  });

  if (session.role === "student") {
    const myClass = (session.classCode || "").toLowerCase();
    // Strip correctIndex and sampleAnswer so students can never inspect answers in DevTools!
    const safeExams = allExams
      .filter((e) => !myClass || e.className.toLowerCase() === myClass)
      .map((e) => ({
        ...e,
        questions: e.questions.map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          options: q.options,
          points: q.points,
        })),
      }));

    const myResults = enrichedResults.filter(
      (r) => r.studentId === session.userId
    );
    return NextResponse.json({
      ok: true,
      exams: safeExams,
      results: myResults,
      serverNow: Date.now(),
    });
  }

  if (session.role === "teacher") {
    const me = resolveStaffList(db).find((s) => s.id === session.userId);
    const accessibleCodes = new Set(
      resolveAccessibleClassesForStaff(me, classes).map((c) =>
        c.code.toLowerCase()
      )
    );
    const teacherExams = allExams.filter(
      (e) =>
        e.createdById === session.userId ||
        accessibleCodes.has(e.className.toLowerCase())
    );
    const teacherExamIds = new Set(teacherExams.map((e) => e.id));
    const teacherResults = enrichedResults.filter(
      (r) =>
        teacherExamIds.has(r.examId) ||
        (r.classCode && accessibleCodes.has(r.classCode.toLowerCase()))
    );
    return NextResponse.json({
      ok: true,
      exams: teacherExams,
      results: teacherResults,
      activeAttempts: (db.examAttemptSessions || []).filter(
        (a) => a.status === "in_progress" && teacherExamIds.has(a.examId)
      ),
      serverNow: Date.now(),
    });
  }

  return NextResponse.json({
    ok: true,
    exams: allExams,
    results: enrichedResults,
    activeAttempts: (db.examAttemptSessions || []).filter(
      (a) => a.status === "in_progress"
    ),
    serverNow: Date.now(),
  });
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);
    const db = await readSchoolDb();

    // 1. Student starting an exam attempt (server-side window & duplicate check)
    if (body?.action === "start_attempt") {
      const parsed = startAttemptSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "شناسه آزمون نامعتبر است." },
          { status: 400 }
        );
      }

      const exams = resolveExamsList(db);
      const exam = exams.find((e) => e.id === parsed.data.examId);
      if (!exam) {
        return NextResponse.json(
          { ok: false, error: "آزمون مورد نظر یافت نشد." },
          { status: 404 }
        );
      }

      const nowMs = Date.now();
      const effStatus = computeEffectiveExamStatus(exam, nowMs);
      if (effStatus === "upcoming") {
        return NextResponse.json(
          {
            ok: false,
            error: exam.startsAt
              ? `زمان شروع این آزمون هنوز نرسیده است (شروع: ${formatTehranDateTime(exam.startsAt)}).`
              : "این آزمون هنوز فعال نشده است.",
          },
          { status: 403 }
        );
      }
      if (effStatus === "completed") {
        return NextResponse.json(
          { ok: false, error: "مهلت شرکت در این آزمون به پایان رسیده است." },
          { status: 403 }
        );
      }

      if (
        session.role === "student" &&
        !session.ghostMode &&
        session.classCode &&
        exam.className.toLowerCase() !== session.classCode.toLowerCase()
      ) {
        return NextResponse.json(
          { ok: false, error: `این آزمون فقط مخصوص کلاس ${exam.className} است.` },
          { status: 403 }
        );
      }

      const existingResult = db.examResults.find(
        (r) => r.examId === exam.id && r.studentId === session.userId
      );
      if (existingResult && !exam.allowMultipleAttempts && session.role === "student") {
        return NextResponse.json(
          {
            ok: false,
            error: "شما قبلاً در این آزمون شرکت کرده‌اید و امکان شرکت مجدد فعال نیست.",
          },
          { status: 409 }
        );
      }

      if (!session.ghostMode && !session.isSupervisor) {
        const student = resolveStudentsList(db).find(
          (s) => s.id === session.userId
        );
        const attemptId = `att-exm-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        const attempt = {
          id: attemptId,
          examId: exam.id,
          studentId: session.userId,
          studentName: student?.name || session.name,
          classCode: student?.classCode || session.classCode || exam.className,
          startedAt: new Date(nowMs).toISOString(),
          lastHeartbeatAt: new Date(nowMs).toISOString(),
          tabSwitchCount: 0,
          fullscreenExitCount: 0,
          status: "in_progress" as const,
          ip,
        };
        db.examAttemptSessions = [
          attempt,
          ...(db.examAttemptSessions || []).filter(
            (a) => !(a.examId === exam.id && a.studentId === session.userId)
          ),
        ].slice(0, 300);

        appendDbAuditLog(
          db,
          session,
          "شروع آزمون آنلاین",
          `${attempt.studentName} (کلاس ${attempt.classCode}) آزمون «${exam.title}» را آغاز کرد.`,
          "info",
          ip,
          {
            actorId: session.userId,
            targetUserId: session.userId,
            category: "exam",
            userAgent,
          }
        );
        await writeSchoolDb(db);
        return NextResponse.json({
          ok: true,
          attemptId,
          startedAt: attempt.startedAt,
          serverNow: nowMs,
        });
      }

      return NextResponse.json({
        ok: true,
        attemptId: `ghost-attempt-${nowMs}`,
        startedAt: new Date(nowMs).toISOString(),
        serverNow: nowMs,
      });
    }

    // 2. Live exam heartbeat for proctoring monitoring
    if (body?.action === "heartbeat_attempt") {
      const parsed = heartbeatAttemptSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ ok: false }, { status: 400 });
      }
      if (!session.ghostMode && !session.isSupervisor) {
        const attempts = db.examAttemptSessions || [];
        const idx = attempts.findIndex((a) => a.id === parsed.data.attemptId);
        if (idx >= 0) {
          attempts[idx] = {
            ...attempts[idx],
            lastHeartbeatAt: new Date().toISOString(),
            tabSwitchCount: parsed.data.tabSwitchCount,
            fullscreenExitCount: parsed.data.fullscreenExitCount,
          };
          db.examAttemptSessions = attempts;
          await writeSchoolDb(db).catch(() => {});
        }
      }
      return NextResponse.json({ ok: true, serverNow: Date.now() });
    }

    // 3. Create Exam (Staff only)
    if (session.role === "student") {
      return NextResponse.json(
        { ok: false, error: "دانش‌آموز مجاز به تعریف آزمون نیست." },
        { status: 403 }
      );
    }

    const parsed = createExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات تعریف آزمون نامعتبر است." },
        { status: 400 }
      );
    }

    const classes = resolveClassesList(db);
    if (session.role === "teacher") {
      const me = resolveStaffList(db).find((s) => s.id === session.userId);
      const accessible = resolveAccessibleClassesForStaff(me, classes);
      if (
        accessible.length > 0 &&
        !accessible.some(
          (c) =>
            c.id === parsed.data.classId ||
            c.code.toLowerCase() === parsed.data.className.toLowerCase()
        )
      ) {
        return NextResponse.json(
          { ok: false, error: "شما فقط می‌توانید برای کلاس‌های خودتان آزمون بسازید." },
          { status: 403 }
        );
      }
    }

    const totalPoints = parsed.data.questions.reduce(
      (sum, q) => sum + q.points,
      0
    );

    const startsAtIso =
      parsed.data.startsAt && !Number.isNaN(new Date(parsed.data.startsAt).getTime())
        ? new Date(parsed.data.startsAt).toISOString()
        : null;
    const endsAtIso =
      parsed.data.endsAt && !Number.isNaN(new Date(parsed.data.endsAt).getTime())
        ? new Date(parsed.data.endsAt).toISOString()
        : null;

    if (startsAtIso && endsAtIso && new Date(endsAtIso) <= new Date(startsAtIso)) {
      return NextResponse.json(
        { ok: false, error: "زمان پایان آزمون باید بعد از زمان شروع باشد." },
        { status: 400 }
      );
    }

    const dateSummary =
      startsAtIso && endsAtIso
        ? `${formatTehranDateTime(startsAtIso)} تا ${formatTehranDateTime(endsAtIso)}`
        : endsAtIso
        ? `تا ${formatTehranDateTime(endsAtIso)}`
        : "فعال — بدون محدودیت بازه";

    const draftExam: OnlineExam = {
      id: `exm-${Date.now()}`,
      title: cleanPlainText(parsed.data.title),
      subject: cleanPlainText(parsed.data.subject),
      description: parsed.data.description
        ? cleanPlainText(parsed.data.description)
        : undefined,
      classId: parsed.data.classId,
      className: parsed.data.className,
      teacherName:
        session.ghostMode || session.isSupervisor
          ? "مدیریت سامانه"
          : session.name || parsed.data.teacherName || "دبیر مربوطه",
      createdById: session.userId,
      date: dateSummary,
      startsAt: startsAtIso,
      endsAt: endsAtIso,
      durationMinutes: parsed.data.durationMinutes,
      totalPoints,
      status: "active",
      antiCheatStrict: parsed.data.antiCheatStrict,
      randomizeQuestions: parsed.data.randomizeQuestions,
      requireFullscreen: parsed.data.requireFullscreen,
      requireWebcam: parsed.data.requireWebcam,
      maxTabSwitches: parsed.data.maxTabSwitches,
      allowMultipleAttempts: parsed.data.allowMultipleAttempts,
      autoSubmitOnViolation: parsed.data.autoSubmitOnViolation,
      watermarkEnabled: parsed.data.watermarkEnabled,
      participantsCount: 0,
      questions: parsed.data.questions,
    };
    draftExam.status = computeEffectiveExamStatus(draftExam);

    db.customExams = [draftExam, ...db.customExams];
    appendDbAuditLog(
      db,
      session,
      "تعریف آزمون آنلاین جدید",
      `آزمون «${draftExam.title}» (${draftExam.subject}) برای کلاس ${draftExam.className} منتشر شد.`,
      "info",
      ip,
      {
        actorId: session.userId,
        category: "exam",
        userAgent,
      }
    );
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, exam: draftExam });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در پردازش آزمون." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session || session.role === "student") {
      return NextResponse.json(
        { ok: false, error: "دسترسی کافی برای این عملیات وجود ندارد." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات ارسالی نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);

    if (!("resultId" in parsed.data)) {
      const { examId, ...updates } = parsed.data;
      const exams = resolveExamsList(db);
      const target = exams.find((e) => e.id === examId);
      if (!target) {
        return NextResponse.json(
          { ok: false, error: "آزمون یافت نشد." },
          { status: 404 }
        );
      }

      const nextStartsAt =
        updates.startsAt !== undefined
          ? updates.startsAt
            ? new Date(updates.startsAt).toISOString()
            : null
          : target.startsAt;
      const nextEndsAt =
        updates.endsAt !== undefined
          ? updates.endsAt
            ? new Date(updates.endsAt).toISOString()
            : null
          : target.endsAt;

      const patchObj: Partial<OnlineExam> = {
        ...(db.examOverrides?.[examId] || {}),
        ...(updates.title ? { title: cleanPlainText(updates.title) } : {}),
        ...(updates.subject ? { subject: cleanPlainText(updates.subject) } : {}),
        ...(updates.description !== undefined
          ? { description: cleanPlainText(updates.description) }
          : {}),
        ...(updates.status ? { status: updates.status } : {}),
        ...(updates.durationMinutes !== undefined
          ? { durationMinutes: updates.durationMinutes }
          : {}),
        ...(updates.requireFullscreen !== undefined
          ? { requireFullscreen: updates.requireFullscreen }
          : {}),
        ...(updates.requireWebcam !== undefined
          ? { requireWebcam: updates.requireWebcam }
          : {}),
        ...(updates.maxTabSwitches !== undefined
          ? { maxTabSwitches: updates.maxTabSwitches }
          : {}),
        ...(updates.allowMultipleAttempts !== undefined
          ? { allowMultipleAttempts: updates.allowMultipleAttempts }
          : {}),
        ...(updates.autoSubmitOnViolation !== undefined
          ? { autoSubmitOnViolation: updates.autoSubmitOnViolation }
          : {}),
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
      };
      if (nextStartsAt && nextEndsAt) {
        patchObj.date = `${formatTehranDateTime(nextStartsAt)} تا ${formatTehranDateTime(nextEndsAt)}`;
      }

      db.examOverrides = db.examOverrides || {};
      db.examOverrides[examId] = patchObj;

      appendDbAuditLog(
        db,
        session,
        "ویرایش تنظیمات آزمون",
        `آزمون «${target.title}» بروزرسانی شد.`,
        "info",
        ip,
        { actorId: session.userId, category: "exam", userAgent }
      );
      await writeSchoolDb(db);
      return NextResponse.json({
        ok: true,
        exam: resolveExamsList(db).find((e) => e.id === examId),
      });
    } else {
      const gradeData = parsed.data;
      const idx = db.examResults.findIndex((r) => r.id === gradeData.resultId);
      if (idx === -1) {
        return NextResponse.json(
          { ok: false, error: "برگه آزمون یافت نشد." },
          { status: 404 }
        );
      }

      const targetRes = db.examResults[idx];
      db.examResults[idx] = {
        ...targetRes,
        earnedPoints: gradeData.finalPoints,
        teacherFeedback: gradeData.teacherFeedback
          ? cleanPlainText(gradeData.teacherFeedback)
          : targetRes.teacherFeedback,
        gradingStatus: "graded",
      };

      appendDbAuditLog(
        db,
        session,
        "تصحیح و ثبت نمره نهایی آزمون",
        `نمره «${targetRes.studentName || targetRes.studentId}» در آزمون «${targetRes.examTitle}» برابر ${gradeData.finalPoints} ثبت شد.`,
        "info",
        ip,
        {
          actorId: session.userId,
          targetUserId: targetRes.studentId,
          category: "grade",
          userAgent,
        }
      );

      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, result: db.examResults[idx] });
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت تغییرات آزمون." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session || session.role === "student") {
      return NextResponse.json(
        { ok: false, error: "دسترسی کافی برای حذف آزمون وجود ندارد." },
        { status: 403 }
      );
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "شناسه آزمون مشخص نیست." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const exam = resolveExamsList(db).find((e) => e.id === id);
    if (!exam) {
      return NextResponse.json(
        { ok: false, error: "آزمون یافت نشد." },
        { status: 404 }
      );
    }

    db.customExams = db.customExams.filter((e) => e.id !== id);
    db.deletedExamIds = Array.from(new Set([...(db.deletedExamIds || []), id]));

    appendDbAuditLog(
      db,
      session,
      "حذف آزمون آنلاین",
      `آزمون «${exam.title}» (کلاس ${exam.className}) حذف شد.`,
      "warning",
      getClientIpFromRequest(request),
      {
        actorId: session.userId,
        category: "exam",
        userAgent: getUserAgentFromRequest(request),
      }
    );
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در حذف آزمون." },
      { status: 500 }
    );
  }
}
