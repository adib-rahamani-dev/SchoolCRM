"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Database,
  Eye,
  HardDrive,
  Radio,
  RefreshCw,
  Send,
  Server,
  Trash2,
  Users,
} from "lucide-react";
import { AutoUpdaterCard } from "@/components/AutoUpdaterCard";
import { FeatureFlagsCard } from "@/components/FeatureFlagsCard";
import type { AiQueuedMessage, MuseHealthState, MuseScheduleState } from "@/types/platform";

interface QueueRow extends AiQueuedMessage {
  waitSeconds: number;
}

interface CommandCenterData {
  infrastructure: {
    schoolCrm: {
      ok: boolean;
      ramMb: number;
      ramCapMb: number;
      dbSizeKb: number;
      uptimeSec: number;
      lastBackup: string | null;
    };
    hamyarWeb: { ok: boolean; latencyMs: number };
    hamyarRtc: { ok: boolean; latencyMs: number };
    aiAgent: { configured: boolean; enabled: boolean };
  };
  museMonitor?: {
    health: MuseHealthState;
    schedule: MuseScheduleState;
    queue: QueueRow[];
  };
  runtimeTelemetry?: {
    activeSessionsBreakdown: {
      admin: number;
      teacher: number;
      student: number;
      total: number;
    };
    recentErrors: {
      id: string;
      timestamp: string;
      source: string;
      statusCode?: number;
      message: string;
      path?: string;
    }[];
    storage: {
      dbSizeKb: number;
      uploadsCount: number;
      uploadsTotalMb: number;
      backupsCount: number;
      latestBackupAt: string | null;
    };
  };
  hamyarMonitor?: {
    online: boolean;
    uptimeSec: number | null;
    memoryMb: number | null;
    postgresLatencyMs: number | null;
    livekitStatus: string;
    activeRoomsCount: number;
    liveStudentsCount: number;
    teacherPresentCount: number;
  };
  liveRooms: {
    classId: string;
    classCode: string;
    className: string;
    teacherName: string;
    enrolledCount: number;
    liveCount: number;
    status: string;
    recording: boolean;
    networkHealth: string;
    roomId: string;
  }[];
  alerts: { id: string; level: "critical" | "warning" | "info"; message: string }[];
}

export default function AdminCommandCenterPage() {
  const [data, setData] = useState<CommandCenterData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [manualReplyText, setManualReplyText] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/command-center", { cache: "no-store" });
    if (!res.ok) {
      setError("دسترسی غیرمجاز یا خطا در دریافت اطلاعات");
      return;
    }
    setData(await res.json());
  }

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, []);

  async function handleManualReply(messageId: string) {
    if (!manualReplyText.trim() || busyAction) return;
    setBusyAction(true);
    try {
      await fetch("/api/admin/command-center", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_reply",
          messageId,
          replyText: manualReplyText.trim(),
        }),
      });
      setReplyingId(null);
      setManualReplyText("");
      await load();
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteQueueItem(messageId: string) {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await fetch("/api/admin/command-center", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_queue_item", messageId }),
      });
      await load();
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBackupDb() {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await fetch("/api/admin/command-center", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "backup_db" }),
      });
      await load();
    } finally {
      setBusyAction(false);
    }
  }

  if (error) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-rose-600">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-slate-500">
        در حال بارگذاری اتاق فرمان زنده...
      </div>
    );
  }

  const { infrastructure: inf, liveRooms, alerts, museMonitor, runtimeTelemetry, hamyarMonitor } = data;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 p-4 sm:p-8 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              اتاق فرمان زنده، مانیتورینگ میوز و ورژن کنترل
            </h1>
            <p className="text-xs text-slate-500">بروزرسانی خودکار هر ۱۰ ثانیه • ویژه مدیر کل</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/analytics"
              className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              تحلیل دیتا و هوش تجاری
            </Link>
            <Link
              href="/admin/security"
              className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
            >
              مرکز امنیت و لاگ‌ها
            </Link>
            <Link
              href="/"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به داشبورد
            </Link>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 dark:border-slate-800 dark:bg-slate-900"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Top Infrastructure KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
              <span>سرور SchoolCRM</span>
              <Server className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-lg font-bold">
              {inf.schoolCrm.ramMb} / {inf.schoolCrm.ramCapMb} MB
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              حجم DB: {inf.schoolCrm.dbSizeKb} KB • آپتایم: {Math.floor(inf.schoolCrm.uptimeSec / 60)} دقیقه
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
              <span>Hamyar Live</span>
              <Activity className={`h-4 w-4 ${hamyarMonitor?.online ? "text-emerald-500" : "text-rose-500"}`} />
            </div>
            <div className="text-lg font-bold">
              {hamyarMonitor?.online ? "آنلاین" : "آفلاین"} • {hamyarMonitor?.activeRoomsCount ?? 0} اتاق
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              دانش‌آموز: {hamyarMonitor?.liveStudentsCount ?? 0} • دبیر حاضر: {hamyarMonitor?.teacherPresentCount ?? 0} • Postgres: {hamyarMonitor?.postgresLatencyMs ?? "—"}ms
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
              <span>نشست‌های فعال (۶ ساعت اخیر)</span>
              <Users className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="text-lg font-bold">
              {runtimeTelemetry?.activeSessionsBreakdown.total ?? 0} کاربر
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              مدیر: {runtimeTelemetry?.activeSessionsBreakdown.admin ?? 0} • دبیر: {runtimeTelemetry?.activeSessionsBreakdown.teacher ?? 0} • دانش‌آموز: {runtimeTelemetry?.activeSessionsBreakdown.student ?? 0}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
              <span>فضای ذخیره و بکاپ</span>
              <Database className="h-4 w-4 text-violet-500" />
            </div>
            <div className="text-lg font-bold">
              {runtimeTelemetry?.storage.uploadsCount ?? 0} فایل ({runtimeTelemetry?.storage.uploadsTotalMb ?? 0} MB)
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>بکاپ‌ها: {runtimeTelemetry?.storage.backupsCount ?? 0}</span>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleBackupDb()}
                className="rounded-lg bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-violet-700"
              >
                بکاپ فوری دیتابیس
              </button>
            </div>
          </div>
        </div>

        {/* Alerts */}
        {alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
                  a.level === "critical"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : a.level === "warning"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-indigo-200 bg-indigo-50 text-indigo-800"
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
                <span>{a.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Muse Live Monitor Card + Live AI Queue Inspector */}
        {museMonitor && (
          <div className="rounded-2xl border border-violet-200/80 bg-white p-5 shadow-sm space-y-4 dark:border-violet-900/50 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold">مانیتورینگ زنده ایجنت میوز (Muse Live Monitor)</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        !museMonitor.schedule.isAwake
                          ? "bg-slate-100 text-slate-700"
                          : museMonitor.schedule.isHealthy
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {!museMonitor.schedule.isAwake
                        ? "استراحت شبانه (۲۳:۵۰ تا ۰۸:۰۰)"
                        : museMonitor.schedule.isHealthy
                        ? "آنلاین (بیداری هر ۳ دقیقه)"
                        : "هشدار تأخیر بیداری (> ۱۰ دقیقه)"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    آخرین بیداری MCP:{" "}
                    {museMonitor.schedule.minutesSinceWake !== null
                      ? `${museMonitor.schedule.minutesSinceWake} دقیقه پیش`
                      : "هنوز ثبت نشده"}
                    {" • "}بیداری‌های امروز: {museMonitor.health.wakesToday}
                    {" • "}پاسخ‌های امروز: {museMonitor.health.repliesToday}
                    {" • "}میانگین پاسخ: {museMonitor.health.avgResponseSec} ثانیه
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-100 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-2">فرستنده</th>
                    <th className="py-2 px-2">نقش</th>
                    <th className="py-2 px-2">پیام</th>
                    <th className="py-2 px-2">وضعیت</th>
                    <th className="py-2 px-2">زمان انتظار</th>
                    <th className="py-2 px-2">عملیات مدیر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {museMonitor.queue.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        صف پیام‌های هوش مصنوعی خالی است.
                      </td>
                    </tr>
                  ) : (
                    museMonitor.queue.slice(0, 15).map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-2 font-bold">{item.userName}</td>
                        <td className="py-2.5 px-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold dark:bg-slate-800">
                            {item.userRole}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 max-w-xs truncate">{item.message}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.status === "pending"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {item.status === "pending" ? "در انتظار" : "پاسخ‌داده‌شده"}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 tabular-nums text-slate-500">
                          {item.waitSeconds} ثانیه
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-1.5">
                            {item.status === "pending" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingId(replyingId === item.id ? null : item.id);
                                  setManualReplyText("");
                                }}
                                className="rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700"
                              >
                                پاسخ دستی
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteQueueItem(item.id)}
                              title="حذف از صف"
                              className="rounded-lg bg-rose-50 p-1 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {replyingId === item.id && (
                            <div className="mt-2 flex gap-1.5">
                              <input
                                type="text"
                                value={manualReplyText}
                                onChange={(e) => setManualReplyText(e.target.value)}
                                placeholder="پاسخ دستی مدیر..."
                                className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                              />
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleManualReply(item.id)}
                                className="rounded-lg bg-emerald-600 px-2 py-1 text-white hover:bg-emerald-700"
                              >
                                <Send className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Recent Errors & Warnings Feed */}
        {runtimeTelemetry && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <HardDrive className="h-4 w-4 text-rose-500" />
                <span>خطاها و هشدارهای اخیر ({runtimeTelemetry.recentErrors.length})</span>
              </h2>
            </div>
            {runtimeTelemetry.recentErrors.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                هیچ خطای جدیدی در بافر حافظه ثبت نشده است.
              </div>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                {runtimeTelemetry.recentErrors.map((err) => (
                  <div
                    key={err.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2 dark:border-rose-900/40 dark:bg-rose-950/30"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">
                        {err.source} {err.statusCode ? `(${err.statusCode})` : ""}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {err.message}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {new Date(err.timestamp).toLocaleTimeString("fa-IR")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Rooms Radar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-sm font-bold">رادار کلاس‌های آنلاین ({liveRooms.length})</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {liveRooms.map((r) => (
              <div
                key={r.classId}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold">{r.className}</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      r.status === "live"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {r.status === "live" ? "در حال برگزاری" : "معلم وارد نشده!"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">دبیر: {r.teacherName}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  حاضرین: {r.liveCount} از {r.enrolledCount} نفر
                </div>
                <div className="mt-3 flex gap-2">
                  <Link
                    href={`/?tab=online-class`}
                    className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                  >
                    <Eye className="h-3 w-3" />
                    ورود مخفی (Ghost)
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        <FeatureFlagsCard />
        <AutoUpdaterCard />
      </div>
    </div>
  );
}
