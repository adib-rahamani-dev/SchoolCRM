import { NextResponse } from "next/server";
import os from "os";
import { readSchoolDb } from "@/lib/db";
import {
  getSessionFromRequest,
  resolveAuditLogs,
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { fetchHamyarAttendance } from "@/lib/hamyar";
import {
  mapHamyarAttendanceToLiveRecords,
  normalizeAndEnrichLiveRecords,
  readLiveAttendanceRecords,
  writeLiveAttendanceRecords,
} from "@/lib/liveAttendanceServer";
import { detectTehranPeriod, getTehranDateKey } from "@/lib/tehranTime";

let prevCpuSnapshot: { idle: number; total: number } | null = null;

function sampleCpuPercent(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }

  if (prevCpuSnapshot && total > prevCpuSnapshot.total) {
    const idleDiff = idle - prevCpuSnapshot.idle;
    const totalDiff = total - prevCpuSnapshot.total;
    prevCpuSnapshot = { idle, total };
    return Math.min(
      100,
      Math.max(0, Math.round(((totalDiff - idleDiff) / totalDiff) * 100))
    );
  }

  prevCpuSnapshot = { idle, total };
  const loadAvg = os.loadavg()[0] || 0;
  if (loadAvg > 0) {
    return Math.min(100, Math.round((loadAvg / Math.max(cpus.length, 1)) * 100));
  }
  return Math.min(100, Math.max(1, Math.round(((total - idle) / Math.max(total, 1)) * 100)));
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session || (session.role !== "admin" && session.role !== "deputy")) {
    return NextResponse.json(
      { ok: false, error: "دسترسی مانیتورینگ فقط برای مدیر و معاون مجاز است." },
      { status: 403 }
    );
  }

  const cpus = os.cpus();
  const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
  const usedMemPercent = Math.round(
    ((totalMemMb - freeMemMb) / Math.max(totalMemMb, 1)) * 100
  );
  const memUsage = process.memoryUsage();
  const procRssMb = Math.round(memUsage.rss / 1024 / 1024);
  const heapUsedMb = Math.round(memUsage.heapUsed / 1024 / 1024);
  const heapTotalMb = Math.round(memUsage.heapTotal / 1024 / 1024);
  const cpuCount = cpus.length;
  const cpuModel = cpus[0]?.model?.trim() || "CPU";
  const cpuLoadPercent = sampleCpuPercent();
  const uptimeSeconds = Math.round(process.uptime());
  const uptimeMinutes = Math.round(uptimeSeconds / 60);

  const tehranDate = getTehranDateKey();
  const [db, rawRecords, hamyarRes] = await Promise.all([
    readSchoolDb(),
    readLiveAttendanceRecords(),
    fetchHamyarAttendance({ date: tehranDate }),
  ]);

  const { enriched: localRecords, mutated } =
    normalizeAndEnrichLiveRecords(rawRecords, db);
  if (mutated) {
    await writeLiveAttendanceRecords(localRecords).catch(() => {});
  }

  const normalizedRecords =
    hamyarRes.ok && hamyarRes.data
      ? mapHamyarAttendanceToLiveRecords(
          hamyarRes.data.items,
          localRecords,
          db,
          tehranDate
        )
      : localRecords.filter((r) => !r.participantId.startsWith("ghost-"));

  const activeRecords = normalizedRecords.filter((r) => r.status === "in_class");
  const offlineRecords = normalizedRecords.filter((r) => r.status === "offline");
  const completedRecords = normalizedRecords.filter((r) => r.status === "completed");

  const classes = resolveClassesList(db);
  const students = resolveStudentsList(db);
  const staff = resolveStaffList(db);
  const auditLogs = resolveAuditLogs(db);

  const classStats = classes.map((cls) => {
    const clsStudents = students.filter((s) => s.classCode === cls.code);
    const totalStudents = clsStudents.length;
    const clsCodeLower = cls.code.toLowerCase();

    const activeInClass = activeRecords.filter(
      (r) =>
        r.classCode?.toLowerCase() === clsCodeLower ||
        r.roomTitle.toLowerCase().includes(clsCodeLower)
    );
    const offlineInClass = offlineRecords.filter(
      (r) =>
        r.classCode?.toLowerCase() === clsCodeLower ||
        r.roomTitle.toLowerCase().includes(clsCodeLower)
    );
    const completedInClass = completedRecords.filter(
      (r) =>
        r.classCode?.toLowerCase() === clsCodeLower ||
        r.roomTitle.toLowerCase().includes(clsCodeLower)
    );

    const onlineStudents = activeInClass.filter(
      (r) => r.role === "student"
    ).length;
    const onlineStaff = activeInClass.filter((r) => r.role !== "student").length;

    return {
      code: cls.code,
      title: cls.title,
      grade: cls.grade,
      homeroomTeacher: cls.homeroomTeacher,
      totalStudents,
      onlineStudents: activeInClass.length,
      onlineStudentOnly: onlineStudents,
      onlineStaff,
      offlineCount: offlineInClass.length,
      completedCount: completedInClass.length,
      attendancePercent:
        totalStudents > 0
          ? Math.min(100, Math.round((activeInClass.length / totalStudents) * 100))
          : 0,
    };
  });

  const liveParticipants = [
    ...activeRecords,
    ...offlineRecords.slice(0, 15),
  ].slice(0, 50);

  const flaggedResults = db.examResults.filter((r) => r.flaggedForReview);
  const pendingManualCount = db.examResults.filter(
    (r) => r.gradingStatus === "pending_manual"
  ).length;
  const activeAttempts = (db.examAttemptSessions || []).filter(
    (a) => a.status === "in_progress"
  );

  let mediaSnapshotsCount = 0;
  let mediaFilesCount = 0;
  for (const res of db.examResults) {
    mediaSnapshotsCount += res.proctorSnapshots?.length ?? 0;
    if (res.uploadedFiles) {
      mediaFilesCount += Object.values(res.uploadedFiles).filter(
        (f) => Boolean(f.dataUrl)
      ).length;
    }
  }

  return NextResponse.json({
    ok: true,
    sampledAt: new Date().toISOString(),
    serverNow: Date.now(),
    tehranDate,
    attendanceSource: hamyarRes.data ? "hamyar" : "local_fallback",
    attendanceStale: hamyarRes.stale,
    activePeriod:
      detectTehranPeriod(null, db.schoolSettings.periodSchedules)?.id ?? null,
    system: {
      cpuCount,
      cpuModel,
      cpuLoadPercent,
      totalMemMb,
      freeMemMb,
      usedMemPercent,
      procRssMb,
      heapUsedMb,
      heapTotalMb,
      uptimeMinutes,
      uptimeSeconds,
      platform: os.platform(),
      nodeVersion: process.version,
    },
    totalOnlineInSchool: activeRecords.length,
    totalOfflineInSchool: offlineRecords.length,
    totalCompletedSessions: completedRecords.length,
    classStats,
    liveParticipants,
    examStats: {
      totalSubmissions: db.examResults.length,
      flaggedCount: flaggedResults.length,
      pendingManualCount,
      activeAttemptsCount: activeAttempts.length,
      activeAttempts: activeAttempts.slice(0, 10),
      recentFlagged: flaggedResults.slice(0, 8).map((r) => ({
        id: r.id,
        examTitle: r.examTitle,
        studentName: r.studentName || r.studentId,
        classCode: r.classCode || "—",
        tabSwitchCount: r.tabSwitchCount ?? 0,
        fullscreenExitCount: r.fullscreenExitCount ?? 0,
        submittedAt: r.submittedAt,
      })),
    },
    crmSummary: {
      staffCount: staff.length,
      activeStaffCount: staff.filter((s) => s.status === "active").length,
      studentCount: students.length,
      completedProfilesCount: students.filter((s) => s.profileCompleted).length,
      classCount: classes.length,
      parentAlertsCount: db.parentAlerts.length,
      announcementsCount: db.announcements.length,
      manualSheetsCount: (db.manualAttendanceSheets || []).length,
      auditLogsCount: auditLogs.length,
      mediaSnapshotsCount,
      mediaFilesCount,
      smsProvider: db.smsConfig.provider,
    },
  });
}
