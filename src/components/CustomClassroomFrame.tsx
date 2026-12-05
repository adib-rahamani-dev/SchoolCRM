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
} from "lucide-react";
import type { HamyarRoom } from "@/components/OnlineClassPanel";

interface CustomClassroomFrameProps {
  room: HamyarRoom;
  embedUrl: string;
  participantId: string;
  participantName: string;
  isStudentMode: boolean;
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
  const recordIdRef = useRef<string | null>(null);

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

    // Listen to fullscreen requests posted from inside the Hamyar classroom iframe
    const onMessage = (event: MessageEvent) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        event.data.type === "hamyar:fullscreen"
      ) {
        const wantActive = Boolean(event.data.active);
        setTheaterFullscreen(wantActive);
        if (!wantActive && document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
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

  // Automatically record classroom entry & exit (including tab close)
  useEffect(() => {
    let active = true;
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
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.record?.id) {
          recordIdRef.current = d.record.id;
        }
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
        }),
      }).catch(() => {});
    }, 20000);

    window.addEventListener("beforeunload", sendExitBeacon);
    return () => {
      active = false;
      clearInterval(heartbeatTimer);
      window.removeEventListener("beforeunload", sendExitBeacon);
    };
  }, [room.id, room.title, participantId, participantName, isStudentMode]);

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

        {/* Streamlined Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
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

      {/* Full-Height Responsive Classroom Iframe (no aspect-video clipping) */}
      <div className="relative flex-1 min-h-0 w-full bg-[#0B0F17]">
        <iframe
          key={iframeKey}
          src={embedUrl}
          title={room.title}
          className="absolute inset-0 w-full h-full border-0"
          allow="camera; microphone; display-capture; fullscreen; autoplay; clipboard-write"
          allowFullScreen
        />
      </div>
    </div>
  );
}
