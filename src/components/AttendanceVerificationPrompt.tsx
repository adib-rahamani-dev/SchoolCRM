"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { detectTehranPeriod } from "@/lib/tehranTime";

interface AttendanceVerificationPromptProps {
  enabled: boolean;
  roomId: string;
  participantId: string;
  recordIdRef: React.RefObject<string | null>;
  checkIntervalMinutes?: number;
}

export function AttendanceVerificationPrompt({
  enabled,
  roomId,
  participantId,
  recordIdRef,
  checkIntervalMinutes = 10,
}: AttendanceVerificationPromptProps) {
  const [promptOpen, setPromptOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const promptOpenRef = useRef(false);

  const safeIntervalMs =
    Math.min(30, Math.max(5, checkIntervalMinutes || 10)) * 60 * 1000;

  const submitVerification = useCallback(
    async (status: "confirmed" | "missed") => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const period = detectTehranPeriod()?.id ?? null;
        await fetch("/api/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_presence",
            recordId: recordIdRef.current || undefined,
            roomId,
            participantId,
            status,
            period,
          }),
        });
        setFeedbackToast(
          status === "confirmed"
            ? { ok: true, text: "حضور شما در کلاس با موفقیت تأیید شد." }
            : {
                ok: false,
                text: "زمان تأیید حضور به پایان رسید و عدم پاسخ ثبت شد.",
              }
        );
        setTimeout(() => setFeedbackToast(null), 5000);
      } catch {
        // Ignore network errors during check-in
      } finally {
        setSubmitting(false);
        promptOpenRef.current = false;
        setPromptOpen(false);
      }
    },
    [participantId, recordIdRef, roomId, submitting]
  );

  // Schedule periodic check-in every N minutes
  useEffect(() => {
    if (!enabled) return;
    const interval = setInterval(() => {
      if (promptOpenRef.current) return;
      promptOpenRef.current = true;
      setSecondsLeft(60);
      setPromptOpen(true);
    }, safeIntervalMs);

    return () => clearInterval(interval);
  }, [enabled, safeIntervalMs]);

  // 60-second countdown while prompt is open
  useEffect(() => {
    if (!promptOpen) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void submitVerification("missed");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [promptOpen, submitVerification]);

  return (
    <>
      {feedbackToast && (
        <div
          className={`fixed bottom-5 left-5 z-[80] px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold inline-flex items-center gap-2 ${
            feedbackToast.ok
              ? "bg-emerald-600 text-white border-emerald-500"
              : "bg-rose-600 text-white border-rose-500"
          }`}
        >
          {feedbackToast.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedbackToast.text}</span>
        </div>
      )}

      {promptOpen && (
        <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-sm p-6 space-y-4 text-center shadow-2xl border-2 border-[#0F766E]">
            <div className="w-12 h-12 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold">ضمانت حضور در کلاس</h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                لطفاً برای تأیید حضور فعال خود در کلاس آنلاین، دکمه زیر را فشار دهید.
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/10 text-amber-700 text-xs font-extrabold tabular-nums">
              <Clock className="w-4 h-4" />
              <span>مهلت باقی‌مانده: {secondsLeft} ثانیه</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitVerification("confirmed")}
              className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60 transition-colors"
            >
              تأیید حضور در کلاس
            </button>
          </div>
        </div>
      )}
    </>
  );
}
