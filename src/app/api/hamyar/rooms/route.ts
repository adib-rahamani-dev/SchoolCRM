import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  hasDbPermission,
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveStaffList,
} from "@/lib/rosterServer";
import type { UserRole } from "@/lib/security";

const roleEnum = z.enum(["admin", "deputy", "teacher", "student"]);

const createRoomSchema = z.object({
  title: z.string().min(2).max(120),
  startsAt: z.string().optional(),
  durationMinutes: z.number().int().min(10).max(480).default(90),
  organizationAccess: z.boolean().default(true),
  openParticipation: z.boolean().default(false),
  roomType: z.enum(["class", "staff_meeting", "custom"]).default("class"),
  allowedRoles: z.array(roleEnum).min(1).optional(),
  classCode: z.string().max(40).optional(),
});

const patchRoomSchema = z.object({
  roomId: z.string().min(1).max(80),
  state: z.enum(["scheduled", "open", "ended"]).optional(),
  locked: z.boolean().optional(),
  boardVisible: z.boolean().optional(),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const [roomsRes, usageRes, db] = await Promise.all([
    hamyarFetch<{ items?: Record<string, unknown>[] }>("/rooms"),
    hamyarFetch<unknown>("/usage"),
    readSchoolDb(),
  ]);

  if (!roomsRes.ok) {
    return NextResponse.json(
      { ok: false, error: roomsRes.error, status: roomsRes.status },
      { status: roomsRes.status }
    );
  }

  const deletedSet = new Set(db.deletedHamyarRoomIds || []);
  const metaMap = db.onlineRoomMeta || {};

  let items = (roomsRes.data?.items || [])
    .filter((r) => !deletedSet.has(String(r.id || "")))
    .map((r) => {
      const id = String(r.id || "");
      const meta = metaMap[id];
      return {
        ...r,
        roomType: meta?.roomType || "class",
        allowedRoles: meta?.allowedRoles || [
          "admin",
          "deputy",
          "teacher",
          "student",
        ],
        classCode: meta?.classCode,
        createdById: meta?.createdById,
      };
    });

  if (session && session.role !== "admin") {
    items = items.filter((r) =>
      (r.allowedRoles as UserRole[]).includes(session.role)
    );
    if (session.role === "teacher") {
      const me = resolveStaffList(db).find((s) => s.id === session.userId);
      const accessible = resolveAccessibleClassesForStaff(
        me,
        resolveClassesList(db)
      );
      if (accessible.length > 0) {
        const codes = accessible.map((c) => c.code.toLowerCase());
        items = items.filter((r) => {
          if (r.roomType === "staff_meeting" || r.createdById === session.userId) {
            return true;
          }
          const titleLower = String((r as { title?: string }).title || "").toLowerCase();
          const metaCode = (r.classCode || "").toLowerCase();
          return codes.some(
            (code) => metaCode === code || titleLower.includes(code)
          );
        });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    items,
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

    const { roomType, allowedRoles, classCode, ...hamyarPayload } = parsed.data;
    const res = await hamyarFetch<{ id?: string; title?: string }>("/rooms", {
      method: "POST",
      body: JSON.stringify(hamyarPayload),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    const createdId = res.data?.id ? String(res.data.id) : "";
    const resolvedRoles: UserRole[] =
      allowedRoles && allowedRoles.length > 0
        ? allowedRoles
        : roomType === "staff_meeting"
        ? ["admin", "deputy", "teacher"]
        : ["admin", "deputy", "teacher", "student"];

    if (createdId) {
      db.onlineRoomMeta = db.onlineRoomMeta || {};
      db.onlineRoomMeta[createdId] = {
        roomId: createdId,
        title: cleanPlainText(parsed.data.title),
        roomType,
        allowedRoles: resolvedRoles,
        classCode: classCode ? cleanPlainText(classCode) : undefined,
        createdById: session.userId,
        createdAt: new Date().toISOString(),
      };
      appendDbAuditLog(
        db,
        session,
        "ایجاد اتاق کلاس آنلاین",
        `اتاق «${parsed.data.title}» (${roomType}) ایجاد شد.`,
        "info",
        getClientIpFromRequest(request)
      );
      await writeSchoolDb(db);
    }

    return NextResponse.json({
      ok: true,
      room: {
        ...res.data,
        roomType,
        allowedRoles: resolvedRoles,
        classCode,
      },
    });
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

export async function DELETE(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const db = await readSchoolDb();
    if (!hasDbPermission(db, session.role, "delete_class")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی حذف کلاس برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const roomId = url.searchParams.get("roomId");
    if (!roomId) {
      return NextResponse.json(
        { ok: false, error: "شناسه اتاق مشخص نیست." },
        { status: 400 }
      );
    }

    // Attempt upstream delete on Hamyar (best-effort)
    await hamyarFetch<unknown>(`/rooms/${encodeURIComponent(roomId)}`, {
      method: "DELETE",
    }).catch(() => null);

    db.deletedHamyarRoomIds = Array.from(
      new Set([...(db.deletedHamyarRoomIds || []), roomId])
    );
    const metaTitle = db.onlineRoomMeta?.[roomId]?.title || roomId;
    if (db.onlineRoomMeta?.[roomId]) {
      delete db.onlineRoomMeta[roomId];
    }

    appendDbAuditLog(
      db,
      session,
      "حذف اتاق کلاس آنلاین",
      `اتاق آنلاین «${metaTitle}» حذف شد.`,
      "warning",
      getClientIpFromRequest(request)
    );
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در حذف اتاق آنلاین." },
      { status: 500 }
    );
  }
}
