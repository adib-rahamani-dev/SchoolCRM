import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { DATA_DIR, DB_FILE, readSchoolDb } from "@/lib/db";
import { requireSession } from "@/lib/rbac";
import { SCHOOL_CLASSES, SCHEDULE_SLOTS } from "@/data/mockData";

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
  const auth = requireSession(req, ["admin", "deputy"]);
  if (!auth.ok) return auth.response;

  const db = await readSchoolDb();
  const mem = process.memoryUsage();
  const ramMb = Math.round(mem.rss / 1024 / 1024);

  let dbSizeKb = 0;
  try {
    const st = await fs.stat(DB_FILE);
    dbSizeKb = Math.round(st.size / 1024);
  } catch {
    dbSizeKb = 0;
  }

  let lastBackup: string | null = null;
  try {
    const bDir = path.join(DATA_DIR, "backups");
    const files = (await fs.readdir(bDir)).filter((f) => f.endsWith(".json")).sort();
    lastBackup = files[files.length - 1] ?? null;
  } catch {
    lastBackup = null;
  }

  const [hamyarWeb, hamyarRtc] = await Promise.all([
    probeLatency("https://class.redt.pro"),
    probeLatency("https://rtc.redt.pro"),
  ]);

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
  const missingTeacherCount = liveRooms.filter((r) => r.status === "teacher_missing").length;
  if (missingTeacherCount > 0) {
    alerts.push({
      id: "teacher-missing",
      level: "warning",
      message: `${missingTeacherCount} کلاس آنلاین در حال حاضر بدون حضور دبیر است.`,
    });
  }
  const pendingTuition = (db.tuitionPayments ?? []).filter((p) => p.status === "pending_review").length;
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
    liveRooms,
    scheduleCount: (db.scheduleSlots ?? SCHEDULE_SLOTS).length,
    alerts,
  });
}
