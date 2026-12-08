"use client";

import React, { useEffect, useState } from "react";
import {
  Video,
  FileCheck2,
  Radio,
  Calendar,
  Award,
  BarChart3,
  Clock,
  Megaphone,
  Home,
  Printer,
} from "lucide-react";
import type { OnlineExam, ScheduleSlot, Student } from "@/types/crm";
import type {
  AnnouncementRecord,
  StoredExamResult,
  StudentSubjectScore,
  SubjectDefinition,
} from "@/lib/db";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import { OnlineClassPanel, type HamyarRoom } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";

interface StudentPortalProps {
  student: Student;
  hamyarRooms: HamyarRoom[];
  exams: OnlineExam[];
  scheduleSlots: ScheduleSlot[];
  canAccessClassroom?: boolean;
  isGhostMode?: boolean;
  checkIntervalMinutes?: number;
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
  canAccessClassroom = true,
  isGhostMode = false,
  checkIntervalMinutes = 10,
  onAuditLog,
}: StudentPortalProps) {
  const [view, setView] = useState<
    "home" | "online-class" | "exams" | "reports"
  >("home");
  const [myExamResults, setMyExamResults] = useState<StoredExamResult[]>([]);
  const [myAttendance, setMyAttendance] = useState<LiveAttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [myScores, setMyScores] = useState<StudentSubjectScore[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/crm/store").then((r) => r.json()),
      fetch("/api/attendance/live").then((r) => r.json()),
    ])
      .then(([storeData, attData]) => {
        if (!active) return;
        if (storeData.ok) {
          setMyExamResults(
            (storeData.examResults || []).filter(
              (r: StoredExamResult) => r.studentId === student.id
            )
          );
          setSubjects(storeData.subjects || []);
          setMyScores(
            (storeData.studentScores || []).filter(
              (s: StudentSubjectScore) => s.studentId === student.id
            )
          );
          setAnnouncements(
            (storeData.announcements || []).filter(
              (a: AnnouncementRecord) =>
                a.targetClass === "all" ||
                a.targetClass === "students" ||
                a.targetClass.toLowerCase() === student.classCode.toLowerCase()
            )
          );
        }
        if (attData.ok) {
          setMyAttendance(
            (attData.records || []).filter(
              (a: LiveAttendanceRecord) => a.participantId === student.id
            )
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [student.id, student.classCode, view]);

  const myRooms = hamyarRooms.filter((r) =>
    r.title.toLowerCase().includes(student.classCode.toLowerCase())
  );
  const liveRoom =
    myRooms.find((r) => r.state === "open") || myRooms[0] || null;

  const myExams = exams.filter(
    (e) => e.className.toLowerCase() === student.classCode.toLowerCase()
  );
  const activeExam =
    myExams.find((e) => e.status === "active") || myExams[0] || null;

  const mySchedule = scheduleSlots.filter(
    (s) => s.className.toLowerCase() === student.classCode.toLowerCase()
  );

  const formatTimeFa = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto py-2">
      {/* Clean Student Top Navigation */}
      <div className="card-clean p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold">سلام، {student.name}</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            کلاس {student.classCode} • پایه {student.grade} • کد ملی:{" "}
            <span className="font-mono">{student.nationalId}</span>
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1 flex-wrap">
          {(
            [
              { id: "home", label: "پیشخوان", icon: Home },
              { id: "online-class", label: "کلاس آنلاین", icon: Video },
              { id: "exams", label: "آزمون آنلاین", icon: FileCheck2 },
              { id: "reports", label: "گزارش و کارنامه من", icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setView(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? "bg-[#0F766E] text-white"
                    : "text-[#6B7280] hover:text-[#111827]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: HOME */}
      {view === "home" && (
        <div className="space-y-6">
          {/* 2 Main Entry Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-clean p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
                  <Video className="w-6 h-6" />
                </div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-extrabold">
                    ورود به کلاس آنلاین {student.classCode}
                  </h3>
                  {liveRoom?.state === "open" && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-xs font-semibold">
                      <Radio className="w-3 h-3 animate-pulse" />
                      زنده
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#6B7280]">
                  {liveRoom
                    ? `کلاس ${liveRoom.title} آماده ورود است.`
                    : "هنوز کلاس آنلاینی برای شما فعال نشده است."}
                </p>
              </div>

              <button
                onClick={() => setView("online-class")}
                className="w-full py-3.5 rounded-2xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-bold cursor-pointer"
              >
                مشاهده و ورود به کلاس
              </button>
            </div>

            <div className="card-clean p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-extrabold">آزمون آنلاین</h3>
                <p className="text-sm text-[#6B7280]">
                  {activeExam
                    ? `${activeExam.title} (${activeExam.durationMinutes} دقیقه)`
                    : "در حال حاضر آزمون فعالی برای کلاس شما وجود ندارد."}
                </p>
              </div>

              <button
                onClick={() => setView("exams")}
                className="w-full py-3.5 rounded-2xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-bold cursor-pointer"
              >
                ورود به بخش آزمون‌ها
              </button>
            </div>
          </div>

          {/* Announcements + Schedule */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-clean p-6 space-y-4">
              <h3 className="text-base font-bold inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#0F766E]" />
                تابلوی اعلانات مدرسه
              </h3>
              {announcements.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  اطلاعیه جدیدی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-3">
                  {announcements.slice(0, 4).map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-1 text-xs"
                    >
                      <div className="font-bold">{ann.title}</div>
                      <p className="text-[#6B7280] leading-relaxed">
                        {ann.body}
                      </p>
                      <span className="text-[10px] text-[#6B7280] block">
                        از طرف: {ann.author}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card-clean p-6 space-y-4">
              <h3 className="text-base font-bold inline-flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0F766E]" />
                برنامه کلاسی من
              </h3>
              {mySchedule.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  برنامه هفتگی برای کلاس {student.classCode} ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {mySchedule.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3.5 rounded-2xl bg-[#F8F9FB] flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold">{slot.subject}</div>
                        <div className="text-[#6B7280] mt-0.5">
                          {slot.day} • {slot.timeRange}
                        </div>
                      </div>
                      <span className="font-semibold text-[#0F766E]">
                        {slot.isOnline ? "آنلاین" : slot.roomOrLink}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ONLINE CLASS */}
      {view === "online-class" && (
        <OnlineClassPanel
          isStudentMode
          studentClassCode={student.classCode}
          participantName={student.name}
          externalUserId={student.id}
          canCreateClass={false}
          canAccessClassroom={canAccessClassroom}
          isGhostMode={isGhostMode}
          checkIntervalMinutes={checkIntervalMinutes}
        />
      )}

      {/* TAB 3: EXAMS */}
      {view === "exams" && (
        <OnlineExamPanel
          exams={exams}
          studentId={student.id}
          studentName={student.name}
          studentClassCode={student.classCode}
          isStudentMode
          onAuditLog={onAuditLog}
        />
      )}

      {/* TAB 4: MY REPORTS & GRADES */}
      {view === "reports" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="card-clean p-5 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#6B7280]">معدل کل</span>
                <div className="text-2xl font-extrabold text-[#0F766E] mt-1 tabular-nums">
                  {student.gpa.toFixed(2)}
                </div>
              </div>
              <Award className="w-7 h-7 text-[#0F766E]" />
            </div>
            <div className="card-clean p-5 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#6B7280]">درصد حضور</span>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {student.attendanceRate}%
                </div>
              </div>
              <Clock className="w-7 h-7 text-emerald-600" />
            </div>
            <div className="card-clean p-5 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#6B7280]">نمره انضباط</span>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {student.disciplineScore}
                </div>
              </div>
              <BarChart3 className="w-7 h-7 text-blue-600" />
            </div>
          </div>

          {/* Official Subject Report Card */}
          <div className="card-clean overflow-hidden print-only-card">
            <div className="px-6 py-4 border-b border-[#E8EAEF] flex items-center justify-between">
              <h3 className="text-sm font-bold inline-flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0F766E]" />
                کارنامه دروس من
              </h3>
              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer no-print"
              >
                <Printer className="w-3.5 h-3.5" />
                چاپ کارنامه
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">درس</th>
                    <th className="py-3 px-4 font-semibold">ضریب</th>
                    <th className="py-3 px-4 font-semibold">میان‌ترم</th>
                    <th className="py-3 px-4 font-semibold">پایانی</th>
                    <th className="py-3 px-4 font-semibold">نمره کل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAEF] tabular-nums">
                  {subjects.map((sub) => {
                    const saved = myScores.find((s) => s.subjectId === sub.id);
                    const total = saved ? saved.total : student.gpa;
                    return (
                      <tr key={sub.id}>
                        <td className="py-3 px-4 font-bold">{sub.title}</td>
                        <td className="py-3 px-4">{sub.coefficient}</td>
                        <td className="py-3 px-4">
                          {saved ? saved.midterm : student.gpa}
                        </td>
                        <td className="py-3 px-4">
                          {saved ? saved.finalExam : student.gpa}
                        </td>
                        <td className="py-3 px-4 font-extrabold text-[#0F766E]">
                          {total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* My Exam Scores */}
          <div className="card-clean p-6 space-y-4">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
              کارنامه آزمون‌های آنلاین من ({myExamResults.length})
            </h3>
            {myExamResults.length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                هنوز در آزمون آنلاینی شرکت نکرده‌اید.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {myExamResults.map((res) => (
                  <div
                    key={res.id}
                    className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold block">{res.examTitle}</span>
                      <span className="text-[#6B7280] text-[11px]">
                        {res.gradingStatus === "pending_manual"
                          ? "در انتظار تصحیح تشریحی دبیر"
                          : "نمره نهایی تاییدشده"}
                      </span>
                    </div>
                    <span className="text-base font-extrabold text-[#0F766E] tabular-nums">
                      {res.earnedPoints} / {res.totalPoints}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* My Attendance History */}
          <div className="card-clean overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8EAEF]">
              <h3 className="text-sm font-bold inline-flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0F766E]" />
                گزارش ساعت ورود و حضور من در کلاس‌ها ({myAttendance.length})
              </h3>
            </div>
            {myAttendance.length === 0 ? (
              <div className="p-6 text-xs text-[#6B7280]">
                هنوز ترددی در کلاس‌های آنلاین برای شما ثبت نشده است.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">کلاس</th>
                      <th className="py-3 px-4 font-semibold">ساعت ورود</th>
                      <th className="py-3 px-4 font-semibold">ساعت خروج</th>
                      <th className="py-3 px-4 font-semibold">مدت حضور</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAEF]">
                    {myAttendance.map((att) => (
                      <tr key={att.id}>
                        <td className="py-3 px-4 font-bold">{att.roomTitle}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {formatTimeFa(att.enteredAt)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {formatTimeFa(att.exitedAt)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#0F766E] tabular-nums">
                          {att.durationSeconds} ثانیه
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
