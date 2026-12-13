"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  UserCheck,
  BrainCircuit,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  Activity,
  Save,
  TrendingUp,
} from "lucide-react";
import {
  DEFAULT_FEATURE_FLAGS,
  type AssignmentItem,
  type DirectLetter,
  type FeatureFlags,
  type OnlineExam,
  type ScheduleSlot,
  type Student,
} from "@/types/crm";
import type {
  AnnouncementRecord,
  StoredExamResult,
  StudentSubjectScore,
  SubjectDefinition,
} from "@/lib/db";
import type { AuditEvent } from "@/lib/security";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import { OnlineClassPanel, type HamyarRoom } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";
import { AiCounselingPanel } from "@/components/AiCounselingPanel";
import FloatingAiAssistant from "@/components/FloatingAiAssistant";
import CommandPalette from "@/components/CommandPalette";
import { formatTehranDateTime, getTehranTimeString } from "@/lib/tehranTime";

interface StudentPortalProps {
  student: Student;
  hamyarRooms: HamyarRoom[];
  exams: OnlineExam[];
  scheduleSlots: ScheduleSlot[];
  assignments?: AssignmentItem[];
  featureFlags?: FeatureFlags;
  allowStudentNameEdit?: boolean;
  canAccessClassroom?: boolean;
  isGhostMode?: boolean;
  checkIntervalMinutes?: number;
  onStudentUpdated?: (updated: Student) => void;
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
  assignments = [],
  featureFlags = DEFAULT_FEATURE_FLAGS,
  allowStudentNameEdit = false,
  canAccessClassroom = true,
  isGhostMode = false,
  checkIntervalMinutes = 10,
  onStudentUpdated,
  onAuditLog,
}: StudentPortalProps) {
  const [view, setView] = useState<
    "home" | "online-class" | "exams" | "profile" | "reports" | "ai"
  >("home");
  const [myExamResults, setMyExamResults] = useState<StoredExamResult[]>([]);
  const [myAttendance, setMyAttendance] = useState<LiveAttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [myScores, setMyScores] = useState<StudentSubjectScore[]>([]);
  const [myLogs, setMyLogs] = useState<AuditEvent[]>([]);
  const [inboxLetters, setInboxLetters] = useState<DirectLetter[]>([]);

  // Student Profile Completion Form State
  const [editName, setEditName] = useState(student.name);
  const [studentPhone, setStudentPhone] = useState(student.studentPhone || "");
  const [parentPhone, setParentPhone] = useState(student.parentPhone || "");
  const [motherPhone, setMotherPhone] = useState(student.motherPhone || "");
  const [homePhone, setHomePhone] = useState(student.homePhone || "");
  const [emergencyContact, setEmergencyContact] = useState(
    student.emergencyContact || ""
  );
  const [address, setAddress] = useState(student.address || "");
  const [birthDate, setBirthDate] = useState(student.birthDate || "");
  const [fieldOfStudy, setFieldOfStudy] = useState(student.fieldOfStudy || "");
  const [bio, setBio] = useState(student.bio || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setEditName(student.name);
      setStudentPhone(student.studentPhone || "");
      setParentPhone(student.parentPhone || "");
      setMotherPhone(student.motherPhone || "");
      setHomePhone(student.homePhone || "");
      setEmergencyContact(student.emergencyContact || "");
      setAddress(student.address || "");
      setBirthDate(student.birthDate || "");
      setFieldOfStudy(student.fieldOfStudy || "");
      setBio(student.bio || "");
    }, 0);
    return () => clearTimeout(timer);
  }, [student]);

  useEffect(() => {
    const win = window as Window & { __schoolcrmClassroomOpen?: boolean };
    if (document.hidden || win.__schoolcrmClassroomOpen) {
      return;
    }
    let active = true;
    Promise.all([
      fetch("/api/crm/store", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/attendance/live", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/crm/roster", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/crm/letters", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([storeData, attData, rosterData, lettersData]) => {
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
        if (rosterData.ok && Array.isArray(rosterData.myLogs)) {
          setMyLogs(rosterData.myLogs);
        }
        if (lettersData.ok && Array.isArray(lettersData.inboxLetters)) {
          setInboxLetters(lettersData.inboxLetters);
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

  const myAssignments = assignments.filter(
    (a) => a.className.toLowerCase() === student.classCode.toLowerCase()
  );

  const profileCompletionPct = useMemo(() => {
    const checks = [
      Boolean(studentPhone.trim().length >= 8),
      Boolean(parentPhone.trim().length >= 8),
      Boolean(address.trim().length >= 4),
      Boolean(birthDate.trim().length >= 4),
      Boolean(fieldOfStudy.trim().length >= 2),
      Boolean(emergencyContact.trim().length >= 8 || motherPhone.trim().length >= 8),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [studentPhone, parentPhone, address, birthDate, fieldOfStudy, emergencyContact, motherPhone]);

  const realGpa = useMemo(() => {
    if (myScores.length === 0) return null;
    const totalCoeff = myScores.reduce((s, r) => s + r.coefficient, 0);
    const weighted = myScores.reduce((s, r) => s + r.total * r.coefficient, 0);
    return Number((weighted / Math.max(totalCoeff, 1)).toFixed(2));
  }, [myScores]);

  const handleSaveStudentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(allowStudentNameEdit && editName.trim()
            ? { name: editName.trim() }
            : {}),
          studentPhone: studentPhone.trim(),
          parentPhone: parentPhone.trim(),
          motherPhone: motherPhone.trim(),
          homePhone: homePhone.trim(),
          emergencyContact: emergencyContact.trim(),
          address: address.trim(),
          birthDate: birthDate.trim(),
          fieldOfStudy: fieldOfStudy.trim(),
          bio: bio.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.student && onStudentUpdated) {
          onStudentUpdated(data.student as Student);
        }
        setProfileFeedback({
          ok: true,
          text: data.message || "اطلاعات پروفایل شما با موفقیت ذخیره شد.",
        });
      } else {
        setProfileFeedback({
          ok: false,
          text: data.error || "خطا در ذخیره اطلاعات پروفایل.",
        });
      }
    } catch {
      setProfileFeedback({ ok: false, text: "خطای ارتباط با سرور." });
    } finally {
      setSavingProfile(false);
    }
  };

  const formatTimeFa = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return getTehranTimeString(iso);
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto py-2">
      {/* Profile Completion Prompt Banner */}
      {profileCompletionPct < 80 && view !== "profile" && (
        <div className="card-clean px-5 py-3.5 bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-bold text-amber-900 dark:text-amber-200">
              تکمیل پروفایل دانش‌آموزی ({profileCompletionPct}٪ تکمیل شده) — لطفاً شماره موبایل خود، آدرس و اطلاعات تماس را وارد کنید.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setView("profile")}
            className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer"
          >
            تکمیل پروفایل من
          </button>
        </div>
      )}

      {/* Clean Responsive Student Top Navigation */}
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold">سلام، {student.name}</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            کلاس {student.classCode} • پایه {student.grade} • کد ملی:{" "}
            <span className="font-mono">{student.nationalId}</span>
          </p>
        </div>

        <div className="flex p-1 rounded-xl bg-[#F4F5F7] gap-1 overflow-x-auto max-w-full">
          {(
            [
              { id: "home", label: "پیشخوان", icon: Home },
              { id: "online-class", label: "کلاس آنلاین", icon: Video },
              ...(featureFlags.hybridExams
                ? ([{ id: "exams", label: "آزمون آنلاین", icon: FileCheck2 }] as const)
                : []),
              { id: "profile", label: "پروفایل و پیشرفت", icon: UserCheck },
              { id: "reports", label: "کارنامه و سوابق", icon: BarChart3 },
              ...(featureFlags.aiCounselingAndStudy
                ? ([{ id: "ai", label: "مشاور هوشمند", icon: BrainCircuit }] as const)
                : []),
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setView(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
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

          {/* Announcements + Schedule + Assignments */}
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
                برنامه کلاسی و تکالیف من
              </h3>
              {mySchedule.length === 0 && myAssignments.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  برنامه هفتگی یا تکلیفی برای کلاس {student.classCode} ثبت نشده است.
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
                  {myAssignments.map((asg) => (
                    <div
                      key={asg.id}
                      className="p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold">تکلیف: {asg.title}</div>
                        <div className="text-[#6B7280] mt-0.5">
                          {asg.subject} • مهلت: {asg.dueDate}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 font-semibold">
                        {asg.status === "open" ? "باز" : "بسته"}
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
      {view === "exams" && featureFlags.hybridExams && (
        <OnlineExamPanel
          exams={exams}
          studentId={student.id}
          studentName={student.name}
          studentClassCode={student.classCode}
          isStudentMode
          onAuditLog={onAuditLog}
        />
      )}

      {/* TAB 4: PROFILE COMPLETION & ACADEMIC PROGRESS */}
      {view === "profile" && (
        <div className="space-y-6">
          {/* Academic Progress Visual Summary */}
          <div className="card-clean p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0F766E]" />
                نمودار و خلاصه پیشرفت تحصیلی من
              </h3>
              <span className="px-2.5 py-1 rounded-full bg-[#0F766E]/10 text-[#0F766E] font-bold">
                تکمیل پروفایل: {profileCompletionPct}٪
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">معدل واقعی کارنامه</span>
                  <span className="font-extrabold text-[#0F766E] text-base tabular-nums">
                    {realGpa !== null ? realGpa.toFixed(2) : "ثبت نشده"}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E8EAEF] overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] rounded-full"
                    style={{
                      width: `${realGpa !== null ? Math.min(100, (realGpa / 20) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">میزان حضور و پیوستگی</span>
                  <span className="font-extrabold text-emerald-600 text-base tabular-nums">
                    {student.attendanceRate}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E8EAEF] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${student.attendanceRate}%` }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">نمره انضباط</span>
                  <span className="font-extrabold text-blue-600 text-base tabular-nums">
                    {student.disciplineScore} / 20
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E8EAEF] overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{
                      width: `${Math.min(100, (student.disciplineScore / 20) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {myExamResults.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="font-bold text-[#6B7280]">
                  روند نمرات آزمون‌های آنلاین ({myExamResults.length} آزمون)
                </div>
                <div className="flex items-end gap-3 h-28 p-3 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] overflow-x-auto">
                  {myExamResults
                    .slice(0, 10)
                    .reverse()
                    .map((res) => {
                      const pct = Math.round(
                        (res.earnedPoints / Math.max(res.totalPoints, 1)) * 100
                      );
                      return (
                        <div
                          key={res.id}
                          className="flex flex-col items-center gap-1 min-w-[60px] h-full justify-end"
                        >
                          <span className="text-[10px] font-bold text-[#0F766E] tabular-nums">
                            {pct}%
                          </span>
                          <div
                            className="w-7 rounded-t-lg bg-[#0F766E] transition-all"
                            style={{ height: `${Math.max(12, pct * 0.65)}%` }}
                            title={`${res.examTitle}: ${res.earnedPoints}/${res.totalPoints}`}
                          />
                          <span className="text-[10px] text-[#6B7280] truncate max-w-[64px]">
                            {res.subject}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          {/* Student Profile Completion Form */}
          <form
            onSubmit={handleSaveStudentProfile}
            className="card-clean p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <div>
                <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0F766E]" />
                  تکمیل مشخصات و اطلاعات تماس من
                </h3>
                <p className="text-[#6B7280] mt-0.5">
                  شماره تماس شخصی خود و والدین را برای دریافت اطلاعیه‌ها و کارنامه وارد کنید.
                </p>
              </div>
              <div className="w-24 text-left">
                <div className="text-[11px] font-bold text-[#0F766E] tabular-nums">
                  {profileCompletionPct}٪ تکمیل
                </div>
                <div className="h-1.5 rounded-full bg-[#E8EAEF] overflow-hidden mt-1">
                  <div
                    className="h-full bg-[#0F766E]"
                    style={{ width: `${profileCompletionPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block font-semibold mb-1">
                  نام و نام خانوادگی
                </label>
                <input
                  type="text"
                  disabled={!allowStudentNameEdit}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] disabled:opacity-65"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  شماره موبایل دانش‌آموز *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={studentPhone}
                  onChange={(e) => setStudentPhone(e.target.value)}
                  placeholder="0912..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  شماره موبایل ولی (پدر)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="0912..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  شماره موبایل مادر
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={motherPhone}
                  onChange={(e) => setMotherPhone(e.target.value)}
                  placeholder="0912..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  تلفن ثابت منزل
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={homePhone}
                  onChange={(e) => setHomePhone(e.target.value)}
                  placeholder="021..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  شماره تماس اضطراری
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="09..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">تاریخ تولد</label>
                <input
                  type="text"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  placeholder="مثال: ۱۳۸۸/۰۴/۱۵"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">رشته تحصیلی</label>
                <input
                  type="text"
                  value={fieldOfStudy}
                  onChange={(e) => setFieldOfStudy(e.target.value)}
                  placeholder="مثال: ریاضی فیزیک / علوم تجربی"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">آدرس منزل</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="خیابان، کوچه، پلاک..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block font-semibold mb-1">
                  هدف تحصیلی و علاقه‌مندی‌ها (اختیاری)
                </label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="مثال: آمادگی برای المپیاد ریاضی و کنکور..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                />
              </div>
            </div>

            {profileFeedback && (
              <div
                className={`p-3 rounded-xl font-semibold flex items-center gap-2 ${
                  profileFeedback.ok
                    ? "bg-emerald-500/10 text-emerald-700"
                    : "bg-rose-500/10 text-rose-600"
                }`}
              >
                {profileFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {savingProfile ? "در حال ذخیره..." : "ذخیره اطلاعات پروفایل"}
              </button>
            </div>
          </form>

          {/* Student Personal Activity & Audit Log */}
          <div className="card-clean p-5 space-y-3 text-xs">
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0F766E]" />
              لاگ فعالیت‌ها و سوابق امنیتی پرونده من ({myLogs.length})
            </h3>
            {myLogs.length === 0 ? (
              <p className="text-[#6B7280]">هنوز رویدادی ثبت نشده است.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-[#E8EAEF]">
                {myLogs.slice(0, 30).map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold block">{log.action}</span>
                      <span className="text-[#6B7280]">{log.details}</span>
                    </div>
                    <span className="text-[11px] font-mono text-[#6B7280] shrink-0">
                      {log.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: MY REPORTS & GRADES */}
      {view === "reports" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="card-clean p-5 flex items-center justify-between">
              <div>
                <span className="text-xs text-[#6B7280]">معدل کل کارنامه</span>
                <div className="text-2xl font-extrabold text-[#0F766E] mt-1 tabular-nums">
                  {realGpa !== null ? realGpa.toFixed(2) : "—"}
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

          {/* Official Subject Report Card (Cleared until real scores are entered) */}
          <div className="card-clean overflow-hidden print-only-card">
            <div className="px-6 py-4 border-b border-[#E8EAEF] flex items-center justify-between">
              <h3 className="text-sm font-bold inline-flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0F766E]" />
                کارنامه دروس من
              </h3>
              {myScores.length > 0 && (
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  چاپ کارنامه
                </button>
              )}
            </div>
            {myScores.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280] space-y-1">
                <p className="font-bold text-sm text-[#111827]">
                  اطلاعات کارنامه هنوز ثبت نشده است
                </p>
                <p>
                  پس از وارد شدن نمرات توسط دبیران دروس ({subjects.length} درس)، کارنامه رسمی شما در این بخش نمایش داده می‌شود.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">درس</th>
                      <th className="py-3 px-4 font-semibold">ضریب</th>
                      <th className="py-3 px-4 font-semibold">میان‌ترم</th>
                      <th className="py-3 px-4 font-semibold">پایانی</th>
                      <th className="py-3 px-4 font-semibold">مستمر</th>
                      <th className="py-3 px-4 font-semibold">نمره کل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAEF] tabular-nums">
                    {myScores.map((saved) => (
                      <tr key={saved.subjectId}>
                        <td className="py-3 px-4 font-bold">
                          {saved.subjectTitle}
                          {saved.note && (
                            <span className="block text-[10px] font-normal text-[#6B7280]">
                              {saved.note}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">{saved.coefficient}</td>
                        <td className="py-3 px-4">{saved.midterm}</td>
                        <td className="py-3 px-4">{saved.finalExam}</td>
                        <td className="py-3 px-4">{saved.continuous}</td>
                        <td className="py-3 px-4 font-extrabold text-[#0F766E]">
                          {saved.total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
                    className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-bold block">{res.examTitle}</span>
                      <span className="text-[#6B7280] text-[11px]">
                        {res.gradingStatus === "pending_manual"
                          ? "در انتظار تصحیح تشریحی دبیر"
                          : "نمره نهایی تاییدشده"}
                        {res.teacherFeedback ? ` • نظر دبیر: ${res.teacherFeedback}` : ""}
                      </span>
                    </div>
                    <span className="text-base font-extrabold text-[#0F766E] tabular-nums shrink-0">
                      {res.earnedPoints} / {res.totalPoints}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Direct Letters Inbox */}
          <div className="card-clean p-6 space-y-4">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0F766E]" />
              صندوق نامه‌های دریافتی من ({inboxLetters.length})
            </h3>
            {inboxLetters.length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                هنوز نامه‌ای برای شما ارسال نشده است.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {inboxLetters.map((ltr) => (
                  <div
                    key={ltr.id}
                    className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{ltr.title}</span>
                      <span className="text-[11px] text-[#6B7280]">
                        {formatTehranDateTime(ltr.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#6B7280] leading-relaxed">{ltr.body}</p>
                    <span className="text-[10px] text-[#0F766E] font-semibold block">
                      از طرف: {ltr.senderName} ({ltr.senderRoleTitle})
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
                          {(att.lateMinutes ?? 0) > 0 && (
                            <span className="mr-1.5 text-[10px] text-amber-600 font-sans">
                              ({att.lateMinutes}د تاخیر)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {formatTimeFa(att.exitedAt)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#0F766E] tabular-nums">
                          {Math.floor(att.durationSeconds / 60)} دقیقه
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

      {/* TAB 6: AI COUNSELING */}
      {view === "ai" && featureFlags.aiCounselingAndStudy && (
        <AiCounselingPanel
          isStudentMode
          currentStudentId={student.id}
        />
      )}

      {featureFlags.aiAssistant && (
        <FloatingAiAssistant userName={student.name} userRole="student" />
      )}
      {featureFlags.commandPalette && (
        <CommandPalette role="student" exams={exams} />
      )}
    </div>
  );
}
