"use client";

import React, { useState } from "react";
import {
  Search,
  Plus,
  Shield,
  Users,
  BookOpen,
  UserCheck,
  X,
} from "lucide-react";
import type { SchoolClass, StaffMember, Student } from "@/types/crm";
import type { UserRole } from "@/lib/security";

interface PeopleAndClassesPanelProps {
  classes: SchoolClass[];
  staff: StaffMember[];
  students: Student[];
  onAddStaff: (member: StaffMember) => void;
  onAddStudent: (student: Student) => void;
}

export function PeopleAndClassesPanel({
  classes,
  staff,
  students,
  onAddStaff,
  onAddStudent,
}: PeopleAndClassesPanelProps) {
  const [subTab, setSubTab] = useState<"classes" | "staff" | "students">("classes");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  // New staff/student form state
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("teacher");
  const [newRoleTitle, setNewRoleTitle] = useState("دبیر تخصصی");
  const [newDepartment, setNewDepartment] = useState("گروه علوم پایه");
  const [newPhone, setNewPhone] = useState("");
  const [newNationalId, setNewNationalId] = useState("");
  const [newClassId, setNewClassId] = useState(classes[0]?.id || "cls-101");

  const clean = (str: string) => str.replace(/[<>]/g, "").trim();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = clean(newName);
    if (!safeName || safeName.length < 3) return;

    if (subTab === "staff") {
      onAddStaff({
        id: `st-${Date.now()}`,
        name: safeName,
        role: newRole,
        roleTitle: clean(newRoleTitle) || "کادر آموزشی",
        department: clean(newDepartment) || "آموزش",
        phone: clean(newPhone) || "09120000000",
        nationalId: clean(newNationalId) || "0011223344",
        status: "active",
        assignedClasses: ["۱۰۱ ریاضی و فیزیک"],
        twoFactorEnabled: true,
      });
    } else if (subTab === "students") {
      const targetClass = classes.find((c) => c.id === newClassId) || classes[0];
      onAddStudent({
        id: `std-${Date.now()}`,
        studentCode: `403${Math.floor(10000 + Math.random() * 89999)}`,
        name: safeName,
        nationalId: clean(newNationalId) || "0459988776",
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

  const filteredClasses = classes.filter(
    (c) =>
      c.title.includes(searchQuery) ||
      c.homeroomTeacher.includes(searchQuery) ||
      c.grade.includes(searchQuery)
  );

  const filteredStaff = staff.filter(
    (s) =>
      s.name.includes(searchQuery) ||
      s.roleTitle.includes(searchQuery) ||
      s.department.includes(searchQuery)
  );

  const filteredStudents = students.filter(
    (st) =>
      st.name.includes(searchQuery) ||
      st.studentCode.includes(searchQuery) ||
      st.className.includes(searchQuery)
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Search */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSubTab("classes")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              subTab === "classes"
                ? "bg-[#141B24] text-white"
                : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            مدیریت کلاس‌ها ({classes.length})
          </button>
          <button
            onClick={() => setSubTab("staff")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              subTab === "staff"
                ? "bg-[#141B24] text-white"
                : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
            }`}
          >
            <UserCheck className="w-4 h-4" />
            معلمان و کادر اداری ({staff.length})
          </button>
          <button
            onClick={() => setSubTab("students")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              subTab === "students"
                ? "bg-[#141B24] text-white"
                : "bg-[#F6F5F1] text-[#5A6577] hover:text-[#141B24]"
            }`}
          >
            <Users className="w-4 h-4" />
            دانش‌آموزان ({students.length})
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#5A6577] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در نام، کد یا کلاس..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg focus:outline-none focus:border-[#0F6E5C]"
            />
          </div>
          {subTab !== "classes" && (
            <button
              onClick={() => setShowAddModal(true)}
              className="px-3.5 py-2 rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {subTab === "staff" ? "افزودن کادر/دبیر" : "ثبت‌نام دانش‌آموز"}
            </button>
          )}
        </div>
      </div>

      {/* Classes View */}
      {subTab === "classes" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClasses.map((cls) => (
            <div
              key={cls.id}
              className="bg-white border border-[#E4E2DA] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#141B24]">
                      {cls.title}
                    </h3>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#EFEDE6] text-[#5A6577]">
                      {cls.code}
                    </span>
                  </div>
                  <p className="text-xs text-[#5A6577] mt-1">
                    پایه {cls.grade} • رشته {cls.field} • {cls.roomNumber}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#0F6E5C]/10 text-[#0F6E5C] tabular-nums">
                  {cls.studentCount} / {cls.capacity} نفر
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#E4E2DA] text-xs">
                <div>
                  <span className="text-[#5A6577] block">دبیر راهنما</span>
                  <span className="font-semibold text-[#141B24] mt-0.5 block">
                    {cls.homeroomTeacher}
                  </span>
                </div>
                <div>
                  <span className="text-[#5A6577] block">میانگین معدل</span>
                  <span className="font-bold text-[#141B24] mt-0.5 block tabular-nums">
                    {cls.avgGpa}
                  </span>
                </div>
                <div>
                  <span className="text-[#5A6577] block">نرخ حضور</span>
                  <span className="font-bold text-emerald-700 mt-0.5 block tabular-nums">
                    {cls.attendanceRate}%
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Staff View */}
      {subTab === "staff" && (
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
              <tr>
                <th className="py-3.5 px-4 font-semibold">نام و نام خانوادگی</th>
                <th className="py-3.5 px-4 font-semibold">سمت سازمانی</th>
                <th className="py-3.5 px-4 font-semibold">دپارتمان</th>
                <th className="py-3.5 px-4 font-semibold">شماره تماس</th>
                <th className="py-3.5 px-4 font-semibold">تایید دومرحله‌ای</th>
                <th className="py-3.5 px-4 font-semibold">وضعیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DA]">
              {filteredStaff.map((member) => (
                <tr key={member.id} className="hover:bg-[#F9F8F5]">
                  <td className="py-3.5 px-4 font-semibold text-[#141B24]">
                    {member.name}
                  </td>
                  <td className="py-3.5 px-4 text-[#5A6577]">{member.roleTitle}</td>
                  <td className="py-3.5 px-4 text-[#5A6577]">{member.department}</td>
                  <td className="py-3.5 px-4 font-mono text-[#141B24]" dir="ltr">
                    {member.phone}
                  </td>
                  <td className="py-3.5 px-4">
                    {member.twoFactorEnabled ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                        <Shield className="w-3 h-3" />
                        فعال (2FA)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                        نیازمند فعال‌سازی
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-[#0F6E5C]/10 text-[#0F6E5C] font-medium">
                      فعال
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Students View */}
      {subTab === "students" && (
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
              <tr>
                <th className="py-3.5 px-4 font-semibold">کد دانش‌آموزی</th>
                <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
                <th className="py-3.5 px-4 font-semibold">کلاس</th>
                <th className="py-3.5 px-4 font-semibold">معدل کل</th>
                <th className="py-3.5 px-4 font-semibold">نرخ حضور</th>
                <th className="py-3.5 px-4 font-semibold">وضعیت شهریه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DA]">
              {filteredStudents.map((student) => (
                <tr key={student.id} className="hover:bg-[#F9F8F5]">
                  <td className="py-3.5 px-4 font-mono text-[#5A6577]">
                    {student.studentCode}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#141B24]">
                    {student.name}
                  </td>
                  <td className="py-3.5 px-4 text-[#5A6577]">
                    {student.className}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-[#141B24] tabular-nums">
                    {student.gpa.toFixed(2)}
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    {student.attendanceRate}%
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        student.tuitionStatus === "paid"
                          ? "bg-emerald-50 text-emerald-700"
                          : student.tuitionStatus === "partial"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {student.tuitionStatus === "paid"
                        ? "تسویه کامل"
                        : student.tuitionStatus === "partial"
                        ? `پرداخت ${student.tuitionPaidPercent}%`
                        : "معوقه"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E2DA] rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E2DA] pb-3">
              <h3 className="text-sm font-bold text-[#141B24]">
                {subTab === "staff"
                  ? "افزودن عضو جدید به کادر آموزشی"
                  : "ثبت‌نام دانش‌آموز جدید"}
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#5A6577] hover:text-[#141B24] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#141B24] mb-1">
                  نام و نام خانوادگی
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg focus:outline-none focus:border-[#0F6E5C]"
                  placeholder="مثال: استاد بهرام راد"
                />
              </div>

              {subTab === "staff" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-[#141B24] mb-1">
                        سطح دسترسی (RBAC)
                      </label>
                      <select
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value as UserRole)}
                        className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg bg-white"
                      >
                        <option value="teacher">دبیر</option>
                        <option value="deputy">معاون آموزشی</option>
                        <option value="admin">مدیر کل</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#141B24] mb-1">
                        عنوان شغلی
                      </label>
                      <input
                        type="text"
                        value={newRoleTitle}
                        onChange={(e) => setNewRoleTitle(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-[#141B24] mb-1">
                      دپارتمان / گروه آموزشی
                    </label>
                    <input
                      type="text"
                      value={newDepartment}
                      onChange={(e) => setNewDepartment(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block font-medium text-[#141B24] mb-1">
                    کلاس تخصیصی
                  </label>
                  <select
                    value={newClassId}
                    onChange={(e) => setNewClassId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg bg-white"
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
                  <label className="block font-medium text-[#141B24] mb-1">
                    شماره تماس
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0912..."
                    className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#141B24] mb-1">
                    کد ملی
                  </label>
                  <input
                    type="text"
                    value={newNationalId}
                    onChange={(e) => setNewNationalId(e.target.value)}
                    placeholder="0012345678"
                    className="w-full px-3 py-2 border border-[#E4E2DA] rounded-lg font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E2DA]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E4E2DA] text-[#5A6577] hover:bg-[#F6F5F1] cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0F6E5C] text-white font-semibold hover:bg-[#0B5749] cursor-pointer"
                >
                  ذخیره با اعتبارسنجی
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
