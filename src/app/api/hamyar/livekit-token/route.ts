import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";
import { readSchoolDb } from "@/lib/db";
import { hasDbPermission, resolveStaffList } from "@/lib/rosterServer";
import { verifySessionToken } from "@/lib/security";

const tokenRequestSchema = z.object({
  roomId: z.string().min(1).max(80),
  participantName: z.string().min(1).max(80),
  externalUserId: z.string().min(1).max(80),
  role: z.enum(["attendee", "host"]).default("attendee"),
  ttlSeconds: z.number().int().min(60).max(1800).default(900),
});

export async function POST(request: Request) {
  try {
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/schoolcrm_session=([^;]+)/);
    const session = match?.[1]
      ? verifySessionToken(decodeURIComponent(match[1]))
      : null;

    if (!session) {
      return NextResponse.json(
        { ok: false, error: "ورود با کد ملی الزامی است." },
        { status: 401 }
      );
    }

    const db = await readSchoolDb();
    const isGhost = Boolean(session.ghostMode || session.isSupervisor);
    if (!isGhost && !hasDbPermission(db, session.role, "access_classroom")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی ورود به کلاس آنلاین برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = tokenRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "درخواست توکن کلاس نامعتبر است." },
        { status: 400 }
      );
    }

    const { roomId, ttlSeconds } = parsed.data;
    const roomMeta = db.onlineRoomMeta?.[roomId];
    if (
      !isGhost &&
      roomMeta &&
      session.role !== "admin" &&
      !roomMeta.allowedRoles.includes(session.role)
    ) {
      return NextResponse.json(
        { ok: false, error: "شما مجاز به ورود به این اتاق نیستید." },
        { status: 403 }
      );
    }

    let effectiveRole = parsed.data.role;
    let effectiveName = parsed.data.participantName;
    let effectiveUserId = parsed.data.externalUserId;

    const staffMember = resolveStaffList(db).find((s) => s.id === session.userId);
    const streamQuality = isGhost
      ? "ultra"
      : staffMember?.streamQuality || "standard";

    if (isGhost) {
      effectiveName = "ناظر نامرئی";
      effectiveUserId = `ghost-${session.realAdminId || session.userId}`;
      effectiveRole = "attendee";
    } else if (session.role === "student") {
      effectiveRole = "attendee";
      effectiveName = session.name;
      effectiveUserId = session.userId;

      const roomsRes = await hamyarFetch<{
        items?: { id: string; title: string }[];
      }>("/rooms");
      const targetRoom = roomsRes.data?.items?.find((r) => r.id === roomId);
      const classCode = (session.classCode || "").toLowerCase();
      if (
        !targetRoom ||
        !classCode ||
        !targetRoom.title.toLowerCase().includes(classCode)
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: `شما فقط مجاز به ورود به کلاس ${session.classCode} هستید.`,
          },
          { status: 403 }
        );
      }
    }

    const res = await hamyarFetch<{
      livekitUrl: string;
      livekitToken: string;
      roomName: string;
    }>(`/rooms/${encodeURIComponent(roomId)}/livekit-token`, {
      method: "POST",
      body: JSON.stringify({
        participantName: effectiveName,
        externalUserId: effectiveUserId,
        role: effectiveRole,
        ttlSeconds,
        quality: streamQuality,
      }),
    });

    if (!res.ok || !res.data?.livekitToken) {
      return NextResponse.json(
        { ok: false, error: res.error || "خطا در دریافت توکن LiveKit." },
        { status: res.status }
      );
    }

    return NextResponse.json({
      ok: true,
      livekitUrl: res.data.livekitUrl,
      livekitToken: res.data.livekitToken,
      roomName: res.data.roomName,
      streamQuality,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در دریافت توکن کلاس زنده." },
      { status: 500 }
    );
  }
}
