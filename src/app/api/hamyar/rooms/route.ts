import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";
import { readSchoolDb } from "@/lib/db";
import { getSessionFromRequest, hasDbPermission } from "@/lib/rosterServer";

const createRoomSchema = z.object({
  title: z.string().min(2).max(120),
  startsAt: z.string().optional(),
  durationMinutes: z.number().int().min(10).max(480).default(90),
  organizationAccess: z.boolean().default(true),
  openParticipation: z.boolean().default(false),
});

const patchRoomSchema = z.object({
  roomId: z.string().min(1).max(80),
  state: z.enum(["scheduled", "open", "ended"]).optional(),
  locked: z.boolean().optional(),
  boardVisible: z.boolean().optional(),
});

export async function GET() {
  const [roomsRes, usageRes] = await Promise.all([
    hamyarFetch<{ items?: unknown[] }>("/rooms"),
    hamyarFetch<unknown>("/usage"),
  ]);

  if (!roomsRes.ok) {
    return NextResponse.json(
      { ok: false, error: roomsRes.error, status: roomsRes.status },
      { status: roomsRes.status }
    );
  }

  return NextResponse.json({
    ok: true,
    items: roomsRes.data?.items || [],
    usage: usageRes.ok ? usageRes.data : null,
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
    if (!hasDbPermission(db, session.role, "create_class")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی ایجاد کلاس برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات کلاس نامعتبر است." },
        { status: 400 }
      );
    }

    const res = await hamyarFetch<unknown>("/rooms", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, room: res.data });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ایجاد کلاس آنلاین همیار." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const parsed = patchRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "پارامترهای بروزرسانی کلاس نامعتبر است." },
        { status: 400 }
      );
    }

    const { roomId, ...updates } = parsed.data;
    const res = await hamyarFetch<unknown>(
      `/rooms/${encodeURIComponent(roomId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(updates),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, room: res.data });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در بروزرسانی کلاس همیار." },
      { status: 500 }
    );
  }
}
