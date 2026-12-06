import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  getClientIpFromRequest,
} from "@/lib/rosterServer";
import { verifyPasswordHash, verifySessionToken } from "@/lib/security";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(80),
  newPassword: z.string().min(4).max(80),
});

export async function POST(request: Request) {
  try {
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/schoolcrm_session=([^;]+)/);
    const session = match?.[1]
      ? verifySessionToken(decodeURIComponent(match[1]))
      : null;

    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "رمز عبور جدید باید حداقل ۴ کاراکتر باشد." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const existingPlain = db.plainPasswords[session.userId];
    const existingHash = db.passwordHashes[session.userId];
    const defaultExpected = session.isSupervisor
      ? "@Adib4380"
      : session.nationalId;

    const currentValid =
      existingPlain !== undefined
        ? parsed.data.currentPassword === existingPlain
        : existingHash
        ? verifyPasswordHash(parsed.data.currentPassword, existingHash)
        : parsed.data.currentPassword === defaultExpected;

    if (!currentValid) {
      return NextResponse.json(
        { ok: false, error: "رمز عبور فعلی صحیح نیست." },
        { status: 400 }
      );
    }

    db.plainPasswords[session.userId] = parsed.data.newPassword.trim();
    delete db.passwordHashes[session.userId];

    appendDbAuditLog(
      db,
      session,
      "تغییر رمز عبور شخصی",
      `کاربر «${session.name}» رمز عبور خود را بروزرسانی کرد.`,
      "info",
      getClientIpFromRequest(request)
    );

    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      message: "رمز عبور جدید با موفقیت ذخیره شد.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در تغییر رمز عبور." },
      { status: 500 }
    );
  }
}
