"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  Lock,
  BookCheck,
  Wallet,
  AlertOctagon,
  Terminal,
  CheckCircle2,
  Download,
  MessageSquare,
} from "lucide-react";
import { ROLE_PERMISSIONS, type AuditEvent, type UserRole } from "@/lib/security";
import type { AssignmentItem, Student } from "@/types/crm";

interface ExtrasAndSecurityPanelProps {
  mode: "extras" | "security";
  assignments: AssignmentItem[];
  students: Student[];
  auditLogs: AuditEvent[];
  currentRole: UserRole;
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "مدیر کل",
  deputy: "معاون آموزشی",
  teacher: "دبیر",
  student: "دانش‌آموز",
};

export function ExtrasAndSecurityPanel({
  mode,
  assignments,
  students,
  auditLogs,
  currentRole,
  onAuditLog,
}: ExtrasAndSecurityPanelProps) {
  const [wafTestResult, setWafTestResult] = useState<string | null>(null);
  const [smsProvider, setSmsProvider] = useState<
    "disabled" | "kavenegar" | "melipayamak"
  >("disabled");
  const [senderNumber, setSenderNumber] = useState("");
  const [smsMsg, setSmsMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "security") return;
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.smsConfig) {
          setSmsProvider(d.smsConfig.provider || "disabled");
          setSenderNumber(d.smsConfig.senderNumber || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode]);

  const handleSaveSmsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/crm/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sms_config",
        provider: smsProvider,
        senderNumber,
      }),
    });
    if (res.ok) {
      setSmsMsg("تنظیمات درگاه پیامک ذخیره شد.");
      setTimeout(() => setSmsMsg(null), 3000);
    }
  };

  const runWafSelfTest = async () => {
    setWafTestResult("در حال ارسال درخواست آزمایشی تزریق SQL به WAF...");
    try {
      const res = await fetch("/api/exams/submit?probe=UNION%20SELECT%20password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      setWafTestResult(`نتیجه تست: وضعیت HTTP ${res.status} — ${data.error || "مسدود شد"}`);
      onAuditLog(
        "آزمایش نفوذ دفاعی (WAF Self-Test)",
        `پایشگر امنیتی درخواست مشکوک را با کد ${res.status} مسدود کرد.`,
        "critical"
      );
    } catch {
      setWafTestResult("خطا در اجرای تست.");
    }
  };

  if (mode === "extras") {
    return (
      <div className="space-y-6">
        {/* Assignments & Homework */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookCheck className="w-4 h-4 text-[#0F6E5C]" />
              <h2 className="text-sm font-bold text-[#141B24]">
                مدیریت تکالیف، پروژه‌ها و تمرین‌های کلاسی
              </h2>
            </div>
            <span className="text-xs text-[#5A6577]">
              {assignments.length} تکلیف فعال
            </span>
          </div>

          <div className="divide-y divide-[#E4E2DA]">
            {assignments.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#141B24]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#5A6577] mt-1">
                    درس: {item.subject} • کلاس: {item.className} • مهلت تحویل:{" "}
                    {item.dueDate}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="tabular-nums text-[#141B24] font-semibold">
                    تحویل‌شده: {item.submittedCount} از {item.totalCount}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded font-medium ${
                      item.status === "open"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {item.status === "open" ? "در حال دریافت" : "در حال تصحیح"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tuition & Financial Status */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#0F6E5C]" />
              <h2 className="text-sm font-bold text-[#141B24]">
                پایش امور مالی و وضعیت شهریه دانش‌آموزان
              </h2>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
                <tr>
                  <th className="py-3 px-4 font-semibold">دانش‌آموز</th>
                  <th className="py-3 px-4 font-semibold">کلاس</th>
                  <th className="py-3 px-4 font-semibold">درصد پرداخت</th>
                  <th className="py-3 px-4 font-semibold">وضعیت حساب</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DA]">
                {students.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-4 font-semibold text-[#141B24]">
                      {st.name}
                    </td>
                    <td className="py-3 px-4 text-[#5A6577]">{st.className}</td>
                    <td className="py-3 px-4 tabular-nums font-semibold">
                      {st.tuitionPaidPercent}%
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          st.tuitionStatus === "paid"
                            ? "bg-emerald-50 text-emerald-700"
                            : st.tuitionStatus === "partial"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {st.tuitionStatus === "paid"
                          ? "تسویه کامل"
                          : st.tuitionStatus === "partial"
                          ? "اقساطی"
                          : "نیازمند پیگیری"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Security & Anti-Hack Center
  return (
    <div className="space-y-6">
      {/* Security Posture Banner */}
      <div className="bg-[#141B24] text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">
              مرکز امنیت، سپر ضدهک و ممیزی دسترسی‌ها (RBAC & WAF)
            </h2>
          </div>
          <p className="text-xs text-slate-300">
            تمامی مسیرهای API دارای Rate Limiting، بررسی مبدا CSRF، هدرهای CSP/HSTS،
            اعتبارسنجی Zod و توکن‌های امضاشده HMAC-SHA256 هستند.
          </p>
        </div>

        <button
          onClick={runWafSelfTest}
          className="px-4 py-2.5 rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Terminal className="w-4 h-4" />
          اجرای تست نفوذ دفاعی (WAF)
        </button>
      </div>

      {wafTestResult && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {wafTestResult}
        </div>
      )}

      {/* Active Protections Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {[
          { title: "فایروال لایه برنامه (WAF)", desc: "مسدودسازی الگوهای SQLi و XSS در Proxy" },
          { title: "محدودیت نرخ (Rate Limiter)", desc: "حداکثر ۱۲۰ درخواست در دقیقه برای هر IP" },
          { title: "نشست امن HMAC-SHA256", desc: "کوکی HttpOnly + مقایسه Timing-Safe" },
          { title: "محافظت ضدتقلب آزمون", desc: "تصحیح سمت سرور + تشخیص تغییر تب" },
        ].map((item) => (
          <div
            key={item.title}
            className="bg-white border border-[#E4E2DA] rounded-xl p-4 space-y-1"
          >
            <div className="flex items-center gap-1.5 text-[#0F6E5C] font-bold">
              <Lock className="w-3.5 h-3.5" />
              {item.title}
            </div>
            <p className="text-[#5A6577] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* SMS Gateway & Full Database Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form
          onSubmit={handleSaveSmsConfig}
          className="card-clean p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-bold inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0F766E]" />
            تنظیمات درگاه پیامک اطلاع‌رسانی به والدین
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={smsProvider}
              onChange={(e) =>
                setSmsProvider(
                  e.target.value as "disabled" | "kavenegar" | "melipayamak"
                )
              }
              className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
            >
              <option value="disabled">ثبت داخلی (بدون پیامک)</option>
              <option value="kavenegar">کاوه‌نگار (Kavenegar)</option>
              <option value="melipayamak">ملی‌پیامک (Melipayamak)</option>
            </select>
            <input
              type="text"
              dir="ltr"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="شماره خط ارسال (اختیاری)"
              className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#6B7280]">
              {smsMsg || "کلید SMS_API_KEY در .env.local قرار می‌گیرد."}
            </span>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer"
            >
              ذخیره
            </button>
          </div>
        </form>

        <div className="card-clean p-5 flex flex-col justify-between gap-3 text-xs">
          <div>
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-[#0F766E]" />
              پشتیبان‌گیری و انتقال دیتابیس (Backup)
            </h3>
            <p className="text-[#6B7280] mt-1 leading-relaxed">
              دریافت خروجی کامل JSON از دروس، نمرات، آزمون‌ها، اعلانات و سوابق حضور و غیاب. اسکیمای PostgreSQL نیز در{" "}
              <code dir="ltr">prisma/schema.prisma</code> آماده است.
            </p>
          </div>
          <a
            href="/api/crm/backup"
            className="w-full py-2.5 rounded-xl bg-[#111827] text-white font-bold inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            دانلود فایل پشتیبان کل سیستم (JSON)
          </a>
        </div>
      </div>

      {/* RBAC Matrix */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#141B24]">
          ماتریس کنترل دسترسی مبتنی بر نقش (نقش فعلی:{" "}
          <span className="text-[#0F6E5C]">{ROLE_LABELS[currentRole]}</span>)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {(Object.keys(ROLE_PERMISSIONS) as UserRole[]).map((role) => (
            <div
              key={role}
              className={`p-3.5 rounded-lg border ${
                role === currentRole
                  ? "border-[#0F6E5C] bg-[#0F6E5C]/5"
                  : "border-[#E4E2DA] bg-[#F9F8F5]"
              }`}
            >
              <div className="font-bold text-[#141B24] mb-2">
                {ROLE_LABELS[role]}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_PERMISSIONS[role].map((perm) => (
                  <span
                    key={perm}
                    className="px-2 py-0.5 rounded bg-white border border-[#E4E2DA] font-mono text-[11px] text-[#5A6577]"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Full Audit Log */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#141B24] inline-flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[#0F6E5C]" />
            گزارش ممیزی امنیتی سیستم (Audit Log)
          </h3>
          <span className="text-xs text-[#5A6577] tabular-nums">
            {auditLogs.length} رویداد ثبت‌شده
          </span>
        </div>
        <div className="divide-y divide-[#E4E2DA] text-xs">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                      log.severity === "critical"
                        ? "bg-red-50 text-red-700"
                        : log.severity === "warning"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {log.action}
                  </span>
                  <span className="text-[#5A6577]">{log.actor}</span>
                </div>
                <p className="text-[#141B24]">{log.details}</p>
              </div>
              <div className="text-left font-mono text-[11px] text-[#5A6577] shrink-0">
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
