// Server-only Hamyar Organization API client (https://class.redt.pro/api/v1)
import { recordSystemError } from "@/lib/errorMonitor";

const HAMYAR_API_BASE =
  process.env.HAMYAR_API_BASE || "https://class.redt.pro/api/v1";
const HAMYAR_API_KEY = process.env.HAMYAR_API_KEY || "";

export interface HamyarApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export async function hamyarFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<HamyarApiResult<T>> {
  if (!HAMYAR_API_KEY) {
    return {
      ok: false,
      status: 500,
      error: "کلید API سرویس همیار (HAMYAR_API_KEY) در سرور تنظیم نشده است.",
    };
  }

  const url = `${HAMYAR_API_BASE}${path.startsWith("/") ? path : `/${path}`}`;

  try {
    const res = await fetch(url, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(4500),
      headers: {
        Authorization: `Bearer ${HAMYAR_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(options.headers || {}),
      },
      cache: "no-store",
    });

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const errorMsg =
        res.status === 401
          ? "کلید API همیار نامعتبر یا منقضی شده است (401 Unauthorized)."
          : res.status === 403
          ? "دسترسی این عملیات روی کلید API همیار فعال نیست (403 Forbidden)."
          : `پاسخ غیرمنتظره از سرور همیار (کد ${res.status}).`;
      return {
        ok: false,
        status: res.status,
        error: errorMsg,
      };
    }

    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      const errMsg = json.error || `خطای سرویس همیار (کد ${res.status})`;
      recordSystemError({
        source: "hamyar",
        statusCode: res.status,
        message: errMsg,
        path,
      });
      return {
        ok: false,
        status: res.status,
        error: errMsg,
      };
    }

    return { ok: true, status: res.status, data: json };
  } catch {
    recordSystemError({
      source: "hamyar",
      statusCode: 502,
      message: "عدم دسترسی به سرور کلاس آنلاین همیار (class.redt.pro).",
      path,
    });
    return {
      ok: false,
      status: 502,
      error: "عدم دسترسی به سرور کلاس آنلاین همیار (class.redt.pro).",
    };
  }
}

export interface HamyarAttendanceSession {
  joinedAt: string;
  leftAt: string | null;
  durationSeconds?: number;
}

export type HamyarConnectionState = "connected" | "unstable" | "disconnected";

export interface HamyarAttendanceItem {
  roomId: string;
  roomTitle: string;
  externalUserId: string;
  participantName: string;
  role: string;
  connectionState: HamyarConnectionState | string;
  firstJoinedAt: string | null;
  lastSeenAt: string | null;
  activeSeconds: number;
  disconnectCount: number;
  sessions: HamyarAttendanceSession[];
  manualStatus?: string;
  manualNote?: string;
  verifiedAt?: string | null;
}

export interface HamyarAttendanceResponse {
  date: string;
  timezone: string;
  items: HamyarAttendanceItem[];
}

export interface HamyarAttendanceFetchResult {
  ok: boolean;
  data: HamyarAttendanceResponse | null;
  stale: boolean;
  error?: string;
}

interface AttendanceCacheEntry {
  data: HamyarAttendanceResponse;
  fetchedAt: number;
}

const ATTENDANCE_CACHE_TTL_MS = 5_000;
const attendanceCache = new Map<string, AttendanceCacheEntry>();

/**
 * Fetches authoritative attendance from Hamyar v1 API with a 5-second server-side cache
 * and stale-fallback so temporary upstream hiccups never clear live monitoring.
 */
export async function fetchHamyarAttendance(params: {
  date: string;
  roomId?: string | null;
}): Promise<HamyarAttendanceFetchResult> {
  const date = params.date;
  const roomId = params.roomId?.trim() || null;
  const cacheKey = `${date}::${roomId || "all"}`;
  const cached = attendanceCache.get(cacheKey);
  const now = Date.now();

  if (cached && now - cached.fetchedAt < ATTENDANCE_CACHE_TTL_MS) {
    return { ok: true, data: cached.data, stale: false };
  }

  const path = roomId
    ? `/rooms/${encodeURIComponent(roomId)}/attendance?date=${encodeURIComponent(date)}`
    : `/attendance?date=${encodeURIComponent(date)}`;

  const res = await hamyarFetch<HamyarAttendanceResponse>(path);

  if (res.ok && res.data && Array.isArray(res.data.items)) {
    const cleanItems = res.data.items.filter(
      (item) =>
        item &&
        typeof item.externalUserId === "string" &&
        !item.externalUserId.startsWith("ghost-")
    );
    const normalized: HamyarAttendanceResponse = {
      date: res.data.date || date,
      timezone: res.data.timezone || "Asia/Tehran",
      items: cleanItems,
    };
    attendanceCache.set(cacheKey, { data: normalized, fetchedAt: Date.now() });
    return { ok: true, data: normalized, stale: false };
  }

  if (cached) {
    return {
      ok: true,
      data: cached.data,
      stale: true,
      error: res.error,
    };
  }

  return {
    ok: false,
    data: null,
    stale: false,
    error: res.error,
  };
}
