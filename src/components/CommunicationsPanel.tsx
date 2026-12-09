"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Megaphone,
  Mail,
  Send,
  Inbox,
  CheckCheck,
  Clock,
  Loader2,
  Users,
  Search,
  RefreshCw,
} from "lucide-react";
import type {
  DirectLetter,
  SchoolClass,
  StaffMember,
  Student,
} from "@/types/crm";
import type { UserRole } from "@/lib/security";

interface CommunicationsPanelProps {
  currentUserId: string;
  currentUserName: string;
  currentRole: UserRole;
  isGhostMode?: boolean;
  classes: SchoolClass[];
  students: Student[];
  staff: StaffMember[];
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
}

export function CommunicationsPanel({
  currentUserId,
  currentRole,
  isGhostMode = false,
  classes,
  students,
  staff,
  onNotify,
}: CommunicationsPanelProps) {
  const [subTab, setSubTab] = useState<"broadcast" | "letter" | "inbox">(
    "broadcast"
  );

  // Broadcast state
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcTargetRole, setBcTargetRole] = useState<"all" | "staff" | "students">(
    currentRole === "teacher" ? "students" : "all"
  );
  const [bcClassCode, setBcClassCode] = useState<string>("");
  const [bcPriority, setBcPriority] = useState<"normal" | "urgent">("urgent");
  const [sendingBc, setSendingBc] = useState(false);

  // Direct letter state
  const [recipientFilter, setRecipientFilter] = useState("");
  const [selectedRecipientId, setSelectedRecipientId] = useState("");
  const [letterTitle, setLetterTitle] = useState("");
  const [letterBody, setLetterBody] = useState("");
  const [letterPriority, setLetterPriority] = useState<"normal" | "urgent">(
    "urgent"
  );
  const [sendingLetter, setSendingLetter] = useState(false);

  // Inbox & Sent state
  const [inboxLetters, setInboxLetters] = useState<DirectLetter[]>([]);
  const [sentLetters, setSentLetters] = useState<DirectLetter[]>([]);
  const [loadingLetters, setLoadingLetters] = useState(false);

  const recipients = useMemo(() => {
    const staffItems = staff
      .filter((s) => s.id !== currentUserId)
      .map((s) => ({
        id: s.id,
        name: s.name,
        meta: s.roleTitle,
        group: "کادر و دبیران",
      }));
    const studentItems = students.map((st) => ({
      id: st.id,
      name: st.name,
      meta: `کلاس ${st.classCode}`,
      group: "دانش‌آموزان",
    }));
    const combined = [...studentItems, ...staffItems];
    const q = recipientFilter.trim();
    if (!q) return combined;
    return combined.filter(
      (r) =>
        r.name.includes(q) ||
        r.meta.includes(q) ||
        r.id.toLowerCase().includes(q.toLowerCase())
    );
  }, [staff, students, currentUserId, recipientFilter]);

  const loadLetters = useCallback(async () => {
    setLoadingLetters(true);
    try {
      const res = await fetch("/api/crm/letters");
      const data = await res.json();
      if (data.ok) {
        setInboxLetters(data.inboxLetters || []);
        setSentLetters(data.sentLetters || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingLetters(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/letters")
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data.ok) return;
        setInboxLetters(data.inboxLetters || []);
        setSentLetters(data.sentLetters || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcBody.trim() || sendingBc) return;
    setSendingBc(true);
    onNotify?.("updating", "در حال ارسال پیام همگانی روی صفحه...");
    try {
      const res = await fetch("/api/crm/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bcTitle.trim(),
          body: bcBody.trim(),
          targetRole: bcTargetRole,
          targetClassCode: bcClassCode || undefined,
          priority: bcPriority,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBcTitle("");
        setBcBody("");
        onNotify?.("success", "پیام همگانی با موفقیت برای کاربران آنلاین ارسال شد.");
      } else {
        onNotify?.("error", data.error || "خطا در ارسال پیام همگانی.");
      }
    } finally {
      setSendingBc(false);
    }
  };

  const handleSendLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = recipients.find((r) => r.id === selectedRecipientId);
    if (!target || !letterTitle.trim() || !letterBody.trim() || sendingLetter)
      return;
    setSendingLetter(true);
    onNotify?.("updating", "در حال ارسال نامه تمام‌صفحه...");
    try {
      const res = await fetch("/api/crm/letters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: target.id,
          title: letterTitle.trim(),
          body: letterBody.trim(),
          useRealName: !isGhostMode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLetterTitle("");
        setLetterBody("");
        setSelectedRecipientId("");
        onNotify?.("success", `نامه اختصاصی برای «${target.name}» ارسال شد.`);
        await loadLetters();
      } else {
        onNotify?.("error", data.error || "خطا در ارسال نامه.");
      }
    } finally {
      setSendingLetter(false);
    }
  };

  const handleMarkRead = async (letterId: string) => {
    if (isGhostMode) return;
    await fetch("/api/crm/letters", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: letterId }),
    }).catch(() => {});
    setInboxLetters((prev) =>
      prev.map((l) =>
        l.id === letterId ? { ...l, readAt: new Date().toISOString() } : l
      )
    );
  };

  return (
    <div className="space-y-5">
      <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("broadcast")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === "broadcast"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <Megaphone className="w-4 h-4" />
            ارسال پیام همگانی (روی صفحه / کلاس)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("letter")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === "letter"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <Mail className="w-4 h-4" />
            ارسال نامه برای شخص خاص
          </button>
          <button
            type="button"
            onClick={() => setSubTab("inbox")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === "inbox"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <Inbox className="w-4 h-4" />
            صندوق نامه‌های دریافتی و ارسالی ({inboxLetters.length})
          </button>
        </div>
      </div>

      {subTab === "broadcast" && (
        <form
          onSubmit={handleSendBroadcast}
          className="card-clean p-6 space-y-4 text-xs"
        >
          <div className="border-b border-[#E8EAEF] pb-3">
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#0F766E]" />
              ارسال پیام همگانی آنی روی صفحه کاربران
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-1">
              این پیام همراه با اعلان صوتی بلافاصله روی صفحه تمامی کاربران یا اعضای یک کلاس مشخص نمایش داده می‌شود.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">جامعه هدف</label>
              <select
                value={bcTargetRole}
                onChange={(e) =>
                  setBcTargetRole(e.target.value as "all" | "staff" | "students")
                }
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                {currentRole !== "teacher" && (
                  <>
                    <option value="all">همه کاربران (دانش‌آموزان + دبیران)</option>
                    <option value="staff">فقط دبیران و کادر آموزشی</option>
                  </>
                )}
                <option value="students">دانش‌آموزان</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">فیلتر کلاس (اختیاری)</label>
              <select
                value={bcClassCode}
                onChange={(e) => setBcClassCode(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="">همه کلاس‌های مجاز</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.code}>
                    فقط کلاس {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">اولویت نمایش</label>
              <select
                value={bcPriority}
                onChange={(e) =>
                  setBcPriority(e.target.value as "normal" | "urgent")
                }
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="urgent">فوری (پاپ‌آپ برجسته + زنگ)</option>
                <option value="normal">عادی</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">عنوان پیام همگانی</label>
            <input
              type="text"
              required
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="مثال: شروع کوییز آنلاین تا ۵ دقیقه دیگر"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">متن پیام</label>
            <textarea
              required
              rows={4}
              value={bcBody}
              onChange={(e) => setBcBody(e.target.value)}
              placeholder="متن پیام همگانی را اینجا بنویسید..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingBc}
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {sendingBc ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              ارسال همگانی روی صفحه
            </button>
          </div>
        </form>
      )}

      {subTab === "letter" && (
        <form
          onSubmit={handleSendLetter}
          className="card-clean p-6 space-y-4 text-xs"
        >
          <div className="border-b border-[#E8EAEF] pb-3">
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0F766E]" />
              ارسال نامه مستقیم و تمام‌صفحه به شخص خاص
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-1">
              این نامه به صورت محرمانه و تمام‌صفحه برای شخص انتخاب‌شده نمایش داده می‌شود و پس از مطالعه توسط او، وضعیت «خوانده‌شده» ثبت می‌گردد.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">جستجوی گیرنده</label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipientFilter}
                  onChange={(e) => setRecipientFilter(e.target.value)}
                  placeholder="نام، کلاس یا سمت..."
                  className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">
                انتخاب مخاطب ({recipients.length})
              </label>
              <select
                required
                value={selectedRecipientId}
                onChange={(e) => setSelectedRecipientId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="">انتخاب کنید...</option>
                {recipients.slice(0, 150).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} — {r.meta}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">موضوع نامه</label>
              <input
                type="text"
                required
                value={letterTitle}
                onChange={(e) => setLetterTitle(e.target.value)}
                placeholder="مثال: دعوت به جلسه مشاوره تحصیلی"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">نوع نامه</label>
              <select
                value={letterPriority}
                onChange={(e) =>
                  setLetterPriority(e.target.value as "normal" | "urgent")
                }
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="urgent">آنی و ضروری (تمام‌صفحه)</option>
                <option value="normal">عادی</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">متن کامل نامه</label>
            <textarea
              required
              rows={5}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              placeholder="متن نامه محرمانه و رسمی خود را اینجا بنویسید..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] leading-relaxed"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingLetter || !selectedRecipientId}
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {sendingLetter ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              ارسال نامه تمام‌صفحه
            </button>
          </div>
        </form>
      )}

      {subTab === "inbox" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="card-clean p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <Inbox className="w-4 h-4 text-[#0F766E]" />
                نامه‌های دریافتی شما ({inboxLetters.length})
              </h3>
              <button
                type="button"
                onClick={loadLetters}
                disabled={loadingLetters}
                className="p-1.5 rounded-lg bg-[#F4F5F7] hover:bg-[#E5E7EB] cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingLetters ? "animate-spin" : ""}`}
                />
              </button>
            </div>
            {inboxLetters.length === 0 ? (
              <p className="text-[#6B7280] py-6 text-center">
                نامه‌ای در صندوق دریافتی شما وجود ندارد.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {inboxLetters.map((l) => (
                  <div
                    key={l.id}
                    className={`p-3.5 rounded-2xl border ${
                      l.readAt
                        ? "bg-[#F8F9FB] border-[#E8EAEF]"
                        : "bg-teal-50/50 border-[#0F766E]/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold">{l.title}</span>
                      <span className="text-[10px] text-[#6B7280] tabular-nums">
                        {new Date(l.createdAt).toLocaleString("fa-IR")}
                      </span>
                    </div>
                    <p className="text-[#374151] mt-1.5 leading-relaxed whitespace-pre-wrap">
                      {l.body}
                    </p>
                    <div className="mt-2 pt-2 border-t border-[#E8EAEF] flex items-center justify-between text-[11px]">
                      <span className="text-[#6B7280]">
                        فرستنده: <strong className="text-[#111827]">{l.senderName}</strong>
                      </span>
                      {l.readAt ? (
                        <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                          <CheckCheck className="w-3.5 h-3.5" />
                          خوانده‌شده
                        </span>
                      ) : !isGhostMode ? (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(l.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#0F766E] text-white font-bold cursor-pointer"
                        >
                          ثبت مطالعه
                        </button>
                      ) : (
                        <span className="text-amber-600 font-bold">خوانده‌نشده (روح)</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-clean p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F766E]" />
                نامه‌های ارسالی شما ({sentLetters.length})
              </h3>
            </div>
            {sentLetters.length === 0 ? (
              <p className="text-[#6B7280] py-6 text-center">
                هنوز نامه‌ای ارسال نکرده‌اید.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {sentLetters.map((l) => (
                  <div
                    key={l.id}
                    className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold">{l.title}</span>
                      {l.readAt ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold inline-flex items-center gap-1">
                          <CheckCheck className="w-3 h-3" />
                          رویت شده
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          در انتظار رویت
                        </span>
                      )}
                    </div>
                    <p className="text-[#374151] mt-1.5 leading-relaxed">
                      {l.body}
                    </p>
                    <div className="mt-2 text-[11px] text-[#6B7280] flex items-center justify-between">
                      <span>گیرنده: <strong>{l.recipientName}</strong></span>
                      <span className="tabular-nums">
                        {new Date(l.createdAt).toLocaleString("fa-IR")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
