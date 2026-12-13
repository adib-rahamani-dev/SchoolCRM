"use client";

import { useEffect, useState } from "react";
import { FileText, FolderOpen, Plus, Printer } from "lucide-react";
import type { StudentDossier } from "@/types/platform";

interface Props {
  role: string;
  userId: string;
}

export default function StudentDossierPanel({ role, userId }: Props) {
  const isStaff = role !== "student";
  const [studentId, setStudentId] = useState(userId);
  const [dossier, setDossier] = useState<StudentDossier | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteDesc, setNoteDesc] = useState("");
  const [noteType, setNoteType] = useState<"academic" | "behavioral" | "commendation" | "medical">("academic");

  async function load(targetId: string) {
    const res = await fetch(`/api/dossier?studentId=${encodeURIComponent(targetId)}`);
    if (res.ok) {
      const d = await res.json();
      setDossier(d.dossier);
    }
  }

  useEffect(() => {
    void load(studentId);
  }, [studentId]);

  async function handleAddNote() {
    if (!noteTitle.trim()) return;
    await fetch("/api/dossier", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_note",
        studentId,
        type: noteType,
        title: noteTitle,
        description: noteDesc,
      }),
    });
    setNoteTitle("");
    setNoteDesc("");
    await load(studentId);
  }

  return (
    <div dir="rtl" className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              پرونده دیجیتال و سوابق تحصیلی دانش‌آموز
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {isStaff && (
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="شناسه دانش‌آموز (مثلاً st-101)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5" />
              چاپ پرونده
            </button>
          </div>
        </div>

        {isStaff && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              ثبت واقعه / تشویق / یادداشت تحصیلی در پرونده
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as typeof noteType)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="academic">تحصیلی</option>
                <option value="commendation">تشویق و افتخار</option>
                <option value="behavioral">انضباطی</option>
                <option value="medical">پزشکی / اضطراری</option>
              </select>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="عنوان یادداشت"
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={noteDesc}
              onChange={(e) => setNoteDesc(e.target.value)}
              placeholder="شرح کامل..."
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddNote}
              className="mt-2 flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              ثبت در پرونده
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          {dossier?.notes.map((n) => (
            <div
              key={n.id}
              className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <FileText className="mt-0.5 h-4 w-4 text-indigo-500" />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {n.title}
                  </span>
                  <span className="text-[11px] text-slate-400">{n.createdAt}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.description}</p>
                <div className="mt-1 text-[10px] text-slate-400">ثبت‌کننده: {n.authorName}</div>
              </div>
            </div>
          ))}
          {(!dossier || dossier.notes.length === 0) && (
            <div className="py-6 text-center text-xs text-slate-400">
              هنوز موردی در تایم‌لاین پرونده ثبت نشده است.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
