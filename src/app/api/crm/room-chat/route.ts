import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { cleanPlainText, getSessionFromRequest } from "@/lib/rosterServer";
import type { RoomChatMessage } from "@/types/crm";

const colorEnum = z.enum([
  "default",
  "emerald",
  "blue",
  "amber",
  "purple",
  "rose",
]);

const roomChatActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    roomId: z.string().min(1).max(80),
    text: z.string().min(1).max(800),
    color: colorEnum.default("default"),
    pinNow: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("pin"),
    roomId: z.string().min(1).max(80),
    message: z.object({
      id: z.string().min(1).max(120),
      sender: z.string().min(1).max(100),
      text: z.string().min(1).max(800),
      color: colorEnum.default("default"),
      time: z.string().min(1).max(40),
    }),
  }),
  z.object({
    action: z.literal("unpin"),
    roomId: z.string().min(1).max(80),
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

  const roomId = new URL(request.url).searchParams.get("roomId");
  if (!roomId) {
    return NextResponse.json(
      { ok: false, error: "شناسه کلاس مشخص نیست." },
      { status: 400 }
    );
  }

  const db = await readSchoolDb();
  return NextResponse.json({
    ok: true,
    messages: db.roomChats[roomId] || [],
    pinnedMessage: db.roomPins[roomId] || null,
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
    const parsed = roomChatActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات پیام چت نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const data = parsed.data;
    const isHost = session.role !== "student";

    if (data.action === "pin" || data.action === "unpin") {
      if (!isHost) {
        return NextResponse.json(
          { ok: false, error: "فقط مدرس یا مدیر می‌تواند پیام را پین کند." },
          { status: 403 }
        );
      }

      if (data.action === "unpin") {
        delete db.roomPins[data.roomId];
      } else {
        db.roomPins[data.roomId] = {
          id: data.message.id,
          sender: cleanPlainText(data.message.sender),
          text: cleanPlainText(data.message.text),
          color: data.message.color,
          time: cleanPlainText(data.message.time),
          createdAt: new Date().toISOString(),
        };
      }
      await writeSchoolDb(db);
      return NextResponse.json({
        ok: true,
        messages: db.roomChats[data.roomId] || [],
        pinnedMessage: db.roomPins[data.roomId] || null,
      });
    }

    // action === "send"
    const cleanText = cleanPlainText(data.text);
    if (!cleanText) {
      return NextResponse.json(
        { ok: false, error: "متن پیام خالی است." },
        { status: 400 }
      );
    }

    const sender =
      session.ghostMode || session.isSupervisor ? "حالت روح" : session.name;
    const nowTime = new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    const msg: RoomChatMessage = {
      id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender,
      text: cleanText,
      color: data.color,
      time: nowTime,
      createdAt: new Date().toISOString(),
    };

    const existing = db.roomChats[data.roomId] || [];
    db.roomChats[data.roomId] = [...existing, msg].slice(-120);

    if (data.pinNow && isHost) {
      db.roomPins[data.roomId] = msg;
    }

    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      message: msg,
      messages: db.roomChats[data.roomId],
      pinnedMessage: db.roomPins[data.roomId] || null,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت پیام کلاسی." },
      { status: 500 }
    );
  }
}
