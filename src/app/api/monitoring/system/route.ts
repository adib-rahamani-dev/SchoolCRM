import { NextResponse } from "next/server";
import os from "os";
import fs from "fs/promises";
import path from "path";
import { SCHOOL_CLASSES, STUDENTS } from "@/data/mockData";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";

export async function GET() {
  const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
  const usedMemPercent = Math.round(
    ((totalMemMb - freeMemMb) / Math.max(totalMemMb, 1)) * 100
  );
  const procRssMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const cpuCount = os.cpus().length;
  const loadAvg = os.loadavg()[0] || 0;
  const cpuLoadPercent = Math.min(
    100,
    Math.round((loadAvg / Math.max(cpuCount, 1)) * 100)
  );
  const uptimeMinutes = Math.round(process.uptime() / 60);

  let records: LiveAttendanceRecord[] = [];
  try {
    const dataDir = process.env.VERCEL
      ? "/tmp/schoolcrm-data"
      : path.join(process.cwd(), ".data");
    const raw = await fs.readFile(
      path.join(dataDir, "live-attendance.json"),
      "utf8"
    );
    records = JSON.parse(raw);
  } catch {
    records = [];
  }

  const now = Date.now();
  const activeRecords = records.filter((r) => {
    if (r.status !== "in_class") return false;
    const lastMs = new Date(r.lastSeenAt || r.enteredAt).getTime();
    return now - lastMs <= 45_000;
  });

  const classStats = SCHOOL_CLASSES.map((cls) => {
    const totalStudents = STUDENTS.filter(
      (s) => s.classCode === cls.code
    ).length;
    const onlineStudents = activeRecords.filter((r) =>
      r.roomTitle.toLowerCase().includes(cls.code.toLowerCase())
    ).length;
    return {
      code: cls.code,
      grade: cls.grade,
      totalStudents,
      onlineStudents,
    };
  });

  return NextResponse.json({
    ok: true,
    system: {
      cpuCount,
      cpuLoadPercent,
      totalMemMb,
      freeMemMb,
      usedMemPercent,
      procRssMb,
      uptimeMinutes,
    },
    totalOnlineInSchool: activeRecords.length,
    classStats,
  });
}
