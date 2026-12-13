"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpLeft,
  CheckCircle2,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  AiChatMessage,
  AiExecutedAction,
  AiQueuedMessage,
  MuseScheduleState,
} from "@/types/platform";

interface Props {
  userName: string;
  userRole: string;
}

function getRoleMeta(role: string): {
  badge: string;
  badgeClass: string;
  chips: string[];
} {
  if (role === "admin" || role === "deputy") {
    return {
      badge: "حالت مدیر کل",
      badgeClass:
        "bg-amber-500/12 text-amber-700 border-amber-500/25 dark:text-amber-300",
      chips: [
        "خلاصه وضعیت مدرسه",
        "کلاس‌های آنلاین زنده",
        "فیش‌های شهریه در انتظار",
        "دانش‌آموزان نیازمند پیگیری",
      ],
    };
  }
  if (role === "teacher") {
    return {
      badge: "حالت دبیر",
      badgeClass:
        "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
      chips: [
        "لیست کلاس‌های من",
        "تحلیل آزمون‌های کلاس",
        "گزارش حضور و غیاب کلاس",
      ],
    };
  }
  if (role === "parent") {
    return {
      badge: "حالت اولیا",
      badgeClass:
        "bg-violet-500/12 text-violet-700 border-violet-500/25 dark:text-violet-300",
      chips: ["وضعیت شهریه و اقساط", "ثبت تیکت پشتیبانی"],
    };
  }
  return {
    badge: "حالت دانش‌آموز",
    badgeClass: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
    chips: [
      "برنامه هفتگی من چیه؟",
      "وضعیت حضور و غیاب من",
      "کارنامه و معدلم چنده؟",
      "آزمون‌های پیش‌رو",
    ],
  };
}

/** Lightweight 4-point Gemini-inspired sparkle emblem */
function HamyarSparkle({
  size = 18,
  animated = false,
  className = "",
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${animated ? "hamyar-sparkle-anim" : ""} ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="50%" stopColor="#14b8a6" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <path
        d="M12 2C12.6 7.4 16.6 11.4 22 12C16.6 12.6 12.6 16.6 12 22C11.4 16.6 7.4 12.6 2 12C7.4 11.4 11.4 7.4 12 2Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

export default function FloatingAiAssistant({ userName, userRole }: Props) {
  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [pendingMessages, setPendingMessages] = useState<AiQueuedMessage[]>([]);
  const [museSchedule, setMuseSchedule] = useState<MuseScheduleState | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevMsgCountRef = useRef<number>(0);

  const roleMeta = getRoleMeta(userRole);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("schoolcrm:open-ai", onOpen);
    return () => window.removeEventListener("schoolcrm:open-ai", onOpen);
  }, []);

  // Esc key exits fullscreen first, or closes the floating drawer
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (fullscreen) {
          setFullscreen(false);
        } else {
          setOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, fullscreen]);

  const syncFromServer = useCallback(async (showSpinner = false) => {
    if (showSpinner) setSyncing(true);
    try {
      const res = await fetch("/api/v1/ai-agent/chat", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.messages)) {
        setMessages((prev) => {
          const serverMsgs = data.messages as AiChatMessage[];
          const optimistic = prev.filter(
            (m) =>
              m.id.startsWith("optimistic-") &&
              !serverMsgs.some((sm) => sm.role === m.role && sm.content === m.content)
          );
          return [...serverMsgs, ...optimistic];
        });
      }
      if (Array.isArray(data?.pendingMessages)) {
        setPendingMessages(data.pendingMessages);
        if (data.pendingMessages.length === 0) {
          setQueuedNotice(null);
        }
      }
      if (data?.museSchedule) {
        setMuseSchedule(data.museSchedule as MuseScheduleState);
      }
    } catch {
      // ignore transient network errors during background poll
    } finally {
      if (showSpinner) setSyncing(false);
    }
  }, []);

  const [docHidden, setDocHidden] = useState(
    () => typeof document !== "undefined" && document.hidden
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      setDocHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    if (!open || docHidden) return;
    void syncFromServer(false);
  }, [open, docHidden, syncFromServer]);

  useEffect(() => {
    if (!open || docHidden) return;
    // Pause polling during sleep hours (23:50-08:00 Tehran) to save server resources
    if (museSchedule && !museSchedule.isAwake) return;
    const intervalMs = pendingMessages.length > 0 ? 8000 : 20000;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void syncFromServer(false);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [open, docHidden, pendingMessages.length, museSchedule?.isAwake, syncFromServer]);

  useEffect(() => {
    if (
      scrollRef.current &&
      (messages.length > prevMsgCountRef.current || open || pendingMessages.length > 0)
    ) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, pendingMessages.length, open, loading, fullscreen]);

  // Auto-grow textarea height smoothly up to 128px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input, open, fullscreen]);

  function dispatchRefreshAndJump(action: AiExecutedAction, navigate = false) {
    window.dispatchEvent(
      new CustomEvent("schoolcrm:ai-action", {
        detail: {
          tabId: navigate ? action.tabId : undefined,
          linkUrl: navigate ? action.linkUrl : undefined,
          refreshTargets: action.refreshTargets ?? [],
        },
      })
    );
    if (navigate && action.linkUrl) {
      window.location.href = action.linkUrl;
    }
  }

  async function handleSend(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    if (!overrideText) setInput("");
    const optimisticMsg: AiChatMessage = {
      id: `optimistic-${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/ai-agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (Array.isArray(data?.messages)) {
        setMessages(data.messages);
      }
      if (Array.isArray(data?.pendingMessages)) {
        setPendingMessages(data.pendingMessages);
      }
      if (data?.queued) {
        setQueuedNotice(
          "پیام شما برای همیار ثبت شد؛ به محض آماده شدن در همین صفحه نمایش داده می‌شود."
        );
      } else {
        setQueuedNotice(null);
      }
      if (Array.isArray(data?.executedActions) && data.executedActions.length > 0) {
        for (const act of data.executedActions as AiExecutedAction[]) {
          if (act.refreshTargets && act.refreshTargets.length > 0) {
            dispatchRefreshAndJump(act, false);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmDecision(actionId: string, decision: "confirm" | "cancel") {
    if (confirmingId) return;
    setConfirmingId(actionId);
    try {
      const res = await fetch("/api/v1/ai-agent/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionId, decision }),
      });
      const data = await res.json();
      if (data?.messages) {
        setMessages(data.messages);
      }
      if (data?.executedAction) {
        dispatchRefreshAndJump(data.executedAction as AiExecutedAction, false);
      }
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleClear() {
    await fetch("/api/v1/ai-agent/chat", { method: "DELETE" });
    setMessages([]);
    setPendingMessages([]);
    setQueuedNotice(null);
  }

  const statusPill = museSchedule
    ? !museSchedule.isAwake
      ? {
          text: "🌙 حالت استراحت شبانه همیار (۲۳:۵۰ تا ۰۸:۰۰)",
          cls: "bg-slate-500/10 text-[var(--text-muted)] border-[var(--border-soft)]",
        }
      : museSchedule.isHealthy
      ? {
          text: "🟢 همیار آنلاین (پاسخ هر ۳ دقیقه)",
          cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300",
        }
      : {
          text: "🟡 همیار در انتظار بیداری بعدی",
          cls: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
        }
    : null;

  const canSend = input.trim().length > 0 && !loading;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="گفت‌وگو با همیار"
          aria-label="گفت‌وگو با همیار"
          className="group fixed bottom-20 left-4 z-40 flex items-center gap-2.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-surface)]/95 px-4 py-2.5 text-sm font-bold text-[var(--text-ink)] shadow-lg shadow-black/10 backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-primary)]/40 hover:shadow-xl active:scale-95 md:bottom-5 md:left-5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-primary)]/10">
            <HamyarSparkle size={18} animated />
          </span>
          <span className="hidden sm:inline">گفت‌وگو با همیار</span>
        </button>
      )}

      {open && (
        <div
          dir="rtl"
          className={
            fullscreen
              ? "hamyar-drawer-in fixed inset-0 z-50 flex flex-col bg-[var(--bg-canvas)]/98 text-[var(--text-ink)] backdrop-blur-2xl"
              : "hamyar-drawer-in fixed bottom-20 left-4 z-50 flex h-[620px] max-h-[84vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[24px] border border-[var(--border-soft)] bg-[var(--bg-surface)]/95 text-[var(--text-ink)] shadow-2xl shadow-black/15 backdrop-blur-xl sm:w-[420px] md:bottom-5 md:left-5"
          }
        >
          {/* Minimalist Top Header */}
          <header
            className={`border-b border-[var(--border-soft)] bg-[var(--bg-surface)]/80 backdrop-blur-md ${
              fullscreen ? "px-4 py-3 sm:px-6" : "px-4 py-3"
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 ${
                fullscreen ? "mx-auto max-w-5xl" : ""
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-subtle)]">
                  <HamyarSparkle
                    size={20}
                    animated={pendingMessages.length > 0 || loading}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold tracking-tight">
                      دستیار هوشمند همیار
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                    >
                      {roleMeta.badge}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span className="truncate">{userName}</span>
                    {fullscreen && statusPill && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusPill.cls}`}
                      >
                        {statusPill.text}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void syncFromServer(true)}
                  title="بروزرسانی پیام‌ها"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  title="پاک کردن تاریخچه"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  title={fullscreen ? "خروج از حالت تمام‌صفحه (Esc)" : "حالت تمام‌صفحه"}
                  aria-label={fullscreen ? "خروج از تمام‌صفحه" : "تمام‌صفحه"}
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)]"
                >
                  {fullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFullscreen(false);
                    setOpen(false);
                  }}
                  title="بستن"
                  aria-label="بستن دستیار همیار"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!fullscreen && statusPill && (
              <div className="mt-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${statusPill.cls}`}
                >
                  {statusPill.text}
                </span>
              </div>
            )}
          </header>

          {/* Messages / Welcome Workspace */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-5"
          >
            <div
              className={`space-y-4 ${
                fullscreen ? "mx-auto max-w-3xl py-4" : ""
              }`}
            >
              {/* Empty Welcome Hero (Google/Gemini-inspired) */}
              {messages.length === 0 && !loading && (
                <div className="hamyar-msg-enter flex flex-col items-center justify-center py-8 text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-subtle)] shadow-sm">
                    <HamyarSparkle size={30} animated />
                  </div>
                  <h2
                    className={`font-extrabold tracking-tight bg-gradient-to-l from-[var(--accent-primary)] via-teal-500 to-indigo-500 bg-clip-text text-transparent ${
                      fullscreen ? "text-2xl sm:text-3xl" : "text-lg"
                    }`}
                  >
                    سلام {userName}، امروز چطور کمکت کنم؟
                  </h2>
                  <p className="mt-1.5 max-w-sm text-xs leading-6 text-[var(--text-muted)]">
                    من «همیار» هستم؛ یکی از پیشنهادهای زیر را انتخاب کن یا سوال و دستور خودت را بنویس.
                  </p>

                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {roleMeta.chips.map((chip, idx) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={loading}
                        onClick={() => void handleSend(chip)}
                        style={{ animationDelay: `${idx * 45}ms` }}
                        className="hamyar-msg-enter rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-ink)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent-primary)]/40 hover:bg-[var(--bg-surface)] hover:shadow-sm disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message List */}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`hamyar-msg-enter flex flex-col gap-2 ${
                    m.role === "user" ? "items-start" : "items-end"
                  }`}
                >
                  {m.role === "user" ? (
                    <div
                      className={`max-w-[85%] rounded-[22px] rounded-tr-md bg-[var(--accent-primary)] px-4 py-2.5 text-white shadow-sm ${
                        fullscreen ? "text-sm leading-7" : "text-xs leading-6"
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    </div>
                  ) : (
                    <div
                      className={`flex max-w-[92%] items-start gap-2.5 ${
                        fullscreen ? "w-full max-w-full" : ""
                      }`}
                    >
                      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)]">
                        <HamyarSparkle size={15} />
                      </div>
                      <div
                        className={`flex-1 rounded-[22px] rounded-tl-md border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-4 py-3 text-[var(--text-ink)] ${
                          fullscreen ? "text-sm leading-7" : "text-xs leading-6"
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      </div>
                    </div>
                  )}

                  {/* Inline Action Result Cards */}
                  {m.executedActions && m.executedActions.length > 0 && (
                    <div className="w-[90%] space-y-1.5 pr-9">
                      {m.executedActions.map((act, idx) => (
                        <div
                          key={`${m.id}-act-${idx}`}
                          className="hamyar-msg-enter flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-[11px] text-emerald-900 dark:text-emerald-200"
                        >
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <div>
                              <div className="font-bold">انجام شد: {act.title}</div>
                              <div className="text-[10px] opacity-85">{act.summary}</div>
                            </div>
                          </div>
                          {(act.linkUrl || act.tabId) && (
                            <button
                              type="button"
                              onClick={() => dispatchRefreshAndJump(act, true)}
                              className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-emerald-700"
                            >
                              <span>مشاهده</span>
                              <ArrowUpLeft className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline Sensitive Action Confirmation Card */}
                  {m.pendingAction && (
                    <div className="hamyar-msg-enter w-[90%] rounded-2xl border border-amber-500/35 bg-amber-500/8 p-3.5 text-[11px] text-amber-950 dark:text-amber-100">
                      <div className="mb-1.5 flex items-center gap-1.5 font-bold">
                        <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <span>نیازمند تأیید مستقیم: {m.pendingAction.title}</span>
                      </div>
                      <p className="mb-3 leading-5 opacity-90">
                        {m.pendingAction.impactWarning}
                      </p>
                      {m.pendingAction.status === "confirmed" ? (
                        <div className="flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و اجرا شد</span>
                        </div>
                      ) : m.pendingAction.status === "cancelled" ? (
                        <div className="flex items-center gap-1 font-bold text-[var(--text-muted)]">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>لغو شد</span>
                        </div>
                      ) : Date.now() > m.pendingAction.expiresAt ? (
                        <div className="flex items-center gap-1 font-bold text-rose-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>منقضی شده است</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={confirmingId === m.pendingAction.actionId}
                            onClick={() =>
                              void handleConfirmDecision(
                                m.pendingAction!.actionId,
                                "confirm"
                              )
                            }
                            className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
                          >
                            {confirmingId === m.pendingAction.actionId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>تأیید و اجرا</span>
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId === m.pendingAction.actionId}
                            onClick={() =>
                              void handleConfirmDecision(
                                m.pendingAction!.actionId,
                                "cancel"
                              )
                            }
                            className="rounded-xl border border-amber-500/30 bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-amber-900 transition hover:bg-amber-500/10 disabled:opacity-50 dark:text-amber-200"
                          >
                            لغو
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Google/Gemini-Style Shimmer Waiting Skeleton */}
              {(pendingMessages.length > 0 || loading) && (
                <div className="hamyar-msg-enter flex items-start gap-2.5">
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)]">
                    <HamyarSparkle size={16} animated />
                  </div>
                  <div className="flex-1 space-y-2 rounded-[22px] rounded-tl-md border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-4 py-3">
                    <div className="text-xs font-bold text-[var(--accent-primary)]">
                      {loading
                        ? "در حال ارسال به همیار..."
                        : "همیار در حال آماده کردن پاسخ..."}
                    </div>
                    <div className="space-y-1.5">
                      <div className="hamyar-shimmer-bar h-2.5 w-11/12 rounded-full" />
                      <div className="hamyar-shimmer-bar h-2.5 w-3/4 rounded-full" />
                    </div>
                    {!loading && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {museSchedule && !museSchedule.isAwake
                          ? "حالت استراحت شبانه فعال است — پیام شما برای ساعت ۸ صبح ثبت شد."
                          : queuedNotice ||
                            "پیام شما در صف همیار است و به محض آماده شدن در همین صفحه نمایش داده می‌شود."}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Quick Chips (only when chat already has messages) + Pill Composer */}
          <div
            className={`border-t border-[var(--border-soft)] bg-[var(--bg-surface)]/85 backdrop-blur-md ${
              fullscreen ? "px-4 pb-5 pt-3 sm:px-6" : "px-3.5 pb-3.5 pt-2.5"
            }`}
          >
            <div className={fullscreen ? "mx-auto max-w-3xl space-y-2.5" : "space-y-2"}>
              {messages.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {roleMeta.chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSend(chip)}
                      className="shrink-0 rounded-full border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-ink)] disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="flex items-end gap-2 rounded-[28px] border border-[var(--border-soft)] bg-[var(--bg-subtle)] px-3.5 py-2 transition-all focus-within:border-[var(--accent-primary)] focus-within:ring-4 focus-within:ring-[var(--accent-primary)]/15"
              >
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="از همیار بپرس..."
                  className={`max-h-32 flex-1 resize-none !border-0 !bg-transparent py-1.5 text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:outline-none ${
                    fullscreen ? "text-sm leading-6" : "text-xs leading-5"
                  }`}
                />
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="ارسال پیام به همیار"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                    canSend
                      ? "scale-100 bg-[var(--accent-primary)] text-white shadow-sm hover:opacity-90 active:scale-95"
                      : "scale-95 bg-black/5 text-[var(--text-muted)] opacity-50 dark:bg-white/10"
                  }`}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
