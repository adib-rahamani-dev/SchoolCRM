"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, Printer, Trophy, X, FileCheck2 } from "lucide-react";
import { SAMPLE_SUBJECT_GRADES } from "@/data/mockData";
import type { Student } from "@/types/crm";
import type { StoredExamResult } from "@/lib/db";

interface ReportCardPanelProps {
  students: Student[];
}

export function ReportCardPanel({ students }: ReportCardPanelProps) {
  const [gradeFilter, setGradeFilter] = useState<string>("all");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [examResults, setExamResults] = useState<StoredExamResult[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok) {
          setExamResults(d.examResults || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const rankedStudents = useMemo(() => {
    const filtered =
      gradeFilter === "all"
        ? [...students]
        : students.filter((s) => s.grade === gradeFilter);
    return filtered.sort((a, b) => b.gpa - a.gpa);
  }, [students, gradeFilter]);

  const subjectRows = useMemo(() => {
    if (!selectedStudent) return [];
    const custom = SAMPLE_SUBJECT_GRADES[selectedStudent.id];
    if (custom) return custom;
    const base = selectedStudent.gpa;
    return [
      { subject: "ریاضی / تخصصی ۱", teacher: "استاد مریم شریفی", coefficient: 4, midterm: +(base - 0.2).toFixed(2), finalExam: +Math.min(20, base + 0.1).toFixed(2), continuous: 19.5, total: +base.toFixed(2), classAvg: 17.6 },
      { subject: "فیزیک / تخصصی ۲", teacher: "استاد علیرضا ناصری", coefficient: 3, midterm: +(base - 0.4).toFixed(2), finalExam: +base.toFixed(2), continuous: 19.25, total: +(base - 0.1).toFixed(2), classAvg: 17.1 },
      { subject: "ادبیات فارسی", teacher: "استاد نرگس افشار", coefficient: 2, midterm: +Math.min(20, base + 0.3).toFixed(2), finalExam: +Math.min(20, base + 0.2).toFixed(2), continuous: 20, total: +Math.min(20, base + 0.25).toFixed(2), classAvg: 18.2 },
      { subject: "انضباط و اخلاق", teacher: "معاونت پرورشی", coefficient: 1, midterm: selectedStudent.disciplineScore, finalExam: selectedStudent.disciplineScore, continuous: selectedStudent.disciplineScore, total: selectedStudent.disciplineScore, classAvg: 19.4 },
    ];
  }, [selectedStudent]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-base font-bold text-[#141B24]">
            جدول رتبه‌بندی و صدور کارنامه رسمی
          </h2>
          <p className="text-xs text-[#5A6577] mt-0.5">
            محاسبه خودکار معدل کل، رتبه در کلاس و پایه، و خروجی چاپی رسمی (PDF)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg"
          >
            <option value="all">همه پایه‌ها</option>
            <option value="دهم">پایه دهم</option>
            <option value="یازدهم">پایه یازدهم</option>
            <option value="دوازدهم">پایه دوازدهم</option>
          </select>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-x-auto no-print">
        <table className="w-full text-right text-xs">
          <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
            <tr>
              <th className="py-3.5 px-4 font-semibold">رتبه</th>
              <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
              <th className="py-3.5 px-4 font-semibold">کلاس و پایه</th>
              <th className="py-3.5 px-4 font-semibold">معدل کل</th>
              <th className="py-3.5 px-4 font-semibold">انضباط</th>
              <th className="py-3.5 px-4 font-semibold">حضور</th>
              <th className="py-3.5 px-4 font-semibold">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E2DA]">
            {rankedStudents.map((student, index) => (
              <tr key={student.id} className="hover:bg-[#F9F8F5]">
                <td className="py-3.5 px-4 font-bold tabular-nums">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
                      index === 0
                        ? "bg-amber-100 text-amber-800"
                        : index === 1
                        ? "bg-slate-200 text-slate-800"
                        : index === 2
                        ? "bg-orange-100 text-orange-800"
                        : "bg-[#F6F5F1] text-[#5A6577]"
                    }`}
                  >
                    {index < 3 ? <Trophy className="w-3.5 h-3.5" /> : index + 1}
                  </span>
                </td>
                <td className="py-3.5 px-4 font-semibold text-[#141B24]">
                  {student.name}
                  <span className="block text-[11px] font-mono font-normal text-[#5A6577]">
                    {student.studentCode}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-[#5A6577]">
                  {student.className} ({student.grade})
                </td>
                <td className="py-3.5 px-4 font-extrabold text-[#0F6E5C] text-sm tabular-nums">
                  {student.gpa.toFixed(2)}
                </td>
                <td className="py-3.5 px-4 tabular-nums">{student.disciplineScore}</td>
                <td className="py-3.5 px-4 tabular-nums">{student.attendanceRate}%</td>
                <td className="py-3.5 px-4">
                  <button
                    onClick={() => setSelectedStudent(student)}
                    className="px-3 py-1.5 rounded-lg bg-[#141B24] hover:bg-[#232F3E] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    صدور کارنامه
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Official Printable Report Card Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E4E2DA] rounded-xl w-full max-w-3xl p-6 space-y-5 print-only-card">
            <div className="flex items-center justify-between border-b-2 border-[#141B24] pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#141B24]">
                  کارنامه رسمی تحصیلی — نیم‌سال اول ۱۴۰۵-۱۴۰۶
                </h3>
                <p className="text-xs text-[#5A6577] mt-1">
                  مجتمع آموزشی نمونه مدرسه‌یار • تاییدشده توسط سامانه کنترل کیفیت آموزش
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-lg bg-[#0F6E5C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  چاپ / خروجی PDF
                </button>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="p-2 rounded-lg border border-[#E4E2DA] text-[#5A6577] hover:text-[#141B24] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg bg-[#F6F5F1] border border-[#E4E2DA] text-xs">
              <div>
                <span className="text-[#5A6577] block">نام دانش‌آموز</span>
                <span className="font-bold text-[#141B24]">{selectedStudent.name}</span>
              </div>
              <div>
                <span className="text-[#5A6577] block">کد دانش‌آموزی</span>
                <span className="font-mono font-bold text-[#141B24]">
                  {selectedStudent.studentCode}
                </span>
              </div>
              <div>
                <span className="text-[#5A6577] block">کلاس و پایه</span>
                <span className="font-bold text-[#141B24]">
                  {selectedStudent.className}
                </span>
              </div>
              <div>
                <span className="text-[#5A6577] block">رتبه در پایه</span>
                <span className="font-bold text-[#0F6E5C] tabular-nums">
                  نفر {rankedStudents.findIndex((s) => s.id === selectedStudent.id) + 1} از{" "}
                  {rankedStudents.length}
                </span>
              </div>
            </div>

            <table className="w-full text-right text-xs border border-[#E4E2DA]">
              <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">نام درس</th>
                  <th className="py-2.5 px-3 font-semibold">ضریب</th>
                  <th className="py-2.5 px-3 font-semibold">میان‌ترم</th>
                  <th className="py-2.5 px-3 font-semibold">پایانی</th>
                  <th className="py-2.5 px-3 font-semibold">نمره کل</th>
                  <th className="py-2.5 px-3 font-semibold">میانگین کلاس</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DA] tabular-nums">
                {subjectRows.map((row) => (
                  <tr key={row.subject}>
                    <td className="py-2.5 px-3 font-semibold text-[#141B24]">
                      {row.subject}
                    </td>
                    <td className="py-2.5 px-3">{row.coefficient}</td>
                    <td className="py-2.5 px-3">{row.midterm}</td>
                    <td className="py-2.5 px-3">{row.finalExam}</td>
                    <td className="py-2.5 px-3 font-bold text-[#0F6E5C]">
                      {row.total}
                    </td>
                    <td className="py-2.5 px-3 text-[#5A6577]">{row.classAvg}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between pt-3 border-t border-[#E4E2DA] text-xs">
              <div>
                <span className="text-[#5A6577]">معدل کل نهایی: </span>
                <span className="text-lg font-extrabold text-[#0F6E5C] tabular-nums">
                  {selectedStudent.gpa.toFixed(2)}
                </span>
              </div>
              <div className="text-left text-[#5A6577]">
                مهر و امضای مدیریت مجتمع: دکتر سهراب مرادی
              </div>
            </div>

            {examResults.filter((r) => r.studentId === selectedStudent.id)
              .length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2 text-xs">
                <div className="font-bold inline-flex items-center gap-1.5 text-[#0F766E]">
                  <FileCheck2 className="w-4 h-4" />
                  نمرات ثبت‌شده از آزمون‌های آنلاین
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
