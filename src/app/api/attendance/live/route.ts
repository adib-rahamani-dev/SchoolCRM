import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
} from "@/lib/rosterServer";
import { fetchHamyarAttendance } from "@/lib/hamyar";
import {
  mapHamyarAttendanceToLiveRecords,
  normalizeAndEnrichLiveRecords,
  readLiveAttendanceRecords,
  resolveParticipantIdentity,
  writeLiveAttendanceRecords,
  type LiveAttendanceRecord,
} from "@/lib/liveAttendanceServer";
import {
  computeLateMinutes,
  detectTehranPeriod,
  getTehranDateKey,
  getTehranTimeString,
} from "@/lib/tehranTime";

export type { LiveAttendanceRecord };

const liveEventSchema = z.object({
  action: z.enum(["enter", "heartbeat", "exit"]),
  recordId: z.string().optional(),
  roomId: z.string().min(1).max(80),
  roomTitle: z.string().min(1).max(120),
  participantId: z.string().min(1).max(80),
  participantName: z.string().min(1).max(100),
  role: z.string().min(1).max(30).default("student"),
  pingMs: z.number().int().min(0).max(30000).optional(),
  rttMs: z.number().int().min(0).max(30000).optional(),
  online: z.boolean().optional(),
  tabVisible: z.boolean().optional(),
  hamyarStatus: z.string().max(40).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId");
  const dateFilter = searchParams.get("date"); // YYYY-MM-DD Tehran
  const periodFilter = searchParams.get("period"); // 1..4
  const classCodeFilter = searchParams.get("classCode");
  const targetDate = dateFilter || getTehranDateKey();

  const [db, rawLocalRecords, hamyarRes] = await Promise.all([
    readSchoolDb(),
    readLiveAttendanceRecords(),
    fetchHamyarAttendance({ date: targetDate, roomId }),
  ]);

  const { enriched: localEnriched, mutated } = normalizeAndEnrichLiveRecords(
    rawLocalRecords,
    db
  );
  if (mutated) {
    await writeLiveAttendanceRecords(localEnriched).catch(() => {});
  }

  let filtered: LiveAttendanceRecord[];
  let source: "hamyar" | "local_fallback" = "local_fallback";
  let stale = false;

  if (hamyarRes.ok && hamyarRes.data) {
    source = "hamyar";
    stale = hamyarRes.stale;
    filtered = mapHamyarAttendanceToLiveRecords(
      hamyarRes.data.items,
      localEnriched,
      db,
      targetDate
    );
  } else {
    stale = true;
    filtered = localEnriched.filter((r) => !r.participantId.startsWith("ghost-"));
    if (roomId) {
      filtered = filtered.filter((r) => r.roomId === roomId);
    }
    if (dateFilter) {
      filtered = filtered.filter((r) => r.tehranDate === dateFilter);
    }
  }

  if (periodFilter && ["1", "2", "3", "4"].includes(periodFilter)) {
    const pNum = Number(periodFilter);
    filtered = filtered.filter((r) => r.period === pNum);
  }
  if (classCodeFilter) {
    const lower = classCodeFilter.toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.classCode?.toLowerCase() === lower ||
        r.roomTitle.toLowerCase().includes(lower)
    );
  }

  return NextResponse.json({
    ok: true,
    records: filtered.slice(0, 300),
    source,
    stale,
    serverNow: Date.now(),
    tehranDate: targetDate,
    activePeriod:
      detectTehranPeriod(null, db.schoolSettings.periodSchedules)?.id ?? null,
    periodSchedules: db.schoolSettings.periodSchedules,
  });
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (session?.isSupervisor || session?.ghostMode) {
      return NextResponse.json({ ok: true, skipped: true, record: null });
    }

    const body = await request.json();
    const parsed = liveEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات حضور آنلاین نامعتبر است." },
        { status: 400 }
      );
    }

    const [db, records] = await Promise.all([
      readSchoolDb(),
      readLiveAttendanceRecords(),
    ]);

    const nowIso = new Date().toISOString();
    const tehranDate = getTehranDateKey(nowIso);
    const periodConfigs = db.schoolSettings.periodSchedules;
    const activePeriod = detectTehranPeriod(nowIso, periodConfigs)?.id ?? null;
    const identity = resolveParticipantIdentity(
      db,
      parsed.data.participantId,
      parsed.data.participantName,
      parsed.data.role,
      parsed.data.roomTitle
    );

    if (parsed.data.action === "enter") {
      // Deduplicate: reuse existing active/offline record for same room & participant today & same period
      const existingIdx = records.findIndex(
        (r) =>
          r.roomId === parsed.data.roomId &&
          r.participantId === parsed.data.participantId &&
          r.status !== "completed" &&
          (r.tehranDate || getTehranDateKey(r.enteredAt)) === tehranDate &&
          (r.period ?? null) === activePeriod
      );

      if (existingIdx !== -1) {
        const prev = records[existingIdx];
        const prevEvents = prev.connectionEvents ? [...prev.connectionEvents] : [];
        if (prev.status === "offline") {
          prevEvents.push({
            type: "reconnected",
            at: nowIso,
            tehranTime: getTehranTimeString(nowIso),
            reason: "ورود مجدد به کلاس",
          });
        }
        records[existingIdx] = {
          ...prev,
          participantName: identity.name,
          role: identity.role,
          roleLabel: identity.roleLabel,
          classCode: identity.classCode || prev.classCode,
          lastSeenAt: nowIso,
          status: "in_class",
          pingMs: parsed.data.pingMs ?? prev.pingMs,
          rttMs: parsed.data.rttMs ?? prev.rttMs,
          online: parsed.data.online ?? true,
          tabVisible: parsed.data.tabVisible ?? true,
          hamyarStatus: parsed.data.hamyarStatus ?? prev.hamyarStatus,
          connectionEvents: prevEvents.slice(-30),
        };
        await writeLiveAttendanceRecords(records);
        return NextResponse.json({ ok: true, record: records[existingIdx] });
      }

      const lateMinutes = computeLateMinutes(nowIso, activePeriod, periodConfigs);
      const newRecord: LiveAttendanceRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId: parsed.data.roomId,
        roomTitle: parsed.data.roomTitle,
        classCode: identity.classCode,
        participantId: parsed.data.participantId,
        participantName: identity.name,
        role: identity.role,
        roleLabel: identity.roleLabel,
        enteredAt: nowIso,
        lastSeenAt: nowIso,
        exitedAt: null,
        durationSeconds: 0,
        lateMinutes,
        status: "in_class",
        pingMs: parsed.data.pingMs,
        rttMs: parsed.data.rttMs,
        online: parsed.data.online ?? true,
        tabVisible: parsed.data.tabVisible ?? true,
        hamyarStatus: parsed.data.hamyarStatus ?? "open",
        tehranDate,
        period: activePeriod,
        connectionEvents: [],
        verifications: [],
      };

      const updated = [newRecord, ...records].slice(0, 600);
      await writeLiveAttendanceRecords(updated);

      appendDbAuditLog(
        db,
        session,
        "ورود به کلاس آنلاین",
        `${identity.name} وارد کلاس «${parsed.data.roomTitle}» شد${
          lateMinutes > 0 ? ` (${lateMinutes} دقیقه تاخیر)` : ""
        }.`,
        lateMinutes > 0 ? "warning" : "info",
        getClientIpFromRequest(request),
        {
          actorId: parsed.data.participantId,
          actorName: identity.name,
          targetUserId: parsed.data.participantId,
          category: "attendance",
          userAgent: getUserAgentFromRequest(request),
        }
      );
      await writeSchoolDb(db).catch(() => {});

      return NextResponse.json({ ok: true, record: newRecord });
    }

    const idx = records.findIndex((r) =>
      parsed.data.recordId
        ? r.id === parsed.data.recordId
        : r.roomId === parsed.data.roomId &&
          r.participantId === parsed.data.participantId &&
          r.status !== "completed"
    );

    if (idx === -1) {
      return NextResponse.json({ ok: true, record: null });
    }

    const target = records[idx];
    const enteredMs = new Date(target.enteredAt).getTime();
    const durationSeconds = Math.max(
      1,
      Math.round((Date.now() - enteredMs) / 1000)
    );

    if (parsed.data.action === "heartbeat") {
      const prevEvents = target.connectionEvents
        ? [...target.connectionEvents]
        : [];
      const isOnline = parsed.data.online !== false;
      const nextStatus: "in_class" | "offline" = isOnline
        ? "in_class"
        : "offline";

      if (target.status === "offline" && nextStatus === "in_class") {
        prevEvents.push({
          type: "reconnected",
          at: nowIso,
          tehranTime: getTehranTimeString(nowIso),
          reason: "اتصال مجدد برقرار شد",
        });
      } else if (target.status === "in_class" && nextStatus === "offline") {
        prevEvents.push({
          type: "disconnected",
          at: nowIso,
          tehranTime: getTehranTimeString(nowIso),
          reason: "قطع اینترنت مرورگر",
        });
      }

      records[idx] = {
        ...target,
        participantName: identity.name,
        role: identity.role,
        roleLabel: identity.roleLabel,
        classCode: identity.classCode || target.classCode,
        lastSeenAt: nowIso,
        durationSeconds,
        status: nextStatus,
        pingMs: parsed.data.pingMs ?? target.pingMs,
        rttMs: parsed.data.rttMs ?? target.rttMs,
        online: isOnline,
        tabVisible: parsed.data.tabVisible ?? target.tabVisible,
        hamyarStatus: parsed.data.hamyarStatus ?? target.hamyarStatus,
        connectionEvents: prevEvents.slice(-30),
      };
      await writeLiveAttendanceRecords(records);
      return NextResponse.json({ ok: true, record: records[idx] });
    }

    // action === "exit"
    records[idx] = {
      ...target,
      participantName: identity.name,
      lastSeenAt: nowIso,
      exitedAt: nowIso,
      durationSeconds,
      status: "completed",
    };

    await writeLiveAttendanceRecords(records);

    appendDbAuditLog(
      db,
      session,
      "خروج از کلاس آنلاین",
      `${identity.name} از کلاس «${target.roomTitle}» خارج شد (مدت حضور: ${Math.round(
        durationSeconds / 60
      )} دقیقه).`,
      "info",
      getClientIpFromRequest(request),
      {
        actorId: parsed.data.participantId,
        actorName: identity.name,
        targetUserId: parsed.data.participantId,
        category: "attendance",
        userAgent: getUserAgentFromRequest(request),
      }
    );
    await writeSchoolDb(db).catch(() => {});

    return NextResponse.json({ ok: true, record: records[idx] });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت زمان ورود و خروج." },
      { status: 500 }
    );
  }
}
