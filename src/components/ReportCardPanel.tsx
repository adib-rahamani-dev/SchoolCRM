"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, Printer, Trophy, X, FileCheck2, Save, Search, Loader2 } from "lucide-react";
import { SCHOOL_CLASSES } from "@/data/mockData";
import type { SchoolClass, Student } from "@/types/crm";
import type {
  StoredExamResult,
  StudentSubjectScore,
  SubjectDefinition,
} from "@/lib/db";

interface ReportCardPanelProps {
  students: Student[];
  classes?: SchoolClass[];
  schoolName?: string;
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
}

export function ReportCardPanel({
  students,
  classes = SCHOOL_CLASSES,
  schoolName = "مدرسه‌یار",
  onNotify,
}: ReportCardPanelProps) {
  const [classFilter, setClassFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [examResults, setExamResults] = useState<StoredExamResult[]>([]);
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [studentScores, setStudentScores] = useState<StudentSubjectScore[]>([]);

  // Inline Score Editor inside Report Card
  const [editSubjectId, setEditSubjectId] = useState("");
  const [midterm, setMidterm] = useState("19");
  const [finalExam, setFinalExam] = useState("19.5");
  const [continuous, setContinuous] = useState("20");
  const [savingScore, setSavingScore] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.ok) return;
        setExamResults(d.examResults || []);
        setSubjects(d.subjects || []);
        setStudentScores(d.studentScores || []);
        if (d.subjects?.[0]?.id) {
          setEditSubjectId(d.subjects[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const rankedStudents = useMemo(() => {
    const filtered = students.filter((s) => {
      const matchesClass =
        classFilter === "all" || s.classCode === classFilter;
      const matchesQuery =
        !searchQuery.trim() ||
        s.name.includes(searchQuery.trim()) ||
        s.nationalId.includes(searchQuery.trim());
      return matchesClass && matchesQuery;
    });
    return [...filtered].sort((a, b) => b.gpa - a.gpa);
  }, [students, classFilter, searchQuery]);

  const selectedRows = useMemo(() => {
    if (!selectedStudent) return [];
    const savedMap = new Map(
      studentScores
        .filter((s) => s.studentId === selectedStudent.id)
        .map((s) => [s.subjectId, s])
    );

    return subjects.map((sub) => {
      const saved = savedMap.get(sub.id);
      if (saved) return saved;
      return {
        studentId: selectedStudent.id,
        subjectId: sub.id,
        subjectTitle: sub.title,
        coefficient: sub.coefficient,
        midterm: selectedStudent.gpa,
        finalExam: selectedStudent.gpa,
        continuous: 20,
        total: Number(
          (
            selectedStudent.gpa * 0.8 +
            20 * 0.2
          ).toFixed(2)
        ),
      };
    });
  }, [selectedStudent, subjects, studentScores]);

  const calculatedGpa = useMemo(() => {
    if (selectedRows.length === 0) return selectedStudent?.gpa ?? 0;
    const totalCoeff = selectedRows.reduce((s, r) => s + r.coefficient, 0);
    const weighted = selectedRows.reduce(
      (s, r) => s + r.total * r.coefficient,
      0
    );
    return Number((weighted / Math.max(totalCoeff, 1)).toFixed(2));
  }, [selectedRows, selectedStudent]);

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !editSubjectId) return;
    const sub = subjects.find((s) => s.id === editSubjectId);
    if (!sub) return;

    setSavingScore(true);
    onNotify?.("updating", "در حال ثبت نمره در کارنامه...");
    try {
      const res = await fetch("/api/crm/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "score",
          studentId: selectedStudent.id,
          subjectId: sub.id,
          subjectTitle: sub.title,
          coefficient: sub.coefficient,
          midterm: Number(midterm),
          finalExam: Number(finalExam),
          continuous: Number(continuous),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStudentScores((prev) => {
          const idx = prev.findIndex(
            (s) =>
              s.studentId === data.score.studentId &&
              s.subjectId === data.score.subjectId
          );
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = data.score;
            return copy;
          }
          return [...prev, data.score];
        });
        onNotify?.("success", "نمره درس با موفقیت ثبت و بروزرسانی شد.");
      } else {
        onNotify?.("error", data.error || "خطا در ثبت نمره.");
      }
    } finally {
      setSavingScore(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-base font-bold">
            جدول رتبه‌بندی و صدور کارنامه رسمی
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            ثبت نمره دروس تعریف‌شده، محاسبه معدل با ضرایب و صدور کارنامه چاپی
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی دانش‌آموز..."
              className="pr-9 pl-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
          >
            <option value="all">همه کلاس‌ها</option>
            {classes.map((c) => (
              <option key={c.id} value={c.code}>
                کلاس {c.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="card-clean overflow-x-auto no-print">
        <table className="w-full text-right text-xs">
          <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
            <tr>
              <th className="py-3.5 px-4 font-semibold">رتبه</th>
              <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
              <th className="py-3.5 px-4 font-semibold">کلاس</th>
              <th className="py-3.5 px-4 font-semibold">معدل کل</th>
              <th className="py-3.5 px-4 font-semibold">انضباط</th>
              <th className="py-3.5 px-4 font-semibold">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8EAEF]">
            {rankedStudents.slice(0, 80).map((student, index) => (
              <tr key={student.id} className="hover:bg-[#F8F9FB]">
                <td className="py-3 px-4 font-bold tabular-nums">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
                      index === 0
                        ? "bg-amber-500/20 text-amber-600"
                        : index === 1
                        ? "bg-slate-500/20 text-slate-600"
                        : index === 2
                        ? "bg-orange-500/20 text-orange-600"
                        : "bg-[#F4F5F7] text-[#6B7280]"
                    }`}
                  >
                    {index < 3 ? <Trophy className="w-3.5 h-3.5" /> : index + 1}
                  </span>
                </td>
                <td className="py-3 px-4 font-bold">
                  {student.name}
                  <span className="block text-[11px] font-mono font-normal text-[#6B7280]">
                    {student.nationalId}
                  </span>
                </td>
                <td className="py-3 px-4 text-[#6B7280]">
                  {student.classCode} ({student.grade})
                </td>
                <td className="py-3 px-4 font-extrabold text-[#0F766E] text-sm tabular-nums">
                  {student.gpa.toFixed(2)}
                </td>
                <td className="py-3 px-4 tabular-nums">
                  {student.disciplineScore}
                </td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => setSelectedStudent(student)}
                    className="px-3 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    ثبت نمره و کارنامه
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Official Printable Report Card + Live Score Entry Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card-clean w-full max-w-3xl p-6 space-y-5 print-only-card max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-[#0F766E] pb-4">
              <div>
                <h3 className="text-lg font-extrabold">
                  کارنامه رسمی تحصیلی — ۱۴۰۵-۱۴۰۶
                </h3>
                <p className="text-xs text-[#6B7280] mt-1">
                  مجتمع آموزشی {schoolName} • صادرشده به‌صورت سیستمی
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  چاپ / PDF
                </button>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="p-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] text-xs">
              <div>
                <span className="text-[#6B7280] block">نام دانش‌آموز</span>
                <span className="font-bold">{selectedStudent.name}</span>
              </div>
              <div>
                <span className="text-[#6B7280] block">کد ملی</span>
                <span className="font-mono font-bold">
                  {selectedStudent.nationalId}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">کلاس و پایه</span>
                <span className="font-bold">
                  {selectedStudent.classCode} ({selectedStudent.grade})
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">رتبه</span>
                <span className="font-bold text-[#0F766E] tabular-nums">
                  نفر{" "}
                  {rankedStudents.findIndex(
                    (s) => s.id === selectedStudent.id
                  ) + 1}{" "}
                  از {rankedStudents.length}
                </span>
              </div>
            </div>

            {/* Score Entry Form (Hidden when printing) */}
            <form
              onSubmit={handleSaveScore}
              className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-3 text-xs no-print"
            >
              <div className="font-bold text-[#0F766E]">
                ثبت / ویرایش نمره دروس تعریف‌شده:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] mb-1">درس</label>
                  <select
                    value={editSubjectId}
                    onChange={(e) => setEditSubjectId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#E8EAEF]"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] mb-1">میان‌ترم</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.25}
                    value={midterm}
                    onChange={(e) => setMidterm(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#E8EAEF] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1">پایانی</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.25}
                    value={finalExam}
                    onChange={(e) => setFinalExam(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#E8EAEF] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1">مستمر</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.25}
                    value={continuous}
                    onChange={(e) => setContinuous(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#E8EAEF] tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingScore}
                  className="py-2 px-3 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {savingScore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {savingScore ? "در حال ثبت..." : "ثبت نمره"}
                </button>
              </div>
            </form>

            <table className="w-full text-right text-xs border border-[#E8EAEF]">
              <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">نام درس</th>
                  <th className="py-2.5 px-3 font-semibold">ضریب</th>
                  <th className="py-2.5 px-3 font-semibold">میان‌ترم</th>
                  <th className="py-2.5 px-3 font-semibold">پایانی</th>
                  <th className="py-2.5 px-3 font-semibold">مستمر</th>
                  <th className="py-2.5 px-3 font-semibold">نمره کل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAEF] tabular-nums">
                {selectedRows.map((row) => (
                  <tr key={row.subjectId}>
                    <td className="py-2.5 px-3 font-bold">
                      {row.subjectTitle}
                    </td>
                    <td className="py-2.5 px-3">{row.coefficient}</td>
                    <td className="py-2.5 px-3">{row.midterm}</td>
                    <td className="py-2.5 px-3">{row.finalExam}</td>
                    <td className="py-2.5 px-3">{row.continuous}</td>
                    <td className="py-2.5 px-3 font-extrabold text-[#0F766E]">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between pt-3 border-t border-[#E8EAEF] text-xs">
              <div>
                <span className="text-[#6B7280]">معدل کل محاسبه‌شده: </span>
                <span className="text-lg font-extrabold text-[#0F766E] tabular-nums">
                  {calculatedGpa.toFixed(2)}
                </span>
              </div>
              <div className="text-left text-[#6B7280]">
                مهر و امضای مدیریت مجتمع
              </div>
            </div>

            {examResults.filter((r) => r.studentId === selectedStudent.id)
              .length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2 text-xs">
                <div className="font-bold inline-flex items-center gap-1.5 text-[#0F766E]">
                  <FileCheck2 className="w-4 h-4" />
                  نمرات آزمون‌های آنلاین
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {examResults
                    .filter((r) => r.studentId === selectedStudent.id)
                    .map((res) => (
                      <div
                        key={res.id}
                        className="p-2.5 rounded-lg bg-white border border-[#E8EAEF] flex items-center justify-between"
                      >
                        <span className="font-semibold">{res.examTitle}</span>
                        <span className="font-extrabold text-[#0F766E] tabular-nums">
                          {res.earnedPoints} / {res.totalPoints}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
