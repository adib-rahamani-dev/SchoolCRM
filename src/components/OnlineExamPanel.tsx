"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Lock,
  Play,
  AlertTriangle,
} from "lucide-react";
import type { OnlineExam } from "@/types/crm";

interface OnlineExamPanelProps {
  exams: OnlineExam[];
  studentId?: string;
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

interface ExamResult {
  earnedPoints: number;
  totalPoints: number;
  correctCount: number;
  totalQuestions: number;
  tabSwitchCount: number;
  flaggedForReview: boolean;
}

export function OnlineExamPanel({
  exams,
  studentId = "std-1",
  onAuditLog,
}: OnlineExamPanelProps) {
  const [activeExam, setActiveExam] = useState<OnlineExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [cheatWarning, setCheatWarning] = useState<string | null>(null);

  const startExam = (exam: OnlineExam) => {
    setActiveExam(exam);
    setAnswers({});
    setSecondsLeft(exam.durationMinutes * 60);
    setTabSwitchCount(0);
    setResult(null);
    setCheatWarning(null);
    onAuditLog("شروع آزمون آنلاین", `آزمون «${exam.title}» با قفل ضدتقلب آغاز شد.`, "info");
  };

  // Anti-Cheat: Detect tab switch / window blur while exam is running
  useEffect(() => {
    if (!activeExam || result) return;

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          setCheatWarning(
            `هشدار امنیتی: خروج از صفحه آزمون ثبت شد! (تعداد اخطار: ${next})`
          );
          onAuditLog(
            "تشخیص خروج از صفحه آزمون",
            `تغییر تب در آزمون «${activeExam.title}» — اخطار شماره ${next}`,
            next >= 3 ? "critical" : "warning"
          );
          return next;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [activeExam, result, onAuditLog]);

  // Countdown Timer
  useEffect(() => {
    if (!activeExam || result || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam, result, secondsLeft]);

  const handleSubmitExam = async () => {
    if (!activeExam || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: activeExam.id,
          studentId,
          answers,
          tabSwitchCount,
          durationSeconds: activeExam.durationMinutes * 60 - secondsLeft,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
        onAuditLog(
          "ثبت و تصحیح آزمون آنلاین",
          `نمره ${data.earnedPoints} از ${data.totalPoints} برای «${activeExam.title}» ثبت شد.`,
          data.flaggedForReview ? "warning" : "info"
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (activeExam) {
    return (
      <div
        className="space-y-5 select-none"
        onCopy={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Exam Top Security Bar */}
        <div className="bg-[#141B24] text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold">{activeExam.title}</h2>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              کپی متن، کلیک راست و تغییر تب صفحه تحت پایش سامانه ضدهک است.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-xs px-3 py-1.5 rounded-lg bg-white/10 font-mono tabular-nums">
              خروج از صفحه: {tabSwitchCount}
            </div>
            <div className="text-sm font-bold px-3.5 py-1.5 rounded-lg bg-[#0F6E5C] font-mono tabular-nums inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>
          </div>
        </div>

        {cheatWarning && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {cheatWarning}
          </div>
        )}

        {result ? (
          <div className="bg-white border border-[#E4E2DA] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E4E2DA] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#141B24]">
                    آزمون با موفقیت ثبت و تصحیح شد
                  </h3>
                  <p className="text-xs text-[#5A6577]">
                    تصحیح در سرور انجام شد و نتیجه در کارنامه موقت قرار گرفت.
                  </p>
                </div>
              </div>
              <div className="text-left">
                <span className="text-2xl font-extrabold text-[#0F6E5C] tabular-nums">
                  {result.earnedPoints} / {result.totalPoints}
                </span>
                <p className="text-xs text-[#5A6577] tabular-nums">
                  {result.correctCount} پاسخ صحیح از {result.totalQuestions} سوال
                </p>
              </div>
            </div>

            {result.flaggedForReview && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                به دلیل ثبت {result.tabSwitchCount} بار خروج از صفحه آزمون، برگه
                جهت بررسی نهایی دبیر علامت‌گذاری شد.
              </div>
            )}

            <button
              onClick={() => setActiveExam(null)}
              className="px-4 py-2 rounded-lg bg-[#141B24] text-white text-xs font-semibold cursor-pointer"
            >
              بازگشت به لیست آزمون‌ها
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {activeExam.questions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white border border-[#E4E2DA] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F6E5C]">
                    سوال {idx + 1}
                  </span>
                  <span className="text-xs text-[#5A6577] tabular-nums">
                    {q.points} نمره
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#141B24] leading-relaxed">
                  {q.prompt}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                        className={`p-3 rounded-lg border text-right text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "border-[#0F6E5C] bg-[#0F6E5C]/10 text-[#0F6E5C] font-bold"
                            : "border-[#E4E2DA] bg-[#F9F8F5] hover:bg-[#EFEDE6] text-[#141B24]"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="px-4 py-2.5 rounded-lg border border-[#E4E2DA] bg-white text-xs font-medium text-[#5A6577] cursor-pointer"
              >
                انصراف و بازگشت
              </button>
              <button
                type="button"
                onClick={handleSubmitExam}
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {submitting ? "در حال تصحیح امن..." : "پایان آزمون و ثبت نهایی"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#141B24]">
            سامانه آزمون آنلاین ضدتقلب
          </h2>
          <p className="text-xs text-[#5A6577] mt-0.5">
            تصحیح سمت سرور، تشخیص خروج از صفحه، غیرفعال‌سازی کپی و ثبت دقیق زمان پاسخ‌دهی
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          موتور Anti-Cheat فعال
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {exams.map((exam) => (
          <div
            key={exam.id}
            className="bg-white border border-[#E4E2DA] rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-semibold ${
                    exam.status === "active"
                      ? "bg-emerald-50 text-emerald-700"
                      : exam.status === "upcoming"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {exam.status === "active"
                    ? "در حال برگزاری"
                    : exam.status === "upcoming"
                    ? "آینده"
                    : "پایان یافته"}
                </span>
                {exam.antiCheatStrict && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#5A6577]">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#0F6E5C]" />
                    حفاظت ضدهک
                  </span>
                )}
              </div>

              <h3 className="text-sm font-bold text-[#141B24]">{exam.title}</h3>
              <p className="text-xs text-[#5A6577]">
                درس: {exam.subject} • کلاس: {exam.className} • دبیر: {exam.teacherName}
              </p>
            </div>

            <div className="pt-3 border-t border-[#E4E2DA] flex items-center justify-between text-xs">
              <span className="text-[#5A6577] tabular-nums">
                {exam.durationMinutes} دقیقه • {exam.totalPoints} نمره
              </span>
              {exam.status === "active" && exam.questions.length > 0 ? (
                <button
                  onClick={() => startExam(exam)}
                  className="px-3.5 py-2 rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  شروع آزمون
                </button>
              ) : (
                <span className="text-xs text-[#8A94A6]">
                  {exam.averageScore
                    ? `میانگین کلاس: ${exam.averageScore}`
                    : exam.date}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
