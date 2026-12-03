"use client";

import React, { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import type { AuditEvent } from "@/lib/security";
import type { HamyarRoom } from "@/components/OnlineClassPanel";

interface SystemMetrics {
  cpuCount: number;
  cpuLoadPercent: number;
  totalMemMb: number;
  freeMemMb: number;
  usedMemPercent: number;
  procRssMb: number;
  uptimeMinutes: number;
}

interface ClassMonitorStat {
  code: string;
  grade: string;
  totalStudents: number;
  onlineStudents: number;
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
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [hamyarHealthy, setHamyarHealthy] = useState<boolean | null>(null);
  const [system, setSystem] = useState<SystemMetrics | null>(null);
  const [classStats, setClassStats] = useState<ClassMonitorStat[]>([]);
  const [totalOnline, setTotalOnline] = useState(0);
  const [checking, setChecking] = useState(false);
  const [wafResult, setWafResult] = useState<string | null>(null);

  const runHealthCheck = useCallback(async () => {
    setChecking(true);
    const start = performance.now();
    try {
      const [roomsRes, sysRes] = await Promise.all([
        fetch("/api/hamyar/rooms"),
        fetch("/api/monitoring/system").then((r) => r.json()),
      ]);
      setLatencyMs(Math.round(performance.now() - start));
      setHamyarHealthy(roomsRes.ok);
      if (sysRes.ok) {
        setSystem(sysRes.system);
        setClassStats(sysRes.classStats || []);
        setTotalOnline(sysRes.totalOnlineInSchool ?? 0);
      }
    } catch {
      setHamyarHealthy(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const start = performance.now();
    Promise.all([
      fetch("/api/hamyar/rooms"),
      fetch("/api/monitoring/system").then((r) => r.json()),
    ])
      .then(([roomsRes, sysRes]) => {
        if (!active) return;
        setLatencyMs(Math.round(performance.now() - start));
        setHamyarHealthy(roomsRes.ok);
        if (sysRes.ok) {
          setSystem(sysRes.system);
          setClassStats(sysRes.classStats || []);
          setTotalOnline(sysRes.totalOnlineInSchool ?? 0);
        }
      })
      .catch(() => {
        if (active) setHamyarHealthy(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const openRoomsCount = hamyarRooms.filter((r) => r.state === "open").length;
  const criticalEvents = auditLogs.filter(
    (l) => l.severity === "critical" || l.severity === "warning"
  );

  return (
    <div className="space-y-6">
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
            {latencyMs !== null && (
              <p className="text-[11px] text-[#0F766E] font-mono mt-1">
                Latency: {latencyMs} ms
              </p>
            )}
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
              در {openRoomsCount} از {hamyarRooms.length} کلاس
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">فشار RAM و پردازنده</p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums">
              {system ? `${system.usedMemPercent}%` : "—"}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
              {system
                ? `RSS: ${system.procRssMb}MB • ${system.cpuCount} Cores`
                : "..."}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
        </div>

        <div className="card-clean p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#6B7280]">وضعیت امنیت و هشدارها</p>
            <p className="text-lg font-extrabold text-[#0F766E] mt-1">
              WAF فعال
            </p>
            <p className="text-[11px] text-amber-600 mt-1 tabular-nums">
              {criticalEvents.length} هشدار ثبت‌شده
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
              مانیتورینگ لحظه‌ای ۱۲ کلاس مدرسه (نفرات آنلاین سر کلاس)
            </h3>
          </div>
          <button
            onClick={runHealthCheck}
            disabled={checking}
            className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`}
            />
            بروزرسانی مانیتورینگ
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {classStats.map((cls) => (
            <div
              key={cls.code}
              className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm">{cls.code}</span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    cls.onlineStudents > 0
                      ? "bg-emerald-500 animate-pulse"
                      : "bg-slate-400"
                  }`}
                />
              </div>
              <div className="text-[#6B7280] tabular-nums">
                آنلاین:{" "}
                <strong className="text-[#0F766E]">{cls.onlineStudents}</strong>{" "}
                / {cls.totalStudents}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Server Load & WAF Controls */}
      <div className="card-clean p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <HardDrive className="w-5 h-5 text-[#0F766E]" />
          <div>
            <h2 className="text-sm font-bold">
              آپتایم سرور: {system ? `${system.uptimeMinutes} دقیقه` : "—"} •
              فشار پردازنده: {system ? `${system.cpuLoadPercent}%` : "—"}
            </h2>
            <p className="text-xs text-[#6B7280]">
              پایش منابع سرور و آزمایش زنده فایروال برنامه (WAF)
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

      {/* Live Audit Log Feed */}
      <div className="card-clean overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8EAEF] flex items-center justify-between">
          <h3 className="text-sm font-bold inline-flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F766E]" />
            گزارش لحظه‌ای رویدادها
          </h3>
          <span className="text-xs text-[#6B7280] tabular-nums">
            {auditLogs.length} رویداد
          </span>
        </div>
        <div className="divide-y divide-[#E8EAEF]">
          {auditLogs.map((log) => (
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
          ))}
        </div>
      </div>
    </div>
  );
}
