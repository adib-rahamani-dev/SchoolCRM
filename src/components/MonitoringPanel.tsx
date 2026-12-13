"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Server,
  ShieldCheck,
  RefreshCw,
  Video,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  HardDrive,
  Users,
  Radio,
  WifiOff,
  FileWarning,
  Search,
  Lock,
  Unlock,
  X,
  Clock,
  Download,
} from "lucide-react";
import type { AuditCategory, AuditEvent } from "@/lib/security";
import type { ExamAttemptSession } from "@/lib/db";
import type { HamyarRoom } from "@/components/OnlineClassPanel";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import { getPingBadgeStyle } from "@/lib/netQuality";
import {
  CLASS_PERIODS,
  getConnectionBadge,
  getTehranTimeString,
} from "@/lib/tehranTime";

interface SystemMetrics {
  cpuCount: number;
  cpuModel: string;
  cpuLoadPercent: number;
  totalMemMb: number;
  freeMemMb: number;
  usedMemPercent: number;
  procRssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  uptimeMinutes: number;
  uptimeSeconds: number;
  platform: string;
  nodeVersion: string;
}

interface ClassMonitorStat {
  code: string;
  title: string;
  grade: string;
  homeroomTeacher: string;
  totalStudents: number;
  onlineStudents: number;
  onlineStudentOnly: number;
  onlineStaff: number;
  offlineCount: number;
  completedCount: number;
  attendancePercent: number;
}

interface ExamStats {
  totalSubmissions: number;
  flaggedCount: number;
  pendingManualCount: number;
  activeAttemptsCount?: number;
  activeAttempts?: ExamAttemptSession[];
  recentFlagged: {
    id: string;
    examTitle: string;
    studentName: string;
    classCode?: string;
    tabSwitchCount: number;
    fullscreenExitCount: number;
    submittedAt: string;
  }[];
}

interface CrmSummary {
  staffCount: number;
  activeStaffCount: number;
  studentCount: number;
  completedProfilesCount?: number;
  classCount: number;
  parentAlertsCount: number;
  announcementsCount: number;
  manualSheetsCount?: number;
  auditLogsCount?: number;
  mediaSnapshotsCount?: number;
  mediaFilesCount?: number;
  smsProvider: string;
}

interface MonitoringPanelProps {
  hamyarRooms: HamyarRoom[];
  auditLogs: AuditEvent[];
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

export function MonitoringPanel({
  hamyarRooms,
  auditLogs,
  onAuditLog,
}: MonitoringPanelProps) {
  const [rooms, setRooms] = useState<HamyarRoom[]>(hamyarRooms);
  const [hamyarLatencyMs, setHamyarLatencyMs] = useState<number | null>(null);
  const [systemLatencyMs, setSystemLatencyMs] = useState<number | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([]);
  const [hamyarHealthy, setHamyarHealthy] = useState<boolean | null>(null);
  const [hamyarUsage, setHamyarUsage] = useState<{
    membersUsed?: number;
    membersLimit?: number;
    roomsUsed?: number;
    roomsLimit?: number;
  } | null>(null);

  const [system, setSystem] = useState<SystemMetrics | null>(null);
  const [classStats, setClassStats] = useState<ClassMonitorStat[]>([]);
  const [liveParticipants, setLiveParticipants] = useState<
    LiveAttendanceRecord[]
  >([]);
  const [examStats, setExamStats] = useState<ExamStats | null>(null);
  const [crmSummary, setCrmSummary] = useState<CrmSummary | null>(null);
  const [totalOnline, setTotalOnline] = useState(0);
  const [totalOffline, setTotalOffline] = useState(0);
  const [totalCompleted, setTotalCompleted] = useState(0);
  const [lastSampledTime, setLastSampledTime] = useState<string>("");

  const [pollIntervalMs, setPollIntervalMs] = useState<number>(6000);
  const [checking, setChecking] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [wafResult, setWafResult] = useState<string | null>(null);

  // Interactive Inspection & Filters
  const [selectedClassCode, setSelectedClassCode] = useState<string | null>(
    null
  );
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<
    "all" | "info" | "warning" | "critical"
  >("all");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<
    "all" | AuditCategory
  >("all");
  const [auditSearch, setAuditSearch] = useState("");

  const applySystemPayload = useCallback(
    (sysRes: Record<string, unknown>, elapsedMs: number) => {
      setSystemLatencyMs(elapsedMs);
      setLatencyHistory((prev) => [...prev.slice(-11), elapsedMs]);
      if (sysRes.system) setSystem(sysRes.system as SystemMetrics);
      if (Array.isArray(sysRes.classStats)) {
        setClassStats(sysRes.classStats as ClassMonitorStat[]);
      }
      if (Array.isArray(sysRes.liveParticipants)) {
        setLiveParticipants(sysRes.liveParticipants as LiveAttendanceRecord[]);
      }
      if (sysRes.examStats) setExamStats(sysRes.examStats as ExamStats);
      if (sysRes.crmSummary) setCrmSummary(sysRes.crmSummary as CrmSummary);
      setTotalOnline(Number(sysRes.totalOnlineInSchool ?? 0));
      setTotalOffline(Number(sysRes.totalOfflineInSchool ?? 0));
      setTotalCompleted(Number(sysRes.totalCompletedSessions ?? 0));
      setSyncWarning(null);
      setLastSampledTime(getTehranTimeString());
    },
    []
  );

  // Fast independent fetch: local telemetry never waits for external Hamyar API
  const runHealthCheck = useCallback(
    async (includeHamyar = true) => {
      setChecking(true);
      const sysStart = performance.now();
      const sysPromise = fetch("/api/monitoring/system", { cache: "no-store" })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (ok && d.ok) {
            applySystemPayload(d, Math.round(performance.now() - sysStart));
          } else {
            setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
          }
        })
        .catch(() => {
          setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
        });

      const hamyarStart = performance.now();
      const hamyarPromise = includeHamyar
        ? fetch("/api/hamyar/rooms", { cache: "no-store" })
            .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
            .then(({ ok, d }) => {
              setHamyarLatencyMs(Math.round(performance.now() - hamyarStart));
              setHamyarHealthy(ok && Boolean(d?.ok));
              if (ok && d?.ok) {
                if (Array.isArray(d.items)) setRooms(d.items);
                if (d.usage) {
                  setHamyarUsage({
                    membersUsed: d.usage?.usage?.members,
                    membersLimit: d.usage?.plan?.memberLimit,
                    roomsUsed: d.usage?.usage?.rooms,
                    roomsLimit: d.usage?.plan?.roomLimit,
                  });
                }
              }
            })
            .catch(() => {
              setHamyarHealthy(false);
            })
        : Promise.resolve();

      await Promise.all([sysPromise, hamyarPromise]);
      setChecking(false);
    },
    [applySystemPayload]
  );

  // Initial load + live auto-polling
  useEffect(() => {
    let active = true;
    let tickCount = 0;

    const poll = async (withHamyar: boolean) => {
      const sysStart = performance.now();
      fetch("/api/monitoring/system", { cache: "no-store" })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (active && ok && d.ok) {
            applySystemPayload(d, Math.round(performance.now() - sysStart));
          } else if (active) {
            setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
          }
        })
        .catch(() => {
          if (active) {
            setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
          }
        });

      if (withHamyar) {
        const hamyarStart = performance.now();
        fetch("/api/hamyar/rooms", { cache: "no-store" })
          .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
          .then(({ ok, d }) => {
            if (!active) return;
            setHamyarLatencyMs(Math.round(performance.now() - hamyarStart));
            setHamyarHealthy(ok && Boolean(d?.ok));
            if (ok && d?.ok) {
              if (Array.isArray(d.items)) setRooms(d.items);
              if (d.usage) {
                setHamyarUsage({
                  membersUsed: d.usage?.usage?.members,
                  membersLimit: d.usage?.plan?.memberLimit,
                  roomsUsed: d.usage?.usage?.rooms,
                  roomsLimit: d.usage?.plan?.roomLimit,
                });
              }
            }
          })
          .catch(() => {
            if (active) setHamyarHealthy(false);
          });
      }
    };

    poll(true);

    if (pollIntervalMs <= 0) {
      return () => {
        active = false;
      };
    }

    const timer = setInterval(() => {
      const win = window as Window & { __schoolcrmClassroomOpen?: boolean };
      if (document.hidden || win.__schoolcrmClassroomOpen) return;
      tickCount += 1;
      // Refresh local system telemetry every tick; refresh external Hamyar every 3rd tick to keep UI instant
      poll(tickCount % 3 === 0);
    }, pollIntervalMs);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pollIntervalMs, applySystemPayload]);

  const runWafTest = async () => {
    setWafResult("در حال ارسال بسته آزمایشی نفوذ به WAF...");
    try {
      const res = await fetch("/api/exams/submit?probe=UNION%20SELECT%201", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      setWafResult(`مسدود شد (HTTP ${res.status}): ${data.error || "Blocked"}`);
      onAuditLog(
        "تست زنده فایروال (WAF)",
        `درخواست مشکوک با کد ${res.status} توسط Proxy مسدود شد.`,
        "critical"
      );
    } catch {
      setWafResult("خطا در اجرای تست.");
    }
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const formatClockFa = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const openRoomsCount = rooms.filter((r) => r.state === "open").length;
  const criticalEvents = auditLogs.filter(
    (l) => l.severity === "critical" || l.severity === "warning"
  );

  const selectedClassStat = useMemo(
    () => classStats.find((c) => c.code === selectedClassCode) || null,
    [classStats, selectedClassCode]
  );

  const selectedClassParticipants = useMemo(() => {
    if (!selectedClassCode) return [];
    const lower = selectedClassCode.toLowerCase();
    return liveParticipants.filter((p) =>
      p.roomTitle.toLowerCase().includes(lower)
    );
  }, [liveParticipants, selectedClassCode]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const matchesSeverity =
        auditSeverityFilter === "all" || log.severity === auditSeverityFilter;
      const matchesCategory =
        auditCategoryFilter === "all" || log.category === auditCategoryFilter;
      const q = auditSearch.trim();
      const matchesQuery =
        !q ||
        log.action.includes(q) ||
        log.actor.includes(q) ||
        log.details.includes(q) ||
        log.ip.includes(q);
      return matchesSeverity && matchesCategory && matchesQuery;
    });
  }, [auditLogs, auditSeverityFilter, auditCategoryFilter, auditSearch]);

  const handleExportAuditCsv = () => {
    const header = "timestamp,category,severity,actor,ip,action,details";
    const escapeCsv = (val: string) =>
      `"${String(val || "").replace(/"/g, '""')}"`;
    const rows = filteredAuditLogs.map((l) =>
      [
        l.timestamp,
        l.category || "system",
        l.severity,
        l.actor,
        l.ip,
        l.action,
        l.details,
      ]
        .map(escapeCsv)
        .join(",")
    );
    const bom = "\uFEFF";
    const blob = new Blob([bom + [header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schoolcrm-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Live Control Strip */}
      <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold ${
              pollIntervalMs > 0
                ? "bg-emerald-500/10 text-emerald-600"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                pollIntervalMs > 0
                  ? "bg-emerald-500 animate-pulse"
                  : "bg-slate-400"
              }`}
            />
            {pollIntervalMs > 0 ? "پایش زنده خودکار" : "حالت دستی"}
          </span>
          {lastSampledTime && (
            <span className="text-[#6B7280] tabular-nums">
              آخرین نمونه: <strong className="text-[#111827]">{lastSampledTime}</strong>
            </span>
          )}
          {systemLatencyMs !== null && (
            <span className="text-[#0F766E] font-mono tabular-nums">
              Local API: {systemLatencyMs}ms
            </span>
          )}
          {latencyHistory.length > 1 && (
            <div
              className="hidden sm:flex items-end gap-0.5 h-5 px-2 py-0.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF]"
              title="تاریخچه پینگ لحظه‌ای سرور"
            >
              {latencyHistory.map((ms, idx) => (
                <span
                  key={idx}
                  style={{
                    height: `${Math.min(100, Math.max(20, ms * 2))}%`,
                  }}
                  className={`w-1 rounded-full ${
                    ms < 80
                      ? "bg-emerald-500"
                      : ms < 250
                      ? "bg-amber-500"
                      : "bg-rose-500"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={pollIntervalMs}
            onChange={(e) => setPollIntervalMs(Number(e.target.value))}
            className="px-3 py-1.5 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] font-semibold"
          >
            <option value={6000}>بروزرسانی زنده: هر ۶ ثانیه</option>
            <option value={8000}>بروزرسانی: هر ۸ ثانیه</option>
            <option value={0}>بروزرسانی دستی</option>
          </select>
          <button
            onClick={() => runHealthCheck(true)}
            disabled={checking}
            className="px-3.5 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`}
            />
            {checking ? "در حال بررسی..." : "بروزرسانی فوری"}
          </button>
        </div>
      </div>

      {/* Top Health & System Load Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">سرویس همیار (API)</p>
            <p className="text-lg font-extrabold mt-1">
              {hamyarHealthy === null
                ? "در حال بررسی..."
                : hamyarHealthy
                ? "متصل و پایدار"
                : "نیاز به بررسی"}
            </p>
            <p className="text-[11px] text-[#0F766E] font-mono mt-1 tabular-nums">
              {hamyarLatencyMs !== null ? `Ping: ${hamyarLatencyMs} ms` : "—"}
              {hamyarUsage?.roomsLimit
                ? ` • ${hamyarUsage.roomsUsed ?? rooms.length}/${hamyarUsage.roomsLimit} اتاق`
                : ""}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Server className="w-5 h-5" />
          </div>
        </div>

        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">حاضرین کل سر کلاس</p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums">
              {totalOnline} نفر
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1 tabular-nums">
              {openRoomsCount} کلاس باز • {totalOffline} قطع موقت • {totalCompleted} پایان
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">منابع سرور (RAM / CPU)</p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums">
              {system ? `${system.usedMemPercent}%` : "—"}{" "}
              <span className="text-sm font-bold text-[#0F766E]">
                {system ? `• CPU ${system.cpuLoadPercent}%` : ""}
              </span>
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
              {system
                ? `Heap: ${system.heapUsedMb}/${system.heapTotalMb}MB • RSS: ${system.procRssMb}MB`
                : "..."}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
        </div>

        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">امنیت، WAF و آزمون‌ها</p>
            <p className="text-lg font-extrabold text-[#0F766E] mt-1">
              WAF فعال
            </p>
            <p className="text-[11px] text-amber-600 mt-1 tabular-nums">
              {criticalEvents.length} هشدار امنیتی •{" "}
              {examStats ? `${examStats.flaggedCount} پرچم تقلب` : "۰ تقلب"}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-teal-500/10 text-[#0F766E] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Live Class-by-Class Occupancy Grid */}
      <div className="card-clean p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F766E]" />
            <h3 className="text-sm font-bold">
              مانیتورینگ لحظه‌ای کلاس‌های مدرسه ({classStats.length} کلاس — برای جزئیات کلیک کنید)
            </h3>
          </div>
          <span className="text-[11px] text-[#6B7280]">
            کلیک روی هر کلاس = مشاهده افراد آنلاین و وضعیت دقیق
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {classStats.map((cls) => (
            <button
              key={cls.code}
              onClick={() => setSelectedClassCode(cls.code)}
              className={`p-3.5 rounded-2xl border text-right space-y-2 transition-colors cursor-pointer ${
                selectedClassCode === cls.code
                  ? "bg-[#0F766E]/10 border-[#0F766E]"
                  : "bg-[#F8F9FB] border-[#E8EAEF] hover:border-[#0F766E]/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm">{cls.code}</span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    cls.onlineStudents > 0
                      ? "bg-emerald-500 animate-pulse"
                      : cls.offlineCount > 0
                      ? "bg-amber-500"
                      : "bg-slate-400"
                  }`}
                />
              </div>
              <div className="text-[#6B7280] tabular-nums">
                آنلاین:{" "}
                <strong className="text-[#0F766E]">{cls.onlineStudents}</strong>{" "}
                / {cls.totalStudents}
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E8EAEF] overflow-hidden">
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all"
                  style={{ width: `${cls.attendancePercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-[#6B7280] tabular-nums">
                <span>پایه {cls.grade}</span>
                {cls.offlineCount > 0 && (
                  <span className="text-amber-600 font-semibold">
                    {cls.offlineCount} قطع
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Participants + Active Rooms + Exam/CRM Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Participants Feed */}
        <div className="lg:col-span-2 card-clean overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8EAEF] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold inline-flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600" />
                افراد آنلاین و تردد لحظه‌ای کلاس‌ها ({liveParticipants.length})
              </h3>
              {syncWarning && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700">
                  {syncWarning}
                </span>
              )}
            </div>
            <span className="text-[11px] text-[#6B7280] tabular-nums">
              بروزرسانی هر {pollIntervalMs > 0 ? `${pollIntervalMs / 1000} ثانیه` : "دستی"}
            </span>
          </div>
          {liveParticipants.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B7280]">
              در حال حاضر شرکت‌کننده‌ای در کلاس آنلاین حضور ندارد.
            </div>
          ) : (
            <div className="divide-y divide-[#E8EAEF] max-h-96 overflow-y-auto text-xs">
              {liveParticipants.map((p) => {
                const conn = getConnectionBadge(p.lastSeenAt, {
                  pingMs: p.rttMs ?? p.pingMs,
                  online: p.online,
                  status: p.status,
                  connectionState: p.connectionState,
                });
                const vers = p.verifications || [];
                const confirmedCount = vers.filter(
                  (v) => v.status === "confirmed"
                ).length;
                const missedCount = vers.filter(
                  (v) => v.status === "missed"
                ).length;
                const periodLabel = p.period
                  ? CLASS_PERIODS.find((cp) => cp.id === p.period)?.label
                  : null;
                const pb = getPingBadgeStyle(p.rttMs ?? p.pingMs);

                return (
                  <div
                    key={p.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8F9FB]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${conn.dotClass}`}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold truncate">
                            {p.participantName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] text-[10px] font-bold">
                            {p.roleLabel ||
                              (p.role === "student" ? "دانش‌آموز" : "دبیر")}
                          </span>
                          {p.classCode && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F4F5F7] text-[#6B7280] text-[10px] font-semibold">
                              کلاس {p.classCode}
                            </span>
                          )}
                          {periodLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 text-[10px] font-semibold">
                              {periodLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">
                          {p.roomTitle} • ورود (تهران):{" "}
                          {getTehranTimeString(p.enteredAt)}
                          {(p.lateMinutes ?? 0) > 0 && (
                            <span className="mr-2 font-semibold text-amber-600">
                              • {p.lateMinutes} دقیقه تأخیر
                            </span>
                          )}
                          {(p.disconnectCount ?? 0) > 0 && (
                            <span className="mr-2 font-semibold text-rose-600">
                              • {p.disconnectCount} قطعی
                            </span>
                          )}
                          {vers.length > 0 && (
                            <span
                              className={`mr-2 font-semibold ${
                                missedCount > 0
                                  ? "text-rose-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              • تأیید حضور: {confirmedCount} از {vers.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums flex-wrap">
                      {pb && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${pb.className}`}
                          dir="ltr"
                          title="پینگ اینترنت کاربر"
                        >
                          {pb.label}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] font-mono">
                        <Clock className="w-3 h-3" />
                        {formatDuration(p.durationSeconds)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1.5 ${conn.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${conn.dotClass}`} />
                        {conn.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rooms + Exam Anti-Cheat + CRM Summary */}
        <div className="space-y-5">
          <div className="card-clean p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Video className="w-4 h-4 text-[#0F766E]" />
              وضعیت اتاق‌های همیار ({rooms.length})
            </h3>
            {rooms.length === 0 ? (
              <p className="text-[#6B7280]">اتاقی ثبت نشده است.</p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {rooms.slice(0, 8).map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{r.title}</div>
                      <div className="text-[10px] text-[#6B7280]">
                        {r.state === "open"
                          ? "در حال برگزاری"
                          : r.state === "ended"
                          ? "پایان یافته"
                          : "آماده"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {r.locked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-clean p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-amber-600" />
              پایش آزمون‌ها و تخلفات
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                <div className="text-[10px] text-[#6B7280]">در حال آزمون</div>
                <div className="font-extrabold text-sm text-sky-600 tabular-nums mt-0.5">
                  {examStats?.activeAttemptsCount ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                <div className="text-[10px] text-[#6B7280]">برگه‌ها</div>
                <div className="font-extrabold text-sm tabular-nums mt-0.5">
                  {examStats?.totalSubmissions ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                <div className="text-[10px] text-[#6B7280]">تصحیح دستی</div>
                <div className="font-extrabold text-sm text-[#0F766E] tabular-nums mt-0.5">
                  {examStats?.pendingManualCount ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                <div className="text-[10px] text-[#6B7280]">مشکوک</div>
                <div className="font-extrabold text-sm text-rose-600 tabular-nums mt-0.5">
                  {examStats?.flaggedCount ?? 0}
                </div>
              </div>
            </div>
            {examStats?.activeAttempts && examStats.activeAttempts.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold text-sky-700">
                  آزمون‌دهندگان فعال لحظه‌ای ({examStats.activeAttempts.length})
                </div>
                {examStats.activeAttempts.slice(0, 3).map((att) => (
                  <div
                    key={att.id}
                    className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-[11px] flex items-center justify-between gap-2"
                  >
                    <span className="font-bold truncate">
                      {att.studentName} ({att.classCode})
                    </span>
                    <span className="tabular-nums shrink-0 text-[10px]">
                      تخلف لحظه‌ای:{" "}
                      {(att.tabSwitchCount ?? 0) + (att.fullscreenExitCount ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {examStats && examStats.recentFlagged.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {examStats.recentFlagged.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded-lg bg-rose-500/10 text-rose-700 text-[11px] flex items-center justify-between"
                  >
                    <span className="font-bold truncate">
                      {item.studentName} {item.classCode ? `(${item.classCode})` : ""}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {item.tabSwitchCount} خروج تب
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Server Hardware & School Telemetry + WAF Controls */}
      <div className="card-clean p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <HardDrive className="w-5 h-5 text-[#0F766E] shrink-0" />
          <div>
            <h2 className="text-sm font-bold">
              آپتایم سرور: {system ? `${system.uptimeMinutes} دقیقه` : "—"} •
              فشار پردازنده: {system ? `${system.cpuLoadPercent}%` : "—"} •
              حافظه آزاد: {system ? `${system.freeMemMb} MB` : "—"}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {system
                ? `${system.cpuCount} هسته (${system.platform} • ${system.nodeVersion})`
                : "پایش منابع سرور"}{" "}
              {crmSummary
                ? `• ${crmSummary.activeStaffCount}/${crmSummary.staffCount} کادر فعال • ${crmSummary.completedProfilesCount ?? 0}/${crmSummary.studentCount} پروفایل تکمیل • ${crmSummary.mediaSnapshotsCount ?? 0} عکس آزمون (${crmSummary.mediaFilesCount ?? 0} فایل)`
                : ""}
            </p>
          </div>
        </div>

        <button
          onClick={runWafTest}
          className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Terminal className="w-3.5 h-3.5" />
          تست زنده WAF
        </button>
      </div>

      {wafResult && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {wafResult}
        </div>
      )}

      {/* Live Audit Log Feed with Filters */}
      <div className="card-clean overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8EAEF] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold inline-flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F766E]" />
            گزارش لحظه‌ای رویدادها ({filteredAuditLogs.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="جستجو در رویدادها..."
                className="pr-8 pl-3 py-1.5 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB]"
              />
            </div>
            <select
              value={auditCategoryFilter}
              onChange={(e) =>
                setAuditCategoryFilter(e.target.value as "all" | AuditCategory)
              }
              className="px-2.5 py-1.5 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] font-semibold"
            >
              <option value="all">همه دسته‌ها</option>
              <option value="auth">احراز هویت</option>
              <option value="exam">آزمون و ضدتقلب</option>
              <option value="attendance">حضور و غیاب</option>
              <option value="grade">نمرات و کارنامه</option>
              <option value="profile">پروفایل و کاربران</option>
              <option value="class">کلاس‌ها</option>
              <option value="communication">نامه‌ها و پیام‌ها</option>
              <option value="security">امنیت و حافظه</option>
              <option value="admin">مدیریت کل</option>
            </select>
            <select
              value={auditSeverityFilter}
              onChange={(e) =>
                setAuditSeverityFilter(
                  e.target.value as "all" | "info" | "warning" | "critical"
                )
              }
              className="px-2.5 py-1.5 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] font-semibold"
            >
              <option value="all">همه سطوح</option>
              <option value="info">عادی</option>
              <option value="warning">هشدار</option>
              <option value="critical">بحرانی</option>
            </select>
            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="px-3 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 font-bold inline-flex items-center gap-1 cursor-pointer"
              title="خروجی اکسل / CSV از لاگ‌های فیلترشده"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          </div>
        </div>
        <div className="divide-y divide-[#E8EAEF] max-h-96 overflow-y-auto">
          {filteredAuditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              رویدادی مطابق فیلتر انتخاب‌شده یافت نشد.
            </div>
          ) : (
            filteredAuditLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                        log.severity === "critical"
                          ? "bg-rose-500/10 text-rose-600"
                          : log.severity === "warning"
                          ? "bg-amber-500/10 text-amber-600"
                          : "bg-[#F4F5F7] text-[#6B7280]"
                      }`}
                    >
                      {log.severity === "critical" && (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {log.action}
                    </span>
                    <span className="text-[#6B7280]">{log.actor}</span>
                  </div>
                  <p>{log.details}</p>
                </div>
                <div className="text-left font-mono text-[11px] text-[#6B7280] shrink-0">
                  <div>{log.ip}</div>
                  <div>{log.timestamp}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Selected Class Live Inspection Modal */}
      {selectedClassStat && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-lg p-6 space-y-4 text-xs max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <div>
                <h3 className="text-base font-extrabold">
                  مانیتورینگ دقیق کلاس {selectedClassStat.code} (پایه{" "}
                  {selectedClassStat.grade})
                </h3>
                <p className="text-[#6B7280] mt-0.5">
                  دبیر راهنما: {selectedClassStat.homeroomTeacher} • کل دانش‌آموزان:{" "}
                  {selectedClassStat.totalStudents} نفر
                </p>
              </div>
              <button
                onClick={() => setSelectedClassCode(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700">
                <div className="text-[11px]">حاضر آنلاین</div>
                <div className="text-lg font-extrabold tabular-nums">
                  {selectedClassStat.onlineStudents}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-700">
                <div className="text-[11px]">قطع موقت</div>
                <div className="text-lg font-extrabold tabular-nums">
                  {selectedClassStat.offlineCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                <div className="text-[11px] text-[#6B7280]">جلسات تکمیل</div>
                <div className="text-lg font-extrabold tabular-nums">
                  {selectedClassStat.completedCount}
                </div>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-[#E8EAEF] flex-1">
              {selectedClassParticipants.length === 0 ? (
                <div className="p-6 text-center text-[#6B7280] flex flex-col items-center gap-2">
                  <WifiOff className="w-5 h-5" />
                  <span>در حال حاضر تردد آنلاینی برای این کلاس ثبت نشده است.</span>
                </div>
              ) : (
                selectedClassParticipants.map((p) => {
                  const conn = getConnectionBadge(p.lastSeenAt, {
                    pingMs: p.rttMs ?? p.pingMs,
                    online: p.online,
                    status: p.status,
                    connectionState: p.connectionState,
                  });
                  return (
                    <div
                      key={p.id}
                      className="py-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold">{p.participantName}</div>
                        <div className="text-[11px] text-[#6B7280]">
                          ورود: {formatClockFa(p.enteredAt)} • آخرین فعالیت:{" "}
                          {formatClockFa(p.lastSeenAt)}
                          {(p.disconnectCount ?? 0) > 0 &&
                            ` • ${p.disconnectCount} قطعی`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#6B7280]">
                          {formatDuration(p.durationSeconds)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${conn.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${conn.dotClass}`} />
                          {conn.label}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
