"use client";

import React from "react";
import {
  Users,
  GraduationCap,
  Video,
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  ArrowUpLeft,
  CalendarClock,
  CheckCircle2,
} from "lucide-react";
import type { AuditEvent } from "@/lib/security";
import type {
  OnlineExam,
  OnlineSession,
  SchoolClass,
  StaffMember,
  Student,
} from "@/types/crm";

interface OverviewPanelProps {
  classes: SchoolClass[];
  students: Student[];
  staff: StaffMember[];
  onlineSessions: OnlineSession[];
  exams: OnlineExam[];
  auditLogs: AuditEvent[];
  onNavigate: (tab: string) => void;
}

export function OverviewPanel({
  classes,
  students,
  staff,
  onlineSessions,
  exams,
  auditLogs,
  onNavigate,
}: OverviewPanelProps) {
  const liveClassesCount = onlineSessions.filter((s) => s.status === "live").length;
  const activeExamsCount = exams.filter((e) => e.status === "active").length;
  const avgAttendance = (
    classes.reduce((sum, c) => sum + c.attendanceRate, 0) / Math.max(classes.length, 1)
  ).toFixed(1);
  const avgGpa = (
    students.reduce((sum, s) => sum + s.gpa, 0) / Math.max(students.length, 1)
  ).toFixed(2);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#5A6577]">کل دانش‌آموزان فعال</p>
            <p className="text-2xl font-bold text-[#141B24] mt-1 tabular-nums">
              {students.length} نفر
            </p>
            <p className="text-xs text-[#0F6E5C] mt-2 font-medium">
              در {classes.length} کلاس و {staff.length} کادر آموزشی
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#0F6E5C]/10 text-[#0F6E5C] flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#5A6577]">میانگین حضور و معدل کل</p>
            <p className="text-2xl font-bold text-[#141B24] mt-1 tabular-nums">
              {avgAttendance}%
            </p>
            <p className="text-xs text-[#5A6577] mt-2 tabular-nums">
              معدل کل مدرسه: <span className="font-semibold text-[#141B24]">{avgGpa}</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#5A6577]">کلاس‌های آنلاین در حال برگزاری</p>
            <p className="text-2xl font-bold text-[#141B24] mt-1 tabular-nums">
              {liveClassesCount} کلاس زنده
            </p>
            <button
              onClick={() => onNavigate("online-class")}
              className="text-xs text-[#0F6E5C] hover:underline mt-2 inline-flex items-center gap-1 font-medium cursor-pointer"
            >
              ورود به اتاق کنترل کلاس‌ها
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#5A6577]">آزمون‌های فعال و وضعیت امنیت</p>
            <p className="text-2xl font-bold text-[#141B24] mt-1 tabular-nums">
              {activeExamsCount} آزمون فعال
            </p>
            <button
              onClick={() => onNavigate("security")}
              className="text-xs text-[#0F6E5C] hover:underline mt-2 inline-flex items-center gap-1 font-medium cursor-pointer"
            >
              سپر ضدهک و WAF فعال است
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Two-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Classes & Quick Actions */}
        <div className="lg:col-span-2 bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#141B24]">
                وضعیت کلاس‌های آنلاین و آزمون‌های امروز
              </h2>
              <p className="text-xs text-[#5A6577] mt-0.5">
                پایش لحظه‌ای کلاس‌های در حال اجرا و دسترسی سریع به حضور و غیاب
              </p>
            </div>
            <button
              onClick={() => onNavigate("attendance")}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F6E5C] text-white hover:bg-[#0B5749] transition-colors cursor-pointer"
            >
              ثبت حضور و غیاب
            </button>
          </div>

          <div className="divide-y divide-[#E4E2DA]">
            {onlineSessions.map((session) => (
              <div
                key={session.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F9F8F5] transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                      session.status === "live"
                        ? "bg-emerald-600 ring-4 ring-emerald-100"
                        : session.status === "scheduled"
                        ? "bg-amber-500"
                        : "bg-slate-400"
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#141B24]">
                        {session.title}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[#EFEDE6] text-[#5A6577] font-mono">
                        {session.meetingCode}
                      </span>
                    </div>
                    <p className="text-xs text-[#5A6577] mt-1">
                      دبیر: {session.teacherName} • کلاس: {session.className} • شروع:{" "}
                      <span className="tabular-nums">{session.startTime}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span className="text-xs text-[#5A6577] tabular-nums">
                    حاضرین: {session.attendeesCount}/{session.totalStudents}
                  </span>
                  <button
                    onClick={() => onNavigate("online-class")}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E2DA] bg-white hover:bg-[#EFEDE6] text-[#141B24] transition-colors cursor-pointer"
                  >
                    {session.status === "live" ? "ورود به کلاس" : "مشاهده"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Module Links */}
          <div className="p-4 bg-[#F9F8F5] border-t border-[#E4E2DA] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              onClick={() => onNavigate("schedule")}
              className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E4E2DA] hover:border-[#0F6E5C] text-xs font-medium text-[#141B24] transition-colors cursor-pointer"
            >
              <CalendarClock className="w-4 h-4 text-[#0F6E5C]" />
              برنامه هفتگی
            </button>
            <button
              onClick={() => onNavigate("exams")}
              className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E4E2DA] hover:border-[#0F6E5C] text-xs font-medium text-[#141B24] transition-colors cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4 text-[#0F6E5C]" />
              آزمون ضدتقلب
            </button>
            <button
              onClick={() => onNavigate("report-cards")}
              className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E4E2DA] hover:border-[#0F6E5C] text-xs font-medium text-[#141B24] transition-colors cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-[#0F6E5C]" />
              صدور کارنامه
            </button>
            <button
              onClick={() => onNavigate("crm")}
              className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E4E2DA] hover:border-[#0F6E5C] text-xs font-medium text-[#141B24] transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#0F6E5C]" />
              مدیریت کادر و کلاس
            </button>
          </div>
        </div>

        {/* Security & Audit Feed */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F6E5C]" />
              <h2 className="text-sm font-bold text-[#141B24]">
                رویدادهای امنیتی اخیر
              </h2>
            </div>
            <button
              onClick={() => onNavigate("security")}
              className="text-xs text-[#0F6E5C] hover:underline cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>

          <div className="divide-y divide-[#E4E2DA] flex-1">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded ${
                      log.severity === "critical"
                        ? "bg-red-50 text-red-700"
                        : log.severity === "warning"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {log.severity === "critical" && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {log.action}
                  </span>
                  <span className="text-[11px] text-[#5A6577] font-mono">
                    {log.ip}
                  </span>
                </div>
                <p className="text-xs text-[#5A6577] leading-relaxed">
                  {log.details}
                </p>
                <p className="text-[11px] text-[#8A94A6] tabular-nums">
                  {log.actor} • {log.timestamp}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
