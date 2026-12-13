import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb } from "@/lib/db";
import {
  getSessionFromRequest,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { SESSION_TTL_SECONDS, signSessionToken, type SessionPayload } from "@/lib/security";

const ghostSchema = z.object({
  enabled: z.boolean(),
  targetUserId: z.string().min(1).max(80).optional(),
  targetType: z.enum(["staff", "student"]).optional(),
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

    const canToggleGhost =
      session.role === "admin" ||
      Boolean(session.isSupervisor) ||
      Boolean(session.realAdminId && session.ghostMode);

    if (!canToggleGhost) {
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

    const db = await readSchoolDb();
    const staff = resolveStaffList(db);
    const students = resolveStudentsList(db);
    let updatedPayload: SessionPayload;

    if (!parsed.data.enabled) {
      // Exit Ghost Mode: restore original admin identity cleanly
      const origId = session.realAdminId || session.userId;
      const origStaff = staff.find((s) => s.id === origId);
      const isOrigSup = origId === "sup-ghost" || Boolean(session.isSupervisor);
      updatedPayload = {
        userId: origId,
        name: isOrigSup
          ? db.supervisorProfile?.name || session.realAdminName || session.name
          : origStaff?.name || session.realAdminName || session.name,
        role: isOrigSup ? "admin" : origStaff?.role || session.realAdminRole || "admin",
        nationalId:
          origStaff?.nationalId ||
          session.realAdminNationalId ||
          session.nationalId,
        assignedClasses: origStaff?.assignedClasses,
        streamQuality: isOrigSup ? "ultra" : origStaff?.streamQuality || "standard",
        isSupervisor: isOrigSup ? true : undefined,
        ghostMode: false,
        issuedAt: session.issuedAt,
        expiresAt: session.expiresAt,
      };
    } else {
      const realAdminId = session.realAdminId || session.userId;
      const realAdminName = session.realAdminName || session.name;
      const realAdminRole = session.realAdminRole || session.role;
      const realAdminNationalId =
        session.realAdminNationalId || session.nationalId;

      if (parsed.data.targetUserId) {
        const targetStudent =
          parsed.data.targetType !== "staff"
            ? students.find((s) => s.id === parsed.data.targetUserId)
            : undefined;
        const targetStaff =
          !targetStudent && parsed.data.targetType !== "student"
            ? staff.find((m) => m.id === parsed.data.targetUserId)
            : undefined;

        if (targetStudent) {
          updatedPayload = {
            userId: targetStudent.id,
            name: targetStudent.name,
            role: "student",
            nationalId: targetStudent.nationalId,
            classId: targetStudent.classId,
            classCode: targetStudent.classCode,
            isSupervisor: session.isSupervisor,
            ghostMode: true,
            realAdminId,
            realAdminName,
            realAdminRole,
            realAdminNationalId,
            issuedAt: session.issuedAt,
            expiresAt: session.expiresAt,
          };
        } else if (targetStaff) {
          updatedPayload = {
            userId: targetStaff.id,
            name: targetStaff.name,
            role: targetStaff.role,
            nationalId: targetStaff.nationalId,
            assignedClasses: targetStaff.assignedClasses,
            streamQuality: targetStaff.streamQuality || "standard",
            isSupervisor: session.isSupervisor,
            ghostMode: true,
            realAdminId,
            realAdminName,
            realAdminRole,
            realAdminNationalId,
            issuedAt: session.issuedAt,
            expiresAt: session.expiresAt,
          };
        } else {
          return NextResponse.json(
            { ok: false, error: "کاربر هدف برای حالت روح یافت نشد." },
            { status: 404 }
          );
        }
      } else {
        // Silent supervision mode as admin without switching panel
        const adminStaff = staff.find((s) => s.id === realAdminId);
        updatedPayload = {
          userId: realAdminId,
          name: realAdminName,
          role: realAdminRole,
          nationalId: realAdminNationalId,
          assignedClasses: adminStaff?.assignedClasses,
          streamQuality: session.isSupervisor
            ? "ultra"
            : adminStaff?.streamQuality || "ultra",
          isSupervisor: session.isSupervisor,
          ghostMode: true,
          realAdminId,
          realAdminName,
          realAdminRole,
          realAdminNationalId,
          issuedAt: session.issuedAt,
          expiresAt: session.expiresAt,
        };
      }
    }

    const token = signSessionToken(updatedPayload);

    const response = NextResponse.json({
      ok: true,
      session: updatedPayload,
    });

    const remainingSeconds = Math.max(
      60,
      Math.min(
        SESSION_TTL_SECONDS,
        Math.floor((updatedPayload.expiresAt - Date.now()) / 1000)
      )
    );

    response.cookies.set("schoolcrm_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: remainingSeconds,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در تغییر وضعیت حالت روح." },
      { status: 500 }
    );
  }
}
