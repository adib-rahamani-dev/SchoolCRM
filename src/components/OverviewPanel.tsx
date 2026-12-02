"use client";

import React from "react";
import {
  Users,
  Video,
  FileCheck2,
  ClipboardCheck,
  ArrowLeft,
  Radio,
  ShieldCheck,
} from "lucide-react";
import type {
  OnlineExam,
  OnlineSession,
  SchoolClass,
  Student,
} from "@/types/crm";

interface OverviewPanelProps {
  classes: SchoolClass[];
  students: Student[];
  onlineSessions: OnlineSession[];
  exams: OnlineExam[];
  onNavigate: (tab: string) => void;
}

export function OverviewPanel({
  classes,
  students,
  onlineSessions,
  exams,
  onNavigate,
}: OverviewPanelProps) {
  const liveSessions = onlineSessions.filter((s) => s.status === "live");
  const activeExams = exams.filter((e) => e.status === "active");
  const avgAttendance = (
    classes.reduce((sum, c) => sum + c.attendanceRate, 0) /
    Math.max(classes.length, 1)
  ).toFixed(0);

  return (
    <div className="space-y-8">
      {/* 4 Simple, Spacious Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <button
          onClick={() => onNavigate("management")}
          className="card-clean p-6 text-right flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-sm text-[#6B7280]">دانش‌آموزان</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1 tabular-nums">
              {students.length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </button>

        <button
          onClick={() => onNavigate("management")}
          className="card-clean p-6 text-right flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-sm text-[#6B7280]">میانگین حضور</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1 tabular-nums">
              {avgAttendance}%
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <ClipboardCheck className="w-6 h-6" />
          </div>
        </button>

        <button
          onClick={() => onNavigate("online-class")}
          className="card-clean p-6 text-right flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-sm text-[#6B7280]">کلاس آنلاین فعال</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1 tabular-nums">
              {liveSessions.length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Video className="w-6 h-6" />
          </div>
        </button>

        <button
          onClick={() => onNavigate("exams")}
          className="card-clean p-6 text-right flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-sm text-[#6B7280]">آزمون‌های فعال</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1 tabular-nums">
              {activeExams.length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileCheck2 className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Two Clean Main Sections: Live Classes + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card-clean p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111827]">
              کلاس‌های در حال برگزاری
            </h2>
            <button
              onClick={() => onNavigate("online-class")}
              className="text-sm font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              همه کلاس‌ها
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {onlineSessions.slice(0, 3).map((session) => (
              <div
                key={session.id}
                className="p-4 rounded-2xl bg-[#F8F9FB] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  {session.status === "live" ? (
                    <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                      <Radio className="w-4 h-4 animate-pulse" />
                    </span>
                  ) : (
                    <span className="w-9 h-9 rounded-xl bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                      <Video className="w-4 h-4" />
                    </span>
                  )}
                  <div>
                    <div className="font-bold text-sm text-[#111827]">
                      {session.title}
                    </div>
                    <div className="text-xs text-[#6B7280] mt-0.5">
                      {session.teacherName} • {session.className}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onNavigate("online-class")}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    session.status === "live"
                      ? "bg-[#0F766E] text-white hover:bg-[#0B5D56]"
                      : "bg-white border border-[#E5E7EB] text-[#111827] hover:bg-slate-50"
                  }`}
                >
                  {session.status === "live" ? "ورود به کلاس" : "مشاهده"}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Simple Quick Access Card */}
        <div className="card-clean p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#111827]">دسترسی سریع</h2>
            <div className="space-y-2.5">
              <button
                onClick={() => onNavigate("management")}
                className="w-full p-3.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#EFF1F5] text-right text-sm font-semibold text-[#111827] flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>ثبت حضور و غیاب امروز</span>
                <ArrowLeft className="w-4 h-4 text-[#6B7280]" />
              </button>
              <button
                onClick={() => onNavigate("exams")}
                className="w-full p-3.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#EFF1F5] text-right text-sm font-semibold text-[#111827] flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>مدیریت آزمون‌های آنلاین</span>
                <ArrowLeft className="w-4 h-4 text-[#6B7280]" />
              </button>
              <button
                onClick={() => onNavigate("reports")}
                className="w-full p-3.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#EFF1F5] text-right text-sm font-semibold text-[#111827] flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>صدور کارنامه و رتبه‌بندی</span>
                <ArrowLeft className="w-4 h-4 text-[#6B7280]" />
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 text-emerald-900 text-xs flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>سیستم محافظت و ضدهک به‌صورت خودکار فعال است.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
