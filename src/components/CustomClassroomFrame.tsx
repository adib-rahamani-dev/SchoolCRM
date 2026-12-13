"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  GraduationCap,
  Radio,
  Lock,
  Unlock,
  Presentation,
  Maximize2,
  Minimize2,
  RefreshCw,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  Clock,
  ShieldCheck,
  Users,
  MessageSquare,
  Pin,
  PinOff,
  Send,
  X,
  Megaphone,
  Mail,
} from "lucide-react";
import type { HamyarRoom } from "@/components/OnlineClassPanel";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import type { ChatMessageColor, RoomChatMessage } from "@/types/crm";
import { CHAT_COLOR_OPTIONS, getChatColorStyle } from "@/lib/chatColors";
import { getClientHintPingMs, getPingBadgeStyle } from "@/lib/netQuality";
import { AttendanceVerificationPrompt } from "@/components/AttendanceVerificationPrompt";

interface CustomClassroomFrameProps {
  room: HamyarRoom;
  embedUrl: string;
  participantId: string;
  participantName: string;
  isStudentMode: boolean;
  isGhostMode?: boolean;
  checkIntervalMinutes?: number;
  onSendBroadcast?: () => void;
  onSendLetterTo?: (person: { id: string; name: string }) => void;
  onExit: () => void;
  onRefreshEmbed: () => void;
  onToggleLock?: () => void;
  onToggleBoard?: () => void;
}

export function CustomClassroomFrame({
  room,
  embedUrl,
  participantId,
  participantName,
  isStudentMode,
  isGhostMode = false,
  checkIntervalMinutes = 10,
  onSendBroadcast,
  onSendLetterTo,
  onExit,
  onRefreshEmbed,
  onToggleLock,
  onToggleBoard,
}: CustomClassroomFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [theaterFullscreen, setTheaterFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [iframeKey, setIframeKey] = useState(0);
  const [liveAttendees, setLiveAttendees] = useState<LiveAttendanceRecord[]>(
    []
  );
  const [showAttendees, setShowAttendees] = useState(false);
  const [showRoomChat, setShowRoomChat] = useState(false);
  const [roomMessages, setRoomMessages] = useState<RoomChatMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<RoomChatMessage | null>(
    null
  );
  const [chatText, setChatText] = useState("");
  const [chatColor, setChatColor] = useState<ChatMessageColor>("default");
  const [pinNext, setPinNext] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const recordIdRef = useRef<string | null>(null);
  const lastPingMsRef = useRef<number | undefined>(undefined);

  const isFullscreen = nativeFullscreen || theaterFullscreen;

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync native Fullscreen API state + Escape key for Theater Fullscreen
  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const active = Boolean(
        document.fullscreenElement || doc.webkitFullscreenElement,
      );
      setNativeFullscreen(active);
      if (!active) {
        setTheaterFullscreen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && theaterFullscreen) {
        setTheaterFullscreen(false);
      }
    };

    // Listen to fullscreen, exit, and attendance-updated requests posted from inside the Hamyar classroom iframe
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://class.redt.pro") return;
      if (!event.data || typeof event.data !== "object") return;
      if (event.data.type === "hamyar:fullscreen") {
        const wantActive = Boolean(event.data.active);
        setTheaterFullscreen(wantActive);
        if (!wantActive && document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
      } else if (event.data.type === "hamyar:exit") {
        setTheaterFullscreen(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        window.dispatchEvent(new CustomEvent("schoolcrm:classroom-exit", { detail: event.data }));
      } else if (event.data.type === "hamyar:attendance-updated") {
        window.dispatchEvent(new CustomEvent("schoolcrm:attendance-updated", { detail: event.data }));
      }
    };

    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("message", onMessage);
    };
  }, [theaterFullscreen]);

  // Lock body scroll while in Theater Fullscreen so mobile never double-scrolls
  useEffect(() => {
    if (!theaterFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [theaterFullscreen]);

  useEffect(() => {
    let active = true;
    const loadAttendees = () => {
      fetch(`/api/attendance/live?roomId=${encodeURIComponent(room.id)}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((d) => {
          if (active && d.ok && Array.isArray(d.records)) {
            setLiveAttendees(
              (d.records as LiveAttendanceRecord[]).filter(
                (rec) => rec.status === "in_class"
              )
            );
          }
        })
        .catch(() => {});
    };
    loadAttendees();
    const timer = setInterval(loadAttendees, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [room.id]);

  useEffect(() => {
    let active = true;
    const loadRoomChat = () => {
      fetch(`/api/crm/room-chat?roomId=${encodeURIComponent(room.id)}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((d) => {
          if (!active || !d.ok) return;
          setRoomMessages(d.messages || []);
          setPinnedMessage(d.pinnedMessage || null);
        })
        .catch(() => {});
    };
    loadRoomChat();
    const timer = setInterval(loadRoomChat, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [room.id]);

  const handleSendRoomChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await fetch("/api/crm/room-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          roomId: room.id,
          text: chatText.trim(),
          color: chatColor,
          pinNow: !isStudentMode && pinNext,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setRoomMessages(data.messages || []);
        setPinnedMessage(data.pinnedMessage || null);
        setChatText("");
        setPinNext(false);
      }
    } finally {
      setSendingChat(false);
    }
  };

  const handlePinRoomMsg = async (msg: RoomChatMessage) => {
    if (isStudentMode) return;
    const res = await fetch("/api/crm/room-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "pin",
        roomId: room.id,
        message: {
          id: msg.id,
          sender: msg.sender,
          text: msg.text,
          color: msg.color,
          time: msg.time,
        },
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setPinnedMessage(data.pinnedMessage || null);
    }
  };

  const handleUnpinRoomMsg = async () => {
    if (isStudentMode) return;
    const res = await fetch("/api/crm/room-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unpin", roomId: room.id }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setPinnedMessage(null);
    }
  };

  // Automatically record classroom entry & exit (skipped in Ghost Mode)
  useEffect(() => {
    if (isGhostMode) return;
    let active = true;
    const pingStart = performance.now();
    fetch("/api/attendance/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enter",
        roomId: room.id,
        roomTitle: room.title,
        participantId,
        participantName,
        role: isStudentMode ? "student" : "host",
        pingMs: getClientHintPingMs(),
        online: typeof navigator !== "undefined" ? navigator.onLine : true,
        tabVisible:
          typeof document !== "undefined"
            ? document.visibilityState === "visible"
            : true,
        hamyarStatus: room.state || "open",
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.record?.id) {
          recordIdRef.current = d.record.id;
        }
        const rtt = Math.round(performance.now() - pingStart);
        lastPingMsRef.current = getClientHintPingMs() ?? rtt;
      })
      .catch(() => {});

    const sendExitBeacon = () => {
      const payload = JSON.stringify({
        action: "exit",
        recordId: recordIdRef.current || undefined,
        roomId: room.id,
        roomTitle: room.title,
        participantId,
        participantName,
        role: isStudentMode ? "student" : "host",
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(
          "/api/attendance/live",
          new Blob([payload], { type: "application/json" }),
        );
      }
    };

    const heartbeatTimer = setInterval(() => {
      const hbStart = performance.now();
      fetch("/api/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "heartbeat",
          recordId: recordIdRef.current || undefined,
          roomId: room.id,
          roomTitle: room.title,
          participantId,
          participantName,
          role: isStudentMode ? "student" : "host",
          pingMs: lastPingMsRef.current ?? getClientHintPingMs(),
          rttMs: lastPingMsRef.current,
          online: typeof navigator !== "undefined" ? navigator.onLine : true,
          tabVisible:
            typeof document !== "undefined"
              ? document.visibilityState === "visible"
              : true,
          hamyarStatus: room.state || "open",
        }),
      })
        .then(() => {
          const rtt = Math.round(performance.now() - hbStart);
          lastPingMsRef.current = rtt;
        })
        .catch(() => {});
    }, 10000);

    window.addEventListener("beforeunload", sendExitBeacon);
    return () => {
      active = false;
      clearInterval(heartbeatTimer);
      window.removeEventListener("beforeunload", sendExitBeacon);
    };
  }, [room.id, room.title, room.state, participantId, participantName, isStudentMode, isGhostMode]);

  const handleExitClick = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    setTheaterFullscreen(false);
    try {
      await fetch("/api/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "exit",
          recordId: recordIdRef.current || undefined,
          roomId: room.id,
          roomTitle: room.title,
          participantId,
          participantName,
          role: isStudentMode ? "student" : "host",
        }),
      });
    } catch {
      // Ignore exit log error
    }
    onExit();
  };

  const formatDuration = (total: number) => {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const el = containerRef.current as
      | (HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        })
      | null;

    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore
      }
      setNativeFullscreen(false);
      setTheaterFullscreen(false);
      return;
    }

    if (theaterFullscreen) {
      setTheaterFullscreen(false);
      return;
    }

    let enteredNative = false;
    if (el) {
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          enteredNative = true;
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
          enteredNative = true;
        }
      } catch {
        enteredNative = false;
      }
    }

    if (!enteredNative) {
      setTheaterFullscreen(true);
    }
  }, [theaterFullscreen]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(embedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] w-screen h-[100dvh] flex flex-col bg-[#0B0F17] overflow-hidden"
          : "w-full h-[calc(100dvh-110px)] sm:h-[calc(100dvh-130px)] min-h-[520px] rounded-2xl overflow-hidden flex flex-col bg-[#0B0F17] border border-[#232D3F] shadow-lg"
      }
    >
      {/* Compact, Clean Classroom Header (auto-streamlined on mobile & fullscreen) */}
      <div
        className={`px-3 sm:px-4 ${
          isFullscreen ? "py-2 bg-[#0F172A] text-white border-b border-white/10" : "py-2.5 bg-white text-[#111827] border-b border-[#E8EAEF]"
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-extrabold truncate">
                {room.title}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10.5px] font-bold shrink-0">
                <Radio className="w-3 h-3 animate-pulse" />
                <span className="hidden xs:inline">زنده</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0 ${
                  isFullscreen ? "text-slate-300" : "text-[#6B7280]"
                }`}
              >
                <Clock className="w-3 h-3" />
                {formatDuration(elapsedSeconds)}
              </span>
            </div>
            <div
              className={`hidden md:flex items-center gap-2 text-[11px] mt-0.5 ${
                isFullscreen ? "text-slate-400" : "text-[#6B7280]"
              }`}
            >
              <span className="truncate">{participantName}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                <ShieldCheck className="w-3 h-3" />
                اتصال امن کلاس آنلاین
              </span>
            </div>
          </div>
        </div>

        {/* Streamlined Controls + Chat & Attendees */}
        <div className="flex items-center gap-1.5 shrink-0 relative">
          <button
            type="button"
            onClick={() => setShowRoomChat((v) => !v)}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              showRoomChat
                ? "bg-[#0F766E] text-white"
                : isFullscreen
                  ? "bg-white/10 hover:bg-white/15 text-white"
                  : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            }`}
            title="گفتگوی رنگی و پیام پین‌شده مدرسه‌یار"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">گفتگو و پین ({roomMessages.length})</span>
            <span className="sm:hidden tabular-nums">{roomMessages.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAttendees((v) => !v)}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              isFullscreen
                ? "bg-white/10 hover:bg-white/15 text-emerald-300"
                : "bg-[#0F766E]/10 text-[#0F766E]"
            }`}
            title="مشاهده کاربران حاضر در کلاس"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">حاضرین ({liveAttendees.length})</span>
            <span className="sm:hidden tabular-nums">{liveAttendees.length}</span>
          </button>

          {showAttendees && (
            <div className="absolute left-0 top-10 z-30 w-64 card-clean p-3 space-y-2 text-xs shadow-xl text-[#111827]">
              <div className="font-bold text-[#111827] border-b border-[#E8EAEF] pb-2 flex items-center justify-between">
                <span>حاضرین آنلاین کلاس</span>
                <span className="text-[#0F766E] tabular-nums">
                  {liveAttendees.length} نفر
                </span>
              </div>
              {liveAttendees.length === 0 ? (
                <p className="text-[#6B7280] py-2 text-center">
                  فهرست حاضرین در حال همگام‌سازی است...
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {liveAttendees.map((att) => {
                    const pingBadge = getPingBadgeStyle(att.pingMs);
                    return (
                      <div
                        key={att.id}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F8F9FB] flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold truncate">
                          {att.participantName}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {pingBadge && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold tabular-nums ${pingBadge.className}`}
                              dir="ltr"
                              title="پینگ اینترنت"
                            >
                              {pingBadge.label}
                            </span>
                          )}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 font-bold">
                            {att.role === "host" ? "میزبان" : "حاضر"}
                          </span>
                          {!isStudentMode && onSendLetterTo && (
                            <button
                              type="button"
                              onClick={() =>
                                onSendLetterTo({
                                  id: att.participantId,
                                  name: att.participantName,
                                })
                              }
                              className="p-1 rounded bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 cursor-pointer"
                              title="ارسال نامه فوری"
                            >
                              <Mail className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {!isStudentMode && onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                isFullscreen
                  ? "bg-white/10 hover:bg-white/15 text-white"
                  : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
              }`}
              title={room.locked ? "باز کردن قفل کلاس" : "قفل کردن کلاس"}
            >
              {room.locked ? (
                <Unlock className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span className="hidden lg:inline">
                {room.locked ? "باز کردن قفل" : "قفل کلاس"}
              </span>
            </button>
          )}

          {!isStudentMode && onToggleBoard && (
            <button
              type="button"
              onClick={onToggleBoard}
              className={`hidden sm:inline-flex h-8 px-2.5 rounded-lg text-xs font-semibold items-center gap-1.5 cursor-pointer ${
                isFullscreen
                  ? "bg-white/10 hover:bg-white/15 text-white"
                  : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
              }`}
              title="نمایش یا مخفی‌کردن تخته"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">تخته</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyInvite}
            className={`hidden sm:inline-flex h-8 px-2.5 rounded-lg text-xs font-semibold items-center gap-1.5 cursor-pointer ${
              isFullscreen
                ? "bg-white/10 hover:bg-white/15 text-white"
                : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            }`}
            title="کپی لینک کلاس"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline">
              {copied ? "کپی شد" : "کپی لینک"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIframeKey((k) => k + 1);
              onRefreshEmbed();
            }}
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              isFullscreen
                ? "bg-white/10 hover:bg-white/15 text-white"
                : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            }`}
            title="بارگذاری مجدد کلاس"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              isFullscreen
                ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            }`}
            title={isFullscreen ? "خروج از تمام‌صفحه" : "تمام‌صفحه"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <a
            href={embedUrl}
            target="_blank"
            rel="noreferrer"
            className={`hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center ${
              isFullscreen
                ? "bg-white/10 hover:bg-white/15 text-white"
                : "bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            }`}
            title="باز کردن در تب جدید"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={() => void handleExitClick()}
            className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Pinned Classroom Message Strip */}
      {pinnedMessage && (
        <div
          className={`px-4 py-2 border-b border-[#E8EAEF] flex items-center justify-between gap-3 text-xs shrink-0 ${
            getChatColorStyle(pinnedMessage.color).bubbleClass
          } bg-white`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
            <span className="font-extrabold text-[#0F766E] shrink-0">
              {pinnedMessage.sender}:
            </span>
            <span className="font-semibold text-[#111827] truncate">
              {pinnedMessage.text}
            </span>
          </div>
          {!isStudentMode && (
            <button
              type="button"
              onClick={handleUnpinRoomMsg}
              className="text-[#6B7280] hover:text-rose-600 cursor-pointer shrink-0 p-0.5"
              title="برداشتن پین"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Full-Height Responsive Classroom Iframe + Colored Chat Drawer */}
      <div className="relative flex-1 min-h-[70dvh] sm:min-h-0 w-full bg-[#0B0F17]">
        <iframe
          key={iframeKey}
          src={embedUrl}
          title={room.title}
          className="absolute inset-0 w-full h-full border-0"
          allow="camera; microphone; display-capture; fullscreen; autoplay; clipboard-read; clipboard-write"
          allowFullScreen
        />

        {showRoomChat && (
          <div className="absolute left-3 top-3 bottom-3 z-20 w-80 max-w-[calc(100%-1.5rem)] card-clean flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E8EAEF] flex items-center justify-between text-xs gap-2">
              <span className="font-extrabold inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#0F766E]" />
                گفتگوی رنگی و پین کلاس
              </span>
              <div className="flex items-center gap-1.5">
                {!isStudentMode && onSendBroadcast && (
                  <button
                    type="button"
                    onClick={onSendBroadcast}
                    className="px-2 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="ارسال پیام همگانی روی صفحه"
                  >
                    <Megaphone className="w-3 h-3" />
                    همگانی
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRoomChat(false)}
                  className="text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {pinnedMessage && (
              <div
                className={`mx-3 mt-2.5 p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                  getChatColorStyle(pinnedMessage.color).bubbleClass
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold text-[#0F766E] inline-flex items-center gap-1">
                    <Pin className="w-3 h-3" />
                    پین‌شده ({pinnedMessage.sender})
                  </div>
                  <p className="font-semibold break-words mt-0.5">
                    {pinnedMessage.text}
                  </p>
                </div>
                {!isStudentMode && (
                  <button
                    type="button"
                    onClick={handleUnpinRoomMsg}
                    className="text-[#6B7280] hover:text-rose-600 cursor-pointer p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
              {roomMessages.length === 0 ? (
                <p className="text-center text-[#6B7280] py-8">
                  هنوز پیامی ارسال نشده است.
                </p>
              ) : (
                roomMessages.map((m) => {
                  const style = getChatColorStyle(m.color);
                  const isPinned = pinnedMessage?.id === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl border ${style.bubbleClass}`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#6B7280] mb-1 gap-2">
                        <span className={`font-bold truncate ${style.senderClass}`}>
                          {m.sender}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span>{m.time}</span>
                          {!isStudentMode && (
                            <button
                              type="button"
                              onClick={() =>
                                isPinned
                                  ? handleUnpinRoomMsg()
                                  : handlePinRoomMsg(m)
                              }
                              className="p-0.5 text-[#6B7280] hover:text-[#0F766E] cursor-pointer"
                              title={isPinned ? "برداشتن پین" : "پین در بالای کلاس"}
                            >
                              {isPinned ? (
                                <PinOff className="w-3 h-3 text-[#0F766E]" />
                              ) : (
                                <Pin className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="break-words">{m.text}</p>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-3 pt-2 border-t border-[#E8EAEF] flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                {CHAT_COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setChatColor(c.key)}
                    className={`w-4 h-4 rounded-full ${c.dotClass} cursor-pointer transition-transform ${
                      chatColor === c.key
                        ? "ring-2 ring-offset-1 ring-[#0F766E] scale-110"
                        : "opacity-65 hover:opacity-100"
                    }`}
                    title={`رنگ ${c.label}`}
                  />
                ))}
              </div>
              {!isStudentMode && (
                <button
                  type="button"
                  onClick={() => setPinNext((v) => !v)}
                  className={`px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                    pinNext
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#F4F5F7] text-[#6B7280]"
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  پین شود
                </button>
              )}
            </div>

            <form
              onSubmit={handleSendRoomChat}
              className="p-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="پیام رنگی بنویسید..."
                className="flex-1 px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="p-2.5 rounded-xl bg-[#0F766E] text-white cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      <AttendanceVerificationPrompt
        enabled={isStudentMode && !isGhostMode}
        roomId={room.id}
        participantId={participantId}
        recordIdRef={recordIdRef}
        checkIntervalMinutes={checkIntervalMinutes}
      />
    </div>
  );
}
