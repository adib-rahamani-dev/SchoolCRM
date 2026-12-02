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
  Radio,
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
        <div className="card-elevated p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#475467]">کل دانش‌آموزان فعال</p>
            <p className="text-2xl font-extrabold text-[#101828] mt-1.5 tabular-nums">
              {students.length} نفر
            </p>
            <p className="text-xs text-[#0D6E5B] mt-2 font-semibold">
              در {classes.length} کلاس و {staff.length} کادر آموزشی
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#0D6E5B]/10 text-[#0D6E5B] flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        <div className="card-elevated p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#475467]">میانگین حضور و معدل</p>
            <p className="text-2xl font-extrabold text-[#101828] mt-1.5 tabular-nums">
              {avgAttendance}%
            </p>
            <p className="text-xs text-[#475467] mt-2 tabular-nums">
              معدل کل مدرسه:{" "}
              <span className="font-bold text-[#101828]">{avgGpa}</span>
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="card-elevated p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#475467]">کلاس‌های آنلاین زنده</p>
            <p className="text-2xl font-extrabold text-[#101828] mt-1.5 tabular-nums">
              {liveClassesCount} کلاس فعال
            </p>
            <button
              onClick={() => onNavigate("online-class")}
              className="text-xs text-[#0D6E5B] hover:underline mt-2 inline-flex items-center gap-1 font-semibold cursor-pointer"
            >
              ورود به اتاق کنترل کلاس‌ها
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="card-elevated p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#475467]">آزمون و سپر امنیتی</p>
            <p className="text-2xl font-extrabold text-[#101828] mt-1.5 tabular-nums">
              {activeExamsCount} آزمون فعال
            </p>
            <button
              onClick={() => onNavigate("security")}
              className="text-xs text-[#0D6E5B] hover:underline mt-2 inline-flex items-center gap-1 font-semibold cursor-pointer"
            >
              سپر ضدهک و WAF فعال است
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#101828] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Classes & Class Performance Bars */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card-elevated overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAECF0] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#101828]">
                  کلاس‌های آنلاین و آزمون‌های امروز
                </h2>
                <p className="text-xs text-[#475467] mt-0.5">
                  پایش لحظه‌ای جلسات در حال برگزاری و دسترسی سریع به حضور و غیاب
                </p>
              </div>
              <button
                onClick={() => onNavigate("attendance")}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#0D6E5B] text-white hover:bg-[#095445] transition-colors cursor-pointer"
              >
                ثبت حضور و غیاب
              </button>
            </div>

            <div className="divide-y divide-[#EAECF0]">
              {onlineSessions.map((session) => (
                <div
                  key={session.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8F9FB] transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-1">
                      {session.status === "live" ? (
                        <Radio className="w-4 h-4 text-red-600 animate-pulse" />
                      ) : (
                        <span
                          className={`block w-2.5 h-2.5 rounded-full mt-1 ${
                            session.status === "scheduled"
                              ? "bg-amber-500"
                              : "bg-slate-400"
                          }`}
                        />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[#101828]">
                          {session.title}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#F2F4F7] text-[#475467] font-mono">
                          {session.meetingCode}
                        </span>
                      </div>
                      <p className="text-xs text-[#475467] mt-1">
                        دبیر: {session.teacherName} • کلاس: {session.className} • شروع:{" "}
                        <span className="tabular-nums">{session.startTime}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <span className="text-xs text-[#475467] tabular-nums">
                      {session.attendeesCount}/{session.totalStudents} نفر
                    </span>
                    <button
                      onClick={() => onNavigate("online-class")}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                        session.status === "live"
                          ? "bg-[#0D6E5B]/10 text-[#0D6E5B] hover:bg-[#0D6E5B] hover:text-white"
                          : "border border-[#EAECF0] bg-white hover:bg-[#F2F4F7] text-[#101828]"
                      }`}
                    >
                      {session.status === "live" ? "ورود به کلاس" : "مشاهده"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#F8F9FB] border-t border-[#EAECF0] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                onClick={() => onNavigate("schedule")}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#EAECF0] hover:border-[#0D6E5B] text-xs font-semibold text-[#101828] transition-colors cursor-pointer"
              >
                <CalendarClock className="w-4 h-4 text-[#0D6E5B]" />
                برنامه هفتگی
              </button>
              <button
                onClick={() => onNavigate("exams")}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#EAECF0] hover:border-[#0D6E5B] text-xs font-semibold text-[#101828] transition-colors cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4 text-[#0D6E5B]" />
                آزمون ضدتقلب
              </button>
              <button
                onClick={() => onNavigate("report-cards")}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#EAECF0] hover:border-[#0D6E5B] text-xs font-semibold text-[#101828] transition-colors cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 text-[#0D6E5B]" />
                صدور کارنامه
              </button>
              <button
                onClick={() => onNavigate("crm")}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#EAECF0] hover:border-[#0D6E5B] text-xs font-semibold text-[#101828] transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#0D6E5B]" />
                کادر و کلاس‌ها
              </button>
            </div>
          </div>

          {/* Class Attendance & GPA Progress Bars */}
          <div className="card-elevated p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#101828]">
                مقایسه نرخ حضور و میانگین معدل کلاس‌ها
              </h3>
              <button
                onClick={() => onNavigate("report-cards")}
                className="text-xs text-[#0D6E5B] font-semibold hover:underline cursor-pointer"
              >
                جدول رتبه‌بندی کامل
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#EAECF0] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#101828]">{cls.title}</span>
                    <span className="font-bold text-[#0D6E5B] tabular-nums">
                      معدل {cls.avgGpa}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EAECF0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0D6E5B]"
                      style={{ width: `${cls.attendanceRate}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#475467] tabular-nums">
                    <span>حضور: {cls.attendanceRate}%</span>
                    <span>{cls.homeroomTeacher}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Security & Audit Feed */}
        <div className="card-elevated overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#EAECF0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D6E5B]" />
              <h2 className="text-sm font-bold text-[#101828]">
                رویدادهای امنیتی اخیر
              </h2>
            </div>
            <button
              onClick={() => onNavigate("security")}
              className="text-xs text-[#0D6E5B] font-semibold hover:underline cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>

          <div className="divide-y divide-[#EAECF0] flex-1">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      log.severity === "critical"
                        ? "bg-red-50 text-red-700"
                        : log.severity === "warning"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-[#F2F4F7] text-[#344054]"
                    }`}
                  >
                    {log.severity === "critical" && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {log.action}
                  </span>
                  <span className="text-[11px] text-[#667085] font-mono">
                    {log.ip}
                  </span>
                </div>
                <p className="text-xs text-[#475467] leading-relaxed">
                  {log.details}
                </p>
                <p className="text-[11px] text-[#98A2B3] tabular-nums">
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
