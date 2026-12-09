import fs from "fs/promises";
import path from "path";
import type { SchoolDbData } from "@/lib/db";
import {
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import type {
  HamyarAttendanceItem,
  HamyarAttendanceSession,
  HamyarConnectionState,
} from "@/lib/hamyar";
import {
  computeLateMinutes,
  detectTehranPeriod,
  getTehranDateKey,
  getTehranTimeString,
  mapSessionsToTehranPeriods,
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
  nationalId?: string;
  connectionState?: HamyarConnectionState;
  disconnectCount?: number;
  activeMinutes?: number;
  source?: "hamyar" | "local";
  sessions?: HamyarAttendanceSession[];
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
  resolvedId: string;
  name: string;
  role: string;
  roleLabel: string;
  classCode?: string;
  nationalId?: string;
} {
  const students = resolveStudentsList(db);
  const staff = resolveStaffList(db);
  const classes = resolveClassesList(db);
  const classCodes = classes.map((c) => c.code);

  const student = students.find(
    (s) => s.id === participantId || s.nationalId === participantId
  );
  if (student) {
    return {
      resolvedId: student.id,
      name: student.name,
      role: "student",
      roleLabel: "دانش‌آموز",
      classCode: student.classCode,
      nationalId: student.nationalId,
    };
  }

  const member = staff.find(
    (m) => m.id === participantId || m.nationalId === participantId
  );
  if (member) {
    const roleLabel =
      member.role === "admin"
        ? "مدیر کل"
        : member.role === "deputy"
        ? "معاون"
        : "دبیر";
    return {
      resolvedId: member.id,
      name: member.name,
      role: member.role,
      roleLabel,
      classCode:
        inferClassCodeFromRoomTitle(roomTitle, classCodes) ||
        member.assignedClasses.find((c) => c !== "همه" && c !== "همه کلاس‌ها"),
      nationalId: member.nationalId,
    };
  }

  const cleanFallbackName = fallbackName.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const isStudent = fallbackRole === "student" || fallbackRole === "attendee";
  return {
    resolvedId: participantId,
    name: cleanFallbackName || fallbackName,
    role: isStudent ? "student" : fallbackRole,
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

function normalizeHamyarConnectionState(
  rawState: string | undefined
): HamyarConnectionState {
  if (rawState === "connected" || rawState === "unstable" || rawState === "disconnected") {
    return rawState;
  }
  return "disconnected";
}

/**
 * Maps authoritative Hamyar v1 Attendance items onto per-period SchoolCRM LiveAttendanceRecords,
 * ignoring ghost-* IDs, resolving SchoolCRM student/staff identities, and merging local
 * "ضمانت حضور" verifications and ping telemetry.
 */
export function mapHamyarAttendanceToLiveRecords(
  items: HamyarAttendanceItem[],
  localRecords: LiveAttendanceRecord[],
  db: SchoolDbData,
  tehranDate: string,
  nowMs = Date.now()
): LiveAttendanceRecord[] {
  const periodConfigs = db.schoolSettings?.periodSchedules;
  const activePeriodNow = detectTehranPeriod(nowMs, periodConfigs)?.id ?? null;
  const isToday = tehranDate === getTehranDateKey(nowMs);

  // Index local records for merging verifications & ping metrics
  const localByKey = new Map<string, LiveAttendanceRecord[]>();
  for (const rec of localRecords) {
    const recDate = rec.tehranDate || getTehranDateKey(rec.enteredAt);
    if (recDate !== tehranDate) continue;
    const identity = resolveParticipantIdentity(
      db,
      rec.participantId,
      rec.participantName,
      rec.role,
      rec.roomTitle
    );
    const key = `${rec.roomId}::${identity.resolvedId}`;
    const list = localByKey.get(key) || [];
    list.push(rec);
    localByKey.set(key, list);
  }

  const output: LiveAttendanceRecord[] = [];

  for (const item of items) {
    if (!item.externalUserId || item.externalUserId.startsWith("ghost-")) {
      continue;
    }

    const identity = resolveParticipantIdentity(
      db,
      item.externalUserId,
      item.participantName,
      item.role,
      item.roomTitle
    );

    const connState = normalizeHamyarConnectionState(item.connectionState);
    const localMatches =
      localByKey.get(`${item.roomId}::${identity.resolvedId}`) || [];
    const latestLocal = localMatches[0];
    const allVerifications = localMatches.flatMap((l) => l.verifications || []);

    const periodSummaries = mapSessionsToTehranPeriods(
      item.sessions || [],
      tehranDate,
      periodConfigs,
      nowMs
    );

    if (periodSummaries.length > 0) {
      for (const ps of periodSummaries) {
        const isOngoingPeriod = isToday && activePeriodNow === ps.period;
        const status: "in_class" | "completed" | "offline" =
          connState === "connected" || connState === "unstable"
            ? isOngoingPeriod || ps.leftAt === null
              ? "in_class"
              : "completed"
            : isOngoingPeriod
            ? "offline"
            : "completed";

        const periodVerifications = allVerifications.filter(
          (v) => v.period === ps.period || v.period === null
        );

        output.push({
          id: `hamyar-${item.roomId}-${identity.resolvedId}-${tehranDate}-p${ps.period}`,
          roomId: item.roomId,
          roomTitle: item.roomTitle,
          classCode: identity.classCode,
          participantId: identity.resolvedId,
          participantName: identity.name,
          nationalId: identity.nationalId,
          role: identity.role,
          roleLabel: identity.roleLabel,
          enteredAt: ps.joinedAt,
          lastSeenAt:
            item.lastSeenAt || ps.leftAt || ps.joinedAt,
          exitedAt: ps.leftAt,
          durationSeconds: ps.activeSeconds,
          activeMinutes: ps.activeMinutes,
          lateMinutes: ps.lateMinutes,
          status,
          connectionState: connState,
          disconnectCount: item.disconnectCount ?? 0,
          pingMs: latestLocal?.pingMs,
          rttMs: latestLocal?.rttMs,
          online: connState !== "disconnected",
          tabVisible: latestLocal?.tabVisible ?? true,
          hamyarStatus: connState,
          tehranDate,
          period: ps.period,
          source: "hamyar",
          sessions: item.sessions,
          connectionEvents: latestLocal?.connectionEvents || [],
          verifications: periodVerifications,
        });
      }
    } else {
      // Fallback when sessions fall outside scheduled periods or are empty
      const fallbackJoined =
        item.firstJoinedAt ||
        item.lastSeenAt ||
        new Date(nowMs).toISOString();
      const fallbackPeriod =
        detectTehranPeriod(fallbackJoined, periodConfigs)?.id ?? null;
      const lateMinutes = computeLateMinutes(
        fallbackJoined,
        fallbackPeriod,
        periodConfigs
      );
      const activeSeconds = Math.max(0, Math.round(item.activeSeconds || 0));
      const status: "in_class" | "completed" | "offline" =
        connState === "connected" || connState === "unstable"
          ? "in_class"
          : isToday
          ? "offline"
          : "completed";

      output.push({
        id: `hamyar-${item.roomId}-${identity.resolvedId}-${tehranDate}`,
        roomId: item.roomId,
        roomTitle: item.roomTitle,
        classCode: identity.classCode,
        participantId: identity.resolvedId,
        participantName: identity.name,
        nationalId: identity.nationalId,
        role: identity.role,
        roleLabel: identity.roleLabel,
        enteredAt: fallbackJoined,
        lastSeenAt: item.lastSeenAt || fallbackJoined,
        exitedAt: connState === "disconnected" ? item.lastSeenAt : null,
        durationSeconds: activeSeconds,
        activeMinutes: Math.round(activeSeconds / 60),
        lateMinutes,
        status,
        connectionState: connState,
        disconnectCount: item.disconnectCount ?? 0,
        pingMs: latestLocal?.pingMs,
        rttMs: latestLocal?.rttMs,
        online: connState !== "disconnected",
        tabVisible: latestLocal?.tabVisible ?? true,
        hamyarStatus: connState,
        tehranDate,
        period: fallbackPeriod,
        source: "hamyar",
        sessions: item.sessions || [],
        connectionEvents: latestLocal?.connectionEvents || [],
        verifications: allVerifications,
      });
    }
  }

  return output;
}
