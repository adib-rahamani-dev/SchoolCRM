export type PeriodNumber = 1 | 2 | 3 | 4;

export interface ClassPeriodDef {
  id: PeriodNumber;
  label: string;
  range: string;
  startMinutes: number;
  endMinutes: number;
}

export const TEHRAN_TIMEZONE = "Asia/Tehran";

export const CLASS_PERIODS: ClassPeriodDef[] = [
  {
    id: 1,
    label: "زنگ اول",
    range: "08:00 - 08:50",
    startMinutes: 8 * 60,
    endMinutes: 8 * 60 + 50,
  },
  {
    id: 2,
    label: "زنگ دوم",
    range: "09:00 - 09:50",
    startMinutes: 9 * 60,
    endMinutes: 9 * 60 + 50,
  },
  {
    id: 3,
    label: "زنگ سوم",
    range: "10:00 - 10:50",
    startMinutes: 10 * 60,
    endMinutes: 10 * 60 + 50,
  },
  {
    id: 4,
    label: "زنگ چهارم",
    range: "11:00 - 11:50",
    startMinutes: 11 * 60,
    endMinutes: 11 * 60 + 50,
  },
];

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
  input?: Date | string | number | null
): ClassPeriodDef | null {
  const mins = getTehranMinutesOfDay(input);
  return (
    CLASS_PERIODS.find(
      (p) => mins >= p.startMinutes && mins <= p.endMinutes
    ) ?? null
  );
}

/** Returns active period or nearest upcoming/current period for default UI selection */
export function getDefaultTehranPeriod(
  input?: Date | string | number | null
): PeriodNumber {
  const exact = detectTehranPeriod(input);
  if (exact) return exact.id;
  const mins = getTehranMinutesOfDay(input);
  if (mins < CLASS_PERIODS[0].endMinutes) return 1;
  if (mins < CLASS_PERIODS[1].endMinutes) return 2;
  if (mins < CLASS_PERIODS[2].endMinutes) return 3;
  return 4;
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
