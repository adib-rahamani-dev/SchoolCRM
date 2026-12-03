"use client";

import React, { useEffect, useRef, useState } from "react";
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [iframeKey, setIframeKey] = useState(0);
  const recordIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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
          new Blob([payload], { type: "application/json" })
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

  const handleToggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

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
      className="card-clean overflow-hidden flex flex-col bg-[#0B0F17] border border-[#232D3F]"
    >
      {/* Custom Branded SchoolCRM Classroom Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-[#E8EAEF] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-extrabold text-[#111827]">
                {room.title}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[11px] font-bold">
                <Radio className="w-3 h-3 animate-pulse" />
                کلاس زنده
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#6B7280] mt-0.5">
              <span>{participantName}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                رسانه روی سرور همیار
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3 h-3" />
                {formatDuration(elapsedSeconds)}
              </span>
            </div>
          </div>
        </div>

        {/* Custom Classroom Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isStudentMode && onToggleLock && (
            <button
              onClick={onToggleLock}
              className="px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
              title="قفل/باز کردن کلاس"
            >
              {room.locked ? (
                <Unlock className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {room.locked ? "باز کردن" : "قفل کلاس"}
              </span>
            </button>
          )}

          {!isStudentMode && onToggleBoard && (
            <button
              onClick={onToggleBoard}
              className="px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
              title="تغییر وضعیت تخته"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span className="hidden md:inline">تخته</span>
            </button>
          )}

          <button
            onClick={handleCopyInvite}
            className="px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
            title="کپی لینک ورود"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">
              {copied ? "کپی شد" : "کپی لینک"}
            </span>
          </button>

          <button
            onClick={() => {
              setIframeKey((k) => k + 1);
              onRefreshEmbed();
            }}
            className="p-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827] cursor-pointer"
            title="اتصال مجدد"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={handleToggleFullscreen}
            className="p-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827] cursor-pointer"
            title="تمام‌صفحه"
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
            className="p-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827]"
            title="باز کردن در تب جدید"
          >
            <ExternalLink className="w-4 h-4" />
          </a>

          <button
            onClick={handleExitClick}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            خروج
          </button>
        </div>
      </div>

      {/* Hamyar SFU / Media Iframe */}
      <div className="relative w-full aspect-video min-h-[480px] bg-[#0B0F17]">
        <iframe
          key={iframeKey}
          src={embedUrl}
          title={room.title}
          className="w-full h-full border-0"
          allow="camera; microphone; display-capture; fullscreen; autoplay"
        />
      </div>
    </div>
  );
}
