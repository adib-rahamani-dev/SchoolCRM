import { NextResponse } from "next/server";
import os from "os";
import fs from "fs/promises";
import path from "path";
import { readSchoolDb } from "@/lib/db";
import {
  getSessionFromRequest,
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";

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

  const dataDir = process.env.VERCEL
    ? "/tmp/schoolcrm-data"
    : path.join(process.cwd(), ".data");

  const [db, rawRecords] = await Promise.all([
    readSchoolDb(),
    fs
      .readFile(path.join(dataDir, "live-attendance.json"), "utf8")
      .then((raw) => JSON.parse(raw) as LiveAttendanceRecord[])
      .catch(() => [] as LiveAttendanceRecord[]),
  ]);

  const records = Array.isArray(rawRecords) ? rawRecords : [];
  const now = Date.now();

  const normalizedRecords = records.map((r) => {
    if (r.status === "in_class") {
      const lastMs = new Date(r.lastSeenAt || r.enteredAt).getTime();
      if (now - lastMs > 45_000) {
        return { ...r, status: "offline" as const };
      }
    }
    return r;
  });

  const activeRecords = normalizedRecords.filter((r) => r.status === "in_class");
  const offlineRecords = normalizedRecords.filter((r) => r.status === "offline");
  const completedRecords = normalizedRecords.filter((r) => r.status === "completed");

  const classes = resolveClassesList(db);
  const students = resolveStudentsList(db);
  const staff = resolveStaffList(db);

  const classStats = classes.map((cls) => {
    const clsStudents = students.filter((s) => s.classCode === cls.code);
    const totalStudents = clsStudents.length;
    const clsCodeLower = cls.code.toLowerCase();

    const activeInClass = activeRecords.filter((r) =>
      r.roomTitle.toLowerCase().includes(clsCodeLower)
    );
    const offlineInClass = offlineRecords.filter((r) =>
      r.roomTitle.toLowerCase().includes(clsCodeLower)
    );
    const completedInClass = completedRecords.filter((r) =>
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
  ].slice(0, 40);

  const flaggedResults = db.examResults.filter((r) => r.flaggedForReview);
  const pendingManualCount = db.examResults.filter(
    (r) => r.gradingStatus === "pending_manual"
  ).length;

  return NextResponse.json({
    ok: true,
    sampledAt: new Date().toISOString(),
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
      recentFlagged: flaggedResults.slice(0, 6).map((r) => ({
        id: r.id,
        examTitle: r.examTitle,
        studentName: r.studentName || r.studentId,
        tabSwitchCount: r.tabSwitchCount ?? 0,
        fullscreenExitCount: r.fullscreenExitCount ?? 0,
        submittedAt: r.submittedAt,
      })),
    },
    crmSummary: {
      staffCount: staff.length,
      activeStaffCount: staff.filter((s) => s.status === "active").length,
      studentCount: students.length,
      classCount: classes.length,
      parentAlertsCount: db.parentAlerts.length,
      announcementsCount: db.announcements.length,
      smsProvider: db.smsConfig.provider,
    },
  });
}
