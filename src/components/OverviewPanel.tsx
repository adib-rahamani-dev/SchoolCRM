"use client";

import React, { useEffect, useState } from "react";
import {
  Users,
  Video,
  FileCheck2,
  ClipboardCheck,
  ArrowLeft,
  Radio,
  ShieldCheck,
  Plus,
  Megaphone,
  Send,
  Trash2,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { HamyarRoom } from "@/components/OnlineClassPanel";
import type { AnnouncementRecord } from "@/lib/db";
import type { OnlineExam, SchoolClass, Student } from "@/types/crm";

interface OverviewPanelProps {
  classes: SchoolClass[];
  students: Student[];
  hamyarRooms: HamyarRoom[];
  exams: OnlineExam[];
  authorName?: string;
  canManageAnnouncements?: boolean;
  welcomeBanner?: string;
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
  onNavigate: (tab: string) => void;
}

export function OverviewPanel({
  classes,
  students,
  hamyarRooms,
  exams,
  authorName = "مدیریت / دبیر",
  canManageAnnouncements = false,
  welcomeBanner = "",
  onNotify,
  onNavigate,
}: OverviewPanelProps) {
  const openRooms = hamyarRooms.filter((r) => r.state === "open");
  const activeExams = exams.filter((e) => e.status === "active");
  const avgAttendance = (
    classes.reduce((sum, c) => sum + c.attendanceRate, 0) /
    Math.max(classes.length, 1)
  ).toFixed(0);

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annTarget, setAnnTarget] = useState("all");
  const [alsoBroadcast, setAlsoBroadcast] = useState(true);
  const [annSentMsg, setAnnSentMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [deletingAnnId, setDeletingAnnId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok) {
          setAnnouncements(d.announcements || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim() || publishing) return;
    setPublishing(true);
    onNotify?.("updating", "در حال انتشار اطلاعیه...");
    try {
      const res = await fetch("/api/crm/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "announcement",
          title: annTitle.trim(),
          body: annBody.trim(),
          targetClass: annTarget,
          author: authorName,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (alsoBroadcast) {
          await fetch("/api/crm/broadcast", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: annTitle.trim(),
              body: annBody.trim(),
              targetRole: "all",
              priority: "normal",
            }),
          }).catch(() => {});
        }
        if (data.announcement) {
          setAnnouncements((prev) => [data.announcement, ...prev]);
        }
        setAnnTitle("");
        setAnnBody("");
        setAnnSentMsg(
          alsoBroadcast
            ? "اطلاعیه منتشر شد و نوتیفیکیشن فوری برای همه ارسال گردید."
            : "اطلاعیه در تابلوی همه دانش‌آموزان هدف منتشر شد."
        );
        onNotify?.("success", "اطلاعیه با موفقیت منتشر شد.");
        setTimeout(() => setAnnSentMsg(null), 3000);
      } else {
        onNotify?.("error", data.error || "خطا در انتشار اطلاعیه.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    setDeletingAnnId(id);
    onNotify?.("updating", "در حال حذف اطلاعیه...");
    try {
      const res = await fetch(
        `/api/crm/store?type=announcement&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
        onNotify?.("success", "اطلاعیه حذف شد.");
      } else {
        onNotify?.("error", "خطا در حذف اطلاعیه.");
      }
    } finally {
      setDeletingAnnId(null);
    }
  };

  return (
    <div className="space-y-8">
      {welcomeBanner && (
        <div className="card-clean px-5 py-3.5 flex items-center gap-2.5 text-xs font-semibold text-[#0F766E]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{welcomeBanner}</span>
        </div>
      )}

      {/* 4 Clean Stat Cards */}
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
            <p className="text-sm text-[#6B7280]">کلاس‌های همیار</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1 tabular-nums">
              {hamyarRooms.length}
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

      {/* Main Content: Live Hamyar Rooms + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card-clean p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111827]">
              کلاس‌های آنلاین مجموعه (همیار)
            </h2>
            <button
              onClick={() => onNavigate("online-class")}
              className="text-sm font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              مدیریت کلاس‌ها
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          {hamyarRooms.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#F8F9FB] text-center space-y-3">
              <p className="text-sm font-bold text-[#111827]">
                هنوز هیچ کلاسی در مجموعه ساخته نشده است
              </p>
              <p className="text-xs text-[#6B7280]">
                شما به عنوان مدیر می‌توانید کلاس‌های آنلاین مجموعه را مستقیماً بسازید و مدیریت کنید.
              </p>
              <button
                onClick={() => onNavigate("online-class")}
                className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ساخت اولین کلاس
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {hamyarRooms.slice(0, 4).map((room) => (
                <div
                  key={room.id}
                  className="p-4 rounded-2xl bg-[#F8F9FB] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        room.state === "open"
                          ? "bg-rose-100 text-rose-600"
                          : "bg-slate-200/70 text-slate-600"
                      }`}
                    >
                      {room.state === "open" ? (
                        <Radio className="w-4 h-4 animate-pulse" />
                      ) : (
                        <Video className="w-4 h-4" />
                      )}
                    </span>
                    <div>
                      <div className="font-bold text-sm text-[#111827]">
                        {room.title}
                      </div>
                      <div className="text-xs text-[#6B7280] mt-0.5">
                        {openRooms.some((r) => r.id === room.id)
                          ? "در حال برگزاری"
                          : room.state === "ended"
                          ? "پایان یافته"
                          : "آماده برگزاری"}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => onNavigate("online-class")}
                    className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold cursor-pointer"
                  >
                    مدیریت و ورود
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-clean p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#111827]">دسترسی سریع</h2>
            <div className="space-y-2.5">
              <button
                onClick={() => onNavigate("online-class")}
                className="w-full p-3.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#EFF1F5] text-right text-sm font-semibold text-[#111827] flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>ساخت کلاس آنلاین جدید</span>
                <ArrowLeft className="w-4 h-4 text-[#6B7280]" />
              </button>
              <button
                onClick={() => onNavigate("management")}
                className="w-full p-3.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#EFF1F5] text-right text-sm font-semibold text-[#111827] flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>ثبت حضور و غیاب امروز</span>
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
            <span>سرویس همیار و سپر امنیتی متصل و فعال است.</span>
          </div>
        </div>
      </div>

      {/* Publish Announcement Card + Recent Announcements */}
      <form
        onSubmit={handlePublishAnnouncement}
        className="card-clean p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#0F766E]" />
            ارسال اطلاعیه به تابلوی اعلانات دانش‌آموزان
          </h2>
          {annSentMsg && (
            <span className="text-xs font-semibold text-emerald-600">
              {annSentMsg}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <input
            type="text"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="عنوان اطلاعیه..."
            className="px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
          />
          <select
            value={annTarget}
            onChange={(e) => setAnnTarget(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
          >
            <option value="all">همه دانش‌آموزان مدرسه</option>
            {classes.map((c) => (
              <option key={c.id} value={c.code}>
                فقط کلاس {c.code}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="متن پیام یا اطلاعیه..."
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[#6B7280] cursor-pointer">
            <input
              type="checkbox"
              checked={alsoBroadcast}
              onChange={(e) => setAlsoBroadcast(e.target.checked)}
              className="accent-[#0F766E]"
            />
            <span className="font-semibold">
              ارسال همزمان به صورت نوتیفیکیشن فوری با صدا برای همه
            </span>
          </label>
          <button
            type="submit"
            disabled={publishing}
            className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {publishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {publishing ? "در حال انتشار..." : "انتشار اطلاعیه"}
          </button>
        </div>

        {announcements.length > 0 && (
          <div className="pt-4 border-t border-[#E8EAEF] space-y-2.5">
            <div className="text-xs font-bold text-[#6B7280]">
              اطلاعیه‌های منتشرشده ({announcements.length})
            </div>
            <div className="space-y-2">
              {announcements.slice(0, 5).map((ann) => (
                <div
                  key={ann.id}
                  className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold">{ann.title}</span>
                      <span className="px-2 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] text-[10px] font-semibold">
                        {ann.targetClass === "all"
                          ? "همه مدرسه"
                          : `کلاس ${ann.targetClass}`}
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        توسط {ann.author}
                      </span>
                    </div>
                    <p className="text-[#6B7280]">{ann.body}</p>
                  </div>
                  {canManageAnnouncements && (
                    <button
                      type="button"
                      disabled={deletingAnnId === ann.id}
                      onClick={() => handleDeleteAnnouncement(ann.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50 shrink-0"
                      title="حذف اطلاعیه"
                    >
                      {deletingAnnId === ann.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
