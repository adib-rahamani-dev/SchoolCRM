"use client";

import React, { useState } from "react";
import {
  Video,
  MapPin,
  Filter,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
} from "lucide-react";
import type {
  PeriodScheduleConfig,
  ScheduleSlot,
  SchoolClass,
  StaffMember,
} from "@/types/crm";

interface SchedulePanelProps {
  slots: ScheduleSlot[];
  classes: SchoolClass[];
  staff?: StaffMember[];
  periodSchedules?: PeriodScheduleConfig[];
  canEdit?: boolean;
  onRosterAction?: (
    payload: Record<string, unknown>,
    successMsg: string
  ) => Promise<boolean>;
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
  staff = [],
  periodSchedules,
  canEdit = false,
  onRosterAction,
  onJoinOnlineClass,
}: SchedulePanelProps) {
  const activePeriods =
    periodSchedules && periodSchedules.length > 0
      ? periodSchedules.map((p) => ({
          period: p.id,
          label: p.label,
          time: `${p.startTime} تا ${p.endTime}`,
        }))
      : PERIODS;
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [showSlotModal, setShowSlotModal] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | undefined>(
    undefined
  );
  const [day, setDay] = useState<ScheduleSlot["day"]>("شنبه");
  const [period, setPeriod] = useState<1 | 2 | 3 | 4>(1);
  const [classId, setClassId] = useState(classes[0]?.id || "cls-101a");
  const [subject, setSubject] = useState("");
  const [teacherName, setTeacherName] = useState(
    staff.find((s) => s.role === "teacher")?.name || "دبیر مربوطه"
  );
  const [isOnline, setIsOnline] = useState(true);
  const [roomOrLink, setRoomOrLink] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredSlots =
    selectedClassId === "all"
      ? slots
      : slots.filter((s) => s.classId === selectedClassId);

  const openCreateModal = (
    presetDay: ScheduleSlot["day"] = "شنبه",
    presetPeriod: 1 | 2 | 3 | 4 = 1
  ) => {
    setEditingSlotId(undefined);
    setDay(presetDay);
    setPeriod(presetPeriod);
    const defaultClass =
      selectedClassId !== "all"
        ? selectedClassId
        : classes[0]?.id || "cls-101a";
    setClassId(defaultClass);
    setSubject("");
    setTeacherName(
      staff.find((s) => s.role === "teacher")?.name || "دبیر مربوطه"
    );
    setIsOnline(true);
    setRoomOrLink("");
    setShowSlotModal(true);
  };

  const openEditModal = (slot: ScheduleSlot) => {
    setEditingSlotId(slot.id);
    setDay(slot.day);
    setPeriod(slot.period);
    setClassId(slot.classId);
    setSubject(slot.subject);
    setTeacherName(slot.teacherName);
    setIsOnline(slot.isOnline);
    setRoomOrLink(slot.roomOrLink);
    setShowSlotModal(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRosterAction || !subject.trim() || saving) return;
    setSaving(true);
    try {
      const ok = await onRosterAction(
        {
          action: "upsert_slot",
          id: editingSlotId,
          day,
          period,
          classId,
          subject: subject.trim(),
          teacherName: teacherName.trim() || "دبیر مربوطه",
          isOnline,
          roomOrLink: roomOrLink.trim() || undefined,
        },
        editingSlotId
          ? "زنگ کلاسی با موفقیت ویرایش شد."
          : "زنگ جدید به برنامه هفتگی اضافه شد."
      );
      if (ok) {
        setShowSlotModal(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async (id: string) => {
    if (!onRosterAction || saving) return;
    setSaving(true);
    try {
      const ok = await onRosterAction(
        { action: "delete_slot", id },
        "زنگ از برنامه هفتگی حذف شد."
      );
      if (ok) {
        setShowSlotModal(false);
      }
    } finally {
      setSaving(false);
    }
  };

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

        <div className="flex items-center gap-2 flex-wrap">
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

          {canEdit && onRosterAction && (
            <button
              onClick={() => openCreateModal()}
              className="px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              افزودن زنگ کلاسی
            </button>
          )}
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
              {activePeriods.map((p) => (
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
            {DAYS.map((d) => (
              <tr key={d} className="hover:bg-[#F9F8F5]/60">
                <td className="py-4 px-4 font-bold text-[#141B24] bg-[#F9F8F5]/50 border-l border-[#E4E2DA]">
                  {d}
                </td>
                {activePeriods.map((p) => {
                  const cellSlots = filteredSlots.filter(
                    (s) => s.day === d && s.period === p.period
                  );
                  return (
                    <td
                      key={p.period}
                      className="p-2.5 align-top border-l border-[#E4E2DA] last:border-l-0"
                    >
                      {cellSlots.length === 0 ? (
                        canEdit && onRosterAction ? (
                          <button
                            onClick={() => openCreateModal(d, p.period)}
                            className="w-full h-16 rounded-lg border border-dashed border-[#E4E2DA] hover:border-[#0F766E] flex items-center justify-center text-[11px] text-[#A0A8B5] hover:text-[#0F766E] transition-colors cursor-pointer"
                            title="افزودن زنگ در این ساعت"
                          >
                            + افزودن
                          </button>
                        ) : (
                          <div className="h-16 rounded-lg border border-dashed border-[#E4E2DA] flex items-center justify-center text-[11px] text-[#A0A8B5]">
                            —
                          </div>
                        )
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
                                <div className="flex items-center gap-1">
                                  {canEdit && onRosterAction && (
                                    <button
                                      onClick={() => openEditModal(slot)}
                                      className="p-1 rounded hover:bg-black/5 text-[#5A6577] cursor-pointer"
                                      title="ویرایش زنگ"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  )}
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

      {/* Add / Edit Slot Modal */}
      {showSlotModal && canEdit && onRosterAction && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSlot}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                {editingSlotId ? "ویرایش زنگ کلاسی" : "افزودن زنگ جدید"}
              </h3>
              <button
                type="button"
                onClick={() => setShowSlotModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">روز هفته</label>
                <select
                  value={day}
                  onChange={(e) =>
                    setDay(e.target.value as ScheduleSlot["day"])
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">زنگ</label>
                <select
                  value={period}
                  onChange={(e) =>
                    setPeriod(Number(e.target.value) as 1 | 2 | 3 | 4)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  {PERIODS.map((p) => (
                    <option key={p.period} value={p.period}>
                      {p.label} ({p.time})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">کلاس</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">نام درس</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="مثال: ریاضی ۱"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">دبیر</label>
              <select
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
              >
                {staff.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <label className="flex items-center gap-2 cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={isOnline}
                  onChange={(e) => setIsOnline(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <span className="font-semibold">برگزاری به صورت آنلاین</span>
              </label>
              <div>
                <label className="block font-semibold mb-1">شماره اتاق / لینک</label>
                <input
                  type="text"
                  value={roomOrLink}
                  onChange={(e) => setRoomOrLink(e.target.value)}
                  placeholder="اختیاری"
                  className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E8EAEF]">
              {editingSlotId ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDeleteSlot(editingSlotId)}
                  className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف زنگ
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSlotModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {saving ? "در حال بروزرسانی..." : "ذخیره زنگ"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
