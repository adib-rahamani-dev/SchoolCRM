"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  GitBranch,
  HardDrive,
  Loader2,
  Radio,
  RefreshCw,
  Server,
  Terminal,
  Wrench,
} from "lucide-react";

interface CommitSummary {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
}

interface DiagnosticCheck {
  id: string;
  name: string;
  status: "ok" | "warning" | "error" | "repaired";
  message: string;
  repairedAction?: string;
}

interface DiagnosticReport {
  timestamp: string;
  overallStatus: "healthy" | "repaired" | "issues_found";
  repairedCount: number;
  errorCount: number;
  checks: DiagnosticCheck[];
}

interface UpdaterState {
  config: {
    autoCheckEnabled: boolean;
    autoUpdateEnabled: boolean;
    autoRepairEnabled: boolean;
    checkIntervalMinutes: number;
    branch: string;
  };
  lastCheckedAt: string | null;
  lastUpdatedAt: string | null;
  lastStatus: "idle" | "up_to_date" | "update_available" | "updating" | "error";
  lastError: string | null;
  localCommit: CommitSummary | null;
  remoteCommit: CommitSummary | null;
  behindCount: number;
  aheadCount: number;
  pendingCommits: CommitSummary[];
  repoUrl: string;
  lastDiagnostics: DiagnosticReport | null;
}

interface ServerTelemetry {
  nodeRssMb: number;
  nodeHeapMb: number;
  ramLimitMb: number;
  uptimeSec: number;
  dbSizeKb: number;
  lastBackupAt: string | null;
  lockActive: boolean;
  rollbackDetected: boolean;
  autoupdateLogLines: string[];
  watchdogLogLines: string[];
}

interface HamyarHealthSnapshot {
  online: boolean;
  uptimeSec: number | null;
  memoryMb: number | null;
  postgresLatencyMs: number | null;
  livekitStatus: string;
  activeRoomsCount: number;
  error?: string;
}

function formatDuration(sec: number | null): string {
  if (sec === null || sec < 0) return "نامشخص";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h} ساعت و ${m} دقیقه`;
  return `${m} دقیقه`;
}

export function AutoUpdaterCard() {
  const [state, setState] = useState<UpdaterState | null>(null);
  const [telemetry, setTelemetry] = useState<ServerTelemetry | null>(null);
  const [hamyar, setHamyar] = useState<HamyarHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [pollingFast, setPollingFast] = useState(false);
  const [activeLogTab, setActiveLogTab] = useState<"autoupdate" | "watchdog">("autoupdate");
  const [busyAction, setBusyAction] = useState<
    null | "check" | "trigger_task" | "diagnose" | "config"
  >(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchState = useCallback(async (fresh = false) => {
    try {
      const res = await fetch(`/api/system/update${fresh ? "?fresh=1" : ""}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        state?: UpdaterState;
        telemetry?: ServerTelemetry;
        hamyarHealth?: HamyarHealthSnapshot;
      };
      if (data.ok && data.state) setState(data.state);
      if (data.telemetry) {
        setTelemetry(data.telemetry);
        if (data.telemetry.lockActive) setPollingFast(true);
      }
      if (data.hamyarHealth) setHamyar(data.hamyarHealth);
    } catch {
      // ignore initial fetch error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState(false);
  }, [fetchState]);

  useEffect(() => {
    const intervalMs = pollingFast || telemetry?.lockActive ? 5000 : 20000;
    const timer = setInterval(() => {
      void fetchState(false);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [fetchState, pollingFast, telemetry?.lockActive]);

  const runAction = async (
    action: "check" | "trigger_task" | "diagnose" | "config",
    extra?: Record<string, unknown>
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        state?: UpdaterState;
        telemetry?: ServerTelemetry;
        task?: { started: boolean; method: string };
        error?: string;
      };
      if (data.ok) {
        if (data.state) setState(data.state);
        if (data.telemetry) setTelemetry(data.telemetry);
        if (action === "check") {
          setFeedback(
            data.state && data.state.behindCount > 0
              ? `${data.state.behindCount} کامیت جدید در origin/main یافت شد.`
              : "سیستم روی آخرین نسخه گیت‌هاب قرار دارد."
          );
        } else if (action === "trigger_task") {
          setPollingFast(true);
          setFeedback(
            data.task?.started
              ? "تسک SchoolCRM_AutoUpdate در پس‌زمینه آغاز شد (بروزرسانی هر ۵ ثانیه)."
              : "دستور آپدیت ارسال شد."
          );
        } else if (action === "diagnose") {
          setFeedback("بررسی سلامت سیستم و عیب‌یابی خودکار انجام شد.");
        }
      } else if (data.error) {
        setFeedback(data.error);
      }
    } catch {
      setFeedback("خطا در ارتباط با سرویس به‌روزرسانی");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading || !state) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری وضعیت سرور و آپدیت زنده...</span>
        </div>
      </div>
    );
  }

  const statusBadge = telemetry?.lockActive
    ? { label: "در حال بیلد...", cls: "bg-amber-100 text-amber-800 border-amber-300" }
    : telemetry?.rollbackDetected || state.lastStatus === "error"
    ? { label: "رول‌بک خودکار", cls: "bg-rose-100 text-rose-800 border-rose-300" }
    : state.behindCount > 0 || state.lastStatus === "update_available"
    ? { label: "آپدیت جدید آماده است", cls: "bg-indigo-100 text-indigo-800 border-indigo-300" }
    : { label: "به‌روز است", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };

  const ramPercent = telemetry
    ? Math.min(100, Math.round((telemetry.nodeRssMb / telemetry.ramLimitMb) * 100))
    : 0;

  return (
    <div dir="rtl" className="grid gap-4 lg:grid-cols-3">
      {/* SchoolCRM Live Auto-Updater & Health Card (2 cols) */}
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  وضعیت سرور و آپدیت زنده `SchoolCRM`
                </h3>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}>
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مقایسه `HEAD` با `origin/{state.config.branch}` + مانیتورینگ رم و پایگاه داده
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runAction("check", { force: true })}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyAction === "check" ? "animate-spin" : ""}`} />
              بررسی گیت‌هاب
            </button>
            <button
              type="button"
              onClick={() => void runAction("diagnose")}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Wrench className="h-3.5 w-3.5" />
              عیب‌یابی
            </button>
            <button
              type="button"
              onClick={() => void runAction("trigger_task")}
              disabled={busyAction !== null || telemetry?.lockActive}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {busyAction === "trigger_task" || telemetry?.lockActive ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              اجرای آپدیت فوری
            </button>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200">
            {feedback}
          </div>
        )}

        {/* Metrics Grid */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
              <GitBranch className="h-3.5 w-3.5" />
              <span>کامیت فعلی (HEAD)</span>
            </div>
            <div dir="ltr" className="text-xs font-mono font-bold text-slate-800 dark:text-white">
              {state.localCommit?.shortHash || "—"}
            </div>
            <div className="truncate text-[10px] text-slate-500">
              {state.localCommit?.message || "بدون اطلاعات"}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
              <GitBranch className="h-3.5 w-3.5 text-indigo-500" />
              <span>مخزن (origin/{state.config.branch})</span>
            </div>
            <div dir="ltr" className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
              {state.remoteCommit?.shortHash || "—"} ({state.behindCount} عقب)
            </div>
            <div className="truncate text-[10px] text-slate-500">
              {state.remoteCommit?.message || "بررسی نشده"}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
              <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
              <span>حافظه Node RSS</span>
            </div>
            <div className="text-xs font-bold text-slate-800 dark:text-white">
              {telemetry?.nodeRssMb ?? 0} / {telemetry?.ramLimitMb ?? 512} MB
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full rounded-full ${
                  ramPercent > 85 ? "bg-rose-500" : ramPercent > 65 ? "bg-amber-500" : "bg-emerald-500"
                }`}
                style={{ width: `${ramPercent}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Database className="h-3.5 w-3.5 text-violet-500" />
              <span>دیتابیس و بکاپ</span>
            </div>
            <div className="text-xs font-bold text-slate-800 dark:text-white">
              {telemetry?.dbSizeKb ?? 0} KB
            </div>
            <div className="truncate text-[10px] text-slate-500">
              آخرین بکاپ:{" "}
              {telemetry?.lastBackupAt
                ? new Date(telemetry.lastBackupAt).toLocaleString("fa-IR")
                : "ثبت نشده"}
            </div>
          </div>
        </div>

        {/* Log Tail Viewer (30 lines) */}
        <div className="rounded-xl border border-slate-200 bg-slate-950 p-3 text-slate-100 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Terminal className="h-3.5 w-3.5 text-indigo-400" />
              <span>لاگ‌های زنده سرور (۳۰ خط آخر)</span>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setActiveLogTab("autoupdate")}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                  activeLogTab === "autoupdate"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                autoupdate.log
              </button>
              <button
                type="button"
                onClick={() => setActiveLogTab("watchdog")}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                  activeLogTab === "watchdog"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                watchdog.log
              </button>
            </div>
          </div>
          <pre
            dir="ltr"
            className="max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-5 text-slate-300"
          >
            {(activeLogTab === "autoupdate"
              ? telemetry?.autoupdateLogLines
              : telemetry?.watchdogLogLines
            )?.length
              ? (activeLogTab === "autoupdate"
                  ? telemetry?.autoupdateLogLines
                  : telemetry?.watchdogLogLines
                )?.join("\n")
              : "فایل لاگ در مسیر C:\\SchoolCRM یا ریشه پروژه یافت نشد."}
          </pre>
        </div>
      </div>

      {/* Hamyar Side-by-Side Health Card (1 col) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                <Radio className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  سلامت سرویس `Hamyar`
                </h3>
                <p className="text-[11px] text-slate-500">پایش زنده `class.redt.pro`</p>
              </div>
            </div>
            <span
              className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                hamyar?.online
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {hamyar?.online ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <AlertTriangle className="h-3 w-3" />
              )}
              {hamyar?.online ? "آنلاین" : "آفلاین"}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-slate-500">آپتایم سرویس</span>
              <span className="font-bold">{formatDuration(hamyar?.uptimeSec ?? null)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-slate-500">مصرف حافظه</span>
              <span className="font-bold">
                {hamyar?.memoryMb !== null && hamyar?.memoryMb !== undefined
                  ? `${hamyar.memoryMb} MB`
                  : "نامشخص"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-slate-500">تأخیر Postgres</span>
              <span className="font-bold">
                {hamyar?.postgresLatencyMs !== null && hamyar?.postgresLatencyMs !== undefined
                  ? `${hamyar.postgresLatencyMs} ms`
                  : "نامشخص"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-slate-500">وضعیت LiveKit</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {hamyar?.livekitStatus || "unknown"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-slate-500">اتاق‌های فعال</span>
              <span className="flex items-center gap-1 font-bold">
                <Activity className="h-3.5 w-3.5 text-emerald-500" />
                {hamyar?.activeRoomsCount ?? 0} اتاق
              </span>
            </div>
          </div>

          {hamyar?.error && (
            <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {hamyar.error}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void fetchState(false)}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          بروزرسانی وضعیت همیار
        </button>
      </div>
    </div>
  );
}
