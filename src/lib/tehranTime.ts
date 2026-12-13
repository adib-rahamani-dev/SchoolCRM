import {
  DEFAULT_PERIOD_SCHEDULES,
  type PeriodScheduleConfig,
} from "@/types/crm";

export type PeriodNumber = 1 | 2 | 3 | 4;

export interface ClassPeriodDef {
  id: PeriodNumber;
  label: string;
  range: string;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  graceMinutes: number;
}

export const TEHRAN_TIMEZONE = "Asia/Tehran";

function parseHmToMinutes(hm: string, fallback: number): number {
  const parts = hm.split(":");
  if (parts.length !== 2) return fallback;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
}

export function buildClassPeriods(
  configs?: PeriodScheduleConfig[] | null
): ClassPeriodDef[] {
  const source =
    Array.isArray(configs) && configs.length > 0
      ? configs
      : DEFAULT_PERIOD_SCHEDULES;
  return source.map((cfg, idx) => {
    const def = DEFAULT_PERIOD_SCHEDULES[idx] || DEFAULT_PERIOD_SCHEDULES[0];
    const startTime = cfg.startTime || def.startTime;
    const endTime = cfg.endTime || def.endTime;
    return {
      id: cfg.id,
      label: cfg.label || def.label,
      range: `${startTime} - ${endTime}`,
      startTime,
      endTime,
      startMinutes: parseHmToMinutes(startTime, 8 * 60 + idx * 90),
      endMinutes: parseHmToMinutes(endTime, 9 * 60 + 30 + idx * 90),
      graceMinutes:
        typeof cfg.graceMinutes === "number" ? cfg.graceMinutes : 10,
    };
  });
}

export const CLASS_PERIODS: ClassPeriodDef[] = buildClassPeriods();

function toDate(input?: Date | string | number | null): Date {
  if (input instanceof Date) return input;
  if (typeof input === "number" || typeof input === "string") {
    const d = new Date(input);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

/** Returns YYYY-MM-DD in Asia/Tehran */
export function getTehranDateKey(input?: Date | string | number | null): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TEHRAN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Returns Persian calendar date YYYY/MM/DD in Asia/Tehran */
export function getTehranPersianDate(
  input?: Date | string | number | null
): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: TEHRAN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Returns HH:MM:SS in Asia/Tehran */
export function getTehranTimeString(
  input?: Date | string | number | null
): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: TEHRAN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

/** Returns full Persian date & time in Asia/Tehran */
export function formatTehranDateTime(
  input?: Date | string | number | null
): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: TEHRAN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Returns minutes since 00:00 in Asia/Tehran */
export function getTehranMinutesOfDay(
  input?: Date | string | number | null
): number {
  const d = toDate(input);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TEHRAN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/** Detects exact active Tehran class period (1-4), or null if outside period windows */
export function detectTehranPeriod(
  input?: Date | string | number | null,
  configs?: PeriodScheduleConfig[] | null
): ClassPeriodDef | null {
  const mins = getTehranMinutesOfDay(input);
  const periods = buildClassPeriods(configs);
  return (
    periods.find(
      (p) => mins >= p.startMinutes && mins <= p.endMinutes
    ) ?? null
  );
}

/** Returns active period or nearest upcoming/current period for default UI selection */
export function getDefaultTehranPeriod(
  input?: Date | string | number | null,
  configs?: PeriodScheduleConfig[] | null
): PeriodNumber {
  const exact = detectTehranPeriod(input, configs);
  if (exact) return exact.id;
  const periods = buildClassPeriods(configs);
  const mins = getTehranMinutesOfDay(input);
  for (const p of periods) {
    if (mins < p.endMinutes) return p.id;
  }
  return 4;
}

/** Calculates late minutes for an entry timestamp within a period */
export function computeLateMinutes(
  enteredAt: string | Date | number,
  periodId?: PeriodNumber | null,
  configs?: PeriodScheduleConfig[] | null
): number {
  if (!periodId) return 0;
  const periods = buildClassPeriods(configs);
  const periodDef = periods.find((p) => p.id === periodId);
  if (!periodDef) return 0;
  const mins = getTehranMinutesOfDay(enteredAt);
  const diff = mins - periodDef.startMinutes;
  if (diff <= periodDef.graceMinutes) return 0;
  if (mins > periodDef.endMinutes) return 0;
  return diff;
}

/** Converts YYYY-MM-DD and HH:MM in Asia/Tehran (+03:30) to epoch ms */
export function tehranDateHmToMs(tehranDate: string, hm: string): number {
  const [hRaw = "00", mRaw = "00"] = hm.split(":");
  const hh = hRaw.padStart(2, "0");
  const mm = mRaw.padStart(2, "0");
  const ms = new Date(`${tehranDate}T${hh}:${mm}:00+03:30`).getTime();
  return Number.isNaN(ms) ? Date.now() : ms;
}

export interface PeriodSessionSummary {
  period: PeriodNumber;
  joinedAt: string;
  leftAt: string | null;
  activeSeconds: number;
  activeMinutes: number;
  lateMinutes: number;
}

/**
 * Maps a participant's Hamyar sessions for a given Tehran date onto each
 * overlapping class period, computing join time, active seconds/minutes, and tardiness.
 */
export function mapSessionsToTehranPeriods(
  sessions: Array<{
    joinedAt: string;
    leftAt: string | null;
    durationSeconds?: number;
  }>,
  tehranDate: string,
  configs?: PeriodScheduleConfig[] | null,
  nowMs = Date.now()
): PeriodSessionSummary[] {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];
  const periods = buildClassPeriods(configs);
  const results: PeriodSessionSummary[] = [];

  for (const period of periods) {
    const pStartMs = tehranDateHmToMs(tehranDate, period.startTime);
    const pEndMs = tehranDateHmToMs(tehranDate, period.endTime);

    let totalOverlapSec = 0;
    let earliestJoinMs: number | null = null;
    let latestLeaveMs: number | null = null;
    let hasOngoingInPeriod = false;

    for (const s of sessions) {
      const sStartMs = new Date(s.joinedAt).getTime();
      if (Number.isNaN(sStartMs)) continue;

      let sEndMs: number;
      if (s.leftAt) {
        const parsedLeft = new Date(s.leftAt).getTime();
        sEndMs = Number.isNaN(parsedLeft) ? nowMs : parsedLeft;
      } else if (typeof s.durationSeconds === "number" && s.durationSeconds > 0 && nowMs - sStartMs > s.durationSeconds * 1000 + 60_000) {
        sEndMs = sStartMs + s.durationSeconds * 1000;
      } else {
        sEndMs = nowMs;
        hasOngoingInPeriod = true;
      }

      const overlapStart = Math.max(sStartMs, pStartMs);
      const overlapEnd = Math.min(sEndMs, pEndMs);
      if (overlapEnd <= overlapStart) continue;

      totalOverlapSec += Math.max(1, Math.round((overlapEnd - overlapStart) / 1000));
      if (earliestJoinMs === null || sStartMs < earliestJoinMs) {
        earliestJoinMs = sStartMs;
      }
      if (!s.leftAt) {
        hasOngoingInPeriod = true;
      } else if (latestLeaveMs === null || sEndMs > latestLeaveMs) {
        latestLeaveMs = sEndMs;
      }
    }

    if (earliestJoinMs !== null && totalOverlapSec > 0) {
      const effectiveJoinMs = Math.max(earliestJoinMs, pStartMs);
      const diffMins = Math.max(0, Math.round((earliestJoinMs - pStartMs) / 60_000));
      const lateMinutes = diffMins > period.graceMinutes ? diffMins : 0;

      results.push({
        period: period.id,
        joinedAt: new Date(
          earliestJoinMs < pStartMs ? earliestJoinMs : effectiveJoinMs
        ).toISOString(),
        leftAt: hasOngoingInPeriod
          ? null
          : latestLeaveMs
          ? new Date(Math.min(latestLeaveMs, pEndMs)).toISOString()
          : null,
        activeSeconds: totalOverlapSec,
        activeMinutes: Math.max(1, Math.round(totalOverlapSec / 60)),
        lateMinutes,
      });
    }
  }

  return results;
}

export type ConnectionHealthState = "stable" | "unstable" | "disconnected";

export interface ConnectionBadgeInfo {
  state: ConnectionHealthState;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export function getConnectionBadge(
  lastSeenAt: string | number | null | undefined,
  opts?: {
    pingMs?: number;
    online?: boolean;
    status?: string;
    connectionState?: "connected" | "unstable" | "disconnected" | string;
    nowMs?: number;
  }
): ConnectionBadgeInfo {
  if (opts?.connectionState === "connected") {
    return {
      state: "stable",
      label: "متصل",
      badgeClass:
        "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
      dotClass: "bg-emerald-500 animate-pulse",
    };
  }
  if (opts?.connectionState === "unstable") {
    return {
      state: "unstable",
      label: "ناپایدار",
      badgeClass: "bg-amber-500/10 text-amber-600 border border-amber-500/20",
      dotClass: "bg-amber-500 animate-pulse",
    };
  }
  if (opts?.connectionState === "disconnected") {
    return {
      state: "disconnected",
      label: "قطع اتصال",
      badgeClass: "bg-rose-500/10 text-rose-600 border border-rose-500/20",
      dotClass: "bg-rose-500",
    };
  }

  const now = opts?.nowMs ?? Date.now();
  const lastMs = lastSeenAt ? new Date(lastSeenAt).getTime() : 0;
  const ageMs = lastMs > 0 ? Math.max(0, now - lastMs) : Infinity;

  if (
    opts?.status === "offline" ||
    opts?.online === false ||
    ageMs > 45_000
  ) {
    return {
      state: "disconnected",
      label: "قطع اتصال",
      badgeClass: "bg-rose-500/10 text-rose-600 border border-rose-500/20",
      dotClass: "bg-rose-500",
    };
  }

  if (ageMs > 20_000 || (opts?.pingMs !== undefined && opts.pingMs > 800)) {
    return {
      state: "unstable",
      label: "ناپایدار",
      badgeClass: "bg-amber-500/10 text-amber-600 border border-amber-500/20",
      dotClass: "bg-amber-500 animate-pulse",
    };
  }

  return {
    state: "stable",
    label: "متصل",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
    dotClass: "bg-emerald-500 animate-pulse",
  };
}

export function getMuseScheduleState(opts?: {
  lastWakeAt?: string | null;
}): {
  isAwake: boolean;
  windowLabel: string;
  lastWakeAt: string | null;
  isHealthy: boolean;
  minutesSinceWake: number | null;
} {
  const mins = getTehranMinutesOfDay();
  // Awake 08:00 (480) to 23:50 (1430); Sleeping 23:50 to 08:00
  const isAwake = mins >= 8 * 60 && mins < 23 * 60 + 50;
  const lastWakeAt = opts?.lastWakeAt ?? null;
  let minutesSinceWake: number | null = null;
  if (lastWakeAt) {
    const ms = new Date(lastWakeAt).getTime();
    if (!Number.isNaN(ms)) {
      minutesSinceWake = Math.max(0, Math.round((Date.now() - ms) / 60_000));
    }
  }
  const isHealthy = Boolean(
    isAwake && minutesSinceWake !== null && minutesSinceWake <= 10
  );
  return {
    isAwake,
    windowLabel: "08:00 - 23:50",
    lastWakeAt,
    isHealthy,
    minutesSinceWake,
  };
}
