import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import type { DirectLetter } from "@/types/crm";

const createLetterSchema = z.object({
  recipientId: z.string().min(1).max(60),
  title: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  useRealName: z.boolean().default(true),
});

const acknowledgeSchema = z.object({
  id: z.string().min(1).max(80),
});

const ROLE_TITLES: Record<string, string> = {
  admin: "مدیر کل",
  deputy: "معاون آموزشی",
  teacher: "دبیر",
  student: "دانش‌آموز",
};

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "احراز هویت انجام نشده است." },
      { status: 401 }
    );
  }

  const db = await readSchoolDb();
  const inboxLetters = db.directLetters
    .filter((l) => l.recipientId === session.userId)
    .slice(0, 50);
  const unreadLetters = inboxLetters.filter((l) => !l.readAt);
  const sentLetters =
    session.role !== "student"
      ? db.directLetters
          .filter((l) => l.senderId === session.userId)
          .slice(0, 50)
      : [];

  return NextResponse.json({
    ok: true,
    unreadLetters,
    inboxLetters,
    sentLetters,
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

    if (session.role === "student") {
      return NextResponse.json(
        { ok: false, error: "دانش‌آموز مجاز به ارسال نامه تمام‌صفحه نیست." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createLetterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات نامه نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const allStaff = resolveStaffList(db);
    const allStudents = resolveStudentsList(db);

    const targetStaff = allStaff.find((s) => s.id === parsed.data.recipientId);
    const targetStudent = allStudents.find(
      (st) => st.id === parsed.data.recipientId
    );
    const recipientName = targetStaff?.name || targetStudent?.name;

    if (!recipientName) {
      return NextResponse.json(
        { ok: false, error: "شخص گیرنده در سامانه یافت نشد." },
        { status: 404 }
      );
    }

    const hideSender =
      session.isSupervisor ||
      (Boolean(session.ghostMode) && !parsed.data.useRealName);

    const senderStaff = allStaff.find((s) => s.id === session.userId);
    const senderName = hideSender ? "مدیریت سامانه" : session.name;
    const senderRoleTitle = hideSender
      ? "مدیریت"
      : senderStaff?.roleTitle || ROLE_TITLES[session.role] || "مدیریت";

    const letter: DirectLetter = {
      id: `ltr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientId: parsed.data.recipientId,
      recipientName,
      senderId: session.userId,
      senderName,
      senderRoleTitle,
      title: cleanPlainText(parsed.data.title),
      body: cleanPlainText(parsed.data.body),
      createdAt: new Date().toISOString(),
      readAt: null,
    };

    db.directLetters = [letter, ...db.directLetters].slice(0, 250);

    appendDbAuditLog(
      db,
      session,
      "ارسال نامه مستقیم فوری",
      `نامه «${letter.title}» برای «${recipientName}» ارسال شد.`,
      "info",
      getClientIpFromRequest(request),
      {
        actorId: session.userId,
        targetUserId: parsed.data.recipientId,
        category: "communication",
        userAgent: getUserAgentFromRequest(request),
      }
    );

    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, letter });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ارسال نامه." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    // In Ghost Mode, do not mark the impersonated user's letter as read!
    if (session.ghostMode || session.isSupervisor) {
      return NextResponse.json({ ok: true, skippedGhost: true });
    }

    const body = await request.json();
    const parsed = acknowledgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "شناسه نامه نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const idx = db.directLetters.findIndex(
      (l) => l.id === parsed.data.id && l.recipientId === session.userId
    );
    if (idx >= 0) {
      db.directLetters[idx] = {
        ...db.directLetters[idx],
        readAt: new Date().toISOString(),
      };
      await writeSchoolDb(db);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت مشاهده نامه." },
      { status: 500 }
    );
  }
}
