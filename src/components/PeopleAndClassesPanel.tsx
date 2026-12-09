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
  Pencil,
  Trash2,
  KeyRound,
  Loader2,
  Mail,
  Video,
  Activity,
  Phone,
  CheckCircle2,
} from "lucide-react";
import type { SchoolClass, StaffMember, Student } from "@/types/crm";
import {
  hasGranularPermission,
  type AuditEvent,
  type RolePermissionsConfig,
  type StreamQuality,
  type UserRole,
} from "@/lib/security";
import type { StoredExamResult } from "@/lib/db";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";

interface PeopleAndClassesPanelProps {
  classes: SchoolClass[];
  staff: StaffMember[];
  students: Student[];
  staffPasswords?: Record<string, string>;
  studentPasswords?: Record<string, string>;
  currentRole: UserRole;
  currentUserId: string;
  rolePermissions?: RolePermissionsConfig;
  isGhostMode?: boolean;
  onSendLetterTo?: (person: { id: string; name: string }) => void;
  onRosterAction: (
    payload: Record<string, unknown>,
    successMsg: string
  ) => Promise<boolean>;
  onAddStaff: (member: StaffMember) => Promise<void> | void;
  onAddStudent: (student: Student) => Promise<void> | void;
  onAddClass?: (cls: SchoolClass) => Promise<void> | void;
}

export function PeopleAndClassesPanel({
  classes,
  staff,
  students,
  staffPasswords = {},
  studentPasswords = {},
  currentRole,
  currentUserId,
  rolePermissions,
  isGhostMode = false,
  onSendLetterTo,
  onRosterAction,
  onAddStaff,
  onAddStudent,
  onAddClass,
}: PeopleAndClassesPanelProps) {
  const isAdmin = currentRole === "admin";
  const canCreateClass = hasGranularPermission(
    currentRole,
    "create_class",
    rolePermissions
  );
  const canEditClass = hasGranularPermission(
    currentRole,
    "edit_class",
    rolePermissions
  );
  const canDeleteClass = hasGranularPermission(
    currentRole,
    "delete_class",
    rolePermissions
  );
  const canManageClassMembers = hasGranularPermission(
    currentRole,
    "manage_class_members",
    rolePermissions
  );
  const canManageTeachers =
    isAdmin ||
    hasGranularPermission(currentRole, "manage_teachers", rolePermissions);
  const canManageStudents = hasGranularPermission(
    currentRole,
    "manage_students",
    rolePermissions
  );
  const canManageStudentsAndClasses = canManageStudents;

  // Class Members Add State
  const [addMemberTeacherId, setAddMemberTeacherId] = useState("");
  const [addMemberStudentId, setAddMemberStudentId] = useState("");
  const [savingClassMember, setSavingClassMember] = useState(false);

  const [subTab, setSubTab] = useState<"classes" | "staff" | "students">(
    "classes"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [staffRoleFilter, setStaffRoleFilter] = useState<"all" | UserRole>("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [savingCreate, setSavingCreate] = useState(false);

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
  const [dossierUserLogs, setDossierUserLogs] = useState<AuditEvent[]>([]);
  const [dossierLogsLoading, setDossierLogsLoading] = useState(false);

  // Edit Staff Modal State (Admin only)
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editStaffName, setEditStaffName] = useState("");
  const [editStaffRole, setEditStaffRole] = useState<UserRole>("teacher");
  const [editStaffRoleTitle, setEditStaffRoleTitle] = useState("");
  const [editStaffDept, setEditStaffDept] = useState("");
  const [editStaffPhone, setEditStaffPhone] = useState("");
  const [editStaffStatus, setEditStaffStatus] = useState<"active" | "on_leave">(
    "active"
  );
  const [editStaffClasses, setEditStaffClasses] = useState("");
  const [editStaff2FA, setEditStaff2FA] = useState(true);
  const [editStaffQuality, setEditStaffQuality] =
    useState<StreamQuality>("standard");
  const [editStaffNewPass, setEditStaffNewPass] = useState("");
  const [savingStaffEdit, setSavingStaffEdit] = useState(false);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(
    null
  );

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editStdName, setEditStdName] = useState("");
  const [editStdClassId, setEditStdClassId] = useState("");
  const [editStdParentPhone, setEditStdParentPhone] = useState("");
  const [editStdStudentPhone, setEditStdStudentPhone] = useState("");
  const [editStdMotherPhone, setEditStdMotherPhone] = useState("");
  const [editStdHomePhone, setEditStdHomePhone] = useState("");
  const [editStdFieldOfStudy, setEditStdFieldOfStudy] = useState("");
  const [editStdAddress, setEditStdAddress] = useState("");
  const [editStdGpa, setEditStdGpa] = useState("18.5");
  const [editStdDiscipline, setEditStdDiscipline] = useState("20");
  const [editStdTuitionStatus, setEditStdTuitionStatus] = useState<
    "paid" | "partial" | "overdue"
  >("paid");
  const [editStdTuitionPct, setEditStdTuitionPct] = useState("100");
  const [editStdNewPass, setEditStdNewPass] = useState("");
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const [confirmDeleteStdId, setConfirmDeleteStdId] = useState<string | null>(
    null
  );

  // Edit Class Modal State
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [editClsTitle, setEditClsTitle] = useState("");
  const [editClsGrade, setEditClsGrade] = useState("دهم");
  const [editClsField, setEditClsField] = useState("متوسطه");
  const [editClsTeacher, setEditClsTeacher] = useState("");
  const [editClsCapacity, setEditClsCapacity] = useState("35");
  const [editClsRoom, setEditClsRoom] = useState("");
  const [savingClassEdit, setSavingClassEdit] = useState(false);
  const [confirmDeleteClsId, setConfirmDeleteClsId] = useState<string | null>(
    null
  );

  // Add form state
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("teacher");
  const [newRoleTitle, setNewRoleTitle] = useState("دبیر تخصصی");
  const newDepartment = "دبیران";
  const [newPhone, setNewPhone] = useState("");
  const [newNationalId, setNewNationalId] = useState("");
  const [newClassId, setNewClassId] = useState(classes[0]?.id || "cls-101a");
  const [newClassTitle, setNewClassTitle] = useState("");
  const [newClassGrade, setNewClassGrade] = useState("دهم");

  const fetchUserAuditLogs = async (userId: string) => {
    setDossierUserLogs([]);
    setDossierLogsLoading(true);
    try {
      const res = await fetch(
        `/api/crm/roster?userLogsFor=${encodeURIComponent(userId)}`
      );
      const data = await res.json();
      if (data.ok && Array.isArray(data.userLogs)) {
        setDossierUserLogs(data.userLogs);
      }
    } catch {
      // ignore
    } finally {
      setDossierLogsLoading(false);
    }
  };

  const openStudentDossier = async (student: Student) => {
    setDossierStudent(student);
    setDossierExams([]);
    setDossierAttendance([]);
    void fetchUserAuditLogs(student.id);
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

  const openStaffDossier = (member: StaffMember) => {
    setDossierStaff(member);
    void fetchUserAuditLogs(member.id);
  };

  const openStaffEditor = (member: StaffMember) => {
    setEditingStaff(member);
    setEditStaffName(member.name);
    setEditStaffRole(member.role);
    setEditStaffRoleTitle(member.roleTitle);
    setEditStaffDept(member.department);
    setEditStaffPhone(member.phone);
    setEditStaffStatus(member.status);
    setEditStaffClasses(member.assignedClasses.join("، "));
    setEditStaff2FA(member.twoFactorEnabled);
    setEditStaffQuality(member.streamQuality || "standard");
    setEditStaffNewPass("");
    setConfirmDeleteStaffId(null);
  };

  const openStudentEditor = (student: Student) => {
    setEditingStudent(student);
    setEditStdName(student.name);
    setEditStdClassId(student.classId);
    setEditStdParentPhone(student.parentPhone);
    setEditStdStudentPhone(student.studentPhone || "");
    setEditStdMotherPhone(student.motherPhone || "");
    setEditStdHomePhone(student.homePhone || "");
    setEditStdFieldOfStudy(student.fieldOfStudy || "");
    setEditStdAddress(student.address || "");
    setEditStdGpa(String(student.gpa));
    setEditStdDiscipline(String(student.disciplineScore));
    setEditStdTuitionStatus(student.tuitionStatus);
    setEditStdTuitionPct(String(student.tuitionPaidPercent));
    setEditStdNewPass("");
    setConfirmDeleteStdId(null);
  };

  const openClassEditor = (cls: SchoolClass) => {
    setEditingClass(cls);
    setEditClsTitle(cls.title);
    setEditClsGrade(cls.grade);
    setEditClsField(cls.field);
    setEditClsTeacher(cls.homeroomTeacher);
    setEditClsCapacity(String(cls.capacity));
    setEditClsRoom(cls.roomNumber);
    setConfirmDeleteClsId(null);
  };

  const clean = (str: string) => str.replace(/[<>]/g, "").trim();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCreate) return;
    setSavingCreate(true);
    try {
      if (subTab === "classes") {
        const code = clean(newClassTitle).toUpperCase();
        if (!code) return;
        await onAddClass?.({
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
      if (!safeName || safeName.length < 2) return;

      if (subTab === "staff") {
        await onAddStaff({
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
        await onAddStudent({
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
    } finally {
      setSavingCreate(false);
    }
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || savingStaffEdit) return;
    const safeName = clean(editStaffName);
    if (safeName.length < 2) return;
    setSavingStaffEdit(true);
    try {
      const assigned = editStaffClasses
        .split(/[،,]/)
        .map((s) => clean(s))
        .filter(Boolean);

      const ok = await onRosterAction(
        {
          action: "update_staff",
          id: editingStaff.id,
          name: safeName,
          role: editStaffRole,
          roleTitle: clean(editStaffRoleTitle) || editingStaff.roleTitle,
          department: clean(editStaffDept) || editingStaff.department,
          phone: clean(editStaffPhone) || editingStaff.phone,
          status: editStaffStatus,
          assignedClasses: assigned.length > 0 ? assigned : ["همه"],
          twoFactorEnabled: editStaff2FA,
          streamQuality: editStaffQuality,
        },
        `مشخصات «${safeName}» با موفقیت بروزرسانی شد.`
      );
      if (ok) {
        setEditingStaff(null);
      }
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleResetStaffPassword = async (member: StaffMember) => {
    setSavingStaffEdit(true);
    try {
      await onRosterAction(
        { action: "reset_staff_password", id: member.id },
        `رمز عبور «${member.name}» به کد پرسنلی بازنشانی شد.`
      );
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleSetStaffPassword = async (member: StaffMember) => {
    const pass = editStaffNewPass.trim();
    if (pass.length < 4 || savingStaffEdit) return;
    setSavingStaffEdit(true);
    try {
      const ok = await onRosterAction(
        { action: "set_staff_password", id: member.id, newPassword: pass },
        `رمز عبور «${member.name}» با موفقیت تغییر یافت.`
      );
      if (ok) setEditStaffNewPass("");
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (confirmDeleteStaffId !== member.id) {
      setConfirmDeleteStaffId(member.id);
      return;
    }
    setSavingStaffEdit(true);
    try {
      const ok = await onRosterAction(
        { action: "delete_staff", id: member.id },
        `«${member.name}» از فهرست کادر حذف شد.`
      );
      if (ok) {
        setEditingStaff(null);
        setConfirmDeleteStaffId(null);
      }
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || savingStudentEdit) return;
    const safeName = clean(editStdName);
    if (safeName.length < 2) return;
    setSavingStudentEdit(true);
    try {
      const ok = await onRosterAction(
        {
          action: "update_student",
          id: editingStudent.id,
          name: safeName,
          classId: editStdClassId,
          parentPhone: clean(editStdParentPhone),
          studentPhone: clean(editStdStudentPhone),
          motherPhone: clean(editStdMotherPhone),
          homePhone: clean(editStdHomePhone),
          fieldOfStudy: clean(editStdFieldOfStudy),
          address: clean(editStdAddress),
          gpa: Math.min(20, Math.max(0, Number(editStdGpa) || 18.5)),
          disciplineScore: Math.min(
            20,
            Math.max(0, Number(editStdDiscipline) || 20)
          ),
          tuitionStatus: editStdTuitionStatus,
          tuitionPaidPercent: Math.min(
            100,
            Math.max(0, Number(editStdTuitionPct) || 0)
          ),
        },
        `پرونده «${safeName}» بروزرسانی شد.`
      );
      if (ok) {
        setEditingStudent(null);
      }
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleResetStudentPassword = async (st: Student) => {
    setSavingStudentEdit(true);
    try {
      await onRosterAction(
        { action: "reset_student_password", id: st.id },
        `رمز عبور «${st.name}» به کد ملی بازنشانی شد.`
      );
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleSetStudentPassword = async (st: Student) => {
    const pass = editStdNewPass.trim();
    if (pass.length < 4 || savingStudentEdit) return;
    setSavingStudentEdit(true);
    try {
      const ok = await onRosterAction(
        { action: "set_student_password", id: st.id, newPassword: pass },
        `رمز عبور «${st.name}» با موفقیت تغییر یافت.`
      );
      if (ok) setEditStdNewPass("");
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleDeleteStudent = async (st: Student) => {
    if (confirmDeleteStdId !== st.id) {
      setConfirmDeleteStdId(st.id);
      return;
    }
    setSavingStudentEdit(true);
    try {
      const ok = await onRosterAction(
        { action: "delete_student", id: st.id },
        `پرونده «${st.name}» حذف شد.`
      );
      if (ok) {
        setEditingStudent(null);
        setConfirmDeleteStdId(null);
      }
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleSaveClassEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass || savingClassEdit) return;
    setSavingClassEdit(true);
    try {
      const ok = await onRosterAction(
        {
          action: "update_class",
          id: editingClass.id,
          title: clean(editClsTitle) || editingClass.title,
          grade: editClsGrade,
          field: clean(editClsField) || editingClass.field,
          homeroomTeacher: clean(editClsTeacher) || "دبیر مربوطه",
          capacity: Math.min(100, Math.max(5, Number(editClsCapacity) || 35)),
          roomNumber: clean(editClsRoom) || editingClass.roomNumber,
        },
        `مشخصات کلاس «${editClsTitle}» بروزرسانی شد.`
      );
      if (ok) {
        setEditingClass(null);
      }
    } finally {
      setSavingClassEdit(false);
    }
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    if (confirmDeleteClsId !== cls.id) {
      setConfirmDeleteClsId(cls.id);
      return;
    }
    setSavingClassEdit(true);
    try {
      const ok = await onRosterAction(
        { action: "delete_class", id: cls.id },
        `کلاس «${cls.title}» حذف شد.`
      );
      if (ok) {
        setEditingClass(null);
        setConfirmDeleteClsId(null);
      }
    } finally {
      setSavingClassEdit(false);
    }
  };

  const filteredClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.grade.includes(searchQuery) ||
          c.homeroomTeacher.includes(searchQuery)
      ),
    [classes, searchQuery]
  );

  const filteredStaff = useMemo(
    () =>
      staff.filter((s) => {
        const matchesRole =
          staffRoleFilter === "all" || s.role === staffRoleFilter;
        const matchesQuery =
          !searchQuery ||
          s.name.includes(searchQuery) ||
          s.nationalId.includes(searchQuery) ||
          s.roleTitle.includes(searchQuery);
        return matchesRole && matchesQuery;
      }),
    [staff, staffRoleFilter, searchQuery]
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
          {subTab === "staff" && (
            <select
              value={staffRoleFilter}
              onChange={(e) =>
                setStaffRoleFilter(e.target.value as "all" | UserRole)
              }
              className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
            >
              <option value="all">همه نقش‌ها</option>
              <option value="admin">مدیر کل</option>
              <option value="deputy">معاون</option>
              <option value="teacher">دبیر</option>
            </select>
          )}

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

          {((subTab === "classes" && canCreateClass) ||
            (subTab === "staff" && canManageTeachers) ||
            (subTab === "students" && canManageStudents)) && (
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
          )}
        </div>
      </div>

      {/* Classes View */}
      {subTab === "classes" && filteredClasses.length === 0 && (
        <div className="card-clean p-8 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-[#0F766E] mx-auto opacity-80" />
          <h3 className="text-sm font-extrabold">کلاسی یافت نشد</h3>
          <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
            {currentRole === "teacher"
              ? "هنوز کلاسی به نام شما ثبت یا واگذار نشده است. می‌توانید اولین کلاس اختصاصی خود را بسازید یا از مدیر بخواهید کلاس‌هایتان را تخصیص دهد."
              : "کلاسی با این فیلتر یافت نشد."}
          </p>
          {canCreateClass && (
            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              تعریف کلاس جدید
            </button>
          )}
        </div>
      )}
      {subTab === "classes" && filteredClasses.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClasses.map((cls) => {
            const count = students.filter((s) => s.classCode === cls.code).length;
            const isOwner = Boolean(cls.ownerId && cls.ownerId === currentUserId);
            const canEditThisClass = canEditClass || (currentRole === "teacher" && isOwner);
            const canDeleteThisClass = canDeleteClass || (currentRole === "teacher" && isOwner);
            return (
              <div
                key={cls.id}
                className="card-clean p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-base font-extrabold">کلاس {cls.title}</h3>
                      {isOwner && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0F766E] text-[10px] font-bold">
                          کلاس شما
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B7280] mt-1">
                      پایه {cls.grade} • {cls.roomNumber}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      دبیر راهنما: {cls.homeroomTeacher}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#0F766E]/10 text-[#0F766E] tabular-nums">
                    {count} / {cls.capacity} نفر
                  </span>
                </div>

                <div className="pt-3 border-t border-[#E8EAEF] flex items-center justify-between text-xs gap-2">
                  <span className="text-[#6B7280] tabular-nums">
                    حضور: {cls.attendanceRate}%
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(canEditThisClass || canDeleteThisClass) && (
                      <button
                        onClick={() => openClassEditor(cls)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="ویرایش کلاس"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#0F766E]" />
                        ویرایش
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setAddMemberTeacherId("");
                        setAddMemberStudentId("");
                        setInspectedClass(cls);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                      {canManageClassMembers || isOwner ? "اعضای کلاس" : "لیست کلاس"}
                    </button>
                  </div>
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
                <th className="py-3.5 px-4 font-semibold">امنیت و وضعیت</th>
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAEF]">
              {filteredStaff.map((member) => (
                <tr key={member.id} className="hover:bg-[#F8F9FB]">
                  <td className="py-3 px-4 font-bold">
                    <span>{member.name}</span>
                    {!isGhostMode && member.id === currentUserId && (
                      <span className="mr-1.5 px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] text-[10px]">
                        شما
                      </span>
                    )}
                    {member.streamQuality && member.streamQuality !== "standard" && (
                      <span
                        className={`mr-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-0.5 ${
                          member.streamQuality === "ultra"
                            ? "bg-purple-500/15 text-purple-700"
                            : "bg-sky-500/15 text-sky-700"
                        }`}
                      >
                        <Video className="w-2.5 h-2.5" />
                        {member.streamQuality === "ultra" ? "FHD 1080p" : "HD 720p"}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#6B7280]" dir="ltr">
                    {member.nationalId}
                  </td>
                  <td className="py-3 px-4 text-[#6B7280]">{member.roleTitle}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold ${
                        member.status === "active"
                          ? "bg-emerald-500/10 text-emerald-600"
                          : "bg-amber-500/10 text-amber-600"
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      {member.status === "active" ? "فعال" : "مرخصی"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      {(isAdmin ||
                        (canManageTeachers && member.role === "teacher")) && (
                        <button
                          onClick={() => openStaffEditor(member)}
                          className="px-3 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          ویرایش
                        </button>
                      )}
                      <button
                        onClick={() => openStaffDossier(member)}
                        className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                        پرونده
                      </button>
                      {onSendLetterTo && (
                        <button
                          onClick={() =>
                            onSendLetterTo({ id: member.id, name: member.name })
                          }
                          className="p-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 cursor-pointer"
                          title="ارسال نامه فوری تمام‌صفحه"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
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
                    <div className="flex items-center gap-1.5">
                      {canManageStudentsAndClasses && (
                        <button
                          onClick={() => openStudentEditor(student)}
                          className="px-3 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          ویرایش
                        </button>
                      )}
                      <button
                        onClick={() => openStudentDossier(student)}
                        className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#0F766E]" />
                        پرونده
                      </button>
                      {onSendLetterTo && (
                        <button
                          onClick={() =>
                            onSendLetterTo({
                              id: student.id,
                              name: student.name,
                            })
                          }
                          className="p-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 cursor-pointer"
                          title="ارسال نامه فوری تمام‌صفحه"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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

      {/* Class Roster & Members Management Modal */}
      {inspectedClass && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-2xl p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <div>
                <h3 className="text-base font-extrabold">
                  اعضای کلاس {inspectedClass.title} (پایه {inspectedClass.grade})
                </h3>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  دبیران و دانش‌آموزان عضو این کلاس
                </p>
              </div>
              <button
                onClick={() => setInspectedClass(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-5 text-xs pr-1">
              {/* Assigned Teachers Section */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-[#0F766E] inline-flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    دبیران کلاس (
                    {
                      staff.filter((m) =>
                        m.assignedClasses.includes(inspectedClass.code)
                      ).length
                    }
                    )
                  </h4>
                </div>

                {(canManageClassMembers ||
                  (currentRole === "teacher" &&
                    inspectedClass.ownerId === currentUserId)) && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                    <select
                      value={addMemberTeacherId}
                      onChange={(e) => setAddMemberTeacherId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-[#E8EAEF] bg-white font-semibold"
                    >
                      <option value="">انتخاب دبیر برای افزودن به کلاس...</option>
                      {staff
                        .filter(
                          (m) => !m.assignedClasses.includes(inspectedClass.code)
                        )
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.roleTitle})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addMemberTeacherId || savingClassMember}
                      onClick={async () => {
                        if (!addMemberTeacherId || savingClassMember) return;
                        setSavingClassMember(true);
                        try {
                          const ok = await onRosterAction(
                            {
                              action: "add_class_member",
                              classId: inspectedClass.id,
                              memberType: "teacher",
                              memberId: addMemberTeacherId,
                            },
                            "دبیر به کلاس اضافه شد."
                          );
                          if (ok) setAddMemberTeacherId("");
                        } finally {
                          setSavingClassMember(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      افزودن دبیر
                    </button>
                  </div>
                )}

                <div className="divide-y divide-[#E8EAEF] border border-[#E8EAEF] rounded-xl px-3">
                  {staff.filter((m) =>
                    m.assignedClasses.includes(inspectedClass.code)
                  ).length === 0 ? (
                    <div className="py-3 text-[#6B7280]">
                      هنوز دبیری به این کلاس اختصاص داده نشده است.
                    </div>
                  ) : (
                    staff
                      .filter((m) =>
                        m.assignedClasses.includes(inspectedClass.code)
                      )
                      .map((m) => (
                        <div
                          key={m.id}
                          className="py-2.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold">{m.name}</span>
                            <span className="text-[#6B7280] mr-2">
                              ({m.roleTitle})
                            </span>
                          </div>
                          {(canManageClassMembers ||
                            (currentRole === "teacher" &&
                              inspectedClass.ownerId === currentUserId)) && (
                            <button
                              type="button"
                              disabled={savingClassMember}
                              onClick={async () => {
                                if (savingClassMember) return;
                                setSavingClassMember(true);
                                try {
                                  await onRosterAction(
                                    {
                                      action: "remove_class_member",
                                      classId: inspectedClass.id,
                                      memberType: "teacher",
                                      memberId: m.id,
                                    },
                                    `«${m.name}» از کلاس حذف شد.`
                                  );
                                } finally {
                                  setSavingClassMember(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              حذف از کلاس
                            </button>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Enrolled Students Section */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-[#0F766E] inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  دانش‌آموزان کلاس (
                  {
                    students.filter(
                      (s) =>
                        s.classCode === inspectedClass.code ||
                        s.classId === inspectedClass.id
                    ).length
                  }
                  )
                </h4>

                {(canManageClassMembers ||
                  (currentRole === "teacher" &&
                    inspectedClass.ownerId === currentUserId)) && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                    <select
                      value={addMemberStudentId}
                      onChange={(e) => setAddMemberStudentId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-[#E8EAEF] bg-white font-semibold"
                    >
                      <option value="">
                        انتخاب دانش‌آموز برای افزودن به کلاس...
                      </option>
                      {students
                        .filter(
                          (s) =>
                            s.classCode !== inspectedClass.code &&
                            s.classId !== inspectedClass.id
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.classCode})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addMemberStudentId || savingClassMember}
                      onClick={async () => {
                        if (!addMemberStudentId || savingClassMember) return;
                        setSavingClassMember(true);
                        try {
                          const ok = await onRosterAction(
                            {
                              action: "add_class_member",
                              classId: inspectedClass.id,
                              memberType: "student",
                              memberId: addMemberStudentId,
                            },
                            "دانش‌آموز به کلاس اضافه شد."
                          );
                          if (ok) setAddMemberStudentId("");
                        } finally {
                          setSavingClassMember(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      افزودن دانش‌آموز
                    </button>
                  </div>
                )}

                <div className="divide-y divide-[#E8EAEF] border border-[#E8EAEF] rounded-xl px-3">
                  {students
                    .filter(
                      (s) =>
                        s.classCode === inspectedClass.code ||
                        s.classId === inspectedClass.id
                    )
                    .map((st, idx) => (
                      <div
                        key={st.id}
                        className="py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold">
                            {idx + 1}. {st.name}
                          </span>
                          <span className="text-[#6B7280] mr-2 font-mono">
                            ({st.nationalId})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {canManageStudents && (
                            <button
                              onClick={() => {
                                setInspectedClass(null);
                                openStudentEditor(st);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] font-semibold cursor-pointer"
                            >
                              ویرایش
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setInspectedClass(null);
                              openStudentDossier(st);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-semibold cursor-pointer"
                          >
                            پرونده
                          </button>
                          {(canManageClassMembers ||
                            (currentRole === "teacher" &&
                              inspectedClass.ownerId === currentUserId)) && (
                            <button
                              type="button"
                              disabled={savingClassMember}
                              onClick={async () => {
                                if (savingClassMember) return;
                                setSavingClassMember(true);
                                try {
                                  await onRosterAction(
                                    {
                                      action: "remove_class_member",
                                      classId: inspectedClass.id,
                                      memberType: "student",
                                      memberId: st.id,
                                    },
                                    `«${st.name}» از کلاس خارج شد.`
                                  );
                                } finally {
                                  setSavingClassMember(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              حذف از کلاس
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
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
              <div className="flex items-center gap-2">
                {canManageStudentsAndClasses && (
                  <button
                    onClick={() => {
                      const target = dossierStudent;
                      setDossierStudent(null);
                      openStudentEditor(target);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    ویرایش پرونده
                  </button>
                )}
                <button
                  onClick={() => setDossierStudent(null)}
                  className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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

            <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                  اطلاعات تماس و تکمیل پروفایل
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                    dossierStudent.profileCompleted
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {dossierStudent.profileCompleted && (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  {dossierStudent.profileCompleted ? "پروفایل کامل" : "نیازمند تکمیل"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[#6B7280]">موبایل دانش‌آموز: </span>
                  <span className="font-mono font-bold" dir="ltr">
                    {dossierStudent.studentPhone || "ثبت نشده"}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280]">تلفن پدر/ولی: </span>
                  <span className="font-mono font-bold" dir="ltr">
                    {dossierStudent.parentPhone || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280]">تلفن مادر: </span>
                  <span className="font-mono font-bold" dir="ltr">
                    {dossierStudent.motherPhone || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280]">تلفن ثابت / اضطراری: </span>
                  <span className="font-mono font-bold" dir="ltr">
                    {dossierStudent.homePhone || dossierStudent.emergencyContact || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280]">رشته / گرایش: </span>
                  <span className="font-semibold">
                    {dossierStudent.fieldOfStudy || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280]">تاریخ تولد: </span>
                  <span className="font-mono">{dossierStudent.birthDate || "—"}</span>
                </div>
              </div>
              {dossierStudent.address && (
                <div className="text-[11px] text-[#374151] pt-1 border-t border-[#E8EAEF]">
                  <span className="text-[#6B7280]">نشانی: </span>
                  {dossierStudent.address}
                </div>
              )}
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
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold block">{ex.examTitle}</span>
                      <span className="text-[10px] text-[#6B7280]">
                        {(ex.tabSwitchCount ?? 0) + (ex.fullscreenExitCount ?? 0) > 0
                          ? `تخلف: ${(ex.tabSwitchCount ?? 0) + (ex.fullscreenExitCount ?? 0)} مورد`
                          : "بدون تخلف"}
                      </span>
                    </div>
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

            <div className="space-y-2">
              <h4 className="font-bold inline-flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#0F766E]" />
                لاگ فعالیت‌ها و امنیت پرونده ({dossierUserLogs.length})
              </h4>
              {dossierLogsLoading ? (
                <p className="text-[#6B7280] inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  در حال دریافت لاگ‌های اختصاصی کاربر...
                </p>
              ) : dossierUserLogs.length === 0 ? (
                <p className="text-[#6B7280]">رویدادی برای این پرونده ثبت نشده است.</p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pl-1">
                  {dossierUserLogs.slice(0, 30).map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <span className="font-bold text-[#111827] block">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-[#6B7280] block">
                          {log.details}
                        </span>
                      </div>
                      <div className="text-left shrink-0">
                        <span className="text-[10px] font-mono text-[#6B7280] block" dir="ltr">
                          {new Date(log.timestamp).toLocaleString("fa-IR")}
                        </span>
                        {log.category && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                            {log.category}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Staff Dossier Modal */}
      {dossierStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-lg p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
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
                <span className="text-[#6B7280]">شماره تماس: </span>
                <span className="font-mono font-bold" dir="ltr">
                  {dossierStaff.phone}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280]">کلاس‌ها: </span>
                <span className="font-bold">
                  {dossierStaff.assignedClasses.join("، ")}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280]">کیفیت استریم کلاس آنلاین: </span>
                <span className="font-bold text-[#0F766E]">
                  {dossierStaff.streamQuality === "ultra"
                    ? "فوق‌العاده (Full HD 1080p)"
                    : dossierStaff.streamQuality === "high"
                    ? "بالا (HD 720p)"
                    : "استاندارد (540p)"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold inline-flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#0F766E]" />
                لاگ فعالیت‌های این عضو ({dossierUserLogs.length})
              </h4>
              {dossierLogsLoading ? (
                <p className="text-[#6B7280] inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  در حال بارگذاری لاگ...
                </p>
              ) : dossierUserLogs.length === 0 ? (
                <p className="text-[#6B7280]">لاگی برای این عضو ثبت نشده است.</p>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-1.5 pl-1">
                  {dossierUserLogs.slice(0, 25).map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-start justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold block">{log.action}</span>
                        <span className="text-[11px] text-[#6B7280]">
                          {log.details}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#6B7280] shrink-0" dir="ltr">
                        {new Date(log.timestamp).toLocaleString("fa-IR")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    const target = dossierStaff;
                    setDossierStaff(null);
                    openStaffEditor(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  ویرایش مشخصات این عضو
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff &&
        (isAdmin || (canManageTeachers && editingStaff.role === "teacher")) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStaffEdit}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                ویرایش مشخصات کادر — {editingStaff.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                نام و نام خانوادگی
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={editStaffName}
                onChange={(e) => setEditStaffName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">نقش دسترسی</label>
                <select
                  value={editStaffRole}
                  onChange={(e) => setEditStaffRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="teacher">دبیر</option>
                  <option value="deputy">معاون آموزشی</option>
                  <option value="admin">مدیر کل</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">وضعیت فعالیت</label>
                <select
                  value={editStaffStatus}
                  onChange={(e) =>
                    setEditStaffStatus(e.target.value as "active" | "on_leave")
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="active">فعال</option>
                  <option value="on_leave">مرخصی / غیرفعال</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">عنوان سمت</label>
                <input
                  type="text"
                  value={editStaffRoleTitle}
                  onChange={(e) => setEditStaffRoleTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">گروه / بخش</label>
                <input
                  type="text"
                  value={editStaffDept}
                  onChange={(e) => setEditStaffDept(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">شماره تماس</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editStaffPhone}
                  onChange={(e) => setEditStaffPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  کیفیت پخش زنده و ویدیو (همیار)
                </label>
                <select
                  value={editStaffQuality}
                  onChange={(e) =>
                    setEditStaffQuality(e.target.value as StreamQuality)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="standard">استاندارد (540p — مصرف بهینه)</option>
                  <option value="high">کیفیت بالا (HD 720p)</option>
                  <option value="ultra">فوق‌العاده (Full HD 1080p ویژه)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold">کلاس‌های مجاز (تخصیص سریع)</label>
              <div className="flex flex-wrap gap-1.5 pb-1">
                {classes.map((cls) => {
                  const selected = editStaffClasses
                    .split(/[،,]/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .includes(cls.code);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        const list = editStaffClasses
                          .split(/[،,]/)
                          .map((s) => s.trim())
                          .filter((s) => Boolean(s) && s !== "همه");
                        const next = selected
                          ? list.filter((c) => c !== cls.code)
                          : [...list, cls.code];
                        setEditStaffClasses(next.join("، "));
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        selected
                          ? "bg-[#0F766E] text-white border-[#0F766E]"
                          : "bg-[#F8F9FB] text-[#6B7280] border-[#E8EAEF]"
                      }`}
                    >
                      {cls.code}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setEditStaffClasses("همه")}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    editStaffClasses.includes("همه")
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-[#F8F9FB] text-[#6B7280] border-[#E8EAEF]"
                  }`}
                >
                  همه کلاس‌ها
                </button>
              </div>
              <input
                type="text"
                value={editStaffClasses}
                onChange={(e) => setEditStaffClasses(e.target.value)}
                placeholder="مثال: 101A، 102B یا همه"
                className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF]"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={editStaff2FA}
                onChange={(e) => setEditStaff2FA(e.target.checked)}
                className="accent-[#0F766E]"
              />
              <span className="font-semibold">تایید دومرحله‌ای (2FA) فعال باشد</span>
            </label>

            <div className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0F766E]" />
                  رمز عبور فعلی (ساده)
                </span>
                <span className="font-mono font-bold text-[#0F766E]" dir="ltr">
                  {staffPasswords[editingStaff.id] || editingStaff.nationalId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={editStaffNewPass}
                  onChange={(e) => setEditStaffNewPass(e.target.value)}
                  placeholder="رمز جدید (حداقل ۴ کاراکتر)"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#E8EAEF] font-mono"
                />
                <button
                  type="button"
                  disabled={savingStaffEdit || editStaffNewPass.trim().length < 4}
                  onClick={() => handleSetStaffPassword(editingStaff)}
                  className="px-3 py-2 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  تغییر رمز
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8EAEF]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingStaffEdit}
                  onClick={() => handleResetStaffPassword(editingStaff)}
                  className="px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="بازنشانی رمز عبور به کد پرسنلی"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  ریست رمز
                </button>
                {editingStaff.id !== currentUserId && (
                  <button
                    type="button"
                    disabled={savingStaffEdit}
                    onClick={() => handleDeleteStaff(editingStaff)}
                    className={`px-3 py-2 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                      confirmDeleteStaffId === editingStaff.id
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {confirmDeleteStaffId === editingStaff.id
                      ? "تایید حذف"
                      : "حذف"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={savingStaffEdit}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingStaffEdit && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {savingStaffEdit ? "در حال بروزرسانی..." : "ذخیره تغییرات"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && canManageStudentsAndClasses && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStudentEdit}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                ویرایش دانش‌آموز — {editingStudent.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                نام و نام خانوادگی
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={editStdName}
                onChange={(e) => setEditStdName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">کلاس</label>
                <select
                  value={editStdClassId}
                  onChange={(e) => setEditStdClassId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.grade})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">تلفن پدر / ولی</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editStdParentPhone}
                  onChange={(e) => setEditStdParentPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">موبایل دانش‌آموز</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editStdStudentPhone}
                  onChange={(e) => setEditStdStudentPhone(e.target.value)}
                  placeholder="0912..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">موبایل مادر</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editStdMotherPhone}
                  onChange={(e) => setEditStdMotherPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">تلفن ثابت منزل</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editStdHomePhone}
                  onChange={(e) => setEditStdHomePhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">رشته / گرایش</label>
                <input
                  type="text"
                  value={editStdFieldOfStudy}
                  onChange={(e) => setEditStdFieldOfStudy(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">نشانی منزل</label>
              <input
                type="text"
                value={editStdAddress}
                onChange={(e) => setEditStdAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">معدل کل</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={20}
                  value={editStdGpa}
                  onChange={(e) => setEditStdGpa(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">نمره انضباط</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={20}
                  value={editStdDiscipline}
                  onChange={(e) => setEditStdDiscipline(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">وضعیت شهریه</label>
                <select
                  value={editStdTuitionStatus}
                  onChange={(e) =>
                    setEditStdTuitionStatus(
                      e.target.value as "paid" | "partial" | "overdue"
                    )
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="paid">تسویه کامل</option>
                  <option value="partial">اقساطی</option>
                  <option value="overdue">نیازمند پیگیری</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">درصد پرداخت</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editStdTuitionPct}
                  onChange={(e) => setEditStdTuitionPct(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0F766E]" />
                  رمز عبور فعلی (ساده)
                </span>
                <span className="font-mono font-bold text-[#0F766E]" dir="ltr">
                  {studentPasswords[editingStudent.id] || editingStudent.nationalId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={editStdNewPass}
                  onChange={(e) => setEditStdNewPass(e.target.value)}
                  placeholder="رمز جدید (حداقل ۴ کاراکتر)"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#E8EAEF] font-mono"
                />
                <button
                  type="button"
                  disabled={savingStudentEdit || editStdNewPass.trim().length < 4}
                  onClick={() => handleSetStudentPassword(editingStudent)}
                  className="px-3 py-2 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  تغییر رمز
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8EAEF]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingStudentEdit}
                  onClick={() => handleResetStudentPassword(editingStudent)}
                  className="px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  ریست رمز
                </button>
                <button
                  type="button"
                  disabled={savingStudentEdit}
                  onClick={() => handleDeleteStudent(editingStudent)}
                  className={`px-3 py-2 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                    confirmDeleteStdId === editingStudent.id
                      ? "bg-rose-600 text-white"
                      : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmDeleteStdId === editingStudent.id
                    ? "تایید حذف"
                    : "حذف"}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={savingStudentEdit}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingStudentEdit && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {savingStudentEdit ? "در حال بروزرسانی..." : "ذخیره تغییرات"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Class Modal */}
      {editingClass &&
        (canEditClass ||
          (currentRole === "teacher" &&
            editingClass.ownerId === currentUserId)) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClassEdit}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                ویرایش کلاس — {editingClass.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingClass(null)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">کد / عنوان کلاس</label>
                <input
                  type="text"
                  required
                  value={editClsTitle}
                  onChange={(e) => setEditClsTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">پایه</label>
                <select
                  value={editClsGrade}
                  onChange={(e) => setEditClsGrade(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  <option value="دهم">دهم</option>
                  <option value="یازدهم">یازدهم</option>
                  <option value="دوازدهم">دوازدهم</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">دبیر راهنما</label>
                <select
                  value={editClsTeacher}
                  onChange={(e) => setEditClsTeacher(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                >
                  <option value="دبیر مربوطه">دبیر مربوطه</option>
                  {staff.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">ظرفیت کلاس</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={editClsCapacity}
                  onChange={(e) => setEditClsCapacity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">شماره اتاق</label>
                <input
                  type="text"
                  value={editClsRoom}
                  onChange={(e) => setEditClsRoom(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">رشته / مقطع</label>
                <input
                  type="text"
                  value={editClsField}
                  onChange={(e) => setEditClsField(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E8EAEF]">
              {canDeleteClass ? (
                <button
                  type="button"
                  disabled={savingClassEdit}
                  onClick={() => handleDeleteClass(editingClass)}
                  className={`px-3 py-2 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                    confirmDeleteClsId === editingClass.id
                      ? "bg-rose-600 text-white"
                      : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmDeleteClsId === editingClass.id ? "تایید حذف" : "حذف"}
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingClass(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] text-[#6B7280] cursor-pointer"
                >
                  انصراف
                </button>
                {canEditClass && (
                  <button
                    type="submit"
                    disabled={savingClassEdit}
                    className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {savingClassEdit && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {savingClassEdit ? "در حال بروزرسانی..." : "ذخیره تغییرات"}
                  </button>
                )}
              </div>
            </div>
          </form>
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
                  disabled={savingCreate}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingCreate && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {savingCreate ? "در حال ذخیره..." : "ذخیره"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
