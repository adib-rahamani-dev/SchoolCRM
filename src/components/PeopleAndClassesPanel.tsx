"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Shield,
  Users,
  BookOpen,
  UserCheck,
  X,
  FolderOpen,
  FileCheck2,
  Clock,
} from "lucide-react";
import type { SchoolClass, StaffMember, Student } from "@/types/crm";
import type { UserRole } from "@/lib/security";
import type { StoredExamResult } from "@/lib/db";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";

interface PeopleAndClassesPanelProps {
  classes: SchoolClass[];
  staff: StaffMember[];
  students: Student[];
  onAddStaff: (member: StaffMember) => void;
  onAddStudent: (student: Student) => void;
  onAddClass?: (cls: SchoolClass) => void;
}

export function PeopleAndClassesPanel({
  classes,
  staff,
  students,
  onAddStaff,
  onAddStudent,
  onAddClass,
}: PeopleAndClassesPanelProps) {
  const [subTab, setSubTab] = useState<"classes" | "staff" | "students">(
    "classes"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [showAddModal, setShowAddModal] = useState(false);

  // Dossier / Class Inspection Modals
  const [dossierStudent, setDossierStudent] = useState<Student | null>(null);
  const [dossierStaff, setDossierStaff] = useState<StaffMember | null>(null);
  const [inspectedClass, setInspectedClass] = useState<SchoolClass | null>(
    null
  );
  const [dossierExams, setDossierExams] = useState<StoredExamResult[]>([]);
  const [dossierAttendance, setDossierAttendance] = useState<
    LiveAttendanceRecord[]
  >([]);

  // Add form state
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("teacher");
  const [newRoleTitle, setNewRoleTitle] = useState("دبیر تخصصی");
  const [newDepartment, setNewDepartment] = useState("دبیران");
  const [newPhone, setNewPhone] = useState("");
  const [newNationalId, setNewNationalId] = useState("");
  const [newClassId, setNewClassId] = useState(classes[0]?.id || "cls-101a");
  const [newClassTitle, setNewClassTitle] = useState("");
  const [newClassGrade, setNewClassGrade] = useState("دهم");

  const openStudentDossier = async (student: Student) => {
    setDossierStudent(student);
    try {
      const [storeRes, attRes] = await Promise.all([
        fetch("/api/crm/store").then((r) => r.json()),
        fetch("/api/attendance/live").then((r) => r.json()),
      ]);
      if (storeRes.ok) {
        setDossierExams(
          (storeRes.examResults || []).filter(
            (r: StoredExamResult) => r.studentId === student.id
          )
        );
      }
      if (attRes.ok) {
        setDossierAttendance(
          (attRes.records || []).filter(
            (a: LiveAttendanceRecord) => a.participantId === student.id
          )
        );
      }
    } catch {
      // Ignore fetch errors
    }
  };

  const clean = (str: string) => str.replace(/[<>]/g, "").trim();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (subTab === "classes") {
      const code = clean(newClassTitle).toUpperCase();
      if (!code) return;
      onAddClass?.({
        id: `cls-${Date.now()}`,
        code,
        title: code,
        grade: newClassGrade,
        field: "متوسطه",
        homeroomTeacher: "دبیر مربوطه",
        studentCount: 0,
        capacity: 35,
        roomNumber: `کلاس ${code}`,
        avgGpa: 18.5,
        attendanceRate: 100,
      });
      setNewClassTitle("");
      setShowAddModal(false);
      return;
    }

    const safeName = clean(newName);
    if (!safeName || safeName.length < 3) return;

    if (subTab === "staff") {
      onAddStaff({
        id: `st-${Date.now()}`,
        name: safeName,
        role: newRole,
        roleTitle: clean(newRoleTitle) || "کادر آموزشی",
        department: clean(newDepartment) || "دبیران",
        phone: clean(newPhone) || "09120000000",
        nationalId: clean(newNationalId) || "0011223344",
        status: "active",
        assignedClasses: ["همه"],
        twoFactorEnabled: true,
      });
    } else if (subTab === "students") {
      const targetClass =
        classes.find((c) => c.id === newClassId) || classes[0];
      const nid = clean(newNationalId) || "0459988776";
      onAddStudent({
        id: `std-${Date.now()}`,
        studentCode: nid,
        name: safeName,
        nationalId: nid,
        classId: targetClass.id,
        classCode: targetClass.code,
        className: targetClass.title,
        grade: targetClass.grade,
        parentPhone: clean(newPhone) || "09120000000",
        gpa: 18.5,
        attendanceRate: 100,
        disciplineScore: 20,
        tuitionStatus: "paid",
        tuitionPaidPercent: 100,
      });
    }

    setNewName("");
    setNewPhone("");
    setNewNationalId("");
    setShowAddModal(false);
  };

  const filteredClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.grade.includes(searchQuery)
      ),
    [classes, searchQuery]
  );

  const filteredStaff = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.name.includes(searchQuery) ||
          s.nationalId.includes(searchQuery) ||
          s.roleTitle.includes(searchQuery)
      ),
    [staff, searchQuery]
  );

  const filteredStudents = useMemo(
    () =>
      students.filter((st) => {
        const matchesClass =
          classFilter === "all" || st.classCode === classFilter;
        const matchesQuery =
          !searchQuery ||
          st.name.includes(searchQuery) ||
          st.nationalId.includes(searchQuery) ||
          st.classCode.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesClass && matchesQuery;
      }),
    [students, classFilter, searchQuery]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Search */}
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSubTab("classes")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
              subTab === "classes"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            مدیریت کلاس‌ها ({classes.length})
          </button>
          <button
            onClick={() => setSubTab("staff")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
              subTab === "staff"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <UserCheck className="w-4 h-4" />
            معلمان و کادر ({staff.length})
          </button>
          <button
            onClick={() => setSubTab("students")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
              subTab === "students"
                ? "bg-[#0F766E] text-white"
                : "bg-[#F4F5F7] text-[#6B7280]"
            }`}
          >
            <Users className="w-4 h-4" />
            دانش‌آموزان ({students.length})
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {subTab === "students" && (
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
          )}

          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو نام یا کد ملی..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {subTab === "classes"
              ? "افزودن کلاس"
              : subTab === "staff"
              ? "افزودن دبیر/کادر"
              : "ثبت‌نام دانش‌آموز"}
          </button>
        </div>
      </div>

      {/* Classes View */}
      {subTab === "classes" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClasses.map((cls) => {
            const count = students.filter((s) => s.classCode === cls.code).length;
            return (
              <div
                key={cls.id}
                className="card-clean p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-extrabold">کلاس {cls.title}</h3>
                    <p className="text-xs text-[#6B7280] mt-1">
                      پایه {cls.grade} • {cls.roomNumber}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#0F766E]/10 text-[#0F766E] tabular-nums">
                    {count} دانش‌آموز
                  </span>
                </div>

                <div className="pt-3 border-t border-[#E8EAEF] flex items-center justify-between text-xs">
                  <span className="text-[#6B7280] tabular-nums">
                    حضور: {cls.attendanceRate}%
                  </span>
                  <button
                    onClick={() => setInspectedClass(cls)}
                    className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                    مشاهده لیست کلاس
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Staff View */}
      {subTab === "staff" && (
        <div className="card-clean overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
              <tr>
                <th className="py-3.5 px-4 font-semibold">نام و نام خانوادگی</th>
                <th className="py-3.5 px-4 font-semibold">کد پرسنلی / کاربری</th>
                <th className="py-3.5 px-4 font-semibold">سمت / کلاس</th>
                <th className="py-3.5 px-4 font-semibold">امنیت</th>
                <th className="py-3.5 px-4 font-semibold">پرونده</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAEF]">
              {filteredStaff.map((member) => (
                <tr key={member.id} className="hover:bg-[#F8F9FB]">
                  <td className="py-3 px-4 font-bold">{member.name}</td>
                  <td className="py-3 px-4 font-mono text-[#6B7280]" dir="ltr">
                    {member.nationalId}
                  </td>
                  <td className="py-3 px-4 text-[#6B7280]">{member.roleTitle}</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-semibold">
                      <Shield className="w-3 h-3" />
                      فعال
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => setDossierStaff(member)}
                      className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                      پرونده
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Students View */}
      {subTab === "students" && (
        <div className="card-clean overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
              <tr>
                <th className="py-3.5 px-4 font-semibold">کد ملی (رمز و کاربری)</th>
                <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
                <th className="py-3.5 px-4 font-semibold">کلاس</th>
                <th className="py-3.5 px-4 font-semibold">معدل</th>
                <th className="py-3.5 px-4 font-semibold">پرونده</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAEF]">
              {filteredStudents.slice(0, 100).map((student) => (
                <tr key={student.id} className="hover:bg-[#F8F9FB]">
                  <td className="py-3 px-4 font-mono text-[#6B7280]">
                    {student.nationalId}
                  </td>
                  <td className="py-3 px-4 font-bold">{student.name}</td>
                  <td className="py-3 px-4 text-[#6B7280]">
                    {student.classCode}
                  </td>
                  <td className="py-3 px-4 font-bold text-[#0F766E] tabular-nums">
                    {student.gpa.toFixed(2)}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => openStudentDossier(student)}
                      className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                      پرونده
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredStudents.length > 100 && (
            <div className="p-3 text-center text-[11px] text-[#6B7280] border-t border-[#E8EAEF]">
              نمایش ۱۰۰ مورد از {filteredStudents.length} دانش‌آموز — برای مشاهده دقیق‌تر از فیلتر کلاس یا جستجو استفاده کنید.
            </div>
          )}
        </div>
      )}

      {/* Class Roster Modal */}
      {inspectedClass && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-base font-extrabold">
                لیست دانش‌آموزان کلاس {inspectedClass.title} (پایه{" "}
                {inspectedClass.grade})
              </h3>
              <button
                onClick={() => setInspectedClass(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[#E8EAEF] text-xs">
              {students
                .filter((s) => s.classCode === inspectedClass.code)
                .map((st, idx) => (
                  <div
                    key={st.id}
                    className="py-3 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold">
                        {idx + 1}. {st.name}
                      </span>
                      <span className="text-[#6B7280] mr-2 font-mono">
                        ({st.nationalId})
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setInspectedClass(null);
                        openStudentDossier(st);
                      }}
                      className="px-3 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-semibold cursor-pointer"
                    >
                      پرونده
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Student Dossier Modal */}
      {dossierStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <div>
                <h3 className="text-base font-extrabold">
                  پرونده تحصیلی و انضباطی — {dossierStudent.name}
                </h3>
                <p className="text-[#6B7280] mt-0.5">
                  کلاس {dossierStudent.classCode} • پایه {dossierStudent.grade}
                </p>
              </div>
              <button
                onClick={() => setDossierStudent(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF]">
              <div>
                <span className="text-[#6B7280] block">کد ملی</span>
                <span className="font-mono font-bold">
                  {dossierStudent.nationalId}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">معدل کل</span>
                <span className="font-extrabold text-[#0F766E] tabular-nums">
                  {dossierStudent.gpa.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">حضور</span>
                <span className="font-bold tabular-nums">
                  {dossierStudent.attendanceRate}%
                </span>
              </div>
              <div>
                <span className="text-[#6B7280] block">انضباط</span>
                <span className="font-bold tabular-nums">
                  {dossierStudent.disciplineScore}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold inline-flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
                سوابق آزمون‌های آنلاین ({dossierExams.length})
              </h4>
              {dossierExams.length === 0 ? (
                <p className="text-[#6B7280]">آزمونی ثبت نشده است.</p>
              ) : (
                dossierExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between"
                  >
                    <span>{ex.examTitle}</span>
                    <span className="font-bold text-[#0F766E] tabular-nums">
                      {ex.earnedPoints} / {ex.totalPoints}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h4 className="font-bold inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0F766E]" />
                سوابق ورود و خروج کلاس آنلاین ({dossierAttendance.length})
              </h4>
              {dossierAttendance.length === 0 ? (
                <p className="text-[#6B7280]">ترددی ثبت نشده است.</p>
              ) : (
                dossierAttendance.map((att) => (
                  <div
                    key={att.id}
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between"
                  >
                    <span>کلاس {att.roomTitle}</span>
                    <span className="tabular-nums">
                      {att.durationSeconds} ثانیه ({att.status})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Staff Dossier Modal */}
      {dossierStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-base font-extrabold">
                پرونده پرسنلی — {dossierStaff.name}
              </h3>
              <button
                onClick={() => setDossierStaff(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF]">
              <div>
                <span className="text-[#6B7280]">کد پرسنلی / کاربری: </span>
                <span className="font-mono font-bold">
                  {dossierStaff.nationalId}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280]">سمت: </span>
                <span className="font-bold">{dossierStaff.roleTitle}</span>
              </div>
              <div>
                <span className="text-[#6B7280]">گروه: </span>
                <span className="font-bold">{dossierStaff.department}</span>
              </div>
              <div>
                <span className="text-[#6B7280]">کلاس‌ها: </span>
                <span className="font-bold">
                  {dossierStaff.assignedClasses.join("، ")}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-bold">
                {subTab === "classes"
                  ? "افزودن کلاس جدید"
                  : subTab === "staff"
                  ? "افزودن عضو جدید به کادر"
                  : "ثبت‌نام دانش‌آموز جدید"}
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              {subTab === "classes" ? (
                <>
                  <div>
                    <label className="block font-medium mb-1">
                      کد یا نام کلاس (مثال: 104)
                    </label>
                    <input
                      type="text"
                      required
                      value={newClassTitle}
                      onChange={(e) => setNewClassTitle(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">پایه</label>
                    <select
                      value={newClassGrade}
                      onChange={(e) => setNewClassGrade(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                    >
                      <option value="دهم">دهم</option>
                      <option value="یازدهم">یازدهم</option>
                      <option value="دوازدهم">دوازدهم</option>
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-medium mb-1">
                      نام و نام خانوادگی
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                    />
                  </div>
                  {subTab === "staff" ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium mb-1">نقش</label>
                        <select
                          value={newRole}
                          onChange={(e) =>
                            setNewRole(e.target.value as UserRole)
                          }
                          className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                        >
                          <option value="teacher">دبیر</option>
                          <option value="deputy">معاون</option>
                          <option value="admin">مدیر</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">عنوان</label>
                        <input
                          type="text"
                          value={newRoleTitle}
                          onChange={(e) => setNewRoleTitle(e.target.value)}
                          className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-medium mb-1">کلاس</label>
                      <select
                        value={newClassId}
                        onChange={(e) => setNewClassId(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium mb-1">موبایل</label>
                      <input
                        type="text"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl font-mono"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">
                        کد ملی / پرسنلی
                      </label>
                      <input
                        type="text"
                        required
                        value={newNationalId}
                        onChange={(e) => setNewNationalId(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E8EAEF] rounded-xl font-mono"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8EAEF]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer"
                >
                  ذخیره
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
