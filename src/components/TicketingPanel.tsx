"use client";

import { useEffect, useState } from "react";
import { LifeBuoy, MessageSquarePlus, Send } from "lucide-react";
import type { SupportTicket, TicketCategory, TicketPriority } from "@/types/platform";

interface Props {
  role: string;
}

export default function TicketingPanel({ role }: Props) {
  const isStaff = role === "admin" || role === "deputy";
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [active, setActive] = useState<SupportTicket | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TicketCategory>("education");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [message, setMessage] = useState("");
  const [replyText, setReplyText] = useState("");

  async function load() {
    const res = await fetch("/api/tickets");
    if (res.ok) {
      const d = await res.json();
      setTickets(d.tickets ?? []);
      if (active) {
        const updated = (d.tickets ?? []).find((t: SupportTicket) => t.id === active.id);
        if (updated) setActive(updated);
      }
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate() {
    if (!title.trim() || !message.trim()) return;
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", title, category, priority, message }),
    });
    if (res.ok) {
      const d = await res.json();
      setTitle("");
      setMessage("");
      await load();
      if (d.ticket) setActive(d.ticket);
    }
  }

  async function handleReply() {
    if (!active || !replyText.trim()) return;
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reply", ticketId: active.id, message: replyText }),
    });
    setReplyText("");
    await load();
  }

  return (
    <div dir="rtl" className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-3 flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ثبت تیکت پشتیبانی جدید
            </h2>
          </div>
          <div className="space-y-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="موضوع تیکت..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="education">آموزش</option>
                <option value="finance">مالی و شهریه</option>
                <option value="tech">پشتیبانی فنی</option>
                <option value="admin">اداری</option>
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="normal">عادی</option>
                <option value="important">مهم</option>
                <option value="urgent">فوری</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="شرح درخواست..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleCreate}
              className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              ارسال تیکت
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <LifeBuoy className="h-4 w-4 text-indigo-600" />
            تیکت‌های من ({tickets.length})
          </div>
          <div className="space-y-1.5">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActive(t)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-right text-xs transition ${
                  active?.id === t.id
                    ? "bg-indigo-50 font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <span className="truncate">{t.title}</span>
                <span className="text-[10px] text-slate-400">{t.ticketNumber}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {!active ? (
          <div className="flex h-full min-h-[300px] items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
            یک تیکت را برای مشاهده گفتگو انتخاب کنید.
          </div>
        ) : (
          <div className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{active.title}</h3>
                <span className="text-[11px] text-slate-500">
                  شماره: {active.ticketNumber} • وضعیت: {active.status}
                </span>
              </div>
              {isStaff && active.status !== "closed" && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/tickets", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "update_status", ticketId: active.id, status: "closed" }),
                    });
                    await load();
                  }}
                  className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  بستن تیکت
                </button>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto py-2">
              {active.replies.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-bold text-slate-700 dark:text-slate-200">{r.authorName}</span>
                    <span>{r.createdAt}</span>
                  </div>
                  <div className="text-slate-800 dark:text-slate-100">{r.message}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleReply()}
                placeholder="پاسخ خود را بنویسید..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={handleReply}
                className="flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Send className="h-3.5 w-3.5" />
                ارسال
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
