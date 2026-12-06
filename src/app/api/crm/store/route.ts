import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/rosterServer";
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
});

const smsConfigSchema = z.object({
  type: z.literal("sms_config"),
  provider: z.enum(["disabled", "kavenegar", "melipayamak"]),
  senderNumber: z.string().max(30).default(""),
});

export async function GET() {
  const db = await readSchoolDb();
  return NextResponse.json({
    ok: true,
    examResults: db.examResults,
    parentAlerts: db.parentAlerts,
    announcements: db.announcements,
    subjects: db.subjects,
    studentScores: db.studentScores,
    smsConfig: db.smsConfig,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body?.type === "announcement") {
      const parsed = announcementSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات اطلاعیه نامعتبر است." },
          { status: 400 }
        );
      }
      const session = getSessionFromRequest(request);
      const db = await readSchoolDb();
      const announcement = {
        id: `ann-${Date.now()}`,
        title: parsed.data.title,
        body: parsed.data.body,
        targetClass: parsed.data.targetClass,
        author:
          session?.ghostMode || session?.isSupervisor
            ? "مدیریت سامانه"
            : parsed.data.author,
        createdAt: new Date().toISOString(),
      };
      db.announcements = [announcement, ...db.announcements].slice(0, 100);
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, announcement });
    }

    if (body?.type === "subject") {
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
        title: parsed.data.title,
        code: parsed.data.code.toUpperCase(),
        coefficient: parsed.data.coefficient,
        grade: parsed.data.grade,
        teacherName: parsed.data.teacherName,
      };
      db.subjects = [subject, ...db.subjects];
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, subject });
    }

    if (body?.type === "score") {
      const parsed = scoreSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "نمره واردشده نامعتبر است (بین ۰ تا ۲۰)." },
          { status: 400 }
        );
      }
      const db = await readSchoolDb();
      const total = Number(
        (
          parsed.data.midterm * 0.25 +
          parsed.data.finalExam * 0.55 +
          parsed.data.continuous * 0.2
        ).toFixed(2)
      );
      const newScore = {
        studentId: parsed.data.studentId,
        subjectId: parsed.data.subjectId,
        subjectTitle: parsed.data.subjectTitle,
        coefficient: parsed.data.coefficient,
        midterm: parsed.data.midterm,
        finalExam: parsed.data.finalExam,
        continuous: parsed.data.continuous,
        total,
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
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, score: newScore });
    }

    if (body?.type === "sms_config") {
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

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session || (session.role !== "admin" && session.role !== "deputy")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی ویرایش درس فقط برای مدیر یا معاون مجاز است." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = subjectUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات ویرایش درس نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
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
    if (!session || (session.role !== "admin" && session.role !== "deputy")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی حذف فقط برای مدیر یا معاون مجاز است." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const type = url.searchParams.get("type");
    const id = url.searchParams.get("id");
    if (!type || !id) {
      return NextResponse.json(
        { ok: false, error: "شناسه یا نوع رکورد مشخص نیست." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    if (type === "subject") {
      db.subjects = db.subjects.filter((s) => s.id !== id);
    } else if (type === "announcement") {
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
