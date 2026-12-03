"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  XCircle,
  FileCheck,
  Save,
  RefreshCw,
  Video,
  ClipboardCheck,
} from "lucide-react";
import type { AttendanceStatus, SchoolClass, Student } from "@/types/crm";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";

interface AttendancePanelProps {
  classes: SchoolClass[];
  students: Student[];
  onAuditLog: (action: string, details: string) => void;
}

export function AttendancePanel({
  classes,
  students,
  onAuditLog,
}: AttendancePanelProps) {
  const [viewMode, setViewMode] = useState<"manual" | "online-logs">(
    "online-logs"
  );
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id || "cls-101"
  );
  const [sessionDate, setSessionDate] = useState("۱۴۰۵/۰۹/۱۱");
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () => {
      const initial: Record<string, AttendanceStatus> = {};
      students.forEach((s) => {
        initial[s.id] = "present";
      });
      return initial;
    }
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [liveRecords, setLiveRecords] = useState<LiveAttendanceRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadLiveRecords = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch("/api/attendance/live");
      const data = await res.json();
      if (res.ok && data.ok) {
        setLiveRecords(data.records || []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/attendance/live")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok) {
          setLiveRecords(d.records || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

  const formatDurationFa = (seconds: number, status: string) => {
    if (status === "in_class") return "در حال حضور...";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m === 0) return `${s} ثانیه`;
    return `${m} دقیقه و ${s} ثانیه`;
  };

  const classStudents = students.filter((s) => s.classId === selectedClassId);

  const setAllPresent = () => {
    const updated = { ...statuses };
    classStudents.forEach((s) => {
      updated[s.id] = "present";
    });
    setStatuses(updated);
  };

  const handleSave = async () => {
    if (classStudents.length === 0) return;
    setSaving(true);
    setSaveMessage(null);

    try {
      const payload = {
        classId: selectedClassId,
        sessionDate,
        records: classStudents.map((s) => ({
          studentId: s.id,
          status: statuses[s.id] || "present",
        })),
      };

      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        setSaveMessage(
          `لیست حضور و غیاب (${data.savedCount} نفر) با موفقیت در سرور ثبت شد.`
        );
        onAuditLog(
          "ثبت حضور و غیاب کلاس",
          `کلاس ${selectedClassId} برای تاریخ ${sessionDate} (${data.summary.present} حاضر، ${data.summary.absent_unexcused} غایب)`
        );
      } else {
        setSaveMessage(data.error || "خطا در ثبت اطلاعات");
      }
    } catch {
      setSaveMessage("خطا در ارتباط با سرور");
    } finally {
      setSaving(false);
    }
  };

  const counts = classStudents.reduce(
    (acc, s) => {
      const st = statuses[s.id] || "present";
      acc[st] += 1;
      return acc;
    },
    { present: 0, late: 0, absent_excused: 0, absent_unexcused: 0 }
  );

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="card-clean p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1">
          <button
            onClick={() => setViewMode("online-logs")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === "online-logs"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-[#6B7280]"
            }`}
          >
            <Video className="w-3.5 h-3.5 text-[#0F766E]" />
            ساعت ورود و خروج کلاس آنلاین ({liveRecords.length})
          </button>
          <button
            onClick={() => setViewMode("manual")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === "manual"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-[#6B7280]"
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            ثبت دستی حضور و غیاب
          </button>
        </div>

        {viewMode === "online-logs" && (
          <button
            onClick={loadLiveRecords}
            className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`}
            />
            بروزرسانی گزارش
          </button>
        )}
      </div>

      {/* Live Online Entry/Exit & Duration Logs */}
      {viewMode === "online-logs" && (
        <div className="card-clean overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8EAEF] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">
                گزارش دقیق ساعت ورود، خروج و مدت حضور در کلاس آنلاین
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                با ورود دانش‌آموز یا دبیر به کلاس آنلاین همیار، زمان ورود و خروج به‌صورت خودکار ثبت می‌شود.
              </p>
            </div>
          </div>

          {liveRecords.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#6B7280]">
              هنوز ترددی در کلاس‌های آنلاین ثبت نشده است. با ورود به یک کلاس آنلاین، ساعت ورود و خروج به‌صورت خودکار اینجا ثبت می‌شود.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">نام شرکت‌کننده</th>
                    <th className="py-3.5 px-4 font-semibold">کلاس</th>
                    <th className="py-3.5 px-4 font-semibold">ساعت ورود</th>
                    <th className="py-3.5 px-4 font-semibold">ساعت خروج</th>
                    <th className="py-3.5 px-4 font-semibold">میزان حضور</th>
                    <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAEF]">
                  {liveRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#F8F9FB]">
                      <td className="py-3.5 px-4 font-bold">
                        {rec.participantName}
                      </td>
                      <td className="py-3.5 px-4 text-[#6B7280]">
                        {rec.roomTitle}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums">
                        {formatTimeFa(rec.enteredAt)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums">
                        {rec.exitedAt ? formatTimeFa(rec.exitedAt) : "در کلاس"}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#0F766E] tabular-nums">
                        {formatDurationFa(rec.durationSeconds, rec.status)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            rec.status === "in_class"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-[#F4F5F7] text-[#6B7280]"
                          }`}
                        >
                          {rec.status === "in_class"
                            ? "در حال حضور"
                            : "خروج ثبت‌شده"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Manual Roll-Call */}
      {viewMode === "manual" && (
        <>
          <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold">ثبت دستی حضور و غیاب</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                انتخاب کلاس و ثبت وضعیت حضور دانش‌آموزان
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl w-32 text-center tabular-nums"
              />

              <button
                onClick={setAllPresent}
                className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E8EAEF] cursor-pointer"
              >
                حاضر کردن همه
              </button>

              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "در حال ثبت..." : "ثبت نهایی لیست"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">حاضر</span>
              <span className="font-bold text-emerald-600 text-base tabular-nums">
                {counts.present}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">تاخیر</span>
              <span className="font-bold text-amber-600 text-base tabular-nums">
                {counts.late}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">غایب موجه</span>
              <span className="font-bold text-blue-600 text-base tabular-nums">
                {counts.absent_excused}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">غایب غیرموجه</span>
              <span className="font-bold text-rose-600 text-base tabular-nums">
                {counts.absent_unexcused}
              </span>
            </div>
          </div>

          {saveMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-medium">
              {saveMessage}
            </div>
          )}

          <div className="card-clean overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">کد دانش‌آموزی</th>
                  <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
                  <th className="py-3.5 px-4 font-semibold">سابقه حضور</th>
                  <th className="py-3.5 px-4 font-semibold">وضعیت امروز</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAEF]">
                {classStudents.map((student) => {
                  const current = statuses[student.id] || "present";
                  return (
                    <tr key={student.id}>
                      <td className="py-3 px-4 font-mono text-[#6B7280]">
                        {student.studentCode}
                      </td>
                      <td className="py-3 px-4 font-semibold">{student.name}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7280]">
                        {student.attendanceRate}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "present",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "present"
                                ? "bg-emerald-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            حاضر
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "late",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "late"
                                ? "bg-amber-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            تاخیر
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "absent_excused",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "absent_excused"
                                ? "bg-blue-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <FileCheck className="w-3.5 h-3.5" />
                            موجه
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "absent_unexcused",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "absent_unexcused"
                                ? "bg-rose-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            غایب
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
