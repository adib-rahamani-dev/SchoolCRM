import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
} from "@/lib/rosterServer";
import {
  readLiveAttendanceRecords,
  writeLiveAttendanceRecords,
} from "@/lib/liveAttendanceServer";

const cleanupSchema = z.object({
  target: z.enum([
    "exam_snapshots",
    "exam_uploads",
    "exam_media_all",
    "report_cards",
    "old_attendance",
    "audit_logs",
  ]),
});

function byteSize(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value), "utf8");
  } catch {
    return 0;
  }
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session || session.role !== "admin") {
    return NextResponse.json(
      { ok: false, error: "مدیریت و پاکسازی حافظه فقط برای مدیر کل مجاز است." },
      { status: 403 }
    );
  }

  const [db, liveRecords] = await Promise.all([
    readSchoolDb(),
    readLiveAttendanceRecords(),
  ]);

  let snapshotsCount = 0;
  let snapshotsBytes = 0;
  let uploadsCount = 0;
  let uploadsBytes = 0;

  for (const res of db.examResults) {
    if (res.proctorSnapshots && res.proctorSnapshots.length > 0) {
      snapshotsCount += res.proctorSnapshots.length;
      snapshotsBytes += byteSize(res.proctorSnapshots);
    }
    if (res.uploadedFiles) {
      const files = Object.values(res.uploadedFiles);
      for (const f of files) {
        if (f.dataUrl) {
          uploadsCount += 1;
          uploadsBytes += byteSize(f.dataUrl);
        }
      }
    }
  }

  const reportCardsBytes = byteSize(db.studentScores);
  const attendanceBytes = byteSize(liveRecords);
  const auditBytes = byteSize(db.auditLogs || []);
  const totalDbBytes = byteSize(db) + attendanceBytes;

  return NextResponse.json({
    ok: true,
    stats: {
      totalDbKb: Math.round(totalDbBytes / 1024),
      snapshotsCount,
      snapshotsKb: Math.round(snapshotsBytes / 1024),
      uploadsCount,
      uploadsKb: Math.round(uploadsBytes / 1024),
      reportCardsCount: db.studentScores.length,
      reportCardsKb: Math.round(reportCardsBytes / 1024),
      liveAttendanceCount: liveRecords.length,
      liveAttendanceKb: Math.round(attendanceBytes / 1024),
      auditLogsCount: (db.auditLogs || []).length,
      auditLogsKb: Math.round(auditBytes / 1024),
      examResultsCount: db.examResults.length,
    },
  });
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session || session.role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "پاکسازی حافظه فقط توسط مدیر کل مجاز است." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = cleanupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "گزینه پاکسازی نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const ip = getClientIpFromRequest(request);
    const userAgent = getUserAgentFromRequest(request);
    let summary = "";

    switch (parsed.data.target) {
      case "exam_snapshots": {
        let removed = 0;
        db.examResults = db.examResults.map((r) => {
          removed += r.proctorSnapshots?.length ?? 0;
          return { ...r, proctorSnapshots: [] };
        });
        summary = `${removed} عکس دوربین دانش‌آموزان از برگه‌های آزمون پاکسازی شد.`;
        break;
      }

      case "exam_uploads": {
        let removed = 0;
        db.examResults = db.examResults.map((r) => {
          if (!r.uploadedFiles) return r;
          const cleaned: typeof r.uploadedFiles = {};
          for (const [qId, f] of Object.entries(r.uploadedFiles)) {
            if (f.dataUrl) removed += 1;
            cleaned[qId] = { fileName: f.fileName, sizeKb: f.sizeKb };
          }
          return { ...r, uploadedFiles: cleaned };
        });
        summary = `${removed} فایل بارگذاری‌شده دانش‌آموزان در آزمون‌ها پاکسازی شد.`;
        break;
      }

      case "exam_media_all": {
        let snaps = 0;
        let files = 0;
        db.examResults = db.examResults.map((r) => {
          snaps += r.proctorSnapshots?.length ?? 0;
          const cleaned: NonNullable<typeof r.uploadedFiles> = {};
          if (r.uploadedFiles) {
            for (const [qId, f] of Object.entries(r.uploadedFiles)) {
              if (f.dataUrl) files += 1;
              cleaned[qId] = { fileName: f.fileName, sizeKb: f.sizeKb };
            }
          }
          return { ...r, proctorSnapshots: [], uploadedFiles: cleaned };
        });
        summary = `پاکسازی کامل مدیای آزمون: ${snaps} عکس دوربین و ${files} فایل بارگذاری‌شده حذف شدند.`;
        break;
      }

      case "report_cards": {
        const cnt = db.studentScores.length;
        db.studentScores = [];
        summary = `اطلاعات ${cnt} نمره کارنامه پاکسازی شد.`;
        break;
      }

      case "old_attendance": {
        const records = await readLiveAttendanceRecords();
        const kept = records.filter((r) => r.status === "in_class");
        const removed = records.length - kept.length;
        await writeLiveAttendanceRecords(kept);
        summary = `${removed} رکورد حضور و غیاب تکمیل/آفلاین قدیمی پاکسازی شد.`;
        break;
      }

      case "audit_logs": {
        const cnt = (db.auditLogs || []).length;
        db.auditLogs = [];
        summary = `${cnt} لاگ قدیمی پاکسازی شد.`;
        break;
      }
    }

    appendDbAuditLog(
      db,
      session,
      "پاکسازی حافظه سامانه",
      summary,
      "warning",
      ip,
      { actorId: session.userId, category: "admin", userAgent }
    );
    await writeSchoolDb(db);

    return NextResponse.json({ ok: true, message: summary });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در پاکسازی حافظه." },
      { status: 500 }
    );
  }
}
