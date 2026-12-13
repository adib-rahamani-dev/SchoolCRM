"use client";

import { useEffect, useState } from "react";
import { Database, Plus, Trash2 } from "lucide-react";
import type { ProQuestionType, QuestionBankItem, QuestionDifficulty } from "@/types/platform";

const TYPE_LABELS: Record<ProQuestionType, string> = {
  mcq: "تستی (چهارگزینه‌ای)",
  essay: "تشریحی",
  upload: "آپلود برگه پاسخ",
  true_false: "صحیح / غلط",
  short_answer: "پاسخ کوتاه",
  matching: "وصل‌کردنی",
};

const DIFF_LABELS: Record<QuestionDifficulty, string> = {
  easy: "آسان",
  medium: "متوسط",
  hard: "سخت",
};

export default function QuestionBankPanel() {
  const [items, setItems] = useState<QuestionBankItem[]>([]);
  const [subject, setSubject] = useState("ریاضی ۱");
  const [chapter, setChapter] = useState("فصل ۱");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>("medium");
  const [type, setType] = useState<ProQuestionType>("mcq");
  const [prompt, setPrompt] = useState("");
  const [points, setPoints] = useState(2);
  const [opt0, setOpt0] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [opt3, setOpt3] = useState("");
  const [correctIndex, setCorrectIndex] = useState(0);
  const [correctBoolean, setCorrectBoolean] = useState(true);
  const [shortAnswer, setShortAnswer] = useState("");
  const [filterSubject, setFilterSubject] = useState("");

  async function load() {
    const res = await fetch("/api/exams/question-bank");
    if (res.ok) {
      const d = await res.json();
      setItems(d.items ?? []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd() {
    if (!prompt.trim()) return;
    const payload: Record<string, unknown> = {
      subject,
      chapter,
      difficulty,
      type,
      prompt,
      points,
    };
    if (type === "mcq") {
      payload.options = [opt0, opt1, opt2, opt3].filter(Boolean);
      payload.correctIndex = correctIndex;
    } else if (type === "true_false") {
      payload.correctBoolean = correctBoolean;
    } else if (type === "short_answer") {
      payload.acceptedAnswers = shortAnswer
        .split("،")
        .map((s) => s.trim())
        .filter(Boolean);
    }

    const res = await fetch("/api/exams/question-bank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setPrompt("");
      setOpt0("");
      setOpt1("");
      setOpt2("");
      setOpt3("");
      setShortAnswer("");
      await load();
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/exams/question-bank?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setItems((prev) => prev.filter((q) => q.id !== id));
  }

  const filtered = filterSubject
    ? items.filter((q) => q.subject.includes(filterSubject))
    : items;

  return (
    <div dir="rtl" className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex items-center gap-2">
          <Database className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            بانک سوال ترکیبی (تستی، تشریحی، صحیح/غلط، پاسخ کوتاه، وصل‌کردنی)
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="نام درس"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="text"
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            placeholder="فصل / مبحث"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ProQuestionType)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {Object.entries(TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {Object.entries(DIFF_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                سطح: {v}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-6">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="متن سوال را بنویسید..."
            className="sm:col-span-5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="number"
            step="0.5"
            min={0.5}
            value={points}
            onChange={(e) => setPoints(Number(e.target.value) || 1)}
            placeholder="بارم"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {type === "mcq" && (
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            {[
              [opt0, setOpt0, "گزینه ۱"],
              [opt1, setOpt1, "گزینه ۲"],
              [opt2, setOpt2, "گزینه ۳"],
              [opt3, setOpt3, "گزینه ۴"],
            ].map(([val, setter, label], idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="qb_correct"
                  checked={correctIndex === idx}
                  onChange={() => setCorrectIndex(idx)}
                />
                <input
                  type="text"
                  value={val as string}
                  onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                  placeholder={label as string}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            ))}
          </div>
        )}

        {type === "true_false" && (
          <div className="mt-3 flex items-center gap-4 text-xs">
            <span>پاسخ صحیح:</span>
            <label className="flex items-center gap-1">
              <input
                type="radio"
                checked={correctBoolean}
                onChange={() => setCorrectBoolean(true)}
              />
              صحیح
            </label>
            <label className="flex items-center gap-1">
              <input
                type="radio"
                checked={!correctBoolean}
                onChange={() => setCorrectBoolean(false)}
              />
              غلط
            </label>
          </div>
        )}

        {type === "short_answer" && (
          <div className="mt-3">
            <input
              type="text"
              value={shortAnswer}
              onChange={(e) => setShortAnswer(e.target.value)}
              placeholder="پاسخ‌های قابل قبول (با کامای فارسی «،» جدا کنید)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        )}

        <div className="mt-4">
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            افزودن به بانک سوال
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            سوالات ثبت‌شده ({filtered.length})
          </span>
          <input
            type="text"
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            placeholder="فیلتر بر اساس نام درس..."
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="space-y-2">
          {filtered.map((q) => (
            <div
              key={q.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {q.subject}
                  </span>
                  <span className="text-slate-500">{q.chapter}</span>
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {TYPE_LABELS[q.type]}
                  </span>
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {DIFF_LABELS[q.difficulty]} • {q.points} نمره
                  </span>
                </div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  {q.prompt}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(q.id)}
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400">
              هنوز سوالی در بانک سوال ثبت نشده است.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
