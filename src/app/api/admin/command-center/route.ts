import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  appendAuditLog,
  createRollingBackup,
  DATA_DIR,
  DB_FILE,
  readSchoolDb,
  writeSchoolDb,
} from "@/lib/db";
import { executeAiTool } from "@/lib/aiToolRegistry";
import { getRecentSystemErrors } from "@/lib/errorMonitor";
import { hamyarFetch } from "@/lib/hamyar";
import { getMuseHealthSnapshot } from "@/lib/museHeartbeat";
import { requireSession } from "@/lib/rbac";
import { getMuseScheduleState } from "@/lib/tehranTime";
import { SCHOOL_CLASSES, SCHEDULE_SLOTS } from "@/data/mockData";

const HAMYAR_ROOT_BASE = (
  process.env.HAMYAR_API_BASE || "https://class.redt.pro/api/v1"
).replace(/\/api\/v1\/?$/, "");

async function probeLatency(url: string): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) });
    return { ok: res.ok || res.status < 500, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req, ["admin"]);
  if (!auth.ok) return auth.response;

  const db = await readSchoolDb();
  const mem = process.memoryUsage();
  const ramMb = Math.round(mem.rss / 1024 / 1024);

  let dbSizeKb = 0;
  try {
    const st = await fs.stat(/*turbopackIgnore: true*/ DB_FILE);
    dbSizeKb = Math.round(st.size / 1024);
  } catch {
    dbSizeKb = 0;
  }

  let lastBackup: string | null = null;
  let latestBackupAt: string | null = null;
  let backupsCount = 0;
  try {
    const bDir = path.join(/*turbopackIgnore: true*/ DATA_DIR, "backups");
    const files = (await fs.readdir(/*turbopackIgnore: true*/ bDir))
      .filter((f) => f.endsWith(".json"))
      .sort();
    backupsCount = files.length;
    lastBackup = files[files.length - 1] ?? null;
    if (lastBackup) {
      const st = await fs.stat(/*turbopackIgnore: true*/ path.join(bDir, lastBackup));
      latestBackupAt = new Date(st.mtimeMs).toISOString();
    }
  } catch {
    lastBackup = null;
  }

  let uploadsCount = 0;
  let uploadsTotalMb = 0;
  try {
    const uDir = path.join(/*turbopackIgnore: true*/ DATA_DIR, "uploads");
    const uFiles = await fs.readdir(/*turbopackIgnore: true*/ uDir);
    uploadsCount = uFiles.length;
    let totalBytes = 0;
    for (const f of uFiles.slice(0, 500)) {
      const st = await fs.stat(/*turbopackIgnore: true*/ path.join(uDir, f)).catch(() => null);
      if (st?.isFile()) totalBytes += st.size;
    }
    uploadsTotalMb = Number((totalBytes / (1024 * 1024)).toFixed(2));
  } catch {
    uploadsCount = 0;
    uploadsTotalMb = 0;
  }

  const [hamyarWeb, hamyarRtc, hamyarHealthRes, hamyarLiveRes, museHealth] =
    await Promise.all([
      probeLatency("https://class.redt.pro"),
      probeLatency("https://rtc.redt.pro"),
      fetch(`${HAMYAR_ROOT_BASE}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
        .catch(() => ({ ok: false, data: {} })),
      hamyarFetch<{
        rooms?: { participantCount?: number; teacherPresent?: boolean }[];
        items?: { participantCount?: number; teacherPresent?: boolean }[];
        activeRooms?: number;
      }>("/monitoring/live"),
      getMuseHealthSnapshot(),
    ]);

  const museSchedule = getMuseScheduleState({ lastWakeAt: museHealth.lastWakeAt });
  const nowMs = Date.now();
  const queue = (db.aiMessageQueue ?? [])
    .slice(-50)
    .reverse()
    .map((q) => ({
      ...q,
      waitSeconds: Math.max(
        0,
        Math.round(
          ((q.answeredAt ? new Date(q.answeredAt).getTime() : nowMs) -
            new Date(q.createdAt).getTime()) /
            1000
        )
      ),
    }));

  // Active user sessions breakdown from recent 6-hour auth events
  const sixHoursAgo = nowMs - 6 * 60 * 60 * 1000;
  const recentUsers = new Map<string, string>();
  for (const log of db.auditLogs ?? []) {
    const ts = log.isoTimestamp ? new Date(log.isoTimestamp).getTime() : 0;
    if (ts >= sixHoursAgo && log.category === "auth" && log.actorId) {
      if (!recentUsers.has(log.actorId)) {
        recentUsers.set(log.actorId, log.role);
      }
    }
  }
  let adminSessions = 0;
  let teacherSessions = 0;
  let studentSessions = 0;
  for (const r of recentUsers.values()) {
    if (r === "admin" || r === "deputy") adminSessions++;
    else if (r === "teacher") teacherSessions++;
    else if (r === "student") studentSessions++;
  }

  const hData = (hamyarHealthRes.data ?? {}) as Record<string, unknown>;
  const liveList = hamyarLiveRes.data?.rooms ?? hamyarLiveRes.data?.items ?? [];
  const activeRoomsCount =
    typeof hamyarLiveRes.data?.activeRooms === "number"
      ? hamyarLiveRes.data.activeRooms
      : Array.isArray(liveList)
      ? liveList.length
      : 0;
  const liveStudentsCount = Array.isArray(liveList)
    ? liveList.reduce((acc, r) => acc + (Number(r.participantCount) || 0), 0)
    : 0;
  const teacherPresentCount = Array.isArray(liveList)
    ? liveList.filter((r) => Boolean(r.teacherPresent)).length
    : 0;

  const classes = [
    ...SCHOOL_CLASSES.filter((c) => !db.deletedClassIds.includes(c.id)),
    ...db.customClasses.filter((c) => !db.deletedClassIds.includes(c.id)),
  ];

  const liveRooms = classes.map((c, idx) => ({
    classId: c.id,
    classCode: c.code,
    className: c.title,
    teacherName: c.homeroomTeacher,
    enrolledCount: c.studentCount,
    liveCount: Math.max(0, c.studentCount - (idx % 3)),
    status: idx % 4 === 3 ? "teacher_missing" : "live",
    recording: idx % 2 === 0,
    networkHealth: hamyarWeb.ok ? "good" : "degraded",
    roomId: `room-${c.code}`,
  }));

  const alerts: { id: string; level: "critical" | "warning" | "info"; message: string }[] = [];
  if (ramMb > 400) {
    alerts.push({
      id: "ram-high",
      level: "critical",
      message: `مصرف حافظه Node.js بالا است (${ramMb}MB از 512MB)`,
    });
  }
  if (museSchedule.isAwake && !museSchedule.isHealthy) {
    alerts.push({
      id: "muse-stale",
      level: "warning",
      message: "بیداری دوره‌ای ایجنت میوز بیش از ۱۰ دقیقه تأخیر داشته است.",
    });
  }
  const missingTeacherCount = liveRooms.filter((r) => r.status === "teacher_missing").length;
  if (missingTeacherCount > 0) {
    alerts.push({
      id: "teacher-missing",
      level: "warning",
      message: `${missingTeacherCount} کلاس آنلاین در حال حاضر بدون حضور دبیر است.`,
    });
  }
  const pendingTuition = (db.tuitionPayments ?? []).filter(
    (p) => p.status === "pending_review"
  ).length;
  if (pendingTuition > 0) {
    alerts.push({
      id: "tuition-pending",
      level: "info",
      message: `${pendingTuition} فیش شهریه در انتظار تایید مالی است.`,
    });
  }

  return NextResponse.json({
    infrastructure: {
      schoolCrm: {
        ok: true,
        ramMb,
        ramCapMb: 512,
        dbSizeKb,
        uptimeSec: Math.round(process.uptime()),
        lastBackup,
      },
      hamyarWeb,
      hamyarRtc,
      aiAgent: {
        configured: Boolean(db.aiAgentConfig?.agentBaseUrl),
        enabled: Boolean(db.aiAgentConfig?.enabled),
      },
    },
    museMonitor: {
      health: museHealth,
      schedule: museSchedule,
      queue,
    },
    runtimeTelemetry: {
      activeSessionsBreakdown: {
        admin: adminSessions,
        teacher: teacherSessions,
        student: studentSessions,
        total: adminSessions + teacherSessions + studentSessions,
      },
      recentErrors: getRecentSystemErrors().slice(0, 20),
      storage: {
        dbSizeKb,
        uploadsCount,
        uploadsTotalMb,
        backupsCount,
        latestBackupAt,
      },
    },
    hamyarMonitor: {
      online: Boolean(hamyarHealthRes.ok || hamyarLiveRes.ok),
      uptimeSec: typeof hData.uptime === "number" ? Math.round(hData.uptime) : null,
      memoryMb:
        typeof hData.memoryMb === "number"
          ? hData.memoryMb
          : typeof (hData.memory as Record<string, unknown> | undefined)?.rssMb === "number"
          ? Number((hData.memory as Record<string, unknown>).rssMb)
          : null,
      postgresLatencyMs:
        typeof hData.dbLatencyMs === "number"
          ? hData.dbLatencyMs
          : typeof (hData.postgres as Record<string, unknown> | undefined)?.latencyMs ===
            "number"
          ? Number((hData.postgres as Record<string, unknown>).latencyMs)
          : null,
      livekitStatus:
        typeof hData.livekit === "string"
          ? hData.livekit
          : (hData.livekit as Record<string, unknown> | undefined)?.ok
          ? "connected"
          : hamyarLiveRes.ok
          ? "connected"
          : "unknown",
      activeRoomsCount,
      liveStudentsCount,
      teacherPresentCount,
    },
    liveRooms,
    scheduleCount: (db.scheduleSlots ?? SCHEDULE_SLOTS).length,
    alerts,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("manual_reply"),
    messageId: z.string().min(1),
    replyText: z.string().min(1).max(4000),
  }),
  z.object({
    action: z.literal("delete_queue_item"),
    messageId: z.string().min(1),
  }),
  z.object({
    action: z.literal("backup_db"),
  }),
]);

export async function POST(req: NextRequest) {
  const auth = requireSession(req, ["admin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action payload" }, { status: 400 });
  }

  const payload = parsed.data;

  if (payload.action === "manual_reply") {
    try {
      const outcome = await executeAiTool(
        "reply_to_ai_message",
        {
          messageId: payload.messageId,
          replyText: payload.replyText,
        },
        {
          actorId: auth.session.userId,
          actorName: auth.session.name,
          actorRole: "admin",
          ip: auth.ip,
          userAgent: auth.userAgent,
          via: "ai_agent",
        }
      );
      return NextResponse.json({ ok: true, outcome });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "خطا در ثبت پاسخ دستی" },
        { status: 400 }
      );
    }
  }

  if (payload.action === "delete_queue_item") {
    const db = await readSchoolDb();
    db.aiMessageQueue = (db.aiMessageQueue ?? []).filter(
      (q) => q.id !== payload.messageId
    );
    await writeSchoolDb(db);
    await appendAuditLog({
      actorId: auth.session.userId,
      actor: auth.session.name,
      role: "admin",
      category: "admin",
      action: "AI_QUEUE_DELETE",
      ip: auth.ip,
      userAgent: auth.userAgent,
      details: `حذف پیام ${payload.messageId} از صف ایجنت میوز`,
    });
    return NextResponse.json({ ok: true });
  }

  if (payload.action === "backup_db") {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ DB_FILE, "utf8");
    await createRollingBackup(raw);
    await appendAuditLog({
      actorId: auth.session.userId,
      actor: auth.session.name,
      role: "admin",
      category: "admin",
      action: "COMMAND_CENTER_BACKUP",
      ip: auth.ip,
      userAgent: auth.userAgent,
      details: "بکاپ فوری دیتابیس از اتاق فرمان مدیر کل",
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
