import { NextResponse } from "next/server";
import { attendanceSubmissionSchema } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = attendanceSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "ساختار لیست حضور و غیاب نامعتبر است.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { classId, sessionDate, records } = parsed.data;
    const summary = records.reduce(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      { present: 0, absent_unexcused: 0, absent_excused: 0, late: 0 }
    );

    return NextResponse.json({
      ok: true,
      classId,
      sessionDate,
      savedCount: records.length,
      summary,
      savedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "خطا در ثبت حضور و غیاب." },
      { status: 500 }
    );
  }
}
