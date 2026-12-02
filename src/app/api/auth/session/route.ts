import { NextResponse } from "next/server";
import { z } from "zod";
import {
  signSessionToken,
  verifySessionToken,
  type UserRole,
} from "@/lib/security";

const roleSwitchSchema = z.object({
  role: z.enum(["admin", "deputy", "teacher", "student"]),
  name: z.string().min(2).max(80),
});

const ROLE_DEFAULT_IDS: Record<UserRole, string> = {
  admin: "st-1",
  deputy: "st-2",
  teacher: "st-3",
  student: "std-1",
};

export async function GET(request: Request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/schoolcrm_session=([^;]+)/);
  if (!match?.[1]) {
    return NextResponse.json({ authenticated: false, session: null });
  }
  const verified = verifySessionToken(decodeURIComponent(match[1]));
  if (!verified) {
    return NextResponse.json({ authenticated: false, session: null });
  }
  return NextResponse.json({ authenticated: true, session: verified });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = roleSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های نشست نامعتبر است." },
        { status: 400 }
      );
    }

    const now = Date.now();
    const payload = {
      userId: ROLE_DEFAULT_IDS[parsed.data.role],
      name: parsed.data.name,
      role: parsed.data.role,
      issuedAt: now,
      expiresAt: now + 1000 * 60 * 60 * 8, // 8 hours
    };

    const token = signSessionToken(payload);
    const response = NextResponse.json({ ok: true, session: payload });
    response.cookies.set("schoolcrm_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "خطا در پردازش درخواست نشست." },
      { status: 500 }
    );
  }
}
