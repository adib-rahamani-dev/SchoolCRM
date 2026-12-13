import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, type SessionPayload, type UserRole } from "@/lib/security";

export function getClientMeta(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const userAgent = req.headers.get("user-agent") || "unknown";
  return { ip, userAgent };
}

export function requireSession(
  req: NextRequest,
  allowedRoles?: UserRole[]
):
  | { ok: true; session: SessionPayload; ip: string; userAgent: string }
  | { ok: false; response: NextResponse } {
  const cookie =
    req.cookies.get("schoolcrm_session")?.value ||
    req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: cookie ? "نشست ورود منقضی یا لغو شده است." : "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  const { ip, userAgent } = getClientMeta(req);
  return { ok: true, session, ip, userAgent };
}

// ── Per-IP/username login rate-limiting (5 failed attempts -> 15 min lockout) ──
interface LoginAttemptBucket {
  count: number;
  lockedUntil: number;
}
const loginAttempts = new Map<string, LoginAttemptBucket>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const bucket = loginAttempts.get(key);
  if (!bucket) return { allowed: true };
  if (bucket.lockedUntil > Date.now()) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((bucket.lockedUntil - Date.now()) / 1000),
    };
  }
  return { allowed: true };
}

export function recordFailedLogin(key: string): void {
  const prev = loginAttempts.get(key) ?? { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  loginAttempts.set(key, {
    count: nextCount,
    lockedUntil: nextCount >= 5 ? Date.now() + 15 * 60_000 : 0,
  });
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}

// ── SSRF Guard for outbound URLs (blocks private/loopback/metadata IPs) ──
export function isPrivateOrLoopbackUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return true;
    }
    // IPv4 private & link-local ranges
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 10) return true;
      if (a === 127) return true;
      if (a === 169 && b === 254) return true; // Cloud metadata 169.254.169.254
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
    }
    return false;
  } catch {
    return true;
  }
}
