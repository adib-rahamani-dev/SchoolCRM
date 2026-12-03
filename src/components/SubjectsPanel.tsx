"use client";

import React, { useEffect, useState } from "react";
import { BookMarked, Plus, Loader2 } from "lucide-react";
import type { StaffMember } from "@/types/crm";
import type { SubjectDefinition } from "@/lib/db";

interface SubjectsPanelProps {
  staff: StaffMember[];
}

export function SubjectsPanel({ staff }: SubjectsPanelProps) {
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [coefficient, setCoefficient] = useState(2);
  const [grade, setGrade] = useState("دهم");
  const [teacherName, setTeacherName] = useState(
    staff.find((s) => s.role === "teacher")?.name || "دبیر مربوطه"
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok) {
          setSubjects(d.subjects || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/crm/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "subject",
          title: title.trim(),
          code: code.trim(),
          coefficient,
          grade,
          teacherName,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSubjects((prev) => [data.subject, ...prev]);
        setTitle("");
        setCode("");
      }
    } finally {
      setSaving(false);
    }
  };

  const teachers = staff.filter((s) => s.role === "teacher");

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAddSubject}
        className="card-clean p-6 space-y-4 text-xs"
      >
        <h2 className="text-sm font-extrabold inline-flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-[#0F766E]" />
          تعریف درس جدید در برنامه آموزشی
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block font-semibold mb-1">نام درس</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: شیمی ۱"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">کد درس</label>
            <input
              type="text"
              required
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="CHEM-1"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">ضریب در کارنامه</label>
            <input
              type="number"
              min={1}
              max={10}
              value={coefficient}
              onChange={(e) => setCoefficient(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">پایه تحصیلی</label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
            >
              <option value="دهم">دهم</option>
              <option value="یازدهم">یازدهم</option>
              <option value="دوازدهم">دوازدهم</option>
              <option value="همه پایه‌ها">همه پایه‌ها</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">دبیر مربوطه</label>
            <select
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            ثبت درس جدید
          </button>
        </div>
      </form>

      <div className="card-clean overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
            <tr>
              <th className="py-3.5 px-4 font-semibold">کد درس</th>
              <th className="py-3.5 px-4 font-semibold">عنوان درس</th>
              <th className="py-3.5 px-4 font-semibold">ضریب</th>
              <th className="py-3.5 px-4 font-semibold">پایه</th>
              <th className="py-3.5 px-4 font-semibold">دبیر</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8EAEF]">
            {subjects.map((sub) => (
              <tr key={sub.id} className="hover:bg-[#F8F9FB]">
                <td className="py-3 px-4 font-mono text-[#6B7280]">
                  {sub.code}
                </td>
                <td className="py-3 px-4 font-bold">{sub.title}</td>
                <td className="py-3 px-4 tabular-nums font-bold text-[#0F766E]">
                  {sub.coefficient}
                </td>
                <td className="py-3 px-4">{sub.grade}</td>
                <td className="py-3 px-4 text-[#6B7280]">{sub.teacherName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
