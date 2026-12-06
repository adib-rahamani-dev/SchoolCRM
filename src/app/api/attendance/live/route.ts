import { NextResponse } from "next/server";
import { z } from "zod";
import fs from "fs/promises";
import path from "path";
import { getSessionFromRequest } from "@/lib/rosterServer";

export interface LiveAttendanceRecord {
  id: string;
  roomId: string;
  roomTitle: string;
  participantId: string;
  participantName: string;
  role: string;
  enteredAt: string;
  lastSeenAt: string;
  exitedAt: string | null;
  durationSeconds: number;
  status: "in_class" | "completed" | "offline";
  pingMs?: number;
}

const DATA_DIR = process.env.VERCEL
  ? "/tmp/schoolcrm-data"
  : path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "live-attendance.json");
const OFFLINE_THRESHOLD_MS = 45_000;

async function readRecords(): Promise<LiveAttendanceRecord[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeRecords(records: LiveAttendanceRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(records, null, 2), "utf8");
}

const liveEventSchema = z.object({
  action: z.enum(["enter", "heartbeat", "exit"]),
  recordId: z.string().optional(),
  roomId: z.string().min(1).max(80),
  roomTitle: z.string().min(1).max(120),
  participantId: z.string().min(1).max(80),
  participantName: z.string().min(1).max(100),
  role: z.string().min(1).max(30).default("student"),
  pingMs: z.number().int().min(0).max(30000).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId");
  const records = await readRecords();
  const now = Date.now();

  const enriched = records.map((rec) => {
    if (rec.status === "in_class") {
      const lastSeenMs = new Date(rec.lastSeenAt || rec.enteredAt).getTime();
      if (now - lastSeenMs > OFFLINE_THRESHOLD_MS) {
        return { ...rec, status: "offline" as const };
      }
    }
    return rec;
  });

  const filtered = roomId
    ? enriched.filter((r) => r.roomId === roomId)
    : enriched;

  return NextResponse.json({
    ok: true,
    records: filtered.slice(0, 150),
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

    const records = await readRecords();
    const nowIso = new Date().toISOString();

    if (parsed.data.action === "enter") {
      const newRecord: LiveAttendanceRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId: parsed.data.roomId,
        roomTitle: parsed.data.roomTitle,
        participantId: parsed.data.participantId,
        participantName: parsed.data.participantName,
        role: parsed.data.role,
        enteredAt: nowIso,
        lastSeenAt: nowIso,
        exitedAt: null,
        durationSeconds: 0,
        status: "in_class",
        pingMs: parsed.data.pingMs,
      };

      const updated = [newRecord, ...records].slice(0, 500);
      await writeRecords(updated);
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
      records[idx] = {
        ...target,
        lastSeenAt: nowIso,
        durationSeconds,
        status: "in_class",
        pingMs: parsed.data.pingMs ?? target.pingMs,
      };
      await writeRecords(records);
      return NextResponse.json({ ok: true, record: records[idx] });
    }

    // action === "exit"
    records[idx] = {
      ...target,
      lastSeenAt: nowIso,
      exitedAt: nowIso,
      durationSeconds,
      status: "completed",
    };

    await writeRecords(records);
    return NextResponse.json({ ok: true, record: records[idx] });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت زمان ورود و خروج." },
      { status: 500 }
    );
  }
}
