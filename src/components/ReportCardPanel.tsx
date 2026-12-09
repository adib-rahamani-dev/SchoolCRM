"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Printer,
  Trophy,
  X,
  FileCheck2,
  Save,
  Search,
  Loader2,
  ClipboardEdit,
  Trash2,
} from "lucide-react";
import { SCHOOL_CLASSES } from "@/data/mockData";
import type { SchoolClass, Student } from "@/types/crm";
import type { UserRole } from "@/lib/security";
import type {
  StoredExamResult,
  StudentSubjectScore,
  SubjectDefinition,
} from "@/lib/db";

interface ReportCardPanelProps {
  students: Student[];
  classes?: SchoolClass[];
  schoolName?: string;
  currentRole?: UserRole;
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
}

export function ReportCardPanel({
  students,
  classes = SCHOOL_CLASSES,
  schoolName = "مدرسه‌یار",
  currentRole = "admin",
  onNotify,
}: ReportCardPanelProps) {
  const isAdminOrDeputy = currentRole === "admin" || currentRole === "deputy";
  const [subTab, setSubTab] = useState<"cards" | "bulk-grade">(
    currentRole === "teacher" ? "bulk-grade" : "cards"
  );
  const [classFilter, setClassFilter] = useState<string>(
    classes[0]?.code || "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [examResults, setExamResults] = useState<StoredExamResult[]>([]);
  const [subjects, setSubjects] = useState<SubjectDefinition[]>([]);
  const [studentScores, setStudentScores] = useState<StudentSubjectScore[]>([]);

  // Inline Score Editor inside Report Card
  const [editSubjectId, setEditSubjectId] = useState("");
  const [midterm, setMidterm] = useState("18");
  const [finalExam, setFinalExam] = useState("19");
  const [continuous, setContinuous] = useState("20");
  const [scoreNote, setScoreNote] = useState("");
  const [savingScore, setSavingScore] = useState(false);

  // Bulk Teacher Gradebook State
  const [bulkClassCode, setBulkClassCode] = useState(
    classes[0]?.code || "101A"
  );
  const [bulkSubjectId, setBulkSubjectId] = useState("");
  const [bulkTerm, setBulkTerm] = useState<"term1" | "term2" | "final">(
    "term1"
  );
  const [bulkDraft, setBulkDraft] = useState<
    Record<
      string,
      { midterm: string; finalExam: string; continuous: string; note: string }
    >
  >({});
  const [savingBulk, setSavingBulk] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/store", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.ok) return;
        setExamResults(d.examResults || []);
        setSubjects(d.subjects || []);
        setStudentScores(d.studentScores || []);
        if (d.subjects?.[0]?.id) {
          setEditSubjectId(d.subjects[0].id);
          setBulkSubjectId(d.subjects[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      classes.length > 0 &&
      !classes.some((c) => c.code === bulkClassCode)
    ) {
      const targetCode = classes[0].code;
      const timer = setTimeout(() => {
        setBulkClassCode(targetCode);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [classes, bulkClassCode]);

  // Real calculated GPA per student strictly from saved studentScores (null if none entered yet)
  const studentRealGpaMap = useMemo(() => {
    const map = new Map<string, number | null>();
    students.forEach((st) => {
      const rows = studentScores.filter((s) => s.studentId === st.id);
      if (rows.length === 0) {
        map.set(st.id, null);
      } else {
        const coeffSum = rows.reduce((a, r) => a + r.coefficient, 0);
        const weighted = rows.reduce((a, r) => a + r.total * r.coefficient, 0);
        map.set(st.id, Number((weighted / Math.max(coeffSum, 1)).toFixed(2)));
      }
    });
    return map;
  }, [students, studentScores]);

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
    return [...filtered].sort((a, b) => {
      const gpaA = studentRealGpaMap.get(a.id) ?? -1;
      const gpaB = studentRealGpaMap.get(b.id) ?? -1;
      return gpaB - gpaA;
    });
  }, [students, classFilter, searchQuery, studentRealGpaMap]);

  const selectedRows = useMemo(() => {
    if (!selectedStudent) return [];
    return studentScores.filter((s) => s.studentId === selectedStudent.id);
  }, [selectedStudent, studentScores]);

  const calculatedGpa = useMemo(() => {
    if (selectedRows.length === 0) return null;
    const totalCoeff = selectedRows.reduce((s, r) => s + r.coefficient, 0);
    const weighted = selectedRows.reduce(
      (s, r) => s + r.total * r.coefficient,
      0
    );
    return Number((weighted / Math.max(totalCoeff, 1)).toFixed(2));
  }, [selectedRows]);

  const bulkClassStudents = useMemo(
    () => students.filter((s) => s.classCode === bulkClassCode),
    [students, bulkClassCode]
  );

  // Hydrate bulk gradebook inputs from saved studentScores
  useEffect(() => {
    if (!bulkSubjectId) return;
    const timer = setTimeout(() => {
      const next: Record<
        string,
        { midterm: string; finalExam: string; continuous: string; note: string }
      > = {};
      bulkClassStudents.forEach((st) => {
        const saved = studentScores.find(
          (s) => s.studentId === st.id && s.subjectId === bulkSubjectId
        );
        next[st.id] = {
          midterm: saved ? String(saved.midterm) : "",
          finalExam: saved ? String(saved.finalExam) : "",
          continuous: saved ? String(saved.continuous) : "",
          note: saved?.note || "",
        };
      });
      setBulkDraft(next);
    }, 0);
    return () => clearTimeout(timer);
  }, [bulkClassStudents, bulkSubjectId, studentScores]);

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
          note: scoreNote.trim() || undefined,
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
        setScoreNote("");
        onNotify?.("success", "نمره درس با موفقیت ثبت و بروزرسانی شد.");
      } else {
        onNotify?.("error", data.error || "خطا در ثبت نمره.");
      }
    } finally {
      setSavingScore(false);
    }
  };

  const handleSaveBulkGrades = async (e: React.FormEvent) => {
    e.preventDefault();
    const sub = subjects.find((s) => s.id === bulkSubjectId);
    if (!sub || bulkClassStudents.length === 0 || savingBulk) return;

    const entries = bulkClassStudents
      .map((st) => {
        const d = bulkDraft[st.id];
        if (!d) return null;
        if (d.midterm === "" && d.finalExam === "" && d.continuous === "") {
          return null;
        }
        return {
          studentId: st.id,
          midterm: Math.min(20, Math.max(0, Number(d.midterm || 0))),
          finalExam: Math.min(20, Math.max(0, Number(d.finalExam || 0))),
          continuous: Math.min(20, Math.max(0, Number(d.continuous || 0))),
          note: d.note?.trim() || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (entries.length === 0) {
      onNotify?.("error", "حداقل نمره یک دانش‌آموز را وارد کنید.");
      return;
    }

    setSavingBulk(true);
    onNotify?.("updating", "در حال ثبت یکجای نمرات کلاس...");
    try {
      const res = await fetch("/api/crm/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "bulk_scores",
          subjectId: sub.id,
          subjectTitle: sub.title,
          coefficient: sub.coefficient,
          term: bulkTerm,
          entries,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (Array.isArray(data.studentScores)) {
          setStudentScores(data.studentScores);
        }
        onNotify?.(
          "success",
          `${data.savedCount} نمره برای کلاس ${bulkClassCode} ذخیره شد.`
        );
      } else {
        onNotify?.("error", data.error || "خطا در ثبت گروهی نمرات.");
      }
    } finally {
      setSavingBulk(false);
    }
  };

  const handleClearAllReportCards = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setClearingAll(true);
    onNotify?.("updating", "در حال پاکسازی اطلاعات کارنامه‌ها...");
    try {
      const res = await fetch("/api/crm/store?type=all_scores", {
        method: "DELETE",
      });
      if (res.ok) {
        setStudentScores([]);
        setConfirmClearAll(false);
        onNotify?.("success", "تمام اطلاعات و نمرات کارنامه‌ها پاکسازی شد.");
      } else {
        onNotify?.("error", "خطا در پاکسازی کارنامه‌ها.");
      }
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-base font-extrabold">
            مدیریت کارنامه‌ها و ثبت نمره دستی دبیران
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            تمامی نمرات پس از ثبت واقعی توسط دبیر در کارنامه نمایش داده می‌شوند (بدون مقادیر پیش‌فرض ساختگی)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1 text-xs">
            <button
              type="button"
              onClick={() => setSubTab("cards")}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === "cards"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-[#6B7280]"
              }`}
            >
              <Award className="w-3.5 h-3.5 text-[#0F766E]" />
              کارنامه و رتبه‌بندی
            </button>
            <button
              type="button"
              onClick={() => setSubTab("bulk-grade")}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === "bulk-grade"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-[#6B7280]"
              }`}
            >
              <ClipboardEdit className="w-3.5 h-3.5 text-[#0F766E]" />
              ورود نمره گروهی دبیر
            </button>
          </div>

          {isAdminOrDeputy && (
            <button
              type="button"
              disabled={clearingAll}
              onClick={handleClearAllReportCards}
              className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                confirmClearAll
                  ? "bg-rose-600 text-white"
                  : "bg-rose-50 text-rose-600 hover:bg-rose-100"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {confirmClearAll ? "تایید پاکسازی کارنامه‌ها" : "پاکسازی کارنامه‌ها"}
            </button>
          )}
        </div>
      </div>

      {/* ================= VIEW 1: REPORT CARDS & RANKING ================= */}
      {subTab === "cards" && (
        <>
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 no-print text-xs">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی دانش‌آموز..."
                className="w-full pr-9 pl-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
              />
            </div>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
            >
              {isAdminOrDeputy && <option value="all">همه کلاس‌ها</option>}
              {classes.map((c) => (
                <option key={c.id} value={c.code}>
                  کلاس {c.code}
                </option>
              ))}
            </select>
          </div>

          <div className="card-clean overflow-x-auto no-print">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">رتبه</th>
                  <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
                  <th className="py-3.5 px-4 font-semibold">کلاس</th>
                  <th className="py-3.5 px-4 font-semibold">دروس ثبت‌شده</th>
                  <th className="py-3.5 px-4 font-semibold">معدل کارنامه</th>
                  <th className="py-3.5 px-4 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAEF]">
                {rankedStudents.slice(0, 80).map((student, index) => {
                  const realGpa = studentRealGpaMap.get(student.id) ?? null;
                  const countSubjects = studentScores.filter(
                    (s) => s.studentId === student.id
                  ).length;

                  return (
                    <tr key={student.id} className="hover:bg-[#F8F9FB]">
                      <td className="py-3 px-4 font-bold tabular-nums">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
                            realGpa !== null && index === 0
                              ? "bg-amber-500/20 text-amber-600"
                              : realGpa !== null && index === 1
                              ? "bg-slate-500/20 text-slate-600"
                              : realGpa !== null && index === 2
                              ? "bg-orange-500/20 text-orange-600"
                              : "bg-[#F4F5F7] text-[#6B7280]"
                          }`}
                        >
                          {realGpa !== null && index < 3 ? (
                            <Trophy className="w-3.5 h-3.5" />
                          ) : (
                            index + 1
                          )}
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
                      <td className="py-3 px-4 tabular-nums">
                        {countSubjects > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-bold">
                            {countSubjects} درس
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF]">بدون نمره</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-extrabold text-[#0F766E] text-sm tabular-nums">
                        {realGpa !== null ? realGpa.toFixed(2) : "—"}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => setSelectedStudent(student)}
                          className="px-3 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          مشاهده و ثبت نمره
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ================= VIEW 2: BULK TEACHER GRADEBOOK ================= */}
      {subTab === "bulk-grade" && (
        <form onSubmit={handleSaveBulkGrades} className="space-y-4">
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={bulkClassCode}
                onChange={(e) => setBulkClassCode(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.code}>
                    کلاس {c.code} ({c.grade})
                  </option>
                ))}
              </select>

              <select
                value={bulkSubjectId}
                onChange={(e) => setBulkSubjectId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.title} (ضریب {sub.coefficient})
                  </option>
                ))}
              </select>

              <select
                value={bulkTerm}
                onChange={(e) =>
                  setBulkTerm(e.target.value as "term1" | "term2" | "final")
                }
                className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="term1">نوبت اول</option>
                <option value="term2">نوبت دوم</option>
                <option value="final">نمره نهایی سالانه</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={savingBulk || bulkClassStudents.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {savingBulk ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {savingBulk ? "در حال ذخیره..." : "ثبت یکجای نمرات کلاس"}
            </button>
          </div>

          <div className="card-clean overflow-x-auto">
            {bulkClassStudents.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                دانش‌آموزی در کلاس {bulkClassCode} ثبت نشده است.
              </div>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">دانش‌آموز</th>
                    <th className="py-3 px-3 font-semibold w-24">میان‌ترم (۲۵٪)</th>
                    <th className="py-3 px-3 font-semibold w-24">پایانی (۵۵٪)</th>
                    <th className="py-3 px-3 font-semibold w-24">مستمر (۲۰٪)</th>
                    <th className="py-3 px-3 font-semibold w-20">نمره کل</th>
                    <th className="py-3 px-4 font-semibold">توضیح دبیر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAEF]">
                  {bulkClassStudents.map((st) => {
                    const row = bulkDraft[st.id] || {
                      midterm: "",
                      finalExam: "",
                      continuous: "",
                      note: "",
                    };
                    const hasVal =
                      row.midterm !== "" ||
                      row.finalExam !== "" ||
                      row.continuous !== "";
                    const previewTotal = hasVal
                      ? (
                          Number(row.midterm || 0) * 0.25 +
                          Number(row.finalExam || 0) * 0.55 +
                          Number(row.continuous || 0) * 0.2
                        ).toFixed(2)
                      : "—";

                    return (
                      <tr key={st.id} className="hover:bg-[#F8F9FB]">
                        <td className="py-2.5 px-4 font-bold">
                          {st.name}
                          <span className="block text-[10px] font-mono font-normal text-[#6B7280]">
                            {st.nationalId}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            step={0.25}
                            value={row.midterm}
                            onChange={(e) =>
                              setBulkDraft((prev) => ({
                                ...prev,
                                [st.id]: { ...row, midterm: e.target.value },
                              }))
                            }
                            placeholder="۰-۲۰"
                            className="w-20 px-2 py-1.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF] text-center tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            step={0.25}
                            value={row.finalExam}
                            onChange={(e) =>
                              setBulkDraft((prev) => ({
                                ...prev,
                                [st.id]: { ...row, finalExam: e.target.value },
                              }))
                            }
                            placeholder="۰-۲۰"
                            className="w-20 px-2 py-1.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF] text-center tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            step={0.25}
                            value={row.continuous}
                            onChange={(e) =>
                              setBulkDraft((prev) => ({
                                ...prev,
                                [st.id]: { ...row, continuous: e.target.value },
                              }))
                            }
                            placeholder="۰-۲۰"
                            className="w-20 px-2 py-1.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF] text-center tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-extrabold text-[#0F766E] tabular-nums">
                          {previewTotal}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={row.note}
                            onChange={(e) =>
                              setBulkDraft((prev) => ({
                                ...prev,
                                [st.id]: { ...row, note: e.target.value },
                              }))
                            }
                            placeholder="توضیح اختیاری..."
                            className="w-full min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </form>
      )}

      {/* Official Printable Report Card + Live Score Entry Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card-clean w-full max-w-3xl p-6 space-y-5 print-only-card max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-[#0F766E] pb-4">
              <div>
                <h3 className="text-lg font-extrabold">
                  کارنامه رسمی تحصیلی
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
                <span className="text-[#6B7280] block">معدل ثبت‌شده</span>
                <span className="font-extrabold text-[#0F766E] tabular-nums">
                  {calculatedGpa !== null ? calculatedGpa.toFixed(2) : "در انتظار ثبت"}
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
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                <div className="col-span-2 sm:col-span-2">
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
                  {savingScore ? "ثبت..." : "ثبت نمره"}
                </button>
              </div>
              <input
                type="text"
                value={scoreNote}
                onChange={(e) => setScoreNote(e.target.value)}
                placeholder="یادداشت دبیر برای این درس (اختیاری)..."
                className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF]"
              />
            </form>

            {selectedRows.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] text-center text-xs text-[#6B7280]">
                هنوز نمره‌ای در کارنامه این دانش‌آموز ثبت نشده است. با فرم بالا یا «ورود نمره گروهی دبیر» نمرات را ثبت کنید.
              </div>
            ) : (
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
                        {row.note && (
                          <span className="block text-[10px] font-normal text-[#6B7280]">
                            {row.note}
                          </span>
                        )}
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
            )}

            <div className="flex items-center justify-between pt-3 border-t border-[#E8EAEF] text-xs">
              <div>
                <span className="text-[#6B7280]">معدل کل محاسبه‌شده: </span>
                <span className="text-lg font-extrabold text-[#0F766E] tabular-nums">
                  {calculatedGpa !== null ? calculatedGpa.toFixed(2) : "—"}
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
