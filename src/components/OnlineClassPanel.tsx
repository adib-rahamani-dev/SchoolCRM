"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Video,
  Plus,
  RefreshCw,
  Lock,
  Radio,
  LogOut,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import type { OnlineSession, Student } from "@/types/crm";

interface HamyarRoom {
  id: string;
  title: string;
  state?: "scheduled" | "open" | "ended";
  locked?: boolean;
  durationMinutes?: number;
}

interface OnlineClassPanelProps {
  sessions: OnlineSession[];
  students: Student[];
}

export function OnlineClassPanel({ sessions, students }: OnlineClassPanelProps) {
  const [hamyarRooms, setHamyarRooms] = useState<HamyarRoom[]>([]);
  const [hamyarStatus, setHamyarStatus] = useState<
    "loading" | "connected" | "error"
  >("loading");
  const [hamyarError, setHamyarError] = useState<string | null>(null);

  const [newRoomTitle, setNewRoomTitle] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);

  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>("");
  const [activeFallbackRoom, setActiveFallbackRoom] =
    useState<OnlineSession | null>(null);

  const fetchHamyarRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/hamyar/rooms");
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setHamyarStatus("error");
        setHamyarError(
          data.error || "عدم دسترسی به سرویس کلاس آنلاین همیار."
        );
        return;
      }
      const list = Array.isArray(data.rooms)
        ? data.rooms
        : Array.isArray(data.rooms?.rooms)
        ? data.rooms.rooms
        : [];
      setHamyarRooms(list);
      setHamyarStatus("connected");
    } catch {
      setHamyarStatus("error");
      setHamyarError("خطا در ارتباط با سرور همیار.");
    }
  }, []);

  const loadHamyarRooms = useCallback(async () => {
    setHamyarStatus("loading");
    setHamyarError(null);
    await fetchHamyarRooms();
  }, [fetchHamyarRooms]);

  useEffect(() => {
    let active = true;
    fetch("/api/hamyar/rooms")
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok || !data.ok) {
          setHamyarStatus("error");
          setHamyarError(
            data.error || "عدم دسترسی به سرویس کلاس آنلاین همیار."
          );
          return;
        }
        const list = Array.isArray(data.rooms)
          ? data.rooms
          : Array.isArray(data.rooms?.rooms)
          ? data.rooms.rooms
          : [];
        setHamyarRooms(list);
        setHamyarStatus("connected");
      })
      .catch(() => {
        if (!active) return;
        setHamyarStatus("error");
        setHamyarError("خطا در ارتباط با سرور همیار.");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newRoomTitle.replace(/[<>]/g, "").trim();
    if (title.length < 2) return;
    setCreatingRoom(true);
    try {
      const res = await fetch("/api/hamyar/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          durationMinutes: 90,
          organizationAccess: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setNewRoomTitle("");
        await loadHamyarRooms();
      } else {
        setHamyarError(data.error || "خطا در ساخت کلاس جدید.");
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinHamyarRoom = async (room: HamyarRoom) => {
    const res = await fetch("/api/hamyar/embed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: room.id,
        participantName: students[0]?.name || "کاربر مدرسه‌یار",
        externalUserId: students[0]?.id || "user-1",
        role: "host",
        ttlSeconds: 900,
      }),
    });
    const data = await res.json();
    const url = data.embed?.embedUrl || data.embed?.url;
    if (res.ok && url) {
      setEmbedUrl(url);
      setActiveTitle(room.title);
    } else {
      setHamyarError(data.error || "دریافت لینک ورود ناموفق بود.");
    }
  };

  // Active Hamyar Live Iframe View
  if (embedUrl) {
    return (
      <div className="space-y-4">
        <div className="card-clean p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-600 text-xs font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              کلاس زنده همیار
            </span>
            <h2 className="text-sm font-bold text-[#111827]">{activeTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={embedUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              پنجره جدید
            </a>
            <button
              onClick={() => setEmbedUrl(null)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              خروج
            </button>
          </div>
        </div>

        <div className="card-clean overflow-hidden aspect-video bg-[#111827]">
          <iframe
            src={embedUrl}
            title={activeTitle}
            className="w-full h-full border-0"
            allow="camera; microphone; display-capture; fullscreen"
          />
        </div>
      </div>
    );
  }

  // Fallback Preview Room (when Hamyar key is 401 or offline)
  if (activeFallbackRoom) {
    return (
      <div className="space-y-4">
        <div className="card-clean p-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              {activeFallbackRoom.title}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              دبیر: {activeFallbackRoom.teacherName} • کد جلسه:{" "}
              <span className="font-mono">{activeFallbackRoom.meetingCode}</span>
            </p>
          </div>
          <button
            onClick={() => setActiveFallbackRoom(null)}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            خروج
          </button>
        </div>

        <div className="card-clean p-10 text-center space-y-3 bg-[#111827] text-white">
          <Video className="w-10 h-10 mx-auto text-emerald-400" />
          <h3 className="text-base font-bold">
            پیش‌نمایش کلاس آنلاین (آماده اتصال به پخش زنده همیار)
          </h3>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
            پس از فعال‌سازی کلید API همیار در فایل <code dir="ltr">.env.local</code>،
            محیط کامل ویدیوکنفرانس و تخته هوشمند همیار به‌صورت مستقیم اینجا بارگذاری می‌شود.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hamyar API Connection Status */}
      <div className="card-clean p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {hamyarStatus === "connected" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              اتصال به سرویس کلاس آنلاین همیار (class.redt.pro)
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {hamyarStatus === "loading"
                ? "در حال دریافت لیست کلاس‌ها از سرور همیار..."
                : hamyarStatus === "connected"
                ? `متصل شد • ${hamyarRooms.length} کلاس در سازمان همیار یافت شد.`
                : hamyarError}
            </p>
          </div>
        </div>

        <button
          onClick={loadHamyarRooms}
          className="px-4 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] hover:bg-[#EFF1F5] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          بررسی مجدد اتصال
        </button>
      </div>

      {/* Create New Hamyar Room */}
      <form
        onSubmit={handleCreateRoom}
        className="card-clean p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <input
          type="text"
          value={newRoomTitle}
          onChange={(e) => setNewRoomTitle(e.target.value)}
          placeholder="نام کلاس جدید برای ایجاد در همیار (مثال: ریاضی ۱ — جلسه ۱۵)"
          className="flex-1 px-4 py-2.5 text-sm bg-[#F8F9FB] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0F766E]"
        />
        <button
          type="submit"
          disabled={creatingRoom}
          className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          {creatingRoom ? "در حال ایجاد..." : "ایجاد کلاس در همیار"}
        </button>
      </form>

      {/* Live Hamyar Rooms (if connected) */}
      {hamyarStatus === "connected" && hamyarRooms.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {hamyarRooms.map((room) => (
            <div
              key={room.id}
              className="card-clean p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    {room.state || "open"}
                  </span>
                  {room.locked && <Lock className="w-4 h-4 text-amber-600" />}
                </div>
                <h3 className="text-base font-bold text-[#111827]">
                  {room.title}
                </h3>
              </div>

              <button
                onClick={() => handleJoinHamyarRoom(room)}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                ورود به کلاس آنلاین همیار
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Local School Sessions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sessions.map((session) => (
          <div
            key={session.id}
            className="card-clean p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                    session.status === "live"
                      ? "bg-rose-50 text-rose-600"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {session.status === "live" && (
                    <Radio className="w-3 h-3 animate-pulse" />
                  )}
                  {session.status === "live"
                    ? "در حال برگزاری"
                    : session.status === "scheduled"
                    ? "زمان‌بندی شده"
                    : "ضبط‌شده"}
                </span>
                <span className="text-xs font-mono text-[#6B7280]">
                  {session.meetingCode}
                </span>
              </div>

              <h3 className="text-base font-bold text-[#111827]">
                {session.title}
              </h3>
              <p className="text-xs text-[#6B7280]">
                {session.teacherName} • {session.className}
              </p>
            </div>

            <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
              <span className="text-xs text-[#6B7280] tabular-nums">
                شروع: {session.startTime}
              </span>
              <button
                onClick={() => setActiveFallbackRoom(session)}
                className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                ورود به کلاس
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
