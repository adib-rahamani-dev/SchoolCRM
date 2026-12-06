// Server-only Hamyar Organization API client (https://class.redt.pro/api/v1)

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
      return {
        ok: false,
        status: res.status,
        error: json.error || `خطای سرویس همیار (کد ${res.status})`,
      };
    }

    return { ok: true, status: res.status, data: json };
  } catch {
    return {
      ok: false,
      status: 502,
      error: "عدم دسترسی به سرور کلاس آنلاین همیار (class.redt.pro).",
    };
  }
}
