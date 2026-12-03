import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// In-memory sliding window rate limiter for API routes
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;

const SUSPICIOUS_PATTERNS = [
  /<script\b[^>]*>/i,
  /javascript:/i,
  /onerror\s*=/i,
  /onload\s*=/i,
  /union\s+select/i,
  /drop\s+table/i,
  /--\s*$/m,
  /\.\.\//,
];

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "127.0.0.1";
  }
  return request.headers.get("x-real-ip") || "127.0.0.1";
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' wss: https:",
    "frame-src 'self' https://class.redt.pro",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set(
    "Permissions-Policy",
    'camera=(self "https://class.redt.pro"), microphone=(self "https://class.redt.pro"), display-capture=(self "https://class.redt.pro"), fullscreen=(self "https://class.redt.pro"), geolocation=(), payment=(), usb=()'
  );
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains"
  );
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const fullTarget = `${pathname}${search}`;

  // 1. Block obvious path traversal / XSS / SQLi probes in URL
  if (SUSPICIOUS_PATTERNS.some((pattern) => pattern.test(fullTarget))) {
    const blocked = NextResponse.json(
      { error: "درخواست نامعتبر مسدود شد (Security WAF Block)" },
      { status: 403 }
    );
    return applySecurityHeaders(blocked);
  }

  // 2. Rate limiting & CSRF Origin check for API routes
  if (pathname.startsWith("/api/")) {
    const ip = getClientIp(request);
    const now = Date.now();
    const record = rateLimitMap.get(ip);

    if (!record || now > record.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    } else {
      record.count += 1;
      if (record.count > RATE_LIMIT_MAX_REQUESTS) {
        const retryAfter = Math.ceil((record.resetAt - now) / 1000);
        const limited = NextResponse.json(
          { error: "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید." },
          {
            status: 429,
            headers: { "Retry-After": String(retryAfter) },
          }
        );
        return applySecurityHeaders(limited);
      }
    }

    // Mutating requests must match same-origin
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      const origin = request.headers.get("origin");
      const host = request.headers.get("host");
      if (origin && host && !origin.includes(host)) {
        const csrfBlocked = NextResponse.json(
          { error: "خطای امنیتی CSRF: مبدا درخواست معتبر نیست." },
          { status: 403 }
        );
        return applySecurityHeaders(csrfBlocked);
      }
    }
  }

  const response = NextResponse.next();
  return applySecurityHeaders(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
