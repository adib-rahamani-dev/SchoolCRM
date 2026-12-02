"use client";

import React, { useState } from "react";
import {
  Video,
  FileCheck2,
  Clock,
  ShieldCheck,
  Award,
  BookOpen,
  ArrowLeft,
  Radio,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import type {
  AssignmentItem,
  OnlineExam,
  OnlineSession,
  ScheduleSlot,
  Student,
} from "@/types/crm";
import { OnlineClassPanel } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";

interface StudentPortalProps {
  student: Student;
  onlineSessions: OnlineSession[];
  exams: OnlineExam[];
  scheduleSlots: ScheduleSlot[];
  assignments: AssignmentItem[];
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

export function StudentPortal({
  student,
  onlineSessions,
  exams,
  scheduleSlots,
  assignments,
  onAuditLog,
}: StudentPortalProps) {
  const [studentView, setStudentView] = useState<
    "home" | "online-class" | "exams"
  >("home");

  const liveSession =
    onlineSessions.find(
      (s) => s.classId === student.classId && s.status === "live"
    ) || onlineSessions.find((s) => s.status === "live");

  const activeExam =
    exams.find((e) => e.classId === student.classId && e.status === "active") ||
    exams.find((e) => e.status === "active");

  const mySchedule = scheduleSlots.filter((s) => s.classId === student.classId);

  if (studentView === "online-class") {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setStudentView("home")}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#475467] hover:text-[#101828] bg-white border border-[#EAECF0] px-3.5 py-2 rounded-xl cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rotate-180" />
          بازگشت به پیشخوان دانش‌آموز
        </button>
        <OnlineClassPanel sessions={onlineSessions} students={[student]} />
      </div>
    );
  }

  if (studentView === "exams") {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setStudentView("home")}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#475467] hover:text-[#101828] bg-white border border-[#EAECF0] px-3.5 py-2 rounded-xl cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rotate-180" />
          بازگشت به پیشخوان دانش‌آموز
        </button>
        <OnlineExamPanel exams={exams} onAuditLog={onAuditLog} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Clean Student Welcome Strip */}
      <div className="card-elevated p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0D6E5B]/10 text-[#0D6E5B] flex items-center justify-center font-extrabold text-lg shrink-0">
            {student.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#101828]">
              سلام، {student.name}
            </h2>
            <p className="text-xs text-[#475467] mt-1">
              {student.className} • پایه {student.grade} • کد دانش‌آموزی:{" "}
              <span className="font-mono font-semibold text-[#101828]">
                {student.studentCode}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-[#F8F9FB] border border-[#EAECF0] text-center">
            <span className="text-[11px] text-[#475467] block">معدل کل</span>
            <span className="text-base font-extrabold text-[#0D6E5B] tabular-nums">
              {student.gpa.toFixed(2)}
            </span>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#F8F9FB] border border-[#EAECF0] text-center">
            <span className="text-[11px] text-[#475467] block">حضور در کلاس</span>
            <span className="text-base font-extrabold text-[#101828] tabular-nums">
              {student.attendanceRate}%
            </span>
          </div>
        </div>
      </div>

      {/* Primary 2 Hero Entry Cards: Online Class & Online Exam */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Join Online Class */}
        <div className="card-elevated p-6 flex flex-col justify-between gap-5 border-t-4 border-t-[#0D6E5B]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-semibold">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                کلاس زنده در حال برگزاری
              </span>
              <span className="text-xs font-mono text-[#475467]">
                {liveSession?.meetingCode || "CLS-LIVE"}
              </span>
            </div>

            <div>
              <h3 className="text-base font-bold text-[#101828]">
                ورود به کلاس آنلاین
              </h3>
              <p className="text-xs text-[#475467] mt-1 leading-relaxed">
                {liveSession
                  ? `${liveSession.title} — ${liveSession.teacherName}`
                  : "در حال حاضر کلاس آنلاینی در جریان نیست."}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#EAECF0]">
            <span className="text-xs text-[#475467] inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              شروع: {liveSession?.startTime || "—"}
            </span>
            <button
              onClick={() => setStudentView("online-class")}
              className="px-5 py-2.5 rounded-xl bg-[#0D6E5B] hover:bg-[#095445] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Video className="w-4 h-4" />
              ورود به کلاس
            </button>
          </div>
        </div>

        {/* Enter Online Exam */}
        <div className="card-elevated p-6 flex flex-col justify-between gap-5 border-t-4 border-t-[#1D4ED8]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                آزمون فعال (حفاظت ضدتقلب)
              </span>
              <span className="text-xs text-[#475467] tabular-nums">
                {activeExam?.durationMinutes || 15} دقیقه
              </span>
            </div>

            <div>
              <h3 className="text-base font-bold text-[#101828]">
                بخش آزمون آنلاین
              </h3>
              <p className="text-xs text-[#475467] mt-1 leading-relaxed">
                {activeExam
                  ? `${activeExam.title} — ${activeExam.teacherName}`
                  : "آزمون فعالی برای شما ثبت نشده است."}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#EAECF0]">
            <span className="text-xs text-[#475467] tabular-nums">
              بارم کل: {activeExam?.totalPoints || 20} نمره
            </span>
            <button
              onClick={() => setStudentView("exams")}
              className="px-5 py-2.5 rounded-xl bg-[#101828] hover:bg-[#1D2939] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              مشاهده و شروع آزمون
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 2-Column: Today's Schedule & Assignments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="card-elevated p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#101828] inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0D6E5B]" />
              برنامه کلاسی من
            </h3>
            <span className="text-xs text-[#475467]">
              {mySchedule.length} زنگ
            </span>
          </div>
          <div className="space-y-2.5">
            {mySchedule.map((slot) => (
              <div
                key={slot.id}
                className="p-3 rounded-xl bg-[#F8F9FB] border border-[#EAECF0] flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-[#101828]">
                    {slot.subject}
                  </span>
                  <span className="text-[#475467] block mt-0.5">
                    {slot.day} • {slot.timeRange} • {slot.teacherName}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                    slot.isOnline
                      ? "bg-[#0D6E5B]/10 text-[#0D6E5B]"
                      : "bg-white border border-[#EAECF0] text-[#475467]"
                  }`}
                >
                  {slot.isOnline ? "آنلاین" : slot.roomOrLink}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card-elevated p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#101828] inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0D6E5B]" />
              تکالیف و وضعیت تحصیلی
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D6E5B]">
              <Award className="w-3.5 h-3.5" />
              نمره انضباط: {student.disciplineScore}
            </span>
          </div>
          <div className="space-y-2.5">
            {assignments.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#F8F9FB] border border-[#EAECF0] flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-[#101828]">{item.title}</span>
                  <span className="text-[#475467] block mt-0.5">
                    {item.subject} • مهلت: {item.dueDate}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {item.status === "open" ? "باز" : "ثبت‌شده"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
