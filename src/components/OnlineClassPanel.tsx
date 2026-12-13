"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Video,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  Radio,
  AlertCircle,
  Users,
  Presentation,
  Power,
  UserPlus,
  Link2,
  Copy,
  Check,
  Search,
  Sparkles,
  X,
  ExternalLink,
  Loader2,
  Trash2,
  Ghost,
} from "lucide-react";
import { CustomClassroomFrame } from "@/components/CustomClassroomFrame";
import { LiveKitClassroom } from "@/components/LiveKitClassroom";
import type { StreamQuality, UserRole } from "@/lib/security";
import type { SchoolClass } from "@/types/crm";

export interface HamyarRoom {
  id: string;
  title: string;
  state?: "scheduled" | "open" | "ended";
  locked?: boolean;
  boardVisible?: boolean;
  durationMinutes?: number;
  startsAt?: string | null;
  roomType?: "class" | "staff_meeting" | "custom";
  allowedRoles?: UserRole[];
  classCode?: string;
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
  studentClassCode?: string;
  participantName?: string;
  externalUserId?: string;
  canCreateClass?: boolean;
  canDeleteClass?: boolean;
  canAccessClassroom?: boolean;
  isGhostMode?: boolean;
  classesList?: SchoolClass[];
  checkIntervalMinutes?: number;
  streamQuality?: StreamQuality;
  onSendBroadcast?: () => void;
  onSendLetterTo?: (person: { id: string; name: string }) => void;
  onRoomsUpdated?: (rooms: HamyarRoom[]) => void;
}

const CLASS_CODES = [
  "101A",
  "101B",
  "102",
  "103",
  "201A",
  "201B",
  "202",
  "203",
  "301A",
  "301B",
  "302",
  "303",
];

export function OnlineClassPanel({
  isStudentMode = false,
  studentClassCode,
  participantName = "مدیر مجموعه",
  externalUserId = "admin-1",
  canCreateClass = true,
  canDeleteClass = false,
  canAccessClassroom = true,
  isGhostMode = false,
  classesList = [],
  checkIntervalMinutes = 10,
  streamQuality = "standard",
  onSendBroadcast,
  onSendLetterTo,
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
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<"all" | "open" | "ended">(
    "all"
  );

  // Create Room Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [roomType, setRoomType] = useState<
    "class" | "staff_meeting" | "custom"
  >("class");
  const [selectedClassCode, setSelectedClassCode] = useState("101A");
  const [allowedRoles, setAllowedRoles] = useState<UserRole[]>([
    "admin",
    "deputy",
    "teacher",
    "student",
  ]);
  const [newTitle, setNewTitle] = useState("");
  const [startsAtInput, setStartsAtInput] = useState("");
  const [newDuration, setNewDuration] = useState(90);
  const [orgAccess, setOrgAccess] = useState(true);
  const [openParticipation, setOpenParticipation] = useState(false);
  const [creating, setCreating] = useState(false);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(
    null
  );
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);

  // Provision Member Form
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [provisioning, setProvisioning] = useState(false);

  // Active Classroom (LiveKit Native OR Embed Iframe fallback)
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [livekitSession, setLivekitSession] = useState<{
    url: string;
    token: string;
  } | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [patchingId, setPatchingId] = useState<string | null>(null);

  // Link Manager per room
  const [linkManagerRoomId, setLinkManagerRoomId] = useState<string | null>(
    null
  );
  const [linkRole, setLinkRole] = useState<"attendee" | "host">("attendee");
  const [linkTtl, setLinkTtl] = useState<number>(900);
  const [generatedLinks, setGeneratedLinks] = useState<Record<string, string>>(
    {}
  );
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || null,
    [rooms, activeRoomId]
  );

  const syncRooms = useCallback(
    (list: HamyarRoom[]) => {
      setRooms(list);
      onRoomsUpdated?.(list);
    },
    [onRoomsUpdated]
  );

  const refreshData = useCallback(async (silent = false) => {
    if (!silent) {
      setStatus((prev) => (prev === "connected" ? "connected" : "loading"));
      setErrorMsg(null);
    }
    try {
      const [roomsRes, membersRes] = await Promise.all([
        fetch("/api/hamyar/rooms", { cache: "no-store" }),
        isStudentMode
          ? Promise.resolve(null)
          : fetch("/api/hamyar/members", { cache: "no-store" }),
      ]);

      const roomsData = await roomsRes.json();
      if (!roomsRes.ok || !roomsData.ok) {
        setSyncWarning("همگام‌سازی با تاخیر مواجه شد — نمایش آخرین وضعیت معتبر");
        setStatus((prev) => (prev === "connected" ? "connected" : "error"));
        if (!silent) {
          setErrorMsg(roomsData.error || "خطا در اتصال به سرویس همیار");
        }
        return;
      }

      if (Array.isArray(roomsData.items)) {
        syncRooms(roomsData.items);
      }
      if (roomsData.usage) setUsage(roomsData.usage);

      if (membersRes) {
        const membersData = await membersRes.json();
        if (membersRes.ok && membersData.ok && Array.isArray(membersData.items)) {
          setMembers(membersData.items);
        }
      }

      setSyncWarning(null);
      setErrorMsg(null);
      setStatus("connected");
    } catch {
      setSyncWarning("همگام‌سازی با تاخیر مواجه شد — نمایش آخرین وضعیت معتبر");
      setStatus((prev) => (prev === "connected" ? "connected" : "error"));
      if (!silent) {
        setErrorMsg("خطا در ارتباط با سرور همیار.");
      }
    }
  }, [isStudentMode, syncRooms]);

  useEffect(() => {
    const isClassroomOpen = Boolean(embedUrl || livekitSession);
    const win = window as Window & { __schoolcrmClassroomOpen?: boolean };
    win.__schoolcrmClassroomOpen = isClassroomOpen;
    window.dispatchEvent(
      new CustomEvent("schoolcrm:classroom-state", {
        detail: { active: isClassroomOpen },
      })
    );
    return () => {
      win.__schoolcrmClassroomOpen = false;
      window.dispatchEvent(
        new CustomEvent("schoolcrm:classroom-state", {
          detail: { active: false },
        })
      );
    };
  }, [embedUrl, livekitSession]);

  useEffect(() => {
    let active = true;
    const run = async (silent: boolean) => {
      if (!active) return;
      await refreshData(silent);
    };
    void run(false);
    if (embedUrl || livekitSession) {
      return () => {
        active = false;
      };
    }
    const timer = setInterval(() => {
      void run(true);
    }, 7000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [refreshData, embedUrl, livekitSession]);

  const availableClassCodes = useMemo(() => {
    const dynamic = classesList.map((c) => c.code);
    return Array.from(new Set([...dynamic, ...CLASS_CODES]));
  }, [classesList]);

  const handleRoomTypeChange = (
    nextType: "class" | "staff_meeting" | "custom"
  ) => {
    setRoomType(nextType);
    if (nextType === "staff_meeting") {
      setNewTitle((prev) => prev.trim() || "جلسات کادر");
      setAllowedRoles(["admin", "deputy", "teacher"]);
    } else if (nextType === "class") {
      setAllowedRoles(["admin", "deputy", "teacher", "student"]);
    } else {
      setAllowedRoles(["admin", "deputy", "teacher"]);
    }
  };

  const toggleAllowedRole = (r: UserRole) => {
    setAllowedRoles((prev) =>
      prev.includes(r) ? (prev.length > 1 ? prev.filter((x) => x !== r) : prev) : [...prev, r]
    );
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTitle = newTitle.replace(/[<>]/g, "").trim();
    const title =
      roomType === "class"
        ? rawTitle
          ? rawTitle.toLowerCase().includes(selectedClassCode.toLowerCase())
            ? rawTitle
            : `${selectedClassCode} - ${rawTitle}`
          : selectedClassCode
        : rawTitle || (roomType === "staff_meeting" ? "جلسات کادر" : "اتاق ویژه");
    setCreating(true);
    setErrorMsg(null);
    try {
      const startsAtIso = startsAtInput
        ? new Date(startsAtInput).toISOString()
        : undefined;
      const res = await fetch("/api/hamyar/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          startsAt: startsAtIso,
          durationMinutes: newDuration,
          organizationAccess: orgAccess,
          openParticipation,
          roomType,
          allowedRoles,
          classCode: roomType === "class" ? selectedClassCode : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setNewTitle("");
        setStartsAtInput("");
        setShowCreateModal(false);
        await refreshData(false);
      } else {
        setErrorMsg(data.error || "خطا در ایجاد کلاس.");
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (confirmDeleteRoomId !== roomId) {
      setConfirmDeleteRoomId(roomId);
      return;
    }
    setDeletingRoomId(roomId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/hamyar/rooms?roomId=${encodeURIComponent(roomId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        setConfirmDeleteRoomId(null);
        syncRooms(rooms.filter((r) => r.id !== roomId));
      } else {
        setErrorMsg(data.error || "خطا در حذف اتاق.");
      }
    } finally {
      setDeletingRoomId(null);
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
    setPatchingId(roomId);
    setErrorMsg(null);
    // Optimistic update for instant feedback
    const prevRooms = rooms;
    syncRooms(
      rooms.map((r) => (r.id === roomId ? { ...r, ...updates } : r))
    );

    try {
      const res = await fetch("/api/hamyar/rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, ...updates }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        syncRooms(prevRooms);
        setErrorMsg(data.error || "خطا در بروزرسانی کلاس.");
      }
    } catch {
      syncRooms(prevRooms);
      setErrorMsg("خطا در ارتباط با سرور همیار.");
    } finally {
      setPatchingId(null);
    }
  };

  const handleJoinRoom = async (
    room: HamyarRoom,
    role: "host" | "attendee",
    preferNative = false
  ) => {
    setJoiningId(room.id);
    setErrorMsg(null);
    try {
      const shouldPreferNative = preferNative || isGhostMode;

      if (shouldPreferNative) {
        const lkRes = await fetch("/api/hamyar/livekit-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: room.id,
            participantName,
            externalUserId,
            role,
            ttlSeconds: 21600,
          }),
        });
        const lkData = await lkRes.json();
        if (lkRes.ok && lkData.ok && lkData.livekitUrl && lkData.livekitToken) {
          setLivekitSession({
            url: lkData.livekitUrl,
            token: lkData.livekitToken,
          });
          setEmbedUrl(null);
          setActiveRoomId(room.id);
          return;
        }
      }

      // Use full Hamyar Classroom via Embed
      const res = await fetch("/api/hamyar/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          participantName,
          externalUserId,
          role,
          ttlSeconds: 21600,
        }),
      });
      const data = await res.json();
      const url = data.embed?.embedUrl || data.embed?.url;
      if (res.ok && url) {
        setEmbedUrl(url);
        setLivekitSession(null);
        setActiveRoomId(room.id);
        return;
      }

      // Fallback to native LiveKit Token if embed isn't available
      const lkRes = await fetch("/api/hamyar/livekit-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          participantName,
          externalUserId,
          role,
          ttlSeconds: 21600,
        }),
      });
      const lkData = await lkRes.json();
      if (lkRes.ok && lkData.ok && lkData.livekitUrl && lkData.livekitToken) {
        setLivekitSession({
          url: lkData.livekitUrl,
          token: lkData.livekitToken,
        });
        setEmbedUrl(null);
        setActiveRoomId(room.id);
      } else {
        setErrorMsg(
          data.error || lkData.error || "دریافت لینک ورود به کلاس ناموفق بود."
        );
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
      // Ignore clipboard errors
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

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (isStudentMode && studentClassCode) {
        if (!r.title.toLowerCase().includes(studentClassCode.toLowerCase())) {
          return false;
        }
      }
      const matchesQuery = r.title
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      const matchesFilter =
        stateFilter === "all" || r.state === stateFilter;
      return matchesQuery && matchesFilter;
    });
  }, [rooms, isStudentMode, studentClassCode, searchQuery, stateFilter]);

  // 100% Native Custom Classroom UI via LiveKit (No iframe)
  if (livekitSession && activeRoom) {
    return (
      <LiveKitClassroom
        room={activeRoom}
        livekitUrl={livekitSession.url}
        livekitToken={livekitSession.token}
        participantId={externalUserId}
        participantName={participantName}
        isStudentMode={isStudentMode}
        isGhostMode={isGhostMode}
        checkIntervalMinutes={checkIntervalMinutes}
        streamQuality={streamQuality}
        onSendBroadcast={onSendBroadcast}
        onSendLetterTo={onSendLetterTo}
        onExit={() => {
          setLivekitSession(null);
          setActiveRoomId(null);
        }}
        onToggleLock={() =>
          handlePatchRoom(activeRoom.id, { locked: !activeRoom.locked })
        }
      />
    );
  }

  // Fallback Branded Classroom UI wrapping Hamyar SFU Iframe
  if (embedUrl && activeRoom) {
    return (
      <CustomClassroomFrame
        room={activeRoom}
        embedUrl={embedUrl}
        participantId={externalUserId}
        participantName={participantName}
        isStudentMode={isStudentMode}
        isGhostMode={isGhostMode}
        checkIntervalMinutes={checkIntervalMinutes}
        onSendBroadcast={onSendBroadcast}
        onSendLetterTo={onSendLetterTo}
        onExit={() => {
          setEmbedUrl(null);
          setActiveRoomId(null);
        }}
        onRefreshEmbed={() =>
          handleJoinRoom(activeRoom, isStudentMode ? "attendee" : "host")
        }
        onToggleLock={() =>
          handlePatchRoom(activeRoom.id, { locked: !activeRoom.locked })
        }
        onToggleBoard={() =>
          handlePatchRoom(activeRoom.id, {
            boardVisible: !(activeRoom.boardVisible ?? true),
          })
        }
      />
    );
  }

  const roomLimit = usage?.plan?.roomLimit ?? 20;
  const memberLimit = usage?.plan?.memberLimit ?? 300;
  const roomPercent = Math.min(100, Math.round((rooms.length / roomLimit) * 100));

  return (
    <div className="space-y-6">
      {/* Premium Header & Live Plan Quota Card */}
      <div className="card-clean p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0">
              <Video className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold">
                  مرکز کلاس‌های آنلاین همیار
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    status === "connected"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : status === "loading"
                      ? "bg-slate-500/10 text-[#6B7280]"
                      : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {status === "connected"
                    ? `پلن ${usage?.plan?.title || "مدرسه"} • متصل`
                    : status === "loading"
                    ? "در حال همگام‌سازی..."
                    : "خطا در اتصال"}
                </span>
                {syncWarning && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600">
                    {syncWarning}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6B7280] mt-1">
                {status === "error"
                  ? errorMsg
                  : "ساخت، قفل‌گذاری، کنترل تخته، صدور لینک اختصاصی و برگزاری زنده با زیرساخت همیار"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {!isStudentMode && (
              <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1">
                <button
                  onClick={() => setSubTab("rooms")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    subTab === "rooms"
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#6B7280]"
                  }`}
                >
                  کلاس‌ها ({rooms.length})
                </button>
                <button
                  onClick={() => setSubTab("members")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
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
              onClick={() => void refreshData(false)}
              className="p-2.5 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] hover:bg-[#EFF1F5] text-[#6B7280] cursor-pointer"
              title="بروزرسانی"
            >
              <RefreshCw
                className={`w-4 h-4 ${status === "loading" ? "animate-spin" : ""}`}
              />
            </button>

            {!isStudentMode && canCreateClass && subTab === "rooms" && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                ساخت کلاس جدید
              </button>
            )}
          </div>
        </div>

        {/* Search, Filter & Quota Strip */}
        {subTab === "rooms" && (
          <div className="pt-4 border-t border-[#E8EAEF] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-wrap flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجوی نام کلاس..."
                  className="w-full pr-9 pl-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1 text-[11px]">
                {(
                  [
                    { id: "all", label: "همه" },
                    { id: "open", label: "در حال برگزاری" },
                    { id: "ended", label: "پایان یافته" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setStateFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      stateFilter === f.id
                        ? "bg-white text-[#111827] shadow-xs"
                        : "text-[#6B7280]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {!isStudentMode && (
              <div className="flex items-center gap-4 text-xs">
                <div className="w-36 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                    <span>ظرفیت کلاس</span>
                    <span className="font-bold text-[#111827]">
                      {rooms.length}/{roomLimit}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E8EAEF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F766E] transition-all"
                      style={{ width: `${roomPercent}%` }}
                    />
                  </div>
                </div>
                <div className="text-[11px] text-[#6B7280] tabular-nums">
                  اعضا:{" "}
                  <span className="font-bold text-[#111827]">
                    {members.length}/{memberLimit}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {errorMsg && status === "connected" && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Create Room Modal */}
      {showCreateModal && !isStudentMode && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRoom}
            className="card-clean w-full max-w-lg p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-base font-extrabold">
                  ساخت کلاس آنلاین جدید
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  نوع اتاق آنلاین
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { id: "class", label: "کلاس درسی" },
                      { id: "staff_meeting", label: "جلسه کادر" },
                      { id: "custom", label: "اتاق سفارشی" },
                    ] as const
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => handleRoomTypeChange(rt.id)}
                      className={`py-2 px-3 rounded-xl border font-bold cursor-pointer ${
                        roomType === rt.id
                          ? "bg-[#0F766E]/10 border-[#0F766E] text-[#0F766E]"
                          : "bg-[#F8F9FB] border-[#E8EAEF] text-[#6B7280]"
                      }`}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {roomType === "class" && (
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      انتخاب کلاس
                    </label>
                    <select
                      value={selectedClassCode}
                      onChange={(e) => setSelectedClassCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
                    >
                      {availableClassCodes.map((code) => (
                        <option key={code} value={code}>
                          کلاس {code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className={roomType === "class" ? "" : "sm:col-span-2"}>
                  <label className="block text-xs font-semibold mb-1.5">
                    {roomType === "class"
                      ? "عنوان درس (اختیاری)"
                      : "عنوان اتاق / جلسه"}
                  </label>
                  <input
                    type="text"
                    required={roomType !== "class"}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={
                      roomType === "staff_meeting"
                        ? "مثال: جلسات کادر"
                        : roomType === "custom"
                        ? "مثال: جلسه شورای دبیران"
                        : "مثال: ریاضی ۱"
                    }
                    className="w-full px-4 py-2.5 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    زمان‌بندی شروع (اختیاری)
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={startsAtInput}
                    onChange={(e) => setStartsAtInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    مدت (دقیقه)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={480}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full px-4 py-2.5 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl tabular-nums"
                  />
                </div>
              </div>

              {roomType !== "class" && (
                <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2 text-xs">
                  <div className="font-bold text-[#111827]">
                    نقش‌های مجاز برای ورود به این اتاق:
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {(
                      [
                        { role: "admin", label: "مدیر کل" },
                        { role: "deputy", label: "معاون" },
                        { role: "teacher", label: "دبیر" },
                        { role: "student", label: "دانش‌آموز" },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.role}
                        className="inline-flex items-center gap-1.5 cursor-pointer font-semibold"
                      >
                        <input
                          type="checkbox"
                          checked={allowedRoles.includes(item.role)}
                          onChange={() => toggleAllowedRole(item.role)}
                          className="accent-[#0F766E]"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5 p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={orgAccess}
                  onChange={(e) => setOrgAccess(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                <span>محدود به اعضای مجموعه آموزشی</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={openParticipation}
                  onChange={(e) => setOpenParticipation(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                <span>دسترسی باز صدا و تصویر برای دانش‌آموزان</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E8EAEF] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {creating ? "در حال ایجاد..." : "ایجاد کلاس"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rooms Grid */}
      {subTab === "rooms" && (
        <>
          {filteredRooms.length === 0 ? (
            <div className="card-clean p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#F4F5F7] text-[#6B7280] flex items-center justify-center mx-auto">
                <Video className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">
                  {rooms.length === 0
                    ? "هنوز هیچ کلاسی ساخته نشده است"
                    : "کلاسی با این فیلتر پیدا نشد"}
                </h3>
                <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                  {isStudentMode
                    ? "به محض ایجاد کلاس توسط مدیر، از همین بخش می‌توانید وارد شوید."
                    : "روی دکمه «ساخت کلاس جدید» کلیک کنید تا کلاس آنلاین در همیار ساخته شود."}
                </p>
              </div>
              {!isStudentMode && canCreateClass && rooms.length === 0 && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  ساخت اولین کلاس
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredRooms.map((room) => {
                const isOpen = room.state === "open";
                const isEnded = room.state === "ended";
                const isBusy = patchingId === room.id;

                return (
                  <div
                    key={room.id}
                    className={`card-clean p-6 flex flex-col justify-between gap-5 border-t-4 ${
                      isOpen
                        ? "border-t-emerald-500"
                        : isEnded
                        ? "border-t-slate-400"
                        : "border-t-amber-500"
                    }`}
                  >
                    {/* Card Header */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                            isOpen
                              ? "bg-emerald-500/10 text-emerald-600"
                              : isEnded
                              ? "bg-slate-500/10 text-[#6B7280]"
                              : "bg-amber-500/10 text-amber-600"
                          }`}
                        >
                          {isOpen && (
                            <Radio className="w-3 h-3 animate-pulse" />
                          )}
                          {isOpen
                            ? "در حال برگزاری"
                            : isEnded
                            ? "پایان یافته"
                            : "زمان‌بندی شده"}
                        </span>

                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold ${
                              room.locked
                                ? "bg-amber-500/10 text-amber-600"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            {room.locked ? "قفل ورود" : "ورود آزاد"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold ${
                              room.boardVisible !== false
                                ? "bg-teal-500/10 text-[#0F766E]"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            {room.boardVisible !== false
                              ? "تخته فعال"
                              : "تخته مخفی"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-extrabold">{room.title}</h3>
                        {isBusy && (
                          <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                        )}
                      </div>
                    </div>

                    {/* Controls & Join */}
                    <div className="space-y-3 pt-4 border-t border-[#E8EAEF]">
                      {!isStudentMode && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            onClick={() =>
                              handlePatchRoom(room.id, {
                                state: isOpen ? "ended" : "open",
                              })
                            }
                            disabled={isBusy}
                            className="py-2 px-2.5 rounded-xl bg-[#F8F9FB] hover:bg-[#EFF1F5] border border-[#E8EAEF] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            {isOpen ? "پایان" : "شروع"}
                          </button>

                          <button
                            onClick={() =>
                              handlePatchRoom(room.id, { locked: !room.locked })
                            }
                            disabled={isBusy}
                            className="py-2 px-2.5 rounded-xl bg-[#F8F9FB] hover:bg-[#EFF1F5] border border-[#E8EAEF] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {room.locked ? (
                              <Unlock className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            {room.locked ? "باز کردن" : "قفل"}
                          </button>

                          <button
                            onClick={() =>
                              handlePatchRoom(room.id, {
                                boardVisible: !(room.boardVisible ?? true),
                              })
                            }
                            disabled={isBusy}
                            className="py-2 px-2.5 rounded-xl bg-[#F8F9FB] hover:bg-[#EFF1F5] border border-[#E8EAEF] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Presentation className="w-3.5 h-3.5" />
                            تخته
                          </button>

                          <button
                            onClick={() =>
                              setLinkManagerRoomId((prev) =>
                                prev === room.id ? null : room.id
                              )
                            }
                            className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                              linkManagerRoomId === room.id
                                ? "bg-[#0F766E]/10 border-[#0F766E]/30 text-[#0F766E]"
                                : "bg-[#F8F9FB] hover:bg-[#EFF1F5] border-[#E8EAEF]"
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            لینک
                          </button>
                        </div>
                      )}

                      {/* Classroom Link Control Drawer */}
                      {!isStudentMode && linkManagerRoomId === room.id && (
                        <div className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-3 text-xs">
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={linkRole}
                              onChange={(e) =>
                                setLinkRole(
                                  e.target.value as "attendee" | "host"
                                )
                              }
                              className="px-2.5 py-2 rounded-xl bg-white border border-[#E8EAEF] font-medium"
                            >
                              <option value="attendee">لینک دانش‌آموز</option>
                              <option value="host">لینک دبیر (میزبان)</option>
                            </select>

                            <select
                              value={linkTtl}
                              onChange={(e) =>
                                setLinkTtl(Number(e.target.value))
                              }
                              className="px-2.5 py-2 rounded-xl bg-white border border-[#E8EAEF] font-medium"
                            >
                              <option value={300}>اعتبار ۵ دقیقه</option>
                              <option value={900}>اعتبار ۱۵ دقیقه</option>
                              <option value={1800}>اعتبار ۳۰ دقیقه</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleGenerateShareLink(room)}
                            disabled={joiningId === room.id}
                            className="w-full py-2 rounded-xl bg-[#111827] text-white font-bold cursor-pointer disabled:opacity-60"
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
                                className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-[#E8EAEF] font-mono text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyLink(
                                    room.id,
                                    generatedLinks[room.id]
                                  )
                                }
                                className="p-2 rounded-xl bg-[#0F766E] text-white cursor-pointer"
                                title="کپی لینک"
                              >
                                {copiedRoomId === room.id ? (
                                  <Check className="w-4 h-4" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>
                              <a
                                href={generatedLinks[room.id]}
                                target="_blank"
                                rel="noreferrer"
                                className="p-2 rounded-xl border border-[#E8EAEF] bg-white"
                                title="باز کردن لینک"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() =>
                            handleJoinRoom(
                              room,
                              isStudentMode ? "attendee" : "host"
                            )
                          }
                          disabled={joiningId === room.id || !canAccessClassroom}
                          className="flex-1 min-w-[160px] py-3 px-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                        >
                          {joiningId === room.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : isGhostMode ? (
                            <Ghost className="w-4 h-4" />
                          ) : (
                            <Video className="w-4 h-4" />
                          )}
                          {!canAccessClassroom
                            ? "دسترسی ورود به کلاس غیرفعال است"
                            : joiningId === room.id
                            ? "در حال اتصال به کلاس..."
                            : isGhostMode
                            ? "ورود نامرئی (حالت روح)"
                            : isStudentMode
                            ? "ورود به کلاس آنلاین"
                            : "ورود به کلاس (میزبان / دبیر)"}
                        </button>
                        {!isStudentMode && !isGhostMode && canAccessClassroom && (
                          <button
                            type="button"
                            onClick={() => handleJoinRoom(room, "host", true)}
                            disabled={joiningId === room.id}
                            className={`px-3 py-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 border ${
                              streamQuality !== "standard"
                                ? "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500"
                                : "bg-[#F8F9FB] hover:bg-[#EFF1F5] text-[#111827] border-[#E8EAEF]"
                            }`}
                            title="ورود با موتور بومی LiveKit و کیفیت انتخابی"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {streamQuality === "ultra"
                                ? "پخش Full HD"
                                : streamQuality === "high"
                                ? "پخش HD"
                                : "حالت بومی"}
                            </span>
                          </button>
                        )}
                        {!isStudentMode && canDeleteClass && (
                          <button
                            type="button"
                            disabled={deletingRoomId === room.id}
                            onClick={() => handleDeleteRoom(room.id)}
                            className={`px-3 py-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 ${
                              confirmDeleteRoomId === room.id
                                ? "bg-rose-600 text-white"
                                : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                            }`}
                            title="حذف اتاق آنلاین"
                          >
                            {deletingRoomId === room.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                            {confirmDeleteRoomId === room.id && "تایید حذف"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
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
              <label className="block text-xs font-semibold mb-1.5">
                نام عضو جدید
              </label>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="مثال: استاد شریفی"
                className="w-full px-3.5 py-2.5 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                شماره موبایل
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                placeholder="09120000000"
                className="w-full px-3.5 py-2.5 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono"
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
              <h3 className="text-sm font-bold">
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
                    <span className="font-bold text-sm">{m.name}</span>
                    <span className="block text-[#6B7280] mt-0.5">
                      نقش: {m.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        m.status === "active"
                          ? "bg-emerald-500/10 text-emerald-600"
                          : "bg-rose-500/10 text-rose-600"
                      }`}
                    >
                      {m.status === "active" ? "فعال" : "معلق"}
                    </span>
                    {m.role !== "owner" && (
                      <button
                        onClick={() => handleToggleMemberStatus(m)}
                        className="px-3 py-1.5 rounded-xl border border-[#E8EAEF] hover:bg-[#F4F5F7] font-semibold cursor-pointer"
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
