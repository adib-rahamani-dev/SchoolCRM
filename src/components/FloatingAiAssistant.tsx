"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpLeft,
  Bot,
  CheckCircle2,
  Loader2,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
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
      badgeClass: "bg-amber-400/20 text-amber-100 border-amber-300/30",
      chips: [
        "خلاصه وضعیت مدرسه",
        "کلاس‌های آنلاین زنده",
        "فیش‌های شهریه در انتظار",
        "دانش‌آموزان نیازمند پیگیری",
        "وضعیت آپدیت سرور",
      ],
    };
  }
  if (role === "teacher") {
    return {
      badge: "حالت دبیر",
      badgeClass: "bg-emerald-400/20 text-emerald-100 border-emerald-300/30",
      chips: [
        "لیست کلاس‌های من",
        "تحلیل آزمون‌های کلاس",
        "گزارش حضور و غیاب کلاس",
      ],
    };
  }
  return {
    badge: "حالت دانش‌آموز",
    badgeClass: "bg-sky-400/20 text-sky-100 border-sky-300/30",
    chips: [
      "برنامه هفتگی من چیه؟",
      "وضعیت حضور و غیاب من",
      "کارنامه و معدلم چنده؟",
      "آزمون‌های پیش‌رو",
    ],
  };
}

export default function FloatingAiAssistant({ userName, userRole }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [pendingMessages, setPendingMessages] = useState<AiQueuedMessage[]>([]);
  const [museSchedule, setMuseSchedule] = useState<MuseScheduleState | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(0);

  const roleMeta = getRoleMeta(userRole);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("schoolcrm:open-ai", onOpen);
    return () => window.removeEventListener("schoolcrm:open-ai", onOpen);
  }, []);

  const syncFromServer = async () => {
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
    }
  };

  useEffect(() => {
    if (!open) return;
    void syncFromServer();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Pause rapid 3s polling during sleep hours (23:50-08:00 Tehran) to save server resources
    if (museSchedule && !museSchedule.isAwake) return;
    const intervalMs = pendingMessages.length > 0 ? 3000 : 10000;
    const timer = setInterval(() => {
      void syncFromServer();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [open, pendingMessages.length, museSchedule?.isAwake]);

  useEffect(() => {
    if (scrollRef.current && (messages.length > prevMsgCountRef.current || open)) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, pendingMessages.length, open, loading]);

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
      if (data?.messages) {
        setMessages(data.messages);
      }
      if (Array.isArray(data?.pendingMessages)) {
        setPendingMessages(data.pendingMessages);
      }
      if (data?.queued && data?.notice) {
        setQueuedNotice(data.notice);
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

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="دستیار هوش مصنوعی"
          className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-full bg-gradient-to-l from-indigo-600 to-violet-600 px-4 py-3 text-sm font-bold text-white shadow-xl shadow-indigo-500/30 transition hover:scale-105 active:scale-95 md:bottom-5 md:left-5"
        >
          <Sparkles className="h-4 w-4" />
          <span className="hidden sm:inline">دستیار هوشمند</span>
        </button>
      )}

      {open && (
        <div
          dir="rtl"
          className="fixed bottom-4 left-4 z-50 flex h-[560px] max-h-[82vh] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95"
        >
          <div className="flex items-center justify-between border-b border-slate-200/70 bg-gradient-to-l from-indigo-600 to-violet-600 px-4 py-3 text-white dark:border-slate-700">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">دستیار هوشمند مدرسه</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                  >
                    {roleMeta.badge}
                  </span>
                </div>
                <div className="text-[11px] text-indigo-100">{userName}</div>
                {museSchedule && (
                  <div className="mt-0.5 text-[10px] font-medium text-white/95">
                    {!museSchedule.isAwake
                      ? "🌙 حالت استراحت شبانه (۲۳:۵۰ تا ۰۸:۰۰) — پیام شما برای ساعت ۸ صبح ثبت می‌شود"
                      : museSchedule.isHealthy
                      ? "🟢 میوز آنلاین (پاسخ هر ۳ دقیقه)"
                      : "🟡 میوز در انتظار بیداری بعدی"}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                title="پاک کردن تاریخچه"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="کوچک کردن"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="بستن"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Role-specific quick chips */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
            {roleMeta.chips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => void handleSend(chip)}
                className="shrink-0 rounded-full border border-indigo-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-800 dark:bg-slate-800 dark:text-indigo-300"
              >
                {chip}
              </button>
            ))}
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                سلام {userName}! از پیشنهادهای بالا استفاده کنید یا سوال و دستور خود را بنویسید.
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-2 ${
                  m.role === "user" ? "items-start" : "items-end"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-6 ${
                    m.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>

                {/* Executed Action Result Cards */}
                {m.executedActions && m.executedActions.length > 0 && (
                  <div className="w-[88%] space-y-1.5">
                    {m.executedActions.map((act, idx) => (
                      <div
                        key={`${m.id}-act-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-[11px] text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                      >
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <div>
                            <div className="font-bold">انجام شد: {act.title}</div>
                            <div className="text-[10px] opacity-85">{act.summary}</div>
                          </div>
                        </div>
                        {(act.linkUrl || act.tabId) && (
                          <button
                            type="button"
                            onClick={() => dispatchRefreshAndJump(act, true)}
                            className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                          >
                            <span>مشاهده</span>
                            <ArrowUpLeft className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Sensitive Action Confirmation Card */}
                {m.pendingAction && (
                  <div className="w-[88%] rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100">
                    <div className="mb-1.5 flex items-center gap-1.5 font-bold">
                      <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <span>نیازمند تأیید مستقیم: {m.pendingAction.title}</span>
                    </div>
                    <p className="mb-2.5 leading-5 opacity-90">
                      {m.pendingAction.impactWarning}
                    </p>
                    {m.pendingAction.status === "confirmed" ? (
                      <div className="flex items-center gap-1 text-emerald-700 font-bold dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>تأیید و اجرا شد</span>
                      </div>
                    ) : m.pendingAction.status === "cancelled" ? (
                      <div className="flex items-center gap-1 text-slate-500 font-bold">
                        <XCircle className="h-3.5 w-3.5" />
                        <span>لغو شد</span>
                      </div>
                    ) : Date.now() > m.pendingAction.expiresAt ? (
                      <div className="flex items-center gap-1 text-rose-600 font-bold">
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
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 font-bold text-white hover:bg-amber-700 disabled:opacity-50"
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
                          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
                        >
                          لغو
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {pendingMessages.length > 0 && (
              <div className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl border border-violet-200 bg-violet-50/90 px-3.5 py-2.5 text-xs text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-100">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600" />
                    </span>
                    <span>در انتظار پاسخ میوز...</span>
                  </div>
                  <p className="mt-1 text-[11px] opacity-85">
                    {queuedNotice ||
                      "پیام شما در صف دستیار میوز قرار دارد و به محض پاسخ در همین صفحه نمایش داده می‌شود."}
                  </p>
                </div>
              </div>
            )}

            {loading && (
              <div className="flex justify-end">
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  <span>در حال پردازش و اجرای ابزارها...</span>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2 border-t border-slate-200/70 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="پیام یا دستور خود را بنویسید..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
