import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { signSessionToken, type SessionPayload } from "@/lib/security";

const profileUpdateSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  phone: z.string().max(25).optional(),
  roleTitle: z.string().max(80).optional(),
  bio: z.string().max(500).optional(),
  // Student extended profile completion fields
  studentPhone: z.string().max(25).optional(),
  parentPhone: z.string().max(25).optional(),
  motherPhone: z.string().max(25).optional(),
  homePhone: z.string().max(25).optional(),
  emergencyContact: z.string().max(25).optional(),
  address: z.string().max(300).optional(),
  birthDate: z.string().max(40).optional(),
  fieldOfStudy: z.string().max(60).optional(),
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
        { ok: false, error: "اطلاعات پروفایل نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);

    let safeName = session.name;
    const requestedName = parsed.data.name ? cleanPlainText(parsed.data.name) : "";
    const isChangingName = Boolean(requestedName && requestedName !== session.name);

    if (isChangingName) {
      if (requestedName.length < 2) {
        return NextResponse.json(
          { ok: false, error: "نام واردشده معتبر نیست." },
          { status: 400 }
        );
      }
      if (session.role === "student" && !db.schoolSettings.allowStudentNameEdit) {
        return NextResponse.json(
          {
            ok: false,
            error: "ویرایش نام توسط دانش‌آموز در تنظیمات مدرسه غیرفعال است (اما می‌توانید شماره تماس و سایر مشخصات را تکمیل کنید).",
          },
          { status: 403 }
        );
      }
      safeName = requestedName;
    }

    const oldName = session.name;
    let updatedStudent = undefined;

    if (session.isSupervisor && !session.ghostMode) {
      db.supervisorProfile = { name: safeName };
    } else if (session.role === "student") {
      const currentStudent = resolveStudentsList(db).find(
        (s) => s.id === session.userId
      );
      const prev = db.studentOverrides[session.userId] || {};
      const nextPatch: Record<string, unknown> = { ...prev };
      if (isChangingName) nextPatch.name = safeName;
      if (parsed.data.studentPhone !== undefined)
        nextPatch.studentPhone = cleanPlainText(parsed.data.studentPhone);
      if (parsed.data.parentPhone !== undefined && parsed.data.parentPhone.trim())
        nextPatch.parentPhone = cleanPlainText(parsed.data.parentPhone);
      if (parsed.data.motherPhone !== undefined)
        nextPatch.motherPhone = cleanPlainText(parsed.data.motherPhone);
      if (parsed.data.homePhone !== undefined)
        nextPatch.homePhone = cleanPlainText(parsed.data.homePhone);
      if (parsed.data.emergencyContact !== undefined)
        nextPatch.emergencyContact = cleanPlainText(parsed.data.emergencyContact);
      if (parsed.data.address !== undefined)
        nextPatch.address = cleanPlainText(parsed.data.address);
      if (parsed.data.birthDate !== undefined)
        nextPatch.birthDate = cleanPlainText(parsed.data.birthDate);
      if (parsed.data.fieldOfStudy !== undefined)
        nextPatch.fieldOfStudy = cleanPlainText(parsed.data.fieldOfStudy);
      if (parsed.data.bio !== undefined)
        nextPatch.bio = cleanPlainText(parsed.data.bio);

      const finalStudentPhone =
        (nextPatch.studentPhone as string | undefined) ??
        currentStudent?.studentPhone;
      const finalParentPhone =
        (nextPatch.parentPhone as string | undefined) ??
        currentStudent?.parentPhone;
      const finalAddress =
        (nextPatch.address as string | undefined) ?? currentStudent?.address;

      nextPatch.profileCompleted = Boolean(
        finalStudentPhone &&
          finalStudentPhone.trim().length >= 8 &&
          finalParentPhone &&
          finalParentPhone.trim().length >= 8 &&
          finalAddress &&
          finalAddress.trim().length >= 4
      );
      nextPatch.profileUpdatedAt = new Date().toISOString();

      db.studentOverrides[session.userId] = nextPatch;
      updatedStudent = resolveStudentsList(db).find(
        (s) => s.id === session.userId
      );
    } else {
      const existing = db.staffOverrides[session.userId] || {};
      const patch: Record<string, unknown> = {
        ...existing,
        name: safeName,
      };
      if (parsed.data.phone !== undefined && parsed.data.phone.trim()) {
        patch.phone = cleanPlainText(parsed.data.phone);
      }
      if (parsed.data.bio !== undefined) {
        patch.bio = cleanPlainText(parsed.data.bio);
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
      session.role === "student" ? "تکمیل / ویرایش پروفایل دانش‌آموز" : "ویرایش پروفایل شخصی",
      isChangingName
        ? `مشخصات و نام از «${oldName}» به «${safeName}» بروزرسانی شد.`
        : `اطلاعات تماس و پروفایل «${safeName}» بروزرسانی شد.`,
      "info",
      ip,
      {
        actorId: session.userId,
        targetUserId: session.userId,
        category: "profile",
        userAgent,
      }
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
      student: updatedStudent,
      message: "مشخصات پروفایل با موفقیت ذخیره و بروزرسانی شد.",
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
