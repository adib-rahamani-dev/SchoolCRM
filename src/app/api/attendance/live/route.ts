import { NextResponse } from "next/server";
import { z } from "zod";
import fs from "fs/promises";
import path from "path";

export interface LiveAttendanceRecord {
  id: string;
  roomId: string;
  roomTitle: string;
  participantId: string;
  participantName: string;
  role: string;
  enteredAt: string;
  exitedAt: string | null;
  durationSeconds: number;
  status: "in_class" | "completed";
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "live-attendance.json");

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
  action: z.enum(["enter", "exit"]),
  recordId: z.string().optional(),
  roomId: z.string().min(1).max(80),
  roomTitle: z.string().min(1).max(120),
  participantId: z.string().min(1).max(80),
  participantName: z.string().min(1).max(100),
  role: z.string().min(1).max(30).default("student"),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId");
  const records = await readRecords();

  const filtered = roomId
    ? records.filter((r) => r.roomId === roomId)
    : records;

  return NextResponse.json({
    ok: true,
    records: filtered.slice(0, 100),
  });
}

export async function POST(request: Request) {
  try {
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
        exitedAt: null,
        durationSeconds: 0,
        status: "in_class",
      };

      const updated = [newRecord, ...records].slice(0, 500);
      await writeRecords(updated);
      return NextResponse.json({ ok: true, record: newRecord });
    }

    // action === "exit"
    const idx = records.findIndex((r) =>
      parsed.data.recordId
        ? r.id === parsed.data.recordId
        : r.roomId === parsed.data.roomId &&
          r.participantId === parsed.data.participantId &&
          r.status === "in_class"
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

    records[idx] = {
      ...target,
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
