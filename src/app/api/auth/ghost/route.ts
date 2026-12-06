import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/rosterServer";
import { signSessionToken, type SessionPayload } from "@/lib/security";

const ghostSchema = z.object({
  enabled: z.boolean(),
});

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    if (session.role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "حالت روح فقط برای مدیر کل مجاز است." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = ghostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    // Zero audit log recorded when toggling ghost mode
    const updatedPayload: SessionPayload = {
      ...session,
      ghostMode: parsed.data.enabled,
    };

    const token = signSessionToken(updatedPayload);
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const response = NextResponse.json({
      ok: true,
      session: updatedPayload,
    });

    response.cookies.set("schoolcrm_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در تغییر وضعیت حالت روح." },
      { status: 500 }
    );
  }
}
