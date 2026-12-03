import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  hashPassword,
  verifyPasswordHash,
  verifySessionToken,
} from "@/lib/security";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4).max(80),
  newPassword: z.string().min(6).max(80),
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
        { ok: false, error: "رمز عبور جدید باید حداقل ۶ کاراکتر باشد." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const existingHash = db.passwordHashes[session.userId];
    const currentValid = existingHash
      ? verifyPasswordHash(parsed.data.currentPassword, existingHash)
      : parsed.data.currentPassword === session.nationalId;

    if (!currentValid) {
      return NextResponse.json(
        { ok: false, error: "رمز عبور فعلی صحیح نیست." },
        { status: 400 }
      );
    }

    db.passwordHashes[session.userId] = hashPassword(parsed.data.newPassword);
    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      message: "رمز عبور با امنیت کامل (scrypt) تغییر یافت.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در تغییر رمز عبور." },
      { status: 500 }
    );
  }
}
