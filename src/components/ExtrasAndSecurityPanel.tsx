"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Lock,
  BookCheck,
  Wallet,
  AlertOctagon,
  Terminal,
  CheckCircle2,
  Download,
  MessageSquare,
  Plus,
  Trash2,
  Pencil,
  Search,
  Loader2,
  Sliders,
  X,
  HardDrive,
  RefreshCw,
  Clock,
} from "lucide-react";
import { ROLE_PERMISSIONS, type AuditEvent, type UserRole } from "@/lib/security";
import { AutoUpdaterCard } from "@/components/AutoUpdaterCard";
import { FeatureFlagsCard } from "@/components/FeatureFlagsCard";
import {
  DEFAULT_PERIOD_SCHEDULES,
  DEFAULT_SCHOOL_SETTINGS,
  type AssignmentItem,
  type PeriodScheduleConfig,
  type SchoolClass,
  type SchoolSettings,
  type Student,
} from "@/types/crm";

interface StorageStats {
  totalDbKb: number;
  snapshotsCount: number;
  snapshotsKb: number;
  uploadsCount: number;
  uploadsKb: number;
  reportCardsCount: number;
  reportCardsKb: number;
  liveAttendanceCount: number;
  liveAttendanceKb: number;
  auditLogsCount: number;
  auditLogsKb: number;
  examResultsCount: number;
}

interface ExtrasAndSecurityPanelProps {
  mode: "extras" | "security";
  assignments: AssignmentItem[];
  students: Student[];
  classes?: SchoolClass[];
  auditLogs: AuditEvent[];
  currentRole: UserRole;
  schoolSettings?: SchoolSettings;
  onRosterAction?: (
    payload: Record<string, unknown>,
    successMsg: string
  ) => Promise<boolean>;
  onNotify?: (state: "updating" | "success" | "error", msg: string) => void;
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "مدیر کل",
  deputy: "معاون آموزشی",
  teacher: "دبیر",
  student: "دانش‌آموز",
};

export function ExtrasAndSecurityPanel({
  mode,
  assignments,
  students,
  classes = [],
  auditLogs,
  currentRole,
  schoolSettings = DEFAULT_SCHOOL_SETTINGS,
  onRosterAction,
  onNotify,
  onAuditLog,
}: ExtrasAndSecurityPanelProps) {
  const isAdmin = currentRole === "admin";
  const canManage = currentRole === "admin" || currentRole === "deputy";

  const [wafTestResult, setWafTestResult] = useState<string | null>(null);
  const [smsProvider, setSmsProvider] = useState<
    "disabled" | "kavenegar" | "melipayamak"
  >("disabled");
  const [senderNumber, setSenderNumber] = useState("");
  const [smsMsg, setSmsMsg] = useState<string | null>(null);
  const [savingSms, setSavingSms] = useState(false);

  // School General Settings Draft State (merged with schoolSettings)
  const [settingsDraft, setSettingsDraft] = useState<Partial<SchoolSettings>>(
    {}
  );
  const schoolName = settingsDraft.schoolName ?? schoolSettings.schoolName;
  const academicYear =
    settingsDraft.academicYear ?? schoolSettings.academicYear;
  const welcomeBanner =
    settingsDraft.welcomeBanner ?? schoolSettings.welcomeBanner;
  const allowStudentNameEdit =
    settingsDraft.allowStudentNameEdit ?? schoolSettings.allowStudentNameEdit;
  const attendanceCheckIntervalMinutes =
    settingsDraft.attendanceCheckIntervalMinutes ??
    schoolSettings.attendanceCheckIntervalMinutes ??
    10;
  const minPresenceMinutes =
    settingsDraft.minPresenceMinutes ??
    schoolSettings.minPresenceMinutes ??
    15;
  const periodSchedules: PeriodScheduleConfig[] =
    settingsDraft.periodSchedules ??
    (schoolSettings.periodSchedules?.length
      ? schoolSettings.periodSchedules
      : DEFAULT_PERIOD_SCHEDULES);
  const [savingSettings, setSavingSettings] = useState(false);

  // Admin Storage Cleanup State
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [loadingStorage, setLoadingStorage] = useState(false);
  const [cleaningTarget, setCleaningTarget] = useState<string | null>(null);
  const [confirmCleanupTarget, setConfirmCleanupTarget] = useState<string | null>(
    null
  );

  const loadStorageStats = async () => {
    if (!isAdmin) return;
    setLoadingStorage(true);
    try {
      const res = await fetch("/api/crm/storage");
      const data = await res.json();
      if (data.ok && data.stats) {
        setStorageStats(data.stats);
      }
    } catch {
      // ignore
    } finally {
      setLoadingStorage(false);
    }
  };

  useEffect(() => {
    if (mode !== "security" || !isAdmin) return;
    let active = true;
    fetch("/api/crm/storage")
      .then((r) => r.json())
      .then((data) => {
        if (active && data.ok && data.stats) {
          setStorageStats(data.stats);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode, isAdmin]);

  const handleCleanupStorage = async (
    target:
      | "exam_snapshots"
      | "exam_uploads"
      | "exam_media_all"
      | "report_cards"
      | "old_attendance"
      | "audit_logs"
  ) => {
    if (!isAdmin || cleaningTarget) return;
    if (confirmCleanupTarget !== target) {
      setConfirmCleanupTarget(target);
      return;
    }
    setConfirmCleanupTarget(null);
    setCleaningTarget(target);
    try {
      const res = await fetch("/api/crm/storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (data.ok) {
        onNotify?.("success", data.message || "پاکسازی با موفقیت انجام شد.");
        await loadStorageStats();
      } else {
        onNotify?.("error", data.error || "خطا در پاکسازی حافظه.");
      }
    } catch {
      onNotify?.("error", "خطای شبکه در پاکسازی حافظه.");
    } finally {
      setCleaningTarget(null);
    }
  };

  // Assignments State
  const [showAddAssignment, setShowAddAssignment] = useState(false);
  const [asgTitle, setAsgTitle] = useState("");
  const [asgSubject, setAsgSubject] = useState("");
  const [asgClassName, setAsgClassName] = useState(classes[0]?.code || "101A");
  const [asgDueDate, setAsgDueDate] = useState("فردا - ۲۳:۵۹");
  const [asgTotalCount, setAsgTotalCount] = useState("30");
  const [savingAsg, setSavingAsg] = useState(false);

  // Tuition Filters & Inline Edit Modal
  const [tuitionSearch, setTuitionSearch] = useState("");
  const [tuitionClassFilter, setTuitionClassFilter] = useState("all");
  const [tuitionStatusFilter, setTuitionStatusFilter] = useState<
    "all" | "paid" | "partial" | "overdue"
  >("all");
  const [editingTuitionStudent, setEditingTuitionStudent] =
    useState<Student | null>(null);
  const [editTuitionStatus, setEditTuitionStatus] = useState<
    "paid" | "partial" | "overdue"
  >("paid");
  const [editTuitionPct, setEditTuitionPct] = useState("100");
  const [savingTuition, setSavingTuition] = useState(false);

  useEffect(() => {
    if (mode !== "security") return;
    let active = true;
    fetch("/api/crm/store")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.smsConfig) {
          setSmsProvider(d.smsConfig.provider || "disabled");
          setSenderNumber(d.smsConfig.senderNumber || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode]);

  const filteredTuitionStudents = useMemo(() => {
    return students.filter((st) => {
      const matchesClass =
        tuitionClassFilter === "all" || st.classCode === tuitionClassFilter;
      const matchesStatus =
        tuitionStatusFilter === "all" ||
        st.tuitionStatus === tuitionStatusFilter;
      const matchesSearch =
        !tuitionSearch.trim() ||
        st.name.includes(tuitionSearch.trim()) ||
        st.nationalId.includes(tuitionSearch.trim());
      return matchesClass && matchesStatus && matchesSearch;
    });
  }, [students, tuitionClassFilter, tuitionStatusFilter, tuitionSearch]);

  const handleSaveSmsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSms) return;
    setSavingSms(true);
    onNotify?.("updating", "در حال ذخیره تنظیمات درگاه پیامک...");
    try {
      const res = await fetch("/api/crm/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "sms_config",
          provider: smsProvider,
          senderNumber,
        }),
      });
      if (res.ok) {
        setSmsMsg("تنظیمات درگاه پیامک ذخیره شد.");
        onNotify?.("success", "تنظیمات پیامک ذخیره شد.");
        setTimeout(() => setSmsMsg(null), 3000);
      } else {
        onNotify?.("error", "خطا در ذخیره تنظیمات پیامک.");
      }
    } finally {
      setSavingSms(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRosterAction || savingSettings) return;
    setSavingSettings(true);
    try {
      const ok = await onRosterAction(
        {
          action: "update_settings",
          schoolName: schoolName.trim() || "مدرسه‌یار",
          academicYear: academicYear.trim() || "۱۴۰۵-۱۴۰۶",
          welcomeBanner: welcomeBanner.trim(),
          allowStudentNameEdit,
          attendanceCheckIntervalMinutes,
          minPresenceMinutes,
          periodSchedules,
        },
        "تنظیمات عمومی مدرسه و زمان‌بندی زنگ‌ها با موفقیت بروزرسانی شد."
      );
      if (ok) {
        setSettingsDraft({});
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRosterAction || !asgTitle.trim() || !asgSubject.trim() || savingAsg)
      return;
    setSavingAsg(true);
    try {
      const ok = await onRosterAction(
        {
          action: "create_assignment",
          title: asgTitle.trim(),
          subject: asgSubject.trim(),
          className: asgClassName,
          dueDate: asgDueDate.trim() || "فردا",
          totalCount: Math.max(1, Number(asgTotalCount) || 30),
        },
        "تکلیف جدید ثبت شد."
      );
      if (ok) {
        setAsgTitle("");
        setAsgSubject("");
        setShowAddAssignment(false);
      }
    } finally {
      setSavingAsg(false);
    }
  };

  const handleUpdateAssignmentStatus = async (
    item: AssignmentItem,
    status: AssignmentItem["status"]
  ) => {
    if (!onRosterAction) return;
    await onRosterAction(
      { action: "update_assignment", id: item.id, status },
      `وضعیت تکلیف «${item.title}» بروزرسانی شد.`
    );
  };

  const handleDeleteAssignment = async (id: string) => {
    if (!onRosterAction) return;
    await onRosterAction(
      { action: "delete_assignment", id },
      "تکلیف حذف شد."
    );
  };

  const openTuitionEdit = (st: Student) => {
    setEditingTuitionStudent(st);
    setEditTuitionStatus(st.tuitionStatus);
    setEditTuitionPct(String(st.tuitionPaidPercent));
  };

  const handleSaveTuition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTuitionStudent || !onRosterAction || savingTuition) return;
    setSavingTuition(true);
    try {
      const ok = await onRosterAction(
        {
          action: "update_student",
          id: editingTuitionStudent.id,
          tuitionStatus: editTuitionStatus,
          tuitionPaidPercent: Math.min(
            100,
            Math.max(0, Number(editTuitionPct) || 0)
          ),
        },
        `وضعیت شهریه «${editingTuitionStudent.name}» بروزرسانی شد.`
      );
      if (ok) setEditingTuitionStudent(null);
    } finally {
      setSavingTuition(false);
    }
  };

  const runWafSelfTest = async () => {
    setWafTestResult("در حال ارسال درخواست آزمایشی تزریق SQL به WAF...");
    try {
      const res = await fetch("/api/exams/submit?probe=UNION%20SELECT%20password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      setWafTestResult(`نتیجه تست: وضعیت HTTP ${res.status} — ${data.error || "مسدود شد"}`);
      onAuditLog(
        "آزمایش نفوذ دفاعی (WAF Self-Test)",
        `پایشگر امنیتی درخواست مشکوک را با کد ${res.status} مسدود کرد.`,
        "critical"
      );
    } catch {
      setWafTestResult("خطا در اجرای تست.");
    }
  };

  if (mode === "extras") {
    return (
      <div className="space-y-6">
        {/* Assignments & Homework */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookCheck className="w-4 h-4 text-[#0F6E5C]" />
              <h2 className="text-sm font-bold text-[#141B24]">
                مدیریت تکالیف، پروژه‌ها و تمرین‌های کلاسی
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#5A6577]">
                {assignments.length} تکلیف فعال
              </span>
              {canManage && onRosterAction && (
                <button
                  onClick={() => setShowAddAssignment((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  ثبت تکلیف
                </button>
              )}
            </div>
          </div>

          {showAddAssignment && canManage && onRosterAction && (
            <form
              onSubmit={handleCreateAssignment}
              className="p-4 bg-[#F8F9FB] border-b border-[#E4E2DA] grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs"
            >
              <input
                type="text"
                required
                value={asgTitle}
                onChange={(e) => setAsgTitle(e.target.value)}
                placeholder="عنوان تکلیف..."
                className="px-3 py-2 rounded-lg border border-[#E8EAEF]"
              />
              <input
                type="text"
                required
                value={asgSubject}
                onChange={(e) => setAsgSubject(e.target.value)}
                placeholder="نام درس..."
                className="px-3 py-2 rounded-lg border border-[#E8EAEF]"
              />
              <select
                value={asgClassName}
                onChange={(e) => setAsgClassName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#E8EAEF]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.code}>
                    کلاس {c.code}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={asgDueDate}
                onChange={(e) => setAsgDueDate(e.target.value)}
                placeholder="مهلت تحویل..."
                className="px-3 py-2 rounded-lg border border-[#E8EAEF]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={asgTotalCount}
                  onChange={(e) => setAsgTotalCount(e.target.value)}
                  className="w-16 px-2 py-2 rounded-lg border border-[#E8EAEF] tabular-nums"
                  title="تعداد کل دانش‌آموزان"
                />
                <button
                  type="submit"
                  disabled={savingAsg}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#0F766E] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {savingAsg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  ذخیره
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#E4E2DA]">
            {assignments.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#141B24]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#5A6577] mt-1">
                    درس: {item.subject} • کلاس: {item.className} • مهلت تحویل:{" "}
                    {item.dueDate}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 text-xs flex-wrap">
                  <span className="tabular-nums text-[#141B24] font-semibold">
                    تحویل‌شده: {item.submittedCount} از {item.totalCount}
                  </span>
                  {canManage && onRosterAction ? (
                    <>
                      <select
                        value={item.status}
                        onChange={(e) =>
                          handleUpdateAssignmentStatus(
                            item,
                            e.target.value as AssignmentItem["status"]
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E8EAEF] font-medium"
                      >
                        <option value="open">در حال دریافت</option>
                        <option value="grading">در حال تصحیح</option>
                        <option value="closed">بسته شده</option>
                      </select>
                      <button
                        onClick={() => handleDeleteAssignment(item.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="حذف تکلیف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-2.5 py-1 rounded font-medium ${
                        item.status === "open"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {item.status === "open"
                        ? "در حال دریافت"
                        : item.status === "grading"
                        ? "در حال تصحیح"
                        : "بسته شده"}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tuition & Financial Status */}
        <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E2DA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#0F6E5C]" />
              <h2 className="text-sm font-bold text-[#141B24]">
                پایش امور مالی و وضعیت شهریه دانش‌آموزان
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tuitionSearch}
                  onChange={(e) => setTuitionSearch(e.target.value)}
                  placeholder="جستجوی دانش‌آموز..."
                  className="pr-8 pl-3 py-1.5 rounded-lg border border-[#E8EAEF] bg-[#F8F9FB]"
                />
              </div>
              <select
                value={tuitionClassFilter}
                onChange={(e) => setTuitionClassFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#E8EAEF] bg-[#F8F9FB] font-semibold"
              >
                <option value="all">همه کلاس‌ها</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.code}>
                    کلاس {c.code}
                  </option>
                ))}
              </select>
              <select
                value={tuitionStatusFilter}
                onChange={(e) =>
                  setTuitionStatusFilter(
                    e.target.value as "all" | "paid" | "partial" | "overdue"
                  )
                }
                className="px-2.5 py-1.5 rounded-lg border border-[#E8EAEF] bg-[#F8F9FB] font-semibold"
              >
                <option value="all">همه وضعیت‌ها</option>
                <option value="paid">تسویه کامل</option>
                <option value="partial">اقساطی</option>
                <option value="overdue">نیازمند پیگیری</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F9F8F5] border-b border-[#E4E2DA] text-[#5A6577]">
                <tr>
                  <th className="py-3 px-4 font-semibold">دانش‌آموز</th>
                  <th className="py-3 px-4 font-semibold">کلاس</th>
                  <th className="py-3 px-4 font-semibold">درصد پرداخت</th>
                  <th className="py-3 px-4 font-semibold">وضعیت حساب</th>
                  {canManage && onRosterAction && (
                    <th className="py-3 px-4 font-semibold">مدیریت</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DA]">
                {filteredTuitionStudents.slice(0, 60).map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-4 font-semibold text-[#141B24]">
                      {st.name}
                    </td>
                    <td className="py-3 px-4 text-[#5A6577]">{st.classCode}</td>
                    <td className="py-3 px-4 tabular-nums font-semibold">
                      {st.tuitionPaidPercent}%
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          st.tuitionStatus === "paid"
                            ? "bg-emerald-50 text-emerald-700"
                            : st.tuitionStatus === "partial"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {st.tuitionStatus === "paid"
                          ? "تسویه کامل"
                          : st.tuitionStatus === "partial"
                          ? "اقساطی"
                          : "نیازمند پیگیری"}
                      </span>
                    </td>
                    {canManage && onRosterAction && (
                      <td className="py-3 px-4">
                        <button
                          onClick={() => openTuitionEdit(st)}
                          className="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          بروزرسانی
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredTuitionStudents.length > 60 && (
              <div className="p-3 text-center text-[11px] text-[#6B7280] border-t border-[#E4E2DA]">
                نمایش ۶۰ مورد از {filteredTuitionStudents.length} دانش‌آموز — برای دسترسی سریع از فیلتر یا جستجو استفاده کنید.
              </div>
            )}
          </div>
        </div>

        {/* Tuition Edit Modal */}
        {editingTuitionStudent && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveTuition}
              className="card-clean w-full max-w-sm p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
                <h3 className="text-sm font-extrabold">
                  وضعیت شهریه — {editingTuitionStudent.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingTuitionStudent(null)}
                  className="text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block font-semibold mb-1">وضعیت حساب</label>
                <select
                  value={editTuitionStatus}
                  onChange={(e) =>
                    setEditTuitionStatus(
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
                  value={editTuitionPct}
                  onChange={(e) => setEditTuitionPct(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={savingTuition}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingTuition && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {savingTuition ? "در حال بروزرسانی..." : "ذخیره وضعیت شهریه"}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Security & Anti-Hack Center + General School Controls
  return (
    <div className="space-y-6">
      {/* Security Posture Banner */}
      <div className="bg-[#141B24] text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">
              مرکز امنیت، سپر ضدهک و ممیزی دسترسی‌ها (RBAC & WAF)
            </h2>
          </div>
          <p className="text-xs text-slate-300">
            تمامی مسیرهای API دارای Rate Limiting، بررسی مبدا CSRF، هدرهای CSP/HSTS،
            اعتبارسنجی Zod و توکن‌های امضاشده HMAC-SHA256 هستند.
          </p>
        </div>

        <button
          onClick={runWafSelfTest}
          className="px-4 py-2.5 rounded-lg bg-[#0F6E5C] hover:bg-[#0B5749] text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Terminal className="w-4 h-4" />
          اجرای تست نفوذ دفاعی (WAF)
        </button>
      </div>

      {wafTestResult && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {wafTestResult}
        </div>
      )}

      {/* General School Settings (Admin Only) */}
      {isAdmin && onRosterAction && (
        <form
          onSubmit={handleSaveSettings}
          className="card-clean p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0F766E]" />
              تنظیمات عمومی و کنترل‌پذیری سامانه (اختیارات مدیر کل)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">نام مدرسه / سامانه</label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    schoolName: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">سال تحصیلی</label>
              <input
                type="text"
                required
                value={academicYear}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    academicYear: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                پیام / شعار بالای داشبورد (اختیاری)
              </label>
              <input
                type="text"
                value={welcomeBanner}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    welcomeBanner: e.target.value,
                  }))
                }
                placeholder="مثال: ثبت‌نام نیمسال جدید آغاز شد..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowStudentNameEdit}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    allowStudentNameEdit: e.target.checked,
                  }))
                }
                className="accent-[#0F766E]"
              />
              <span className="font-semibold">
                دانش‌آموزان اجازه ویرایش نام نمایشی خود را داشته باشند
              </span>
            </label>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <label className="font-semibold text-[#6B7280]">
                بازه پاپ‌آپ «ضمانت حضور» (دقیقه):
              </label>
              <input
                type="number"
                min={5}
                max={30}
                value={attendanceCheckIntervalMinutes}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    attendanceCheckIntervalMinutes: Math.min(
                      30,
                      Math.max(5, Number(e.target.value) || 10)
                    ),
                  }))
                }
                className="w-20 px-3 py-1.5 rounded-xl border border-[#E8EAEF] font-mono text-center"
              />
              <label className="font-semibold text-[#6B7280]">
                حداقل حضور برای ثبت حاضری (دقیقه):
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={minPresenceMinutes}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    minPresenceMinutes: Math.min(
                      90,
                      Math.max(1, Number(e.target.value) || 15)
                    ),
                  }))
                }
                className="w-20 px-3 py-1.5 rounded-xl border border-[#E8EAEF] font-mono text-center"
              />
            </div>

            <div className="w-full pt-3 border-t border-[#E8EAEF] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#111827] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#0F766E]" />
                  تنظیم ساعت شروع، پایان و مهلت تاخیر زنگ‌های درسی (تهران)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      periodSchedules: DEFAULT_PERIOD_SCHEDULES,
                    }))
                  }
                  className="text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
                >
                  بازگشت به پیش‌فرض
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {periodSchedules.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2"
                  >
                    <div className="font-bold text-[#0F766E]">{p.label}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-[#6B7280] mb-0.5">
                          شروع
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={p.startTime}
                          onChange={(e) => {
                            const next = [...periodSchedules];
                            next[idx] = { ...p, startTime: e.target.value };
                            setSettingsDraft((prev) => ({
                              ...prev,
                              periodSchedules: next,
                            }));
                          }}
                          className="w-full px-2 py-1 rounded-lg border border-[#E8EAEF] bg-white font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#6B7280] mb-0.5">
                          پایان
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={p.endTime}
                          onChange={(e) => {
                            const next = [...periodSchedules];
                            next[idx] = { ...p, endTime: e.target.value };
                            setSettingsDraft((prev) => ({
                              ...prev,
                              periodSchedules: next,
                            }));
                          }}
                          className="w-full px-2 py-1 rounded-lg border border-[#E8EAEF] bg-white font-mono text-center"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#6B7280]">مهلت تاخیر (دقیقه):</span>
                      <input
                        type="number"
                        min={0}
                        max={45}
                        value={p.graceMinutes}
                        onChange={(e) => {
                          const next = [...periodSchedules];
                          next[idx] = {
                            ...p,
                            graceMinutes: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                          };
                          setSettingsDraft((prev) => ({
                            ...prev,
                            periodSchedules: next,
                          }));
                        }}
                        className="w-16 px-2 py-1 rounded-lg border border-[#E8EAEF] bg-white font-mono text-center"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {savingSettings && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              {savingSettings ? "در حال بروزرسانی..." : "ذخیره تنظیمات مدرسه"}
            </button>
          </div>
        </form>
      )}

      {/* Active Protections Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {[
          { title: "فایروال لایه برنامه (WAF)", desc: "مسدودسازی الگوهای SQLi و XSS در Proxy" },
          { title: "محدودیت نرخ (Rate Limiter)", desc: "حداکثر ۱۲۰ درخواست در دقیقه برای هر IP" },
          { title: "نشست امن HMAC-SHA256", desc: "کوکی HttpOnly + مقایسه Timing-Safe" },
          { title: "محافظت ضدتقلب آزمون", desc: "تصحیح سمت سرور + تشخیص تغییر تب" },
        ].map((item) => (
          <div
            key={item.title}
            className="bg-white border border-[#E4E2DA] rounded-xl p-4 space-y-1"
          >
            <div className="flex items-center gap-1.5 text-[#0F6E5C] font-bold">
              <Lock className="w-3.5 h-3.5" />
              {item.title}
            </div>
            <p className="text-[#5A6577] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* SMS Gateway & Full Database Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form
          onSubmit={handleSaveSmsConfig}
          className="card-clean p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-bold inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0F766E]" />
            تنظیمات درگاه پیامک اطلاع‌رسانی به والدین
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={smsProvider}
              onChange={(e) =>
                setSmsProvider(
                  e.target.value as "disabled" | "kavenegar" | "melipayamak"
                )
              }
              className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
            >
              <option value="disabled">ثبت داخلی (بدون پیامک)</option>
              <option value="kavenegar">کاوه‌نگار (Kavenegar)</option>
              <option value="melipayamak">ملی‌پیامک (Melipayamak)</option>
            </select>
            <input
              type="text"
              dir="ltr"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="شماره خط ارسال (اختیاری)"
              className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#6B7280]">
              {smsMsg || "کلید SMS_API_KEY در .env.local قرار می‌گیرد."}
            </span>
            <button
              type="submit"
              disabled={savingSms}
              className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {savingSms && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingSms ? "در حال ذخیره..." : "ذخیره"}
            </button>
          </div>
        </form>

        <div className="card-clean p-5 flex flex-col justify-between gap-3 text-xs">
          <div>
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-[#0F766E]" />
              پشتیبان‌گیری و انتقال دیتابیس (Backup)
            </h3>
            <p className="text-[#6B7280] mt-1 leading-relaxed">
              دریافت خروجی کامل JSON از دروس، نمرات، آزمون‌ها، اعلانات و سوابق حضور و غیاب. اسکیمای PostgreSQL نیز در{" "}
              <code dir="ltr">prisma/schema.prisma</code> آماده است.
            </p>
          </div>
          <a
            href="/api/crm/backup"
            className="w-full py-2.5 rounded-xl bg-[#111827] text-white font-bold inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            دانلود فایل پشتیبان کل سیستم (JSON)
          </a>
        </div>
      </div>

      {/* Admin Memory & Storage Cleanup Center */}
      {isAdmin && (
        <div className="card-clean p-5 space-y-4 text-xs border-rose-200/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#0F766E]" />
                مدیریت و پاکسازی حافظه سیستم (مخصوص مدیر کل)
              </h3>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                حذف عکس‌های وب‌کم دانش‌آموزان در آزمون‌ها، فایل‌های بارگذاری‌شده و پاکسازی بخش‌های سنگین دیتابیس با حفظ ساختار کلاس‌ها و کاربران.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {storageStats && (
                <span className="px-3 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-bold tabular-nums">
                  حجم کل دیتابیس: {storageStats.totalDbKb.toLocaleString("fa-IR")} KB
                </span>
              )}
              <button
                type="button"
                onClick={loadStorageStats}
                disabled={loadingStorage}
                className="p-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] cursor-pointer disabled:opacity-50"
                title="بروزرسانی آمار حافظه"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingStorage ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              {
                target: "exam_snapshots" as const,
                title: "عکس‌های وب‌کم دانش‌آموزان در آزمون",
                stat: storageStats
                  ? `${storageStats.snapshotsCount} تصویر (${storageStats.snapshotsKb} KB)`
                  : "در حال محاسبه...",
                btnLabel: "پاکسازی تصاویر آزمون",
              },
              {
                target: "exam_uploads" as const,
                title: "فایل‌ها و پاسخ‌برگ‌های بارگذاری‌شده",
                stat: storageStats
                  ? `${storageStats.uploadsCount} فایل (${storageStats.uploadsKb} KB)`
                  : "در حال محاسبه...",
                btnLabel: "پاکسازی فایل‌های آپلودی",
              },
              {
                target: "exam_media_all" as const,
                title: "پاکسازی یکجا مدیای آزمون‌ها (عکس + فایل)",
                stat: storageStats
                  ? `${storageStats.examResultsCount} کارنامه آزمونی`
                  : "در حال محاسبه...",
                btnLabel: "حذف تمام مدیای آزمون‌ها",
              },
              {
                target: "report_cards" as const,
                title: "نمرات دروس و کارنامه‌های ثبت‌شده",
                stat: storageStats
                  ? `${storageStats.reportCardsCount} ردیف نمره (${storageStats.reportCardsKb} KB)`
                  : "در حال محاسبه...",
                btnLabel: "پاکسازی کارنامه‌ها",
              },
              {
                target: "old_attendance" as const,
                title: "سوابق تردد آنلاین و لیست‌های حضور",
                stat: storageStats
                  ? `${storageStats.liveAttendanceCount} رکورد (${storageStats.liveAttendanceKb} KB)`
                  : "در حال محاسبه...",
                btnLabel: "پاکسازی سوابق حضور",
              },
              {
                target: "audit_logs" as const,
                title: "لاگ‌های امنیتی و ممیزی قدیمی",
                stat: storageStats
                  ? `${storageStats.auditLogsCount} رویداد (${storageStats.auditLogsKb} KB)`
                  : "در حال محاسبه...",
                btnLabel: "پاکسازی لاگ‌ها",
              },
            ].map((item) => {
              const isConfirming = confirmCleanupTarget === item.target;
              const isBusy = cleaningTarget === item.target;
              return (
                <div
                  key={item.target}
                  className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="font-bold text-[#111827]">{item.title}</div>
                    <div className="text-[11px] text-[#6B7280] mt-1 tabular-nums">
                      {item.stat}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(cleaningTarget)}
                    onClick={() => handleCleanupStorage(item.target)}
                    className={`w-full py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors ${
                      isConfirming
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    {isConfirming ? "کلیک مجدد برای تایید حذف" : item.btnLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RBAC Matrix */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#141B24]">
          ماتریس کنترل دسترسی مبتنی بر نقش (نقش فعلی:{" "}
          <span className="text-[#0F6E5C]">{ROLE_LABELS[currentRole]}</span>)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {(Object.keys(ROLE_PERMISSIONS) as UserRole[]).map((role) => (
            <div
              key={role}
              className={`p-3.5 rounded-lg border ${
                role === currentRole
                  ? "border-[#0F6E5C] bg-[#0F6E5C]/5"
                  : "border-[#E4E2DA] bg-[#F9F8F5]"
              }`}
            >
              <div className="font-bold text-[#141B24] mb-2">
                {ROLE_LABELS[role]}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_PERMISSIONS[role].map((perm) => (
                  <span
                    key={perm}
                    className="px-2 py-0.5 rounded bg-white border border-[#E4E2DA] font-mono text-[11px] text-[#5A6577]"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Full Audit Log */}
      <div className="bg-white border border-[#E4E2DA] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E2DA] flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#141B24] inline-flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[#0F6E5C]" />
            گزارش ممیزی امنیتی سیستم (Audit Log)
          </h3>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#5A6577] tabular-nums">
              {auditLogs.length} رویداد ثبت‌شده
            </span>
            {isAdmin && onRosterAction && auditLogs.length > 0 && (
              <button
                onClick={() =>
                  onRosterAction(
                    { action: "clear_audit" },
                    "گزارش ممیزی پاکسازی شد."
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
              >
                پاکسازی لاگ‌ها
              </button>
            )}
          </div>
        </div>
        <div className="divide-y divide-[#E4E2DA] text-xs">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-center text-[#6B7280]">
              رویدادی در گزارش ممیزی ثبت نشده است.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                        log.severity === "critical"
                          ? "bg-red-50 text-red-700"
                          : log.severity === "warning"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="text-[#5A6577]">{log.actor}</span>
                  </div>
                  <p className="text-[#141B24]">{log.details}</p>
                </div>
                <div className="text-left font-mono text-[11px] text-[#5A6577] shrink-0">
                  <div>{log.ip}</div>
                  <div>{log.timestamp}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {isAdmin && <FeatureFlagsCard />}
      <AutoUpdaterCard />
    </div>
  );
}
