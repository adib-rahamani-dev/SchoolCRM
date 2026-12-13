"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, BarChart3, Download, Printer, Users } from "lucide-react";

interface AnalyticsData {
  kpis: {
    totalStudents: number;
    avgAttendance: number;
    examAvgPct: number;
    collectedAmount: number;
    pendingAmount: number;
    openTickets: number;
    aiSessionsCount: number;
  };
  atRiskStudents: {
    id: string;
    name: string;
    className: string;
    gpa: number;
    attendanceRate: number;
    reasons: string[];
  }[];
  teacherMatrix: {
    id: string;
    name: string;
    department: string;
    classCount: number;
    avgClassAttendance: number;
  }[];
  antiCheatIncidents: {
    id: string;
    examTitle: string;
    studentName: string;
    classCode: string;
    tabSwitchCount: number;
    fullscreenExitCount: number;
    submittedAt: string;
  }[];
}

function downloadCsv(filename: string, rows: string[][]) {
  const bom = "\uFEFF";
  const csv = bom + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    fetch("/api/admin/analytics")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .catch(() => {});
  }, []);

  if (!data) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-slate-500">
        در حال بارگذاری مرکز تحلیل دیتا...
      </div>
    );
  }

  const { kpis, atRiskStudents, teacherMatrix, antiCheatIncidents } = data;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 p-4 sm:p-8 dark:bg-slate-950 dark:text-slate-100 print:bg-white">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-indigo-600" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              مرکز تحلیل دیتا و هوش تجاری مدرسه
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv("at-risk-students.csv", [
                  ["نام", "کلاس", "معدل", "حضور%", "دلایل هشدار"],
                  ...atRiskStudents.map((s) => [
                    s.name,
                    s.className,
                    String(s.gpa),
                    String(s.attendanceRate),
                    s.reasons.join(" | "),
                  ]),
                ])
              }
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              خروجی اکسل (CSV)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              گزارش چاپی A4
            </button>
            <Link
              href="/admin/command-center"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              اتاق فرمان
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">نرخ حضور کل</div>
            <div className="mt-1 text-2xl font-bold text-emerald-600">{kpis.avgAttendance}%</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">میانگین آزمون‌های آنلاین</div>
            <div className="mt-1 text-2xl font-bold text-indigo-600">{kpis.examAvgPct}%</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">شهریه وصول‌شده</div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              {kpis.collectedAmount.toLocaleString("fa-IR")} تومان
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">تیکت‌های باز / جلسات AI</div>
            <div className="mt-1 text-2xl font-bold">
              {kpis.openTickets} / {kpis.aiSessionsCount}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <h2 className="text-sm font-bold">
              سیستم هشدار زودهنگام: دانش‌آموزان در معرض خطر ({atRiskStudents.length})
            </h2>
          </div>
          <div className="space-y-2">
            {atRiskStudents.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50/50 p-3 text-xs dark:border-rose-950 dark:bg-rose-950/20"
              >
                <div>
                  <span className="font-bold">{s.name}</span> ({s.className}) — معدل: {s.gpa}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {s.reasons.map((r, i) => (
                    <span
                      key={i}
                      className="rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {atRiskStudents.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-400">
                مورد پرخطری شناسایی نشد.
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold">ماتریس عملکرد دبیران</h2>
            </div>
            <div className="space-y-2 text-xs">
              {teacherMatrix.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800"
                >
                  <span>
                    {t.name} ({t.department})
                  </span>
                  <span className="font-bold text-indigo-600">
                    {t.classCount} کلاس • حضور {t.avgClassAttendance}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-bold">گزارش موارد ضدتقلب آزمون‌ها</h2>
            <div className="space-y-2 text-xs">
              {antiCheatIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800"
                >
                  <span>
                    {inc.studentName} — {inc.examTitle}
                  </span>
                  <span className="text-rose-600">
                    خروج تب: {inc.tabSwitchCount} | تمام‌صفحه: {inc.fullscreenExitCount}
                  </span>
                </div>
              ))}
              {antiCheatIncidents.length === 0 && (
                <div className="py-4 text-center text-xs text-slate-400">
                  مورد مشکوکی ثبت نشده است.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
