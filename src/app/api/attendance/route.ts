import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb, type ManualAttendanceSheet } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { attendanceSubmissionSchema } from "@/lib/security";
import { fetchHamyarAttendance } from "@/lib/hamyar";
import {
  mapHamyarAttendanceToLiveRecords,
  normalizeAndEnrichLiveRecords,
  readLiveAttendanceRecords,
  resolveParticipantIdentity,
  writeLiveAttendanceRecords,
} from "@/lib/liveAttendanceServer";
import {
  detectTehranPeriod,
  getTehranDateKey,
  getTehranPersianDate,
  getTehranTimeString,
  type PeriodNumber,
} from "@/lib/tehranTime";

const verifyPresenceSchema = z.object({
  action: z.literal("verify_presence"),
  recordId: z.string().optional(),
  roomId: z.string().min(1).max(80),
  participantId: z.string().min(1).max(80),
  status: z.enum(["confirmed", "missed"]),
  period: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
    .nullable()
    .optional(),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "احراز هویت انجام نشده است." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const classCode = url.searchParams.get("classCode");
  const dateFilter = url.searchParams.get("date");
  const periodFilter = url.searchParams.get("period");
  const roomId = url.searchParams.get("roomId");
  const targetDate = dateFilter || getTehranDateKey();

  const [db, rawLocalRecords, hamyarRes] = await Promise.all([
    readSchoolDb(),
    readLiveAttendanceRecords(),
    fetchHamyarAttendance({ date: targetDate, roomId }),
  ]);

  const { enriched: localEnriched } = normalizeAndEnrichLiveRecords(
    rawLocalRecords,
    db
  );

  let hamyarAttendance = hamyarRes.ok && hamyarRes.data
    ? mapHamyarAttendanceToLiveRecords(
        hamyarRes.data.items,
        localEnriched,
        db,
        targetDate
      )
    : [];

  let sheets = db.manualAttendanceSheets || [];

  if (session.role === "student") {
    sheets = sheets
      .filter((s) => s.classCode.toLowerCase() === (session.classCode || "").toLowerCase())
      .map((s) => ({
        ...s,
        records: s.records.filter((r) => r.studentId === session.userId),
      }))
      .filter((s) => s.records.length > 0);
    hamyarAttendance = hamyarAttendance.filter(
      (r) => r.participantId === session.userId
    );
  } else if (session.role === "teacher") {
    const me = resolveStaffList(db).find((s) => s.id === session.userId);
    const allowed = new Set(
      resolveAccessibleClassesForStaff(me, resolveClassesList(db)).map((c) =>
        c.code.toLowerCase()
      )
    );
    sheets = sheets.filter((s) => allowed.has(s.classCode.toLowerCase()));
    hamyarAttendance = hamyarAttendance.filter(
      (r) => !r.classCode || allowed.has(r.classCode.toLowerCase())
    );
  }

  if (classCode) {
    const lower = classCode.toLowerCase();
    sheets = sheets.filter((s) => s.classCode.toLowerCase() === lower);
    hamyarAttendance = hamyarAttendance.filter(
      (r) =>
        r.classCode?.toLowerCase() === lower ||
        r.roomTitle.toLowerCase().includes(lower)
    );
  }
  if (dateFilter) {
    sheets = sheets.filter((s) => s.sessionDate === dateFilter);
  }
  if (periodFilter && ["1", "2", "3", "4"].includes(periodFilter)) {
    const pNum = Number(periodFilter);
    sheets = sheets.filter((s) => s.period === pNum);
    hamyarAttendance = hamyarAttendance.filter((r) => r.period === pNum);
  }

  return NextResponse.json({
    ok: true,
    sheets: sheets.slice(0, 200),
    hamyarAttendance: hamyarAttendance.slice(0, 300),
    tehranDate: targetDate,
    stale: hamyarRes.stale,
    periodSchedules: db.schoolSettings.periodSchedules,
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

    const body = await request.json();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);

    if (body?.action === "verify_presence") {
      const parsed = verifyPresenceSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "اطلاعات تأیید حضور نامعتبر است." },
          { status: 400 }
        );
      }

      const [db, records] = await Promise.all([
        readSchoolDb(),
        readLiveAttendanceRecords(),
      ]);
      const nowIso = new Date().toISOString();
      const tehranDate = getTehranDateKey(nowIso);
      const period: PeriodNumber | null =
        parsed.data.period ??
        detectTehranPeriod(nowIso, db.schoolSettings.periodSchedules)?.id ??
        null;

      const idx = records.findIndex((r) =>
        parsed.data.recordId
          ? r.id === parsed.data.recordId
          : r.roomId === parsed.data.roomId &&
            r.participantId === parsed.data.participantId &&
            (r.tehranDate || getTehranDateKey(r.enteredAt)) === tehranDate &&
            r.status !== "completed"
      );

      const verification = {
        id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        period,
        status: parsed.data.status,
        at: nowIso,
        tehranTime: getTehranTimeString(nowIso),
      };

      let targetName = session.name;
      let targetRoomTitle = parsed.data.roomId;
      let updatedRecord;

      if (idx === -1) {
        const identity = resolveParticipantIdentity(
          db,
          parsed.data.participantId,
          session.name,
          session.role,
          parsed.data.roomId
        );
        targetName = identity.name;
        const created = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomId: parsed.data.roomId,
          roomTitle: targetRoomTitle,
          classCode: identity.classCode,
          participantId: identity.resolvedId,
          participantName: identity.name,
          role: identity.role,
          roleLabel: identity.roleLabel,
          enteredAt: nowIso,
          lastSeenAt: nowIso,
          exitedAt: null,
          durationSeconds: 0,
          lateMinutes: 0,
          status: "in_class" as const,
          online: true,
          tehranDate,
          period,
          verifications: [verification],
        };
        records.unshift(created);
        updatedRecord = created;
      } else {
        const target = records[idx];
        targetName = target.participantName;
        targetRoomTitle = target.roomTitle;
        records[idx] = {
          ...target,
          lastSeenAt:
            parsed.data.status === "confirmed" ? nowIso : target.lastSeenAt,
          verifications: [...(target.verifications || []), verification].slice(-40),
        };
        updatedRecord = records[idx];
      }

      await writeLiveAttendanceRecords(records.slice(0, 600));

      appendDbAuditLog(
        db,
        session,
        parsed.data.status === "confirmed"
          ? "تأیید حضور دوره‌ای در کلاس"
          : "عدم پاسخ به تأیید حضور دوره‌ای",
        `${targetName} در کلاس ${targetRoomTitle} (${verification.tehranTime})`,
        parsed.data.status === "missed" ? "warning" : "info",
        ip,
        {
          actorId: session.userId,
          targetUserId: parsed.data.participantId,
          category: "attendance",
          userAgent,
        }
      );
      await writeSchoolDb(db);

      return NextResponse.json({
        ok: true,
        recorded: true,
        verification,
        record: updatedRecord,
      });
    }

    if (session.role === "student") {
      return NextResponse.json(
        { ok: false, error: "دانش‌آموز مجاز به ثبت لیست حضور و غیاب نیست." },
        { status: 403 }
      );
    }

    const parsed = attendanceSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "ساختار لیست حضور و غیاب نامعتبر است.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const classes = resolveClassesList(db);
    const students = resolveStudentsList(db);
    const cls = classes.find((c) => c.id === parsed.data.classId);

    if (!cls) {
      return NextResponse.json(
        { ok: false, error: "کلاس انتخاب‌شده یافت نشد." },
        { status: 404 }
      );
    }

    if (session.role === "teacher") {
      const me = resolveStaffList(db).find((s) => s.id === session.userId);
      const accessible = resolveAccessibleClassesForStaff(me, classes);
      if (!accessible.some((c) => c.id === cls.id)) {
        return NextResponse.json(
          { ok: false, error: "شما مجاز به ثبت حضور و غیاب این کلاس نیستید." },
          { status: 403 }
        );
      }
    }

    const { sessionDate, period, subject, records } = parsed.data;
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const enrichedEntries = records.map((r) => ({
      studentId: r.studentId,
      studentName: studentMap.get(r.studentId)?.name || r.studentId,
      status: r.status,
      lateMinutes: r.lateMinutes ?? 0,
      note: r.note ? cleanPlainText(r.note) : undefined,
    }));

    const sheetId = `att-sheet-${cls.code}-${sessionDate}-p${period}`;
    const sheet: ManualAttendanceSheet = {
      id: sheetId,
      classId: cls.id,
      classCode: cls.code,
      sessionDate,
      persianDate: getTehranPersianDate(sessionDate),
      period,
      subject: subject ? cleanPlainText(subject) : undefined,
      recordedById: session.userId,
      recordedByName:
        session.ghostMode || session.isSupervisor ? "مدیریت سامانه" : session.name,
      records: enrichedEntries,
      updatedAt: new Date().toISOString(),
    };

    const sheets = [...(db.manualAttendanceSheets || [])];
    const existingIdx = sheets.findIndex((s) => s.id === sheetId);
    if (existingIdx >= 0) {
      sheets[existingIdx] = sheet;
    } else {
      sheets.unshift(sheet);
    }
    db.manualAttendanceSheets = sheets.slice(0, 500);

    // Recompute attendanceRate for affected students based on recorded sheets
    for (const entry of enrichedEntries) {
      const studentSheets = db.manualAttendanceSheets.flatMap((sh) =>
        sh.records.filter((r) => r.studentId === entry.studentId)
      );
      if (studentSheets.length > 0) {
        const presentWeight = studentSheets.reduce((acc, r) => {
          if (r.status === "present") return acc + 1;
          if (r.status === "late") return acc + 0.85;
          if (r.status === "absent_excused") return acc + 0.5;
          return acc;
        }, 0);
        const rate = Math.round((presentWeight / studentSheets.length) * 100);
        db.studentOverrides[entry.studentId] = {
          ...(db.studentOverrides[entry.studentId] || {}),
          attendanceRate: rate,
        };
      }
    }

    const summary = enrichedEntries.reduce(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      { present: 0, absent_unexcused: 0, absent_excused: 0, late: 0 }
    );

    appendDbAuditLog(
      db,
      session,
      "ثبت دفتر حضور و غیاب کلاس",
      `کلاس ${cls.code} • تاریخ ${sessionDate} • زنگ ${period} (${summary.present} حاضر، ${summary.late} تاخیر، ${summary.absent_unexcused} غایب غیرموجه)`,
      summary.absent_unexcused > 0 ? "warning" : "info",
      ip,
      {
        actorId: session.userId,
        category: "attendance",
        userAgent,
      }
    );

    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      classId: cls.id,
      classCode: cls.code,
      sessionDate,
      period,
      savedCount: enrichedEntries.length,
      summary,
      sheet,
      savedAt: sheet.updatedAt,
    });
  } catch {
    return NextResponse.json(
      { error: "خطا در ثبت حضور و غیاب." },
      { status: 500 }
    );
  }
}
