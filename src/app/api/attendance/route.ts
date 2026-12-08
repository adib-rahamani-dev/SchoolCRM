import { NextResponse } from "next/server";
import { z } from "zod";
import { attendanceSubmissionSchema } from "@/lib/security";
import {
  readLiveAttendanceRecords,
  writeLiveAttendanceRecords,
} from "@/lib/liveAttendanceServer";
import {
  detectTehranPeriod,
  getTehranDateKey,
  getTehranTimeString,
  type PeriodNumber,
} from "@/lib/tehranTime";

const verifyPresenceSchema = z.object({
  action: z.literal("verify_presence"),
  recordId: z.string().optional(),
  roomId: z.string().min(1).max(80),
  participantId: z.string().min(1).max(80),
  status: z.enum(["confirmed", "missed"]),
  period: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body?.action === "verify_presence") {
      const parsed = verifyPresenceSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات تأیید حضور نامعتبر است." },
          { status: 400 }
        );
      }

      const records = await readLiveAttendanceRecords();
      const nowIso = new Date().toISOString();
      const tehranDate = getTehranDateKey(nowIso);
      const period: PeriodNumber | null =
        parsed.data.period ?? detectTehranPeriod(nowIso)?.id ?? null;

      const idx = records.findIndex((r) =>
        parsed.data.recordId
          ? r.id === parsed.data.recordId
          : r.roomId === parsed.data.roomId &&
            r.participantId === parsed.data.participantId &&
            r.status !== "completed"
      );

      if (idx === -1) {
        return NextResponse.json({
          ok: true,
          recorded: false,
          tehranTime: getTehranTimeString(nowIso),
          tehranDate,
          period,
        });
      }

      const target = records[idx];
      const verification = {
        id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        period,
        status: parsed.data.status,
        at: nowIso,
        tehranTime: getTehranTimeString(nowIso),
      };

      records[idx] = {
        ...target,
        lastSeenAt:
          parsed.data.status === "confirmed" ? nowIso : target.lastSeenAt,
        verifications: [...(target.verifications || []), verification].slice(-40),
      };

      await writeLiveAttendanceRecords(records);
      return NextResponse.json({
        ok: true,
        recorded: true,
        verification,
        record: records[idx],
      });
    }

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
