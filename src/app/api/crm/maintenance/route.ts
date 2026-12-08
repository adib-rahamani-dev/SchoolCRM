import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  hasDbPermission,
  resolveMaintenanceMode,
} from "@/lib/rosterServer";

const maintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.string().min(2).max(400),
  endsAt: z.string().nullable().optional(),
  durationMinutes: z.number().int().min(0).max(10080).optional(),
});

export async function GET() {
  const db = await readSchoolDb();
  return NextResponse.json({
    ok: true,
    maintenanceMode: resolveMaintenanceMode(db),
    serverNow: Date.now(),
  });
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const db = await readSchoolDb();
    if (!hasDbPermission(db, session.role, "manage_maintenance_mode")) {
      return NextResponse.json(
        { ok: false, error: "دسترسی مدیریت حالت بروزرسانی برای نقش شما فعال نیست." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = maintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات حالت بروزرسانی نامعتبر است." },
        { status: 400 }
      );
    }

    let computedEndsAt: string | null = null;
    if (parsed.data.enabled) {
      if (parsed.data.endsAt) {
        const dt = new Date(parsed.data.endsAt);
        if (!Number.isNaN(dt.getTime())) {
          computedEndsAt = dt.toISOString();
        }
      } else if (parsed.data.durationMinutes && parsed.data.durationMinutes > 0) {
        computedEndsAt = new Date(
          Date.now() + parsed.data.durationMinutes * 60_000
        ).toISOString();
      }
    }

    db.maintenanceMode = {
      enabled: parsed.data.enabled,
      message: cleanPlainText(parsed.data.message),
      endsAt: computedEndsAt,
      durationMinutes: parsed.data.durationMinutes ?? 15,
      updatedAt: new Date().toISOString(),
    };

    appendDbAuditLog(
      db,
      session,
      parsed.data.enabled
        ? "فعال‌سازی حالت بروزرسانی سراسری"
        : "غیرفعال‌سازی حالت بروزرسانی سراسری",
      parsed.data.enabled
        ? `بنر بروزرسانی فعال شد: ${db.maintenanceMode.message}`
        : "بنر بروزرسانی غیرفعال شد.",
      parsed.data.enabled ? "warning" : "info",
      getClientIpFromRequest(request)
    );

    await writeSchoolDb(db);
    return NextResponse.json({
      ok: true,
      maintenanceMode: db.maintenanceMode,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ذخیره تنظیمات بروزرسانی." },
      { status: 500 }
    );
  }
}
