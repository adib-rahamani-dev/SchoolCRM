import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  resolveStaffList,
} from "@/lib/rosterServer";
import { signSessionToken, type SessionPayload } from "@/lib/security";

const profileUpdateSchema = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().max(25).optional(),
  roleTitle: z.string().max(80).optional(),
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

    const body = await request.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "نام باید حداقل ۲ کاراکتر و معتبر باشد." },
        { status: 400 }
      );
    }

    const safeName = cleanPlainText(parsed.data.name);
    if (safeName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "نام واردشده معتبر نیست." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const ip = getClientIpFromRequest(request);

    if (session.role === "student" && !db.schoolSettings.allowStudentNameEdit) {
      return NextResponse.json(
        {
          ok: false,
          error: "ویرایش نام توسط دانش‌آموز در تنظیمات مدرسه غیرفعال است.",
        },
        { status: 403 }
      );
    }

    const oldName = session.name;

    if (session.isSupervisor) {
      db.supervisorProfile = { name: safeName };
    } else if (session.role === "student") {
      db.studentOverrides[session.userId] = {
        ...db.studentOverrides[session.userId],
        name: safeName,
      };
    } else {
      const existing = db.staffOverrides[session.userId] || {};
      const patch: Record<string, unknown> = {
        ...existing,
        name: safeName,
      };
      if (parsed.data.phone !== undefined && parsed.data.phone.trim()) {
        patch.phone = cleanPlainText(parsed.data.phone);
      }
      if (
        parsed.data.roleTitle !== undefined &&
        parsed.data.roleTitle.trim() &&
        session.role === "admin"
      ) {
        patch.roleTitle = cleanPlainText(parsed.data.roleTitle);
      }
      db.staffOverrides[session.userId] = patch;
    }

    appendDbAuditLog(
      db,
      session,
      "ویرایش نام پروفایل شخصی",
      `نام کاربری از «${oldName}» به «${safeName}» تغییر یافت.`,
      "info",
      ip
    );

    await writeSchoolDb(db);

    const updatedPayload: SessionPayload = {
      ...session,
      name: safeName,
      ghostMode: session.ghostMode,
    };
    const token = signSessionToken(updatedPayload);
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const staffMember =
      session.role !== "student" && !session.isSupervisor
        ? resolveStaffList(db).find((s) => s.id === session.userId)
        : undefined;

    const response = NextResponse.json({
      ok: true,
      session: updatedPayload,
      staffMember,
      message: "نام و مشخصات پروفایل با موفقیت بروزرسانی شد.",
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
      { ok: false, error: "خطا در بروزرسانی پروفایل." },
      { status: 500 }
    );
  }
}
