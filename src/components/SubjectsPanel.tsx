"use client";

import React, { useEffect, useState } from "react";
import { BookMarked, Plus, Loader2, Pencil, Trash2, X } from "lucide-react";
import type { StaffMember } from "@/types/crm";
import type { SubjectDefinition } from "@/lib/db";

interface SubjectsPanelProps {
  staff: StaffMember[];
  canEdit?: boolean;
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
}

export function SubjectsPanel({
  staff,
  canEdit = true,
  onNotify,
}: SubjectsPanelProps) {
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [coefficient, setCoefficient] = useState(2);
  const [grade, setGrade] = useState("دهم");
  const [teacherName, setTeacherName] = useState(
    staff.find((s) => s.role === "teacher")?.name || "دبیر مربوطه"
  );
  const [saving, setSaving] = useState(false);

  // Edit Subject Modal
  const [editingSubject, setEditingSubject] =
    useState<SubjectDefinition | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editCoefficient, setEditCoefficient] = useState(2);
  const [editGrade, setEditGrade] = useState("دهم");
  const [editTeacher, setEditTeacher] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    if (!title.trim() || !code.trim() || saving) return;
    setSaving(true);
    onNotify?.("updating", "در حال ثبت درس جدید...");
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
        onNotify?.("success", "درس جدید با موفقیت ثبت شد.");
      } else {
        onNotify?.("error", data.error || "خطا در ثبت درس.");
      }
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (sub: SubjectDefinition) => {
    setEditingSubject(sub);
    setEditTitle(sub.title);
    setEditCode(sub.code);
    setEditCoefficient(sub.coefficient);
    setEditGrade(sub.grade);
    setEditTeacher(sub.teacherName);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubject || savingEdit) return;
    setSavingEdit(true);
    onNotify?.("updating", "در حال بروزرسانی مشخصات درس...");
    try {
      const res = await fetch("/api/crm/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "subject",
          id: editingSubject.id,
          title: editTitle.trim(),
          code: editCode.trim(),
          coefficient: editCoefficient,
          grade: editGrade,
          teacherName: editTeacher,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSubjects((prev) =>
          prev.map((s) => (s.id === data.subject.id ? data.subject : s))
        );
        setEditingSubject(null);
        onNotify?.("success", "مشخصات درس بروزرسانی شد.");
      } else {
        onNotify?.("error", data.error || "خطا در بروزرسانی درس.");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSubject = async (id: string) => {
    setDeletingId(id);
    onNotify?.("updating", "در حال حذف درس...");
    try {
      const res = await fetch(
        `/api/crm/store?type=subject&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setSubjects((prev) => prev.filter((s) => s.id !== id));
        onNotify?.("success", "درس حذف شد.");
      } else {
        onNotify?.("error", "خطا در حذف درس.");
      }
    } finally {
      setDeletingId(null);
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
            {saving ? "در حال ثبت..." : "ثبت درس جدید"}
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
              {canEdit && (
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
              )}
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
                {canEdit && (
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEditModal(sub)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        ویرایش
                      </button>
                      <button
                        disabled={deletingId === sub.id}
                        onClick={() => handleDeleteSubject(sub.id)}
                        className="p-1.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                        title="حذف درس"
                      >
                        {deletingId === sub.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Edit Subject Modal */}
      {editingSubject && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                ویرایش درس — {editingSubject.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSubject(null)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">نام درس</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">کد درس</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">ضریب</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={editCoefficient}
                  onChange={(e) => setEditCoefficient(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">پایه</label>
                <select
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  <option value="دهم">دهم</option>
                  <option value="یازدهم">یازدهم</option>
                  <option value="دوازدهم">دوازدهم</option>
                  <option value="همه پایه‌ها">همه پایه‌ها</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">دبیر</label>
                <select
                  value={editTeacher}
                  onChange={(e) => setEditTeacher(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E8EAEF]">
              <button
                type="button"
                onClick={() => setEditingSubject(null)}
                className="px-4 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingEdit ? "در حال بروزرسانی..." : "ذخیره تغییرات"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
