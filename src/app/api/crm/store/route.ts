import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";

const alertSchema = z.object({
  type: z.literal("alert").optional(),
  studentId: z.string().min(1).max(60),
  studentName: z.string().min(1).max(100),
  parentPhone: z.string().min(5).max(30),
  reason: z.string().min(2).max(300),
});

const announcementSchema = z.object({
  type: z.literal("announcement"),
  title: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  targetClass: z.string().min(1).max(30).default("all"),
  author: z.string().min(2).max(80),
});

export async function GET() {
  const db = await readSchoolDb();
  return NextResponse.json({
    ok: true,
    examResults: db.examResults,
    parentAlerts: db.parentAlerts,
    announcements: db.announcements,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body?.type === "announcement") {
      const parsed = announcementSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات اطلاعیه نامعتبر است." },
          { status: 400 }
        );
      }

      const db = await readSchoolDb();
      const announcement = {
        id: `ann-${Date.now()}`,
        title: parsed.data.title,
        body: parsed.data.body,
        targetClass: parsed.data.targetClass,
        author: parsed.data.author,
        createdAt: new Date().toISOString(),
      };
      db.announcements = [announcement, ...db.announcements].slice(0, 100);
      await writeSchoolDb(db);
      return NextResponse.json({ ok: true, announcement });
    }

    const parsed = alertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات اعلان به ولی نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const alert = {
      id: `alt-${Date.now()}`,
      studentId: parsed.data.studentId,
      studentName: parsed.data.studentName,
      parentPhone: parsed.data.parentPhone,
      reason: parsed.data.reason,
      sentAt: new Date().toISOString(),
    };

    db.parentAlerts = [alert, ...db.parentAlerts].slice(0, 200);
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, alert });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ذخیره اطلاعات." },
      { status: 500 }
    );
  }
}
