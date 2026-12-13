"use client";

import { useEffect, useState } from "react";
import { BookOpen, Bookmark, Brain, CheckCircle2, Layers, Sparkles } from "lucide-react";
import type { AiStudySession } from "@/types/platform";

export default function AiStudyCompanionPanel() {
  const [sessions, setSessions] = useState<AiStudySession[]>([]);
  const [active, setActive] = useState<AiStudySession | null>(null);
  const [subject, setSubject] = useState("ریاضی ۱");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<"summary" | "flashcards" | "quiz">("summary");

  useEffect(() => {
    fetch("/api/ai/study-companion")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.sessions?.length) {
          setSessions(d.sessions);
          setActive(d.sessions[0]);
        }
      })
      .catch(() => {});
  }, []);

  async function handleGenerate() {
    if (!topic.trim() || notes.trim().length < 10) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/ai/study-companion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, topic, sourceNotes: notes }),
      });
      const data = await res.json();
      if (data?.session) {
        setSessions((prev) => [data.session, ...prev]);
        setActive(data.session);
        setTopic("");
        setNotes("");
      }
    } finally {
      setGenerating(false);
    }
  }

  async function toggleBookmark(sessionId: string, weakTopic: string) {
    await fetch("/api/ai/study-companion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bookmark_weak", sessionId, topic: weakTopic }),
    });
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        const exists = s.bookmarkedWeakTopics.includes(weakTopic);
        const updated = {
          ...s,
          bookmarkedWeakTopics: exists
            ? s.bookmarkedWeakTopics.filter((t) => t !== weakTopic)
            : [...s.bookmarkedWeakTopics, weakTopic],
        };
        if (active?.id === sessionId) setActive(updated);
        return updated;
      })
    );
  }

  return (
    <div dir="rtl" className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-3 flex items-center gap-2">
            <Brain className="h-5 w-5 text-violet-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              درس خوندن با هوش مصنوعی
            </h2>
          </div>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            متن جزوه یا یادداشت درس را وارد کنید تا خلاصه، فلش‌کارت مرور و کوییز تمرینی ساخته شود.
          </p>
          <div className="space-y-3">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="نام درس (مثلاً فیزیک ۱)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="عنوان مبحث (مثلاً قوانین نیوتن)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="متن جزوه یا نکات درسی را اینجا پیست کنید..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !topic.trim() || notes.trim().length < 10}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? "در حال تولید بسته مطالعه..." : "ساخت خلاصه، فلش‌کارت و کوییز"}
            </button>
          </div>
        </div>

        {sessions.length > 0 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              جلسات مطالعه اخیر
            </div>
            <div className="space-y-1.5">
              {sessions.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActive(s)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-right text-xs transition ${
                    active?.id === s.id
                      ? "bg-violet-50 font-bold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{s.topic}</span>
                  <span className="text-[11px] text-slate-400">{s.subject}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-7">
        {!active ? (
          <div className="flex h-full min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
            یک مبحث جدید بسازید یا از لیست جلسات مطالعه انتخاب کنید.
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {active.topic}
                </h3>
                <span className="text-xs text-slate-500">{active.subject}</span>
              </div>
              <button
                type="button"
                onClick={() => toggleBookmark(active.id, active.topic)}
                className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium ${
                  active.bookmarkedWeakTopics.includes(active.topic)
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {active.bookmarkedWeakTopics.includes(active.topic)
                  ? "نشانه‌گذاری شده (مبحث نیازمند مرور)"
                  : "نشانه‌گذاری مبحث ضعیف"}
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              <button
                type="button"
                onClick={() => setTab("summary")}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  tab === "summary"
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                خلاصه درس
              </button>
              <button
                type="button"
                onClick={() => setTab("flashcards")}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  tab === "flashcards"
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                فلش‌کارت ({active.flashcards.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("quiz")}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  tab === "quiz"
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                کوییز تمرینی ({active.quiz.length})
              </button>
            </div>

            {tab === "summary" && (
              <div className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs leading-7 text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                {active.summary}
              </div>
            )}

            {tab === "flashcards" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {active.flashcards.map((fc) => {
                  const flipped = flippedCardId === fc.id;
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      onClick={() => setFlippedCardId(flipped ? null : fc.id)}
                      className={`min-h-[120px] rounded-2xl border p-4 text-right transition ${
                        flipped
                          ? "border-violet-400 bg-violet-50 dark:border-violet-700 dark:bg-violet-950/40"
                          : "border-slate-200 bg-slate-50 hover:border-violet-300 dark:border-slate-700 dark:bg-slate-800"
                      }`}
                    >
                      <div className="mb-1 text-[10px] font-bold text-violet-600 dark:text-violet-400">
                        {flipped ? "پاسخ (برای برگشت کلیک کنید)" : "سوال (برای مشاهده پاسخ کلیک کنید)"}
                      </div>
                      <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-100">
                        {flipped ? fc.back : fc.front}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === "quiz" && (
              <div className="space-y-4">
                {active.quiz.map((q, idx) => {
                  const chosen = quizAnswers[q.id];
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                    >
                      <div className="mb-2 text-xs font-bold text-slate-900 dark:text-white">
                        {idx + 1}. {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = oIdx === q.correctIndex;
                          let cls =
                            "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800";
                          if (chosen !== undefined) {
                            if (isCorrect)
                              cls =
                                "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
                            else if (isSelected)
                              cls =
                                "border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300";
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`block w-full rounded-lg border px-3 py-2 text-right text-xs ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {chosen !== undefined && (
                        <div className="mt-2 rounded-lg bg-indigo-50 px-3 py-2 text-[11px] text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                          توضیح: {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
