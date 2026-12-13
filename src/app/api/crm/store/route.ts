import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb, type StudentSubjectScore } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  hasDbPermission,
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { dispatchParentSms } from "@/lib/sms";

const alertSchema = z.object({
  type: z.literal("alert").optional(),
  studentId: z.string().min(1).max(60),
  studentName: z.string().min(1).max(100),
  parentPhone: z.string().min(5).max(30),
  reason: z.string().min(2).max(300),
});

const announcementSchema = z.object({
  type: z.literal("announcement"),
  title: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  targetClass: z.string().min(1).max(30).default("all"),
  priority: z.enum(["normal", "urgent"]).default("normal"),
  author: z.string().min(2).max(80),
});

const subjectSchema = z.object({
  type: z.literal("subject"),
  title: z.string().min(2).max(100),
  code: z.string().min(2).max(30),
  coefficient: z.number().int().min(1).max(10),
  grade: z.string().min(2).max(40),
  teacherName: z.string().min(2).max(100),
});

const scoreSchema = z.object({
  type: z.literal("score"),
  studentId: z.string().min(1).max(60),
  subjectId: z.string().min(1).max(60),
  subjectTitle: z.string().min(1).max(100),
  coefficient: z.number().int().min(1).max(10),
  midterm: z.number().min(0).max(20),
  finalExam: z.number().min(0).max(20),
  continuous: z.number().min(0).max(20),
  term: z.enum(["term1", "term2", "final"]).optional(),
  note: z.string().max(300).optional(),
});

const bulkScoresSchema = z.object({
  type: z.literal("bulk_scores"),
  subjectId: z.string().min(1).max(60),
  subjectTitle: z.string().min(1).max(100),
  coefficient: z.number().int().min(1).max(10),
  term: z.enum(["term1", "term2", "final"]).default("term1"),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1).max(60),
        midterm: z.number().min(0).max(20),
        finalExam: z.number().min(0).max(20),
        continuous: z.number().min(0).max(20),
        note: z.string().max(300).optional(),
      })
    )
    .min(1)
    .max(120),
});

const smsConfigSchema = z.object({
  type: z.literal("sms_config"),
  provider: z.enum(["disabled", "kavenegar", "melipayamak"]),
  senderNumber: z.string().max(30).default(""),
});

function recomputeStudentGpa(
  db: Awaited<ReturnType<typeof readSchoolDb>>,
  studentId: string
) {
  const scores = db.studentScores.filter((s) => s.studentId === studentId);
  if (scores.length === 0) return;
  const totalCoeff = scores.reduce((sum, s) => sum + s.coefficient, 0);
  const weighted = scores.reduce((sum, s) => sum + s.total * s.coefficient, 0);
  const avg = Number((weighted / Math.max(totalCoeff, 1)).toFixed(2));
  db.studentOverrides[studentId] = {
    ...(db.studentOverrides[studentId] || {}),
    gpa: avg,
  };
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const db = await readSchoolDb();
  const students = resolveStudentsList(db);
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const enrichedResults = db.examResults.map((r) => {
    const st = studentMap.get(r.studentId);
    return {
      ...r,
      studentName: st?.name || r.studentName || r.studentId,
      classCode: st?.classCode || r.classCode || "—",
    };
  });

  if (session?.role === "student") {
    return NextResponse.json({
      ok: true,
      examResults: enrichedResults.filter((r) => r.studentId === session.userId),
      parentAlerts: [],
      announcements: db.announcements,
      subjects: db.subjects,
      studentScores: db.studentScores.filter((s) => s.studentId === session.userId),
      smsConfig: { provider: db.smsConfig.provider, senderNumber: "", apiKeySet: false },
    });
  }

  return NextResponse.json({
    ok: true,
    examResults: enrichedResults,
    parentAlerts: db.parentAlerts,
    announcements: db.announcements,
    subjects: db.subjects,
    studentScores: db.studentScores,
    smsConfig: db.smsConfig,
  });
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    const body = await request.json();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);

    // Guard against cold/empty client state or stale localStorage wiping live school data
    if (
      body &&
      typeof body === "object" &&
      (Array.isArray(body.students) ||
        Array.isArray(body.customStudents) ||
        Array.isArray(body.classes) ||
        Array.isArray(body.customClasses))
    ) {
      const currentDb = await readSchoolDb();
      const existingStudentsCount = resolveStudentsList(currentDb).length;
      const existingClassesCount = resolveClassesList(currentDb).length;
      const dropsStudents =
        (Array.isArray(body.students) &&
          existingStudentsCount > 0 &&
          body.students.length < existingStudentsCount * 0.5) ||
        (Array.isArray(body.customStudents) &&
          currentDb.customStudents.length > 0 &&
          body.customStudents.length < currentDb.customStudents.length * 0.5);
      const dropsClasses =
        (Array.isArray(body.classes) &&
          existingClassesCount > 0 &&
          body.classes.length < existingClassesCount * 0.5) ||
        (Array.isArray(body.customClasses) &&
          currentDb.customClasses.length > 0 &&
          body.customClasses.length < currentDb.customClasses.length * 0.5);

      const confirmedByAdmin =
        body.confirmDestructiveReset === true && session?.role === "admin";
      if ((dropsStudents || dropsClasses) && !confirmedByAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "درخواست بازنویسی دسته‌جمعی بیش از ۵۰٪ اطلاعات دانش‌آموزان یا کلاس‌ها مسدود شد. برای بازنشانی مخرب، تایید صریح مدیر کل (confirmDestructiveReset: true) الزامی است.",
          },
          { status: 409 }
        );
      }
    }

    if (body?.type === "announcement") {
      if (!session) {
        return NextResponse.json(
          { ok: false, error: "احراز هویت انجام نشده است." },
          { status: 401 }
        );
      }
      const db = await readSchoolDb();
      if (!hasDbPermission(db, session.role, "manage_announcements")) {
        return NextResponse.json(
          { ok: false, error: "دسترسی مدیریت اطلاعیه‌ها برای نقش شما فعال نیست." },
          { status: 403 }
        );
      }
      const parsed = announcementSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات اطلاعیه نامعتبر است." },
          { status: 400 }
        );
      }
      const announcement = {
        id: `ann-${Date.now()}`,
        title: cleanPlainText(parsed.data.title),
        body: cleanPlainText(parsed.data.body),
        targetClass: parsed.data.targetClass,
        priority: parsed.data.priority,
        author:
          session?.ghostMode || session?.isSupervisor
            ? "مدیریت سامانه"
            : parsed.data.author,
        createdAt: new Date().toISOString(),
      };
      db.announcements = [announcement, ...db.announcements].slice(0, 100);
      appendDbAuditLog(
        db,
        session,
        "انتشار اطلاعیه",
        `اطلاعیه «${announcement.title}» ثبت شد.`,
        "info",
        ip,
        { actorId: session.userId, category: "communication", userAgent }
      );
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, announcement });
    }

    if (body?.type === "subject") {
      if (!session || (session.role !== "admin" && session.role !== "deputy")) {
        return NextResponse.json(
          { ok: false, error: "فقط مدیر یا معاون مجاز به تعریف درس است." },
          { status: 403 }
        );
      }
      const parsed = subjectSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات درس نامعتبر است." },
          { status: 400 }
        );
      }
      const db = await readSchoolDb();
      const subject = {
        id: `sub-${Date.now()}`,
        title: cleanPlainText(parsed.data.title),
        code: cleanPlainText(parsed.data.code).toUpperCase(),
        coefficient: parsed.data.coefficient,
        grade: cleanPlainText(parsed.data.grade),
        teacherName: cleanPlainText(parsed.data.teacherName),
      };
      db.subjects = [subject, ...db.subjects];
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, subject });
    }

    if (body?.type === "score") {
      if (!session || session.role === "student") {
        return NextResponse.json(
          { ok: false, error: "فقط دبیر، معاون یا مدیر مجاز به ثبت نمره است." },
          { status: 403 }
        );
      }
      const db = await readSchoolDb();
      if (
        session.role === "teacher" &&
        !hasDbPermission(db, "teacher", "manage_grades")
      ) {
        return NextResponse.json(
          { ok: false, error: "دسترسی ثبت نمره برای دبیران غیرفعال است." },
          { status: 403 }
        );
      }
      const parsed = scoreSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "نمره واردشده نامعتبر است (بین ۰ تا ۲۰)." },
          { status: 400 }
        );
      }

      const students = resolveStudentsList(db);
      const student = students.find((s) => s.id === parsed.data.studentId);
      if (session.role === "teacher" && student) {
        const me = resolveStaffList(db).find((s) => s.id === session.userId);
        const accessible = resolveAccessibleClassesForStaff(
          me,
          resolveClassesList(db)
        );
        if (
          accessible.length > 0 &&
          !accessible.some((c) => c.code === student.classCode)
        ) {
          return NextResponse.json(
            { ok: false, error: "شما فقط می‌توانید نمرات کلاس‌های خودتان را ثبت کنید." },
            { status: 403 }
          );
        }
      }

      const total = Number(
        (
          parsed.data.midterm * 0.25 +
          parsed.data.finalExam * 0.55 +
          parsed.data.continuous * 0.2
        ).toFixed(2)
      );
      const newScore: StudentSubjectScore = {
        studentId: parsed.data.studentId,
        subjectId: parsed.data.subjectId,
        subjectTitle: cleanPlainText(parsed.data.subjectTitle),
        coefficient: parsed.data.coefficient,
        midterm: parsed.data.midterm,
        finalExam: parsed.data.finalExam,
        continuous: parsed.data.continuous,
        total,
        term: parsed.data.term || "term1",
        note: parsed.data.note ? cleanPlainText(parsed.data.note) : undefined,
        gradedBy: session.ghostMode ? "مدیریت سامانه" : session.name,
        updatedAt: new Date().toISOString(),
      };
      const idx = db.studentScores.findIndex(
        (s) =>
          s.studentId === newScore.studentId &&
          s.subjectId === newScore.subjectId
      );
      if (idx >= 0) {
        db.studentScores[idx] = newScore;
      } else {
        db.studentScores.push(newScore);
      }
      recomputeStudentGpa(db, newScore.studentId);

      appendDbAuditLog(
        db,
        session,
        "ثبت / ویرایش نمره در کارنامه",
        `نمره درس «${newScore.subjectTitle}» برای «${student?.name || newScore.studentId}» برابر ${total} ثبت شد.`,
        "info",
        ip,
        {
          actorId: session.userId,
          targetUserId: newScore.studentId,
          category: "grade",
          userAgent,
        }
      );

      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, score: newScore });
    }

    if (body?.type === "bulk_scores") {
      if (!session || session.role === "student") {
        return NextResponse.json(
          { ok: false, error: "فقط دبیر یا مدیر مجاز به ثبت نمره گروهی است." },
          { status: 403 }
        );
      }
      const db = await readSchoolDb();
      if (
        session.role === "teacher" &&
        !hasDbPermission(db, "teacher", "manage_grades")
      ) {
        return NextResponse.json(
          { ok: false, error: "دسترسی ثبت نمره برای دبیران غیرفعال است." },
          { status: 403 }
        );
      }
      const parsed = bulkScoresSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "مقادیر نمرات گروهی نامعتبر است (۰ تا ۲۰)." },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const savedScores: StudentSubjectScore[] = [];
      for (const entry of parsed.data.entries) {
        const total = Number(
          (
            entry.midterm * 0.25 +
            entry.finalExam * 0.55 +
            entry.continuous * 0.2
          ).toFixed(2)
        );
        const rec: StudentSubjectScore = {
          studentId: entry.studentId,
          subjectId: parsed.data.subjectId,
          subjectTitle: cleanPlainText(parsed.data.subjectTitle),
          coefficient: parsed.data.coefficient,
          midterm: entry.midterm,
          finalExam: entry.finalExam,
          continuous: entry.continuous,
          total,
          term: parsed.data.term,
          note: entry.note ? cleanPlainText(entry.note) : undefined,
          gradedBy: session.ghostMode ? "مدیریت سامانه" : session.name,
          updatedAt: nowIso,
        };
        const idx = db.studentScores.findIndex(
          (s) => s.studentId === rec.studentId && s.subjectId === rec.subjectId
        );
        if (idx >= 0) {
          db.studentScores[idx] = rec;
        } else {
          db.studentScores.push(rec);
        }
        recomputeStudentGpa(db, rec.studentId);
        savedScores.push(rec);
      }

      appendDbAuditLog(
        db,
        session,
        "ثبت نمره گروهی کلاس",
        `${savedScores.length} نمره برای درس «${parsed.data.subjectTitle}» ثبت شد.`,
        "info",
        ip,
        { actorId: session.userId, category: "grade", userAgent }
      );
      await writeSchoolDb(db);
      return NextResponse.json({
        ok: true,
        savedCount: savedScores.length,
        studentScores: db.studentScores,
      });
    }

    if (body?.type === "sms_config") {
      if (!session || session.role !== "admin") {
        return NextResponse.json(
          { ok: false, error: "فقط مدیر کل مجاز است." },
          { status: 403 }
        );
      }
      const parsed = smsConfigSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "تنظیمات درگاه پیامک نامعتبر است." },
          { status: 400 }
        );
      }
      const db = await readSchoolDb();
      db.smsConfig = {
        provider: parsed.data.provider,
        senderNumber: parsed.data.senderNumber,
        apiKeySet: Boolean(process.env.SMS_API_KEY),
      };
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, smsConfig: db.smsConfig });
    }

    const parsed = alertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات اعلان به ولی نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const smsResult = await dispatchParentSms(
      parsed.data.parentPhone,
      `اولیای گرامی ${parsed.data.studentName}: ${parsed.data.reason}`,
      db.smsConfig
    );

    const alert = {
      id: `alt-${Date.now()}`,
      studentId: parsed.data.studentId,
      studentName: parsed.data.studentName,
      parentPhone: parsed.data.parentPhone,
      reason: `${parsed.data.reason} (${
        smsResult.mode === "live" ? "ارسال پیامک واقعی" : "ثبت سیستمی"
      })`,
      sentAt: new Date().toISOString(),
    };

    db.parentAlerts = [alert, ...db.parentAlerts].slice(0, 200);
    appendDbAuditLog(
      db,
      session,
      "ارسال اطلاعیه / هشدار به ولی",
      `هشدار برای ولی «${parsed.data.studentName}»: ${parsed.data.reason}`,
      "warning",
      ip,
      {
        actorId: session?.userId,
        targetUserId: parsed.data.studentId,
        category: "communication",
        userAgent,
      }
    );
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, alert, smsResult });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ذخیره اطلاعات." },
      { status: 500 }
    );
  }
}

const subjectUpdateSchema = z.object({
  type: z.literal("subject"),
  id: z.string().min(1),
  title: z.string().min(2).max(100),
  code: z.string().min(2).max(30),
  coefficient: z.number().int().min(1).max(10),
  grade: z.string().min(2).max(40),
  teacherName: z.string().min(2).max(100),
});

const announcementUpdateSchema = z.object({
  type: z.literal("announcement"),
  id: z.string().min(1),
  title: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  targetClass: z.string().min(1).max(30).default("all"),
  priority: z.enum(["normal", "urgent"]).default("normal"),
});

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const db = await readSchoolDb();

    if (body?.type === "announcement") {
      if (!hasDbPermission(db, session.role, "manage_announcements")) {
        return NextResponse.json(
          { ok: false, error: "دسترسی ویرایش اطلاعیه برای نقش شما فعال نیست." },
          { status: 403 }
        );
      }
      const parsed = announcementUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات ویرایش اطلاعیه نامعتبر است." },
          { status: 400 }
        );
      }
      const idx = db.announcements.findIndex((a) => a.id === parsed.data.id);
      if (idx === -1) {
        return NextResponse.json(
          { ok: false, error: "اطلاعیه مورد نظر یافت نشد." },
          { status: 404 }
        );
      }
      db.announcements[idx] = {
        ...db.announcements[idx],
        title: parsed.data.title,
        body: parsed.data.body,
        targetClass: parsed.data.targetClass,
        priority: parsed.data.priority,
        updatedAt: new Date().toISOString(),
      };
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, announcement: db.announcements[idx] });
    }

    if (session.role !== "admin" && session.role !== "deputy") {
      return NextResponse.json(
        { ok: false, error: "دسترسی ویرایش درس فقط برای مدیر یا معاون مجاز است." },
        { status: 403 }
      );
    }

    const parsed = subjectUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات ویرایش درس نامعتبر است." },
        { status: 400 }
      );
    }

    const idx = db.subjects.findIndex((s) => s.id === parsed.data.id);
    if (idx === -1) {
      return NextResponse.json(
        { ok: false, error: "درس مورد نظر یافت نشد." },
        { status: 404 }
      );
    }

    db.subjects[idx] = {
      id: parsed.data.id,
      title: parsed.data.title,
      code: parsed.data.code.toUpperCase(),
      coefficient: parsed.data.coefficient,
      grade: parsed.data.grade,
      teacherName: parsed.data.teacherName,
    };
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, subject: db.subjects[idx] });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در بروزرسانی درس." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const type = url.searchParams.get("type");
    const id = url.searchParams.get("id");
    if (!type) {
      return NextResponse.json(
        { ok: false, error: "نوع رکورد مشخص نیست." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    if (type === "all_scores") {
      if (session.role !== "admin" && session.role !== "deputy") {
        return NextResponse.json(
          { ok: false, error: "دسترسی پاکسازی کارنامه‌ها فقط برای مدیر یا معاون مجاز است." },
          { status: 403 }
        );
      }
      db.studentScores = [];
      appendDbAuditLog(
        db,
        session,
        "پاکسازی اطلاعات کارنامه‌ها",
        "تمامی نمرات و کارنامه‌های ثبت‌شده پاکسازی شدند.",
        "warning",
        getClientIpFromRequest(request),
        { actorId: session.userId, category: "grade", userAgent: getUserAgentFromRequest(request) }
      );
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, studentScores: [] });
    }

    if (!id) {
      return NextResponse.json(
        { ok: false, error: "شناسه رکورد مشخص نیست." },
        { status: 400 }
      );
    }

    if (type === "subject") {
      if (session.role !== "admin" && session.role !== "deputy") {
        return NextResponse.json(
          { ok: false, error: "دسترسی حذف فقط برای مدیر یا معاون مجاز است." },
          { status: 403 }
        );
      }
      db.subjects = db.subjects.filter((s) => s.id !== id);
    } else if (type === "announcement") {
      if (!hasDbPermission(db, session.role, "manage_announcements")) {
        return NextResponse.json(
          { ok: false, error: "دسترسی حذف اطلاعیه برای نقش شما فعال نیست." },
          { status: 403 }
        );
      }
      db.announcements = db.announcements.filter((a) => a.id !== id);
    } else {
      return NextResponse.json(
        { ok: false, error: "نوع حذف پشتیبانی نمی‌شود." },
        { status: 400 }
      );
    }

    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در حذف رکورد." },
      { status: 500 }
    );
  }
}
