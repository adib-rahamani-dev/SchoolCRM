"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Video,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  Radio,
  LogOut,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Users,
  Presentation,
  Power,
  UserPlus,
  Link2,
  Copy,
  Check,
} from "lucide-react";

export interface HamyarRoom {
  id: string;
  title: string;
  state?: "scheduled" | "open" | "ended";
  locked?: boolean;
  boardVisible?: boolean;
  durationMinutes?: number;
  startsAt?: string;
}

interface HamyarMember {
  id: string;
  name: string;
  role: string;
  status: "active" | "suspended";
}

interface HamyarUsage {
  plan?: { title?: string; memberLimit?: number; roomLimit?: number };
  usage?: { members?: number; rooms?: number };
  remaining?: { members?: number; rooms?: number };
}

interface OnlineClassPanelProps {
  isStudentMode?: boolean;
  participantName?: string;
  externalUserId?: string;
  onRoomsUpdated?: (rooms: HamyarRoom[]) => void;
}

export function OnlineClassPanel({
  isStudentMode = false,
  participantName = "مدیر مجموعه",
  externalUserId = "admin-1",
  onRoomsUpdated,
}: OnlineClassPanelProps) {
  const [subTab, setSubTab] = useState<"rooms" | "members">("rooms");
  const [rooms, setRooms] = useState<HamyarRoom[]>([]);
  const [members, setMembers] = useState<HamyarMember[]>([]);
  const [usage, setUsage] = useState<HamyarUsage | null>(null);
  const [status, setStatus] = useState<"loading" | "connected" | "error">(
    "loading"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Room Form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDuration, setNewDuration] = useState(90);
  const [orgAccess, setOrgAccess] = useState(true);
  const [openParticipation, setOpenParticipation] = useState(false);
  const [creating, setCreating] = useState(false);

  // Provision Member Form
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [provisioning, setProvisioning] = useState(false);

  // Active Embed Iframe
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [activeRoomTitle, setActiveRoomTitle] = useState("");
  const [joiningId, setJoiningId] = useState<string | null>(null);

  // Classroom Link Control State
  const [linkManagerRoomId, setLinkManagerRoomId] = useState<string | null>(
    null
  );
  const [linkRole, setLinkRole] = useState<"attendee" | "host">("attendee");
  const [linkTtl, setLinkTtl] = useState<number>(900);
  const [generatedLinks, setGeneratedLinks] = useState<Record<string, string>>(
    {}
  );
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);

  const syncRooms = useCallback(
    (list: HamyarRoom[]) => {
      setRooms(list);
      onRoomsUpdated?.(list);
    },
    [onRoomsUpdated]
  );

  const refreshData = useCallback(async () => {
    setStatus("loading");
    setErrorMsg(null);
    try {
      const [roomsRes, membersRes] = await Promise.all([
        fetch("/api/hamyar/rooms"),
        isStudentMode ? Promise.resolve(null) : fetch("/api/hamyar/members"),
      ]);

      const roomsData = await roomsRes.json();
      if (!roomsRes.ok || !roomsData.ok) {
        setStatus("error");
        setErrorMsg(roomsData.error || "خطا در اتصال به سرویس همیار");
        return;
      }

      syncRooms(roomsData.items || []);
      if (roomsData.usage) setUsage(roomsData.usage);

      if (membersRes) {
        const membersData = await membersRes.json();
        if (membersRes.ok && membersData.ok) {
          setMembers(membersData.items || []);
        }
      }

      setStatus("connected");
    } catch {
      setStatus("error");
      setErrorMsg("خطا در ارتباط با سرور همیار.");
    }
  }, [isStudentMode, syncRooms]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/hamyar/rooms").then((r) =>
        r.json().then((d) => ({ ok: r.ok, d }))
      ),
      isStudentMode
        ? Promise.resolve(null)
        : fetch("/api/hamyar/members").then((r) =>
            r.json().then((d) => ({ ok: r.ok, d }))
          ),
    ])
      .then(([roomsResult, membersResult]) => {
        if (!active) return;
        if (!roomsResult.ok || !roomsResult.d.ok) {
          setStatus("error");
          setErrorMsg(roomsResult.d.error || "خطا در اتصال به سرویس همیار");
          return;
        }
        syncRooms(roomsResult.d.items || []);
        if (roomsResult.d.usage) setUsage(roomsResult.d.usage);
        if (membersResult && membersResult.ok && membersResult.d.ok) {
          setMembers(membersResult.d.items || []);
        }
        setStatus("connected");
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
        setErrorMsg("خطا در ارتباط با سرور همیار.");
      });

    return () => {
      active = false;
    };
  }, [isStudentMode, syncRooms]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.replace(/[<>]/g, "").trim();
    if (title.length < 2) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/hamyar/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          durationMinutes: newDuration,
          organizationAccess: orgAccess,
          openParticipation,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setNewTitle("");
        setShowCreateForm(false);
        await refreshData();
      } else {
        setErrorMsg(data.error || "خطا در ایجاد کلاس.");
      }
    } finally {
      setCreating(false);
    }
  };

  const handlePatchRoom = async (
    roomId: string,
    updates: {
      state?: "scheduled" | "open" | "ended";
      locked?: boolean;
      boardVisible?: boolean;
    }
  ) => {
    const res = await fetch("/api/hamyar/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId, ...updates }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      await refreshData();
    } else {
      setErrorMsg(data.error || "خطا در بروزرسانی کلاس.");
    }
  };

  const handleJoinRoom = async (
    room: HamyarRoom,
    role: "host" | "attendee"
  ) => {
    setJoiningId(room.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/hamyar/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          participantName,
          externalUserId,
          role,
          ttlSeconds: 1200,
        }),
      });
      const data = await res.json();
      const url = data.embed?.embedUrl || data.embed?.url;
      if (res.ok && url) {
        setEmbedUrl(url);
        setActiveRoomTitle(room.title);
      } else {
        setErrorMsg(data.error || "دریافت لینک ورود به کلاس ناموفق بود.");
      }
    } finally {
      setJoiningId(null);
    }
  };

  const handleGenerateShareLink = async (room: HamyarRoom) => {
    setJoiningId(room.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/hamyar/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          participantName:
            linkRole === "host" ? "دبیر مهمان" : "دانش‌آموز کلاس",
          externalUserId: `link-${linkRole}-${Date.now()}`,
          role: linkRole,
          ttlSeconds: linkTtl,
        }),
      });
      const data = await res.json();
      const url = data.embed?.embedUrl || data.embed?.url;
      if (res.ok && url) {
        setGeneratedLinks((prev) => ({ ...prev, [room.id]: url }));
      } else {
        setErrorMsg(data.error || "تولید لینک کلاس ناموفق بود.");
      }
    } finally {
      setJoiningId(null);
    }
  };

  const handleCopyLink = async (roomId: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRoomId(roomId);
      setTimeout(() => setCopiedRoomId(null), 2000);
    } catch {
      // Fallback if clipboard blocked
    }
  };

  const handleProvisionMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = memberName.replace(/[<>]/g, "").trim();
    const cleanPhone = memberPhone.trim();
    if (cleanName.length < 2 || cleanPhone.length < 10) return;

    setProvisioning(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/hamyar/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provision",
          name: cleanName,
          phone: cleanPhone,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setMemberName("");
        setMemberPhone("");
        await refreshData();
      } else {
        setErrorMsg(data.error || "خطا در افزودن عضو.");
      }
    } finally {
      setProvisioning(false);
    }
  };

  const handleToggleMemberStatus = async (member: HamyarMember) => {
    const nextStatus = member.status === "active" ? "suspended" : "active";
    const res = await fetch("/api/hamyar/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "status",
        membershipId: member.id,
        status: nextStatus,
      }),
    });
    if (res.ok) {
      await refreshData();
    }
  };

  // Live Hamyar Classroom Iframe Stage
  if (embedUrl) {
    return (
      <div className="space-y-4">
        <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-600 text-xs font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              کلاس زنده همیار
            </span>
            <h2 className="text-sm font-bold text-[#111827]">
              {activeRoomTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={embedUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              باز کردن در تب جدید
            </a>
            <button
              onClick={() => setEmbedUrl(null)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              خروج از کلاس
            </button>
          </div>
        </div>

        <div className="card-clean overflow-hidden aspect-video bg-[#111827]">
          <iframe
            src={embedUrl}
            title={activeRoomTitle}
            className="w-full h-full border-0"
            allow="camera; microphone; display-capture; fullscreen"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Connection & Action Bar */}
      <div className="card-clean p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {status === "connected" ? (
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          )}
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              مدیریت کلاس‌های آنلاین همیار
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {status === "loading"
                ? "در حال همگام‌سازی با سرور همیار..."
                : status === "connected"
                ? `متصل به پلن ${usage?.plan?.title || "مدرسه"} • ${rooms.length} از ${usage?.plan?.roomLimit ?? 20} کلاس • ${members.length} از ${usage?.plan?.memberLimit ?? 300} عضو`
                : errorMsg}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isStudentMode && (
            <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1">
              <button
                onClick={() => setSubTab("rooms")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  subTab === "rooms"
                    ? "bg-white text-[#111827] shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                کلاس‌ها ({rooms.length})
              </button>
              <button
                onClick={() => setSubTab("members")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  subTab === "members"
                    ? "bg-white text-[#111827] shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                اعضای مجموعه ({members.length})
              </button>
            </div>
          )}

          <button
            onClick={refreshData}
            className="p-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F8F9FB] text-[#6B7280] cursor-pointer"
            title="بروزرسانی"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {!isStudentMode && subTab === "rooms" && (
            <button
              onClick={() => setShowCreateForm((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ساخت کلاس جدید
            </button>
          )}
        </div>
      </div>

      {errorMsg && status === "connected" && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Create Room Form */}
      {!isStudentMode && subTab === "rooms" && showCreateForm && (
        <form
          onSubmit={handleCreateRoom}
          className="card-clean p-6 space-y-4 border-2 border-[#0F766E]/20"
        >
          <h3 className="text-sm font-bold text-[#111827]">
            ایجاد کلاس آنلاین جدید در مجموعه همیار
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                عنوان کلاس
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مثال: ریاضی دهم — جلسه اول"
                className="w-full px-4 py-2.5 text-sm bg-[#F8F9FB] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                مدت زمان (دقیقه)
              </label>
              <input
                type="number"
                min={10}
                max={480}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="w-full px-4 py-2.5 text-sm bg-[#F8F9FB] border border-[#E5E7EB] rounded-xl tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#4B5563]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={orgAccess}
                onChange={(e) => setOrgAccess(e.target.checked)}
                className="accent-[#0F766E] w-4 h-4"
              />
              فقط اعضای مجموعه دسترسی داشته باشند
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={openParticipation}
                onChange={(e) => setOpenParticipation(e.target.checked)}
                className="accent-[#0F766E] w-4 h-4"
              />
              مشارکت آزاد صدا و تصویر برای دانش‌آموزان
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {creating ? "در حال ساخت..." : "ثبت و ایجاد کلاس"}
            </button>
          </div>
        </form>
      )}

      {/* Rooms List or Empty State */}
      {subTab === "rooms" && (
        <>
          {rooms.length === 0 ? (
            <div className="card-clean p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#F4F5F7] text-[#6B7280] flex items-center justify-center mx-auto">
                <Video className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#111827]">
                  هنوز هیچ کلاسی ساخته نشده است
                </h3>
                <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
                  {isStudentMode
                    ? "وقتی مدیر یا دبیر کلاس جدیدی ایجاد کند، در این بخش نمایش داده می‌شود."
                    : "برای شروع، روی دکمه «ساخت کلاس جدید» کلیک کنید تا اولین کلاس آنلاین مجموعه در همیار ایجاد شود."}
                </p>
              </div>
              {!isStudentMode && (
                <button
                  onClick={() => setShowCreateForm(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  ساخت اولین کلاس
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="card-clean p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                          room.state === "open"
                            ? "bg-emerald-50 text-emerald-700"
                            : room.state === "ended"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {room.state === "open" && (
                          <Radio className="w-3 h-3 animate-pulse" />
                        )}
                        {room.state === "open"
                          ? "در حال برگزاری"
                          : room.state === "ended"
                          ? "پایان یافته"
                          : "زمان‌بندی شده"}
                      </span>

                      <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                        {room.locked && (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Lock className="w-3.5 h-3.5" />
                            قفل
                          </span>
                        )}
                        {room.durationMinutes && (
                          <span className="tabular-nums">
                            {room.durationMinutes} دقیقه
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="text-base font-extrabold text-[#111827]">
                      {room.title}
                    </h3>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#E8EAEF]">
                    {!isStudentMode && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() =>
                            handlePatchRoom(room.id, {
                              state: room.state === "open" ? "ended" : "open",
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {room.state === "open" ? "پایان کلاس" : "باز کردن کلاس"}
                        </button>

                        <button
                          onClick={() =>
                            handlePatchRoom(room.id, { locked: !room.locked })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {room.locked ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          {room.locked ? "باز کردن قفل" : "قفل ورود"}
                        </button>

                        <button
                          onClick={() =>
                            handlePatchRoom(room.id, {
                              boardVisible: !(room.boardVisible ?? true),
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Presentation className="w-3.5 h-3.5" />
                          {room.boardVisible === false
                            ? "نمایش تخته"
                            : "مخفی‌سازی تخته"}
                        </button>

                        <button
                          onClick={() =>
                            setLinkManagerRoomId((prev) =>
                              prev === room.id ? null : room.id
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            linkManagerRoomId === room.id
                              ? "bg-[#0F766E]/15 text-[#0F766E]"
                              : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          کنترل لینک
                        </button>
                      </div>
                    )}

                    {/* Classroom Link Control Panel */}
                    {!isStudentMode && linkManagerRoomId === room.id && (
                      <div className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-1">
                              نوع لینک
                            </label>
                            <select
                              value={linkRole}
                              onChange={(e) =>
                                setLinkRole(
                                  e.target.value as "attendee" | "host"
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E8EAEF]"
                            >
                              <option value="attendee">لینک دانش‌آموز</option>
                              <option value="host">لینک دبیر (میزبان)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#6B7280] mb-1">
                              اعتبار لینک
                            </label>
                            <select
                              value={linkTtl}
                              onChange={(e) =>
                                setLinkTtl(Number(e.target.value))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E8EAEF]"
                            >
                              <option value={300}>۵ دقیقه</option>
                              <option value={900}>۱۵ دقیقه</option>
                              <option value={1800}>۳۰ دقیقه</option>
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleGenerateShareLink(room)}
                          disabled={joiningId === room.id}
                          className="w-full py-2 rounded-xl bg-[#111827] text-white font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {joiningId === room.id
                            ? "در حال ساخت لینک..."
                            : "تولید لینک اختصاصی ورود"}
                        </button>

                        {generatedLinks[room.id] && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              readOnly
                              dir="ltr"
                              value={generatedLinks[room.id]}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E8EAEF] font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyLink(
                                  room.id,
                                  generatedLinks[room.id]
                                )
                              }
                              className="p-2 rounded-lg bg-[#0F766E] text-white cursor-pointer"
                              title="کپی لینک"
                            >
                              {copiedRoomId === room.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      onClick={() =>
                        handleJoinRoom(
                          room,
                          isStudentMode ? "attendee" : "host"
                        )
                      }
                      disabled={joiningId === room.id}
                      className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Video className="w-4 h-4" />
                      {joiningId === room.id
                        ? "در حال دریافت لینک ایمن..."
                        : isStudentMode
                        ? "ورود به کلاس آنلاین"
                        : "ورود به عنوان مدیر / دبیر"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Organization Members Management */}
      {!isStudentMode && subTab === "members" && (
        <div className="space-y-5">
          <form
            onSubmit={handleProvisionMember}
            className="card-clean p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                نام عضو جدید
              </label>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="مثال: استاد شریفی"
                className="w-full px-3.5 py-2.5 text-xs bg-[#F8F9FB] border border-[#E5E7EB] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                شماره موبایل
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                placeholder="09120000000"
                className="w-full px-3.5 py-2.5 text-xs bg-[#F8F9FB] border border-[#E5E7EB] rounded-xl font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={provisioning}
              className="py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              {provisioning ? "در حال ثبت..." : "افزودن به مجموعه همیار"}
            </button>
          </form>

          <div className="card-clean overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8EAEF] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0F766E]" />
              <h3 className="text-sm font-bold text-[#111827]">
                اعضای ثبت‌شده در مجموعه همیار
              </h3>
            </div>
            <div className="divide-y divide-[#E8EAEF]">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="p-4 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-[#111827] text-sm">
                      {m.name}
                    </span>
                    <span className="block text-[#6B7280] mt-0.5">
                      نقش: {m.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        m.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {m.status === "active" ? "فعال" : "معلق"}
                    </span>
                    {m.role !== "owner" && (
                      <button
                        onClick={() => handleToggleMemberStatus(m)}
                        className="px-3 py-1.5 rounded-xl border border-[#E5E7EB] hover:bg-[#F4F5F7] font-semibold cursor-pointer"
                      >
                        {m.status === "active" ? "تعلیق" : "فعال‌سازی"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
