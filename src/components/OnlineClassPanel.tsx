"use client";

import React, { useState } from "react";
import {
  Video,
  Mic,
  MicOff,
  VideoOff,
  MonitorUp,
  Hand,
  Lock,
  Send,
  Users,
  Radio,
  LogOut,
  FileText,
} from "lucide-react";
import type { OnlineSession, Student } from "@/types/crm";

interface OnlineClassPanelProps {
  sessions: OnlineSession[];
  students: Student[];
}

export function OnlineClassPanel({ sessions, students }: OnlineClassPanelProps) {
  const [activeRoom, setActiveRoom] = useState<OnlineSession | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<
    { id: string; sender: string; text: string; time: string }[]
  >([
    {
      id: "m-1",
      sender: "استاد علیرضا ناصری",
      text: "سلام به همه دانش‌آموزان عزیز. فایل جزوه جلسه ۱۴ در تخته کلاس بارگذاری شد.",
      time: "۰۹:۴۷",
    },
    {
      id: "m-2",
      sender: "امیرحسین رضایی",
      text: "سلام استاد، صدا و تصویر بسیار واضح است.",
      time: "۰۹:۴۸",
    },
  ]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    // Sanitize XSS characters before displaying
    const sanitized = chatInput.replace(/[<>]/g, "").trim();
    if (!sanitized) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        sender: "شما (ناظر/دبیر)",
        text: sanitized,
        time: "اکنون",
      },
    ]);
    setChatInput("");
  };

  if (activeRoom) {
    const roomStudents = students.filter((s) => s.classId === activeRoom.classId);

    return (
      <div className="space-y-4">
        {/* Room Header */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-700 text-xs font-semibold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              پخش زنده
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#141B24]">
                {activeRoom.title}
              </h2>
              <p className="text-xs text-[#5A6577] flex items-center gap-2 mt-0.5">
                <span>دبیر: {activeRoom.teacherName}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-[#0F6E5C] font-medium">
                  <Lock className="w-3 h-3" />
                  ارتباط رمزنگاری‌شده E2E ({activeRoom.meetingCode})
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveRoom(null)}
            className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            خروج از کلاس
          </button>
        </div>

        {/* Main Classroom Stage + Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Stage & Controls */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-[#141B24] text-white rounded-xl border border-[#242F3D] aspect-video flex flex-col justify-between p-6 relative overflow-hidden">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="px-2.5 py-1 rounded bg-white/10 font-mono">
                  WebRTC / TLS 1.3 Secured
                </span>
                <span className="tabular-nums">
                  حاضرین: {activeRoom.attendeesCount} نفر (حضور خودکار ثبت شد)
                </span>
              </div>

              <div className="max-w-xl mx-auto text-center space-y-3 my-auto">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0F6E5C]/30 border border-[#0F6E5C]/50 text-emerald-200 text-xs">
                  <FileText className="w-3.5 h-3.5" />
                  تخته هوشمند و ارائه اسلاید فعال است
                </div>
                <h3 className="text-lg sm:text-xl font-bold">
                  {activeRoom.subject} — {activeRoom.className}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  در این فضا، تصویر دبیر، اشتراک صفحه و تخته تعاملی با کمترین تاخیر
                  (Low-Latency) منتقل می‌شود و حضور دانش‌آموزان به صورت خودکار به
                  سیستم حضور و غیاب متصل است.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-4 border-t border-white/10">
                <button
                  onClick={() => setMicOn((v) => !v)}
                  className={`p-3 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    micOn
                      ? "bg-white/15 hover:bg-white/25 text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  {micOn ? "میکروفون روشن" : "میکروفون بسته"}
                </button>
                <button
                  onClick={() => setCamOn((v) => !v)}
                  className={`p-3 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    camOn
                      ? "bg-white/15 hover:bg-white/25 text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {camOn ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <VideoOff className="w-4 h-4" />
                  )}
                  {camOn ? "دوربین روشن" : "دوربین بسته"}
                </button>
                <button className="p-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer">
                  <MonitorUp className="w-4 h-4" />
                  اشتراک صفحه
                </button>
                <button
                  onClick={() => setHandRaised((v) => !v)}
                  className={`p-3 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    handRaised
                      ? "bg-amber-500 text-[#141B24]"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  {handRaised ? "دست بالا است" : "اجازه صحبت"}
                </button>
              </div>
            </div>
          </div>

          {/* Chat & Roster */}
          <div className="bg-white border border-[#E4E2DA] rounded-xl flex flex-col h-[460px]">
            <div className="p-3.5 border-b border-[#E4E2DA] flex items-center justify-between">
              <span className="text-xs font-bold text-[#141B24] inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0F6E5C]" />
                گفتگوی ایمن کلاس ({roomStudents.length})
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                فیلتر XSS فعال
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-lg bg-[#F6F5F1] border border-[#E4E2DA]"
                >
                  <div className="flex items-center justify-between text-[10px] text-[#5A6577] mb-1">
                    <span className="font-bold text-[#141B24]">{m.sender}</span>
                    <span>{m.time}</span>
                  </div>
                  <p className="text-[#141B24] leading-relaxed">{m.text}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-[#E4E2DA] flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="پیام خود را بنویسید..."
                className="flex-1 px-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg focus:outline-none focus:border-[#0F6E5C]"
              />
              <button
                type="submit"
                className="p-2 rounded-lg bg-[#0F6E5C] text-white hover:bg-[#0B5749] cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#141B24]">
            مرکز کلاس‌های آنلاین و آموزش زنده
          </h2>
          <p className="text-xs text-[#5A6577] mt-0.5">
            اتصال مستقیم به کلاس‌های رمزنگاری‌شده همراه با ثبت خودکار حضور و غیاب و آرشیو ضبط‌شده
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F6E5C]/10 text-[#0F6E5C] text-xs font-semibold">
          <Lock className="w-3.5 h-3.5" />
          احراز هویت دوطرفه در اتاق‌های آنلاین فعال است
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sessions.map((session) => (
          <div
            key={session.id}
            className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                    session.status === "live"
                      ? "bg-red-50 text-red-700"
                      : session.status === "scheduled"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {session.status === "live" && (
                    <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                  )}
                  {session.status === "live"
                    ? "در حال برگزاری"
                    : session.status === "scheduled"
                    ? "زمان‌بندی شده"
                    : "ضبط و آرشیو شده"}
                </span>
                <span className="text-[11px] font-mono text-[#5A6577]">
                  {session.meetingCode}
                </span>
              </div>

              <h3 className="text-sm font-bold text-[#141B24]">{session.title}</h3>
              <p className="text-xs text-[#5A6577]">
                دبیر: {session.teacherName} • کلاس: {session.className}
              </p>
            </div>

            <div className="pt-3 border-t border-[#E4E2DA] flex items-center justify-between text-xs">
              <span className="text-[#5A6577] tabular-nums">
                شروع: {session.startTime} ({session.durationMinutes} دقیقه)
              </span>
              <button
                onClick={() => setActiveRoom(session)}
                className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  session.status === "live"
                    ? "bg-[#0F6E5C] hover:bg-[#0B5749] text-white"
                    : "bg-[#F6F5F1] hover:bg-[#EFEDE6] text-[#141B24] border border-[#E4E2DA]"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                {session.status === "live"
                  ? "ورود به کلاس زنده"
                  : session.status === "recorded"
                  ? "پخش ویدیو و بازبینی"
                  : "پیش‌نمایش اتاق"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
