"use client";

import React, { useState } from "react";
import {
  Video,
  FileCheck2,
  ArrowRight,
  Radio,
  Calendar,
  Award,
} from "lucide-react";
import type { OnlineExam, ScheduleSlot, Student } from "@/types/crm";
import { OnlineClassPanel, type HamyarRoom } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";

interface StudentPortalProps {
  student: Student;
  hamyarRooms: HamyarRoom[];
  exams: OnlineExam[];
  scheduleSlots: ScheduleSlot[];
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

export function StudentPortal({
  student,
  hamyarRooms,
  exams,
  scheduleSlots,
  onAuditLog,
}: StudentPortalProps) {
  const [view, setView] = useState<"home" | "online-class" | "exams">("home");

  const myRooms = hamyarRooms.filter((r) =>
    r.title.toLowerCase().includes(student.classCode.toLowerCase())
  );
  const liveRoom =
    myRooms.find((r) => r.state === "open") || myRooms[0] || null;

  const activeExam =
    exams.find((e) => e.classId === student.classId && e.status === "active") ||
    exams.find((e) => e.status === "active");

  const mySchedule = scheduleSlots.filter((s) => s.classId === student.classId);

  if (view === "online-class") {
    return (
      <div className="space-y-5 max-w-5xl mx-auto">
        <button
          onClick={() => setView("home")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#4B5563] hover:text-[#111827] bg-white border border-[#E5E7EB] px-4 py-2 rounded-xl cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت
        </button>
        <OnlineClassPanel
          isStudentMode
          studentClassCode={student.classCode}
          participantName={student.name}
          externalUserId={student.id}
        />
      </div>
    );
  }

  if (view === "exams") {
    return (
      <div className="space-y-5 max-w-5xl mx-auto">
        <button
          onClick={() => setView("home")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#4B5563] hover:text-[#111827] bg-white border border-[#E5E7EB] px-4 py-2 rounded-xl cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت
        </button>
        <OnlineExamPanel
          exams={exams}
          studentId={student.id}
          studentName={student.name}
          studentClassCode={student.classCode}
          isStudentMode
          onAuditLog={onAuditLog}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-2">
      {/* Simple Student Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#111827]">
            سلام، {student.name}
          </h2>
          <p className="text-sm text-[#6B7280] mt-1">
            {student.className} • پایه {student.grade}
          </p>
        </div>

        <div className="inline-flex items-center gap-4 bg-white border border-[#E8EAEF] px-5 py-3 rounded-2xl">
          <div className="flex items-center gap-2 text-sm">
            <Award className="w-4 h-4 text-[#0F766E]" />
            <span className="text-[#6B7280]">معدل:</span>
            <span className="font-extrabold text-[#111827] tabular-nums">
              {student.gpa.toFixed(2)}
            </span>
          </div>
          <span className="w-px h-4 bg-[#E5E7EB]" />
          <div className="text-sm">
            <span className="text-[#6B7280]">حضور: </span>
            <span className="font-extrabold text-[#0F766E] tabular-nums">
              {student.attendanceRate}%
            </span>
          </div>
        </div>
      </div>

      {/* 2 Clean Main Cards: Join Online Class & Online Exam */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card-clean p-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Video className="w-6 h-6" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-extrabold text-[#111827]">
                ورود به کلاس آنلاین
              </h3>
              {liveRoom?.state === "open" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-xs font-semibold">
                  <Radio className="w-3 h-3 animate-pulse" />
                  زنده
                </span>
              )}
            </div>
            <p className="text-sm text-[#6B7280] leading-relaxed">
              {liveRoom
                ? liveRoom.title
                : "هنوز کلاس آنلاینی توسط مدیر ایجاد نشده است."}
            </p>
          </div>

          <button
            onClick={() => setView("online-class")}
            className="w-full py-3.5 rounded-2xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            مشاهده و ورود به کلاس
          </button>
        </div>

        <div className="card-clean p-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileCheck2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#111827]">
              آزمون آنلاین
            </h3>
            <p className="text-sm text-[#6B7280] leading-relaxed">
              {activeExam
                ? `${activeExam.title} (${activeExam.durationMinutes} دقیقه)`
                : "آزمون فعالی وجود ندارد."}
            </p>
          </div>

          <button
            onClick={() => setView("exams")}
            className="w-full py-3.5 rounded-2xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            شروع آزمون
          </button>
        </div>
      </div>

      {/* Simple Weekly Schedule Strip */}
      <div className="card-clean p-6 space-y-4">
        <h3 className="text-base font-bold text-[#111827] inline-flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#0F766E]" />
          برنامه کلاسی من
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {mySchedule.map((slot) => (
            <div
              key={slot.id}
              className="p-4 rounded-2xl bg-[#F8F9FB] flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-bold text-[#111827]">
                  {slot.subject}
                </div>
                <div className="text-xs text-[#6B7280] mt-0.5">
                  {slot.day} • {slot.timeRange}
                </div>
              </div>
              <span className="text-xs font-semibold text-[#0F766E]">
                {slot.isOnline ? "آنلاین" : slot.roomOrLink}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
