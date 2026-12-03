import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";

const alertSchema = z.object({
  studentId: z.string().min(1).max(60),
  studentName: z.string().min(1).max(100),
  parentPhone: z.string().min(5).max(30),
  reason: z.string().min(2).max(300),
});

export async function GET() {
  const db = await readSchoolDb();
  return NextResponse.json({
    ok: true,
    examResults: db.examResults,
    parentAlerts: db.parentAlerts,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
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
      ...parsed.data,
      sentAt: new Date().toISOString(),
    };

    db.parentAlerts = [alert, ...db.parentAlerts].slice(0, 200);
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, alert });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت اعلان به ولی." },
      { status: 500 }
    );
  }
}
