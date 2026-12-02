"use client";

import React, { useState } from "react";
import { Video, MapPin, Filter } from "lucide-react";
import type { ScheduleSlot, SchoolClass } from "@/types/crm";

interface SchedulePanelProps {
  slots: ScheduleSlot[];
  classes: SchoolClass[];
  onJoinOnlineClass: () => void;
}

const DAYS: ScheduleSlot["day"][] = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنج‌شنبه",
];

const PERIODS: { period: 1 | 2 | 3 | 4; label: string; time: string }[] = [
  { period: 1, label: "زنگ اول", time: "۰۸:۰۰ تا ۰۹:۳۰" },
  { period: 2, label: "زنگ دوم", time: "۰۹:۴۵ تا ۱۱:۱۵" },
  { period: 3, label: "زنگ سوم", time: "۱۱:۳۰ تا ۱۳:۰۰" },
  { period: 4, label: "زنگ چهارم", time: "۱۳:۳۰ تا ۱۵:۰۰" },
];

export function SchedulePanel({
  slots,
  classes,
  onJoinOnlineClass,
}: SchedulePanelProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>("all");

  const filteredSlots =
    selectedClassId === "all"
      ? slots
      : slots.filter((s) => s.classId === selectedClassId);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#141B24]">
            برنامه هفتگی و جدول زمان‌بندی کلاس‌ها
          </h2>
          <p className="text-xs text-[#5A6577] mt-0.5">
            تفکیک کلاس‌های حضوری و آنلاین همراه با لینک مستقیم ورود به جلسه
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#5A6577]" />
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg focus:outline-none focus:border-[#0F6E5C]"
          >
            <option value="all">همه کلاس‌ها</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Timetable Grid */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-x-auto">
        <table className="w-full text-right text-xs border-collapse min-w-[780px]">
          <thead>
            <tr className="bg-[#F9F8F5] border-b border-[#E4E2DA]">
              <th className="py-3.5 px-4 font-bold text-[#141B24] w-28 border-l border-[#E4E2DA]">
                روز هفته
              </th>
              {PERIODS.map((p) => (
                <th
                  key={p.period}
                  className="py-3.5 px-4 font-semibold text-[#141B24] border-l border-[#E4E2DA] last:border-l-0"
                >
                  <div>{p.label}</div>
                  <div className="text-[11px] font-normal text-[#5A6577] tabular-nums mt-0.5">
                    {p.time}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DA]">
            {DAYS.map((day) => (
              <tr key={day} className="hover:bg-[#F9F8F5]/60">
                <td className="py-4 px-4 font-bold text-[#141B24] bg-[#F9F8F5]/50 border-l border-[#E4E2DA]">
                  {day}
                </td>
                {PERIODS.map((p) => {
                  const cellSlots = filteredSlots.filter(
                    (s) => s.day === day && s.period === p.period
                  );
                  return (
                    <td
                      key={p.period}
                      className="p-2.5 align-top border-l border-[#E4E2DA] last:border-l-0"
                    >
                      {cellSlots.length === 0 ? (
                        <div className="h-16 rounded-lg border border-dashed border-[#E4E2DA] flex items-center justify-center text-[11px] text-[#A0A8B5]">
                          —
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {cellSlots.map((slot) => (
                            <div
                              key={slot.id}
                              className={`p-2.5 rounded-lg border ${
                                slot.isOnline
                                  ? "bg-[#0F6E5C]/5 border-[#0F6E5C]/25"
                                  : "bg-[#F6F5F1] border-[#E4E2DA]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[#141B24]">
                                  {slot.subject}
                                </span>
                                {slot.isOnline ? (
                                  <button
                                    onClick={onJoinOnlineClass}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F6E5C] text-white text-[10px] font-medium cursor-pointer"
                                  >
                                    <Video className="w-2.5 h-2.5" />
                                    آنلاین
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#E4E2DA] text-[#5A6577] text-[10px]">
                                    <MapPin className="w-2.5 h-2.5" />
                                    حضوری
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#5A6577] mt-1">
                                {slot.teacherName}
                              </p>
                              <p className="text-[10px] text-[#8A94A6] mt-0.5">
                                {slot.className} • {slot.roomOrLink}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
