import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  hasDbPermission,
  resolveMaintenanceMode,
} from "@/lib/rosterServer";
import type { BroadcastMessage } from "@/types/crm";

const createBroadcastSchema = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(2).max(1000),
  targetRole: z.enum(["all", "students", "staff"]).default("all"),
  priority: z.enum(["normal", "urgent"]).default("normal"),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "احراز هویت انجام نشده است." },
      { status: 401 }
    );
  }

  const db = await readSchoolDb();
  const isStudent = session.role === "student";
  const broadcasts = db.broadcastMessages
    .filter((b) => {
      if (b.targetRole === "all") return true;
      if (isStudent) return b.targetRole === "students";
      return b.targetRole === "staff";
    })
    .slice(0, 20);

  const unreadLetters = db.directLetters.filter(
    (l) => l.recipientId === session.userId && !l.readAt
  );

  const announcements = db.announcements
    .filter((a) => {
      if (a.targetClass === "all") return true;
      if (a.targetClass === "teachers") return !isStudent;
      if (a.targetClass === "students") return isStudent;
      if (isStudent) {
        return (
          Boolean(session.classCode) &&
          a.targetClass.toLowerCase() === session.classCode!.toLowerCase()
        );
      }
      return true;
    })
    .slice(0, 30);

  return NextResponse.json({
    ok: true,
    broadcasts,
    announcements,
    unreadLetters,
    maintenanceMode: resolveMaintenanceMode(db),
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

    const db = await readSchoolDb();
    if (!hasDbPermission(db, session.role, "manage_announcements")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی انتشار پیام همگانی برای نقش شما فعال نیست." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createBroadcastSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "متن یا عنوان پیام فوری نامعتبر است." },
        { status: 400 }
      );
    }

    const isGhost = Boolean(session.ghostMode || session.isSupervisor);
    const broadcast: BroadcastMessage = {
      id: `brd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanPlainText(parsed.data.title),
      body: cleanPlainText(parsed.data.body),
      senderName: isGhost ? "مدیریت سامانه" : session.name,
      targetRole: parsed.data.targetRole,
      priority: parsed.data.priority,
      createdAt: new Date().toISOString(),
    };

    db.broadcastMessages = [broadcast, ...db.broadcastMessages].slice(0, 50);

    appendDbAuditLog(
      db,
      session,
      "انتشار پیام فوری همگانی",
      `پیام «${broadcast.title}» برای ${
        broadcast.targetRole === "all"
          ? "همه کاربران"
          : broadcast.targetRole === "students"
          ? "دانش‌آموزان"
          : "کادر و دبیران"
      } ارسال شد.`,
      broadcast.priority === "urgent" ? "warning" : "info",
      getClientIpFromRequest(request)
    );

    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, broadcast });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در انتشار پیام فوری." },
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

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "شناسه پیام مشخص نیست." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    if (!hasDbPermission(db, session.role, "manage_announcements")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی حذف پیام برای نقش شما فعال نیست." },
        { status: 403 }
      );
    }
    db.broadcastMessages = db.broadcastMessages.filter((b) => b.id !== id);
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در حذف پیام." },
      { status: 500 }
    );
  }
}
