"use client";

import React, { useState } from "react";
import { Check, Clock, XCircle, FileCheck, Save } from "lucide-react";
import type { AttendanceStatus, SchoolClass, Student } from "@/types/crm";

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
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id || "cls-101"
  );
  const [sessionDate, setSessionDate] = useState("۱۴۰۵/۰۹/۱۱");
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(() => {
    const initial: Record<string, AttendanceStatus> = {};
    students.forEach((s) => {
      initial[s.id] = "present";
    });
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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
          `لیست حضور و غیاب (${data.savedCount} نفر) با موفقیت در سرور ثبت و رمزنگاری شد.`
        );
        onAuditLog(
          "ثبت حضور و غیاب کلاس",
          `کلاس ${selectedClassId} برای تاریخ ${sessionDate} (${data.summary.present} حاضر، ${data.summary.absent_unexcused} غایب غیرموجه)`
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
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#141B24]">
            سامانه ثبت و پایش حضور و غیاب کلاس‌ها
          </h2>
          <p className="text-xs text-[#5A6577] mt-0.5">
            ثبت سریع وضعیت حضور با ارسال پیامک خودکار به ولی در صورت غیبت غیرموجه
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg"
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
            className="px-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg w-32 text-center tabular-nums"
          />

          <button
            onClick={setAllPresent}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E2DA] hover:bg-[#F6F5F1] cursor-pointer"
          >
            حاضر کردن همه
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? "در حال ثبت..." : "ثبت نهایی لیست"}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-[#5A6577]">حاضر</span>
          <span className="font-bold text-emerald-700 text-base tabular-nums">
            {counts.present}
          </span>
        </div>
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-[#5A6577]">تاخیر</span>
          <span className="font-bold text-amber-700 text-base tabular-nums">
            {counts.late}
          </span>
        </div>
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-[#5A6577]">غایب موجه</span>
          <span className="font-bold text-blue-700 text-base tabular-nums">
            {counts.absent_excused}
          </span>
        </div>
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-[#5A6577]">غایب غیرموجه</span>
          <span className="font-bold text-red-700 text-base tabular-nums">
            {counts.absent_unexcused}
          </span>
        </div>
      </div>

      {saveMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {saveMessage}
        </div>
      )}

      {/* Roll-call Table */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
            <tr>
              <th className="py-3.5 px-4 font-semibold">کد دانش‌آموزی</th>
              <th className="py-3.5 px-4 font-semibold">نام و نام خانوادگی</th>
              <th className="py-3.5 px-4 font-semibold">سابقه حضور کل</th>
              <th className="py-3.5 px-4 font-semibold">وضعیت جلسه امروز</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DA]">
            {classStudents.map((student) => {
              const current = statuses[student.id] || "present";
              return (
                <tr key={student.id} className="hover:bg-[#F9F8F5]">
                  <td className="py-3 px-4 font-mono text-[#5A6577]">
                    {student.studentCode}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#141B24]">
                    {student.name}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-[#5A6577]">
                    {student.attendanceRate}%
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          setStatuses((prev) => ({ ...prev, [student.id]: "present" }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                          current === "present"
                            ? "bg-emerald-600 text-white"
                            : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        حاضر
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStatuses((prev) => ({ ...prev, [student.id]: "late" }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                          current === "late"
                            ? "bg-amber-600 text-white"
                            : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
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
                        className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                          current === "absent_excused"
                            ? "bg-blue-600 text-white"
                            : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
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
                        className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                          current === "absent_unexcused"
                            ? "bg-red-600 text-white"
                            : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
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
    </div>
  );
}
