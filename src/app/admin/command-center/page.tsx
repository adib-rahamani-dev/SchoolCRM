"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, ArrowRight, Eye, Radio, RefreshCw, Server } from "lucide-react";
import { AutoUpdaterCard } from "@/components/AutoUpdaterCard";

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

  async function load() {
    const res = await fetch("/api/admin/command-center");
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

  const { infrastructure: inf, liveRooms, alerts } = data;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 p-4 sm:p-8 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              اتاق فرمان زنده مدیریت مدرسه
            </h1>
            <p className="text-xs text-slate-500">بروزرسانی خودکار هر ۱۰ ثانیه</p>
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
              <span>Hamyar Web</span>
              <Activity className={`h-4 w-4 ${inf.hamyarWeb.ok ? "text-emerald-500" : "text-rose-500"}`} />
            </div>
            <div className="text-lg font-bold">
              {inf.hamyarWeb.ok ? "متصل" : "قطع"} ({inf.hamyarWeb.latencyMs} ms)
            </div>
            <div className="mt-1 text-[11px] text-slate-400">class.redt.pro</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
              <span>Hamyar RTC / LiveKit</span>
              <Radio className={`h-4 w-4 ${inf.hamyarRtc.ok ? "text-emerald-500" : "text-rose-500"}`} />
            </div>
            <div className="text-lg font-bold">
              {inf.hamyarRtc.ok ? "پایدار" : "ناپایدار"} ({inf.hamyarRtc.latencyMs} ms)
            </div>
            <div className="mt-1 text-[11px] text-slate-400">rtc.redt.pro</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 text-xs text-slate-500">ایجنت هوش مصنوعی خارجی</div>
            <div className="text-lg font-bold">
              {inf.aiAgent.configured ? "متصل" : "حالت داخلی"}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              آخرین بکاپ: {inf.schoolCrm.lastBackup || "ثبت نشده"}
            </div>
          </div>
        </div>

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

        <AutoUpdaterCard />
      </div>
    </div>
  );
}
