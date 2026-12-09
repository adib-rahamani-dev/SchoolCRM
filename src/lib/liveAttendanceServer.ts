import fs from "fs/promises";
import path from "path";
import type { SchoolDbData } from "@/lib/db";
import {
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import {
  computeLateMinutes,
  detectTehranPeriod,
  getTehranDateKey,
  getTehranTimeString,
  type PeriodNumber,
} from "@/lib/tehranTime";

export interface ConnectionEventRecord {
  type: "disconnected" | "reconnected";
  at: string;
  tehranTime: string;
  reason?: string;
}

export interface AttendanceVerificationRecord {
  id: string;
  period: PeriodNumber | null;
  status: "confirmed" | "missed";
  at: string;
  tehranTime: string;
}

export interface LiveAttendanceRecord {
  id: string;
  roomId: string;
  roomTitle: string;
  classCode?: string;
  participantId: string;
  participantName: string;
  role: string;
  roleLabel?: string;
  enteredAt: string;
  lastSeenAt: string;
  exitedAt: string | null;
  durationSeconds: number;
  lateMinutes?: number;
  status: "in_class" | "completed" | "offline";
  pingMs?: number;
  rttMs?: number;
  online?: boolean;
  tabVisible?: boolean;
  hamyarStatus?: string;
  tehranDate?: string;
  period?: PeriodNumber | null;
  connectionEvents?: ConnectionEventRecord[];
  verifications?: AttendanceVerificationRecord[];
}

const DATA_DIR = process.env.VERCEL
  ? "/tmp/schoolcrm-data"
  : path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "live-attendance.json");
export const OFFLINE_THRESHOLD_MS = 45_000;

export async function readLiveAttendanceRecords(): Promise<
  LiveAttendanceRecord[]
> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeLiveAttendanceRecords(
  records: LiveAttendanceRecord[]
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(records, null, 2), "utf8");
}

function inferClassCodeFromRoomTitle(
  roomTitle: string,
  classCodes: string[]
): string | undefined {
  const lower = roomTitle.toLowerCase();
  const found = classCodes.find((code) => lower.includes(code.toLowerCase()));
  return found;
}

export function resolveParticipantIdentity(
  db: SchoolDbData,
  participantId: string,
  fallbackName: string,
  fallbackRole: string,
  roomTitle: string
): {
  name: string;
  role: string;
  roleLabel: string;
  classCode?: string;
} {
  const students = resolveStudentsList(db);
  const staff = resolveStaffList(db);
  const classes = resolveClassesList(db);
  const classCodes = classes.map((c) => c.code);

  const student = students.find((s) => s.id === participantId);
  if (student) {
    return {
      name: student.name,
      role: "student",
      roleLabel: "دانش‌آموز",
      classCode: student.classCode,
    };
  }

  const member = staff.find((m) => m.id === participantId);
  if (member) {
    const roleLabel =
      member.role === "admin"
        ? "مدیر کل"
        : member.role === "deputy"
        ? "معاون"
        : "دبیر";
    return {
      name: member.name,
      role: member.role,
      roleLabel,
      classCode:
        inferClassCodeFromRoomTitle(roomTitle, classCodes) ||
        member.assignedClasses.find((c) => c !== "همه" && c !== "همه کلاس‌ها"),
    };
  }

  const cleanFallbackName = fallbackName.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const isStudent = fallbackRole === "student";
  return {
    name: cleanFallbackName || fallbackName,
    role: fallbackRole,
    roleLabel: isStudent ? "دانش‌آموز" : "دبیر",
    classCode: inferClassCodeFromRoomTitle(roomTitle, classCodes),
  };
}

/** Normalizes stale in_class records to offline, enriches roster names/Tehran fields, and deduplicates */
export function normalizeAndEnrichLiveRecords(
  records: LiveAttendanceRecord[],
  db: SchoolDbData,
  nowMs = Date.now()
): { enriched: LiveAttendanceRecord[]; mutated: boolean } {
  let mutated = false;
  const periodConfigs = db.schoolSettings?.periodSchedules;
  const enrichedAll = records.map((rec) => {
    const identity = resolveParticipantIdentity(
      db,
      rec.participantId,
      rec.participantName,
      rec.role,
      rec.roomTitle
    );
    const tehranDate = rec.tehranDate || getTehranDateKey(rec.enteredAt);
    const period =
      rec.period !== undefined
        ? rec.period
        : detectTehranPeriod(rec.enteredAt, periodConfigs)?.id ?? null;
    const lateMinutes =
      rec.lateMinutes !== undefined
        ? rec.lateMinutes
        : computeLateMinutes(rec.enteredAt, period, periodConfigs);

    let nextStatus = rec.status;
    let nextEvents = rec.connectionEvents ? [...rec.connectionEvents] : [];

    if (rec.status === "in_class") {
      const lastSeenMs = new Date(rec.lastSeenAt || rec.enteredAt).getTime();
      if (nowMs - lastSeenMs > OFFLINE_THRESHOLD_MS) {
        nextStatus = "offline";
        const lastEvt = nextEvents[nextEvents.length - 1];
        if (!lastEvt || lastEvt.type !== "disconnected") {
          const disconnectIso = new Date(
            lastSeenMs + OFFLINE_THRESHOLD_MS
          ).toISOString();
          nextEvents = [
            ...nextEvents,
            {
              type: "disconnected" as const,
              at: disconnectIso,
              tehranTime: getTehranTimeString(disconnectIso),
              reason: "عدم دریافت ضربان اتصال",
            },
          ].slice(-30);
          mutated = true;
        }
      }
    }

    return {
      ...rec,
      participantName: identity.name,
      role: identity.role,
      roleLabel: identity.roleLabel,
      classCode: rec.classCode || identity.classCode,
      tehranDate,
      period,
      lateMinutes,
      status: nextStatus,
      connectionEvents: nextEvents,
      verifications: rec.verifications || [],
    };
  });

  // Deduplicate active/offline records by (roomId, participantId), keeping the most recent
  const seenActiveKeys = new Set<string>();
  const deduplicated: LiveAttendanceRecord[] = [];
  for (const rec of enrichedAll) {
    if (rec.status === "in_class" || rec.status === "offline") {
      const key = `${rec.roomId}::${rec.participantId}`;
      if (seenActiveKeys.has(key)) continue;
      seenActiveKeys.add(key);
    }
    deduplicated.push(rec);
  }

  return { enriched: deduplicated, mutated };
}
