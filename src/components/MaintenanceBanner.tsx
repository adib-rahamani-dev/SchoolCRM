"use client";

import React, { useEffect, useState } from "react";
import { Wrench, Clock } from "lucide-react";
import type { MaintenanceModeConfig } from "@/types/crm";

interface MaintenanceBannerProps {
  maintenanceMode: MaintenanceModeConfig | null | undefined;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "۰۰:۰۰:۰۰";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  const timeStr = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  const faDigits = (s: string) =>
    s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)] ?? d);

  if (days > 0) {
    return faDigits(`${days} روز و ${timeStr}`);
  }
  return faDigits(timeStr);
}

export function MaintenanceBanner({ maintenanceMode }: MaintenanceBannerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!maintenanceMode?.enabled || !maintenanceMode.endsAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [maintenanceMode?.enabled, maintenanceMode?.endsAt]);

  if (!maintenanceMode?.enabled) return null;

  const endsAtMs = maintenanceMode.endsAt
    ? new Date(maintenanceMode.endsAt).getTime()
    : null;
  const remainingMs =
    endsAtMs && !Number.isNaN(endsAtMs) ? Math.max(0, endsAtMs - nowMs) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-gradient-to-l from-amber-500 via-amber-600 to-orange-600 text-white px-4 py-2.5 shadow-sm z-40 no-print"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Wrench className="w-3.5 h-3.5 animate-pulse" />
          </span>
          <div className="min-w-0">
            <span className="font-extrabold ml-2">حالت بروزرسانی سامانه:</span>
            <span className="font-medium text-white/95 break-words">
              {maintenanceMode.message}
            </span>
          </div>
        </div>

        {remainingMs !== null && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-black/25 backdrop-blur-sm font-mono font-bold tabular-nums shrink-0">
            <Clock className="w-3.5 h-3.5 text-amber-100" />
            <span className="text-[11px] text-amber-100">زمان باقی‌مانده:</span>
            <span dir="ltr" className="text-xs tracking-wider">
              {formatRemaining(remainingMs)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
