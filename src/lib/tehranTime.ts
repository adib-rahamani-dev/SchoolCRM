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
    nowMs?: number;
  }
): ConnectionBadgeInfo {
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
      label: "اتصال ناپایدار / در حال اتصال مجدد",
      badgeClass: "bg-amber-500/10 text-amber-600 border border-amber-500/20",
      dotClass: "bg-amber-500 animate-pulse",
    };
  }

  return {
    state: "stable",
    label: "متصل (پایدار)",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
    dotClass: "bg-emerald-500 animate-pulse",
  };
}
