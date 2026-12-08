"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  XCircle,
  FileCheck,
  Save,
  RefreshCw,
  Video,
  ClipboardCheck,
  Download,
  WifiOff,
  UserX,
  BellRing,
  ArrowRight,
  Users,
} from "lucide-react";
import type { AttendanceStatus, SchoolClass, Student } from "@/types/crm";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import type { ParentAlertRecord } from "@/lib/db";
import { getPingBadgeStyle } from "@/lib/netQuality";
import {
  CLASS_PERIODS,
  getConnectionBadge,
  getTehranDateKey,
  getTehranTimeString,
} from "@/lib/tehranTime";

interface AttendancePanelProps {
  classes: SchoolClass[];
  students: Student[];
  onAuditLog: (action: string, details: string) => void;
}

export function AttendancePanel({
  classes,
  students,
  onAuditLog,
}: AttendancePanelProps) {
  const [selectedClassCode, setSelectedClassCode] = useState<string | null>(
    null
  );
  const [viewMode, setViewMode] = useState<"online-logs" | "manual">(
    "online-logs"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "in_class" | "offline" | "incomplete" | "complete"
  >("all");
  const [searchName, setSearchName] = useState("");
  const [sessionDate, setSessionDate] = useState("۱۴۰۵/۰۹/۱۱");
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () => {
      const initial: Record<string, AttendanceStatus> = {};
      students.forEach((s) => {
        initial[s.id] = "present";
      });
      return initial;
    }
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [liveRecords, setLiveRecords] = useState<LiveAttendanceRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTehranDateKey()
  );
  const [selectedPeriod, setSelectedPeriod] = useState<
    "all" | "1" | "2" | "3" | "4"
  >("all");
  const [minDurationMinutes, setMinDurationMinutes] = useState<number>(30);
  const [parentAlerts, setParentAlerts] = useState<ParentAlertRecord[]>([]);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const loadLiveRecords = useCallback(async (silent = false) => {
    if (!silent) setLoadingLogs(true);
    try {
      const res = await fetch("/api/attendance/live", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.records)) {
        setLiveRecords(data.records);
        setSyncWarning(null);
      } else {
        setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
      }
    } catch {
      setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
    } finally {
      if (!silent) setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/attendance/live", { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/crm/store", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([attData, storeData]) => {
        if (!active) return;
        if (attData.ok && Array.isArray(attData.records)) {
          setLiveRecords(attData.records);
          setSyncWarning(null);
        }
        if (storeData.ok) setParentAlerts(storeData.parentAlerts || []);
      })
      .catch(() => {
        if (active) {
          setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
        }
      });

    const timer = setInterval(() => {
      if (active) void loadLiveRecords(true);
    }, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadLiveRecords]);

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.code === selectedClassCode) || null,
    [classes, selectedClassCode]
  );

  const classLiveRecords = useMemo(() => {
    if (!selectedClassCode) return [];
    const lower = selectedClassCode.toLowerCase();
    return liveRecords.filter((r) => {
      const matchesClass =
        r.classCode?.toLowerCase() === lower ||
        r.roomTitle.toLowerCase().includes(lower);
      if (!matchesClass) return false;
      const recDate = r.tehranDate || getTehranDateKey(r.enteredAt);
      if (selectedDate && recDate !== selectedDate) return false;
      if (selectedPeriod !== "all" && r.period !== Number(selectedPeriod)) {
        return false;
      }
      return true;
    });
  }, [liveRecords, selectedClassCode, selectedDate, selectedPeriod]);

  const filteredLiveRecords = useMemo(() => {
    return classLiveRecords.filter((r) => {
      const matchesName =
        !searchName.trim() || r.participantName.includes(searchName.trim());
      const isIncomplete =
        r.status === "completed" &&
        r.durationSeconds < minDurationMinutes * 60;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "in_class" && r.status === "in_class") ||
        (statusFilter === "offline" && r.status === "offline") ||
        (statusFilter === "incomplete" && isIncomplete) ||
        (statusFilter === "complete" &&
          r.status === "completed" &&
          !isIncomplete);
      return matchesName && matchesStatus;
    });
  }, [classLiveRecords, searchName, statusFilter, minDurationMinutes]);

  const classStudents = useMemo(() => {
    if (!selectedClassCode) return [];
    return students.filter((s) => s.classCode === selectedClassCode);
  }, [students, selectedClassCode]);

  const absentStudents = useMemo(() => {
    const presentIds = new Set(classLiveRecords.map((r) => r.participantId));
    return classStudents.filter((s) => !presentIds.has(s.id));
  }, [classStudents, classLiveRecords]);

  const handleSendParentAlert = async (
    studentName: string,
    studentId: string,
    reason: string
  ) => {
    const target = students.find(
      (s) => s.id === studentId || s.name === studentName
    );
    const parentPhone = target?.parentPhone || "09120000000";
    const res = await fetch("/api/crm/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "alert",
        studentId,
        studentName,
        parentPhone,
        reason,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setParentAlerts((prev) => [data.alert, ...prev]);
      setAlertNotice(`هشدار برای ولی «${studentName}» ثبت شد.`);
      onAuditLog("ارسال هشدار به ولی", `${studentName}: ${reason}`);
    }
  };

  const handleBulkAlertAbsent = async () => {
    if (absentStudents.length === 0) return;
    const targets = absentStudents.slice(0, 15);
    await Promise.all(
      targets.map((st) =>
        fetch("/api/crm/store", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "alert",
            studentId: st.id,
            studentName: st.name,
            parentPhone: st.parentPhone,
            reason: `غیبت در کلاس آنلاین ${st.classCode}`,
          }),
        })
      )
    );
    const storeRes = await fetch("/api/crm/store").then((r) => r.json());
    if (storeRes.ok) setParentAlerts(storeRes.parentAlerts || []);
    setAlertNotice(
      `هشدار غیبت برای ${targets.length} دانش‌آموز غایب ثبت شد.`
    );
  };

  const formatTimeFa = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return getTehranTimeString(iso);
    } catch {
      return iso;
    }
  };

  const formatDurationFa = (seconds: number, status: string) => {
    if (status === "in_class") return "در حال حضور...";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m === 0) return `${s} ثانیه`;
    return `${m} دقیقه و ${s} ثانیه`;
  };

  const handleExportCsv = () => {
    const header = "نام,کلاس,ورود,خروج,مدت حضور (ثانیه),وضعیت\n";
    const rows = filteredLiveRecords
      .map(
        (r) =>
          `"${r.participantName}","${r.roomTitle}","${formatTimeFa(
            r.enteredAt
          )}","${formatTimeFa(r.exitedAt)}",${r.durationSeconds},"${r.status}"`
      )
      .join("\n");
    const absentRows = absentStudents
      .map((s) => `"${s.name}","${s.classCode}","—","—",0,"غایب"`)
      .join("\n");

    const blob = new Blob(
      ["\uFEFF" + header + rows + (absentRows ? "\n" + absentRows : "")],
      { type: "text/csv;charset=utf-8;" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${selectedClassCode || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const setAllPresent = () => {
    const updated = { ...statuses };
    classStudents.forEach((s) => {
      updated[s.id] = "present";
    });
    setStatuses(updated);
  };

  const handleSaveManual = async () => {
    if (!selectedClassObj || classStudents.length === 0) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const payload = {
        classId: selectedClassObj.id,
        sessionDate,
        records: classStudents.map((s) => ({
          studentId: s.id,
          status: statuses[s.id] || "present",
        })),
      };
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMessage(
          `لیست حضور و غیاب کلاس ${selectedClassObj.code} (${data.savedCount} نفر) ثبت شد.`
        );
        onAuditLog(
          "ثبت حضور و غیاب کلاس",
          `کلاس ${selectedClassObj.code} برای تاریخ ${sessionDate}`
        );
      } else {
        setSaveMessage(data.error || "خطا در ثبت اطلاعات");
      }
    } catch {
      setSaveMessage("خطا در ارتباط با سرور");
    } finally {
      setSaving(false);
    }
  };

  // ================= VIEW 1: 12 SEPARATE CLASS BOXES =================
  if (!selectedClassCode) {
    return (
      <div className="space-y-5">
        <div className="card-clean p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">
              انتخاب کلاس برای مشاهده و مدیریت حضور و غیاب
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              روی هر کلاس کلیک کنید تا جزئیات حاضرین، آفلاین‌ها، مدت حضور و غائبین همان کلاس نمایش داده شود.
            </p>
          </div>

          <button
            onClick={() => void loadLiveRecords(false)}
            className="px-4 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`}
            />
            بروزرسانی آمار کلاس‌ها
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {classes.map((cls) => {
            const totalSt = students.filter(
              (s) => s.classCode === cls.code
            ).length;
            const clsRecs = liveRecords.filter((r) =>
              r.roomTitle.toLowerCase().includes(cls.code.toLowerCase())
            );
            const onlineCnt = clsRecs.filter(
              (r) => r.status === "in_class"
            ).length;
            const offlineCnt = clsRecs.filter(
              (r) => r.status === "offline"
            ).length;
            const presentIds = new Set(clsRecs.map((r) => r.participantId));
            const absentCnt = students.filter(
              (s) => s.classCode === cls.code && !presentIds.has(s.id)
            ).length;

            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  setSelectedClassCode(cls.code);
                  setAlertNotice(null);
                  setSaveMessage(null);
                }}
                className="card-clean p-5 text-right space-y-4 hover:border-[#0F766E] transition-all cursor-pointer group"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-extrabold group-hover:text-[#0F766E] transition-colors">
                      کلاس {cls.code}
                    </h3>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      پایه {cls.grade}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#0F766E]/10 text-[#0F766E] text-xs font-bold inline-flex items-center gap-1 tabular-nums">
                    <Users className="w-3.5 h-3.5" />
                    {totalSt}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E8EAEF] text-[11px] text-center tabular-nums">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
                    <span className="block font-extrabold text-sm">
                      {onlineCnt}
                    </span>
                    آنلاین
                  </div>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                    <span className="block font-extrabold text-sm">
                      {offlineCnt}
                    </span>
                    آفلاین
                  </div>
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600">
                    <span className="block font-extrabold text-sm">
                      {absentCnt}
                    </span>
                    غایب
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ================= VIEW 2: SELECTED CLASS ATTENDANCE DETAIL =================
  const onlineCount = filteredLiveRecords.filter(
    (r) => r.status === "in_class"
  ).length;
  const offlineCount = filteredLiveRecords.filter(
    (r) => r.status === "offline"
  ).length;
  const completedCount = filteredLiveRecords.filter(
    (r) => r.status === "completed"
  ).length;

  const manualCounts = classStudents.reduce(
    (acc, s) => {
      const st = statuses[s.id] || "present";
      acc[st] += 1;
      return acc;
    },
    { present: 0, late: 0, absent_excused: 0, absent_unexcused: 0 }
  );

  return (
    <div className="space-y-5">
      {/* Selected Class Top Header */}
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setSelectedClassCode(null)}
            className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            همه کلاس‌ها
          </button>
          <div>
            <h2 className="text-base font-extrabold">
              حضور و غیاب کلاس {selectedClassCode}
            </h2>
            <p className="text-xs text-[#6B7280]">
              پایه {selectedClassObj?.grade} • {classStudents.length} دانش‌آموز
            </p>
          </div>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1 self-start lg:self-center">
          <button
            onClick={() => setViewMode("online-logs")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === "online-logs"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-[#6B7280]"
            }`}
          >
            <Video className="w-3.5 h-3.5 text-[#0F766E]" />
            گزارش آنلاین ({classLiveRecords.length})
          </button>
          <button
            onClick={() => setViewMode("manual")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === "manual"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-[#6B7280]"
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            ثبت دستی
          </button>
        </div>
      </div>

      {viewMode === "online-logs" && (
        <>
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: "همه" },
                  { id: "in_class", label: "آنلاین" },
                  { id: "offline", label: "آفلاین" },
                  { id: "incomplete", label: "حضور ناقص" },
                  { id: "complete", label: "حاضر کامل" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    statusFilter === st.id
                      ? "bg-[#111827] text-white"
                      : "bg-[#F8F9FB] text-[#6B7280]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono text-xs"
                title="تاریخ (به وقت تهران)"
              />
              <select
                value={selectedPeriod}
                onChange={(e) =>
                  setSelectedPeriod(
                    e.target.value as "all" | "1" | "2" | "3" | "4"
                  )
                }
                className="px-2.5 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="all">همه زنگ‌ها</option>
                {CLASS_PERIODS.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.label} ({p.range})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                placeholder="جستجوی نام..."
                className="px-3 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] w-36"
              />
              <label className="inline-flex items-center gap-1.5 text-[#6B7280] bg-[#F8F9FB] border border-[#E8EAEF] px-2.5 py-1.5 rounded-xl">
                <span>حداقل (دقیقه):</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={minDurationMinutes}
                  onChange={(e) =>
                    setMinDurationMinutes(Number(e.target.value))
                  }
                  className="w-10 bg-transparent font-bold text-center tabular-nums"
                />
              </label>
              <button
                onClick={() => void loadLiveRecords(false)}
                className="p-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] cursor-pointer"
                title="بروزرسانی"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`}
                />
              </button>
              <button
                onClick={handleExportCsv}
                className="px-3 py-1.5 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                خروجی CSV
              </button>
            </div>
          </div>

          {syncWarning && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 text-xs font-semibold">
              {syncWarning}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280]">آنلاین</span>
              <span className="font-extrabold text-emerald-600 text-lg tabular-nums">
                {onlineCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280] inline-flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                آفلاین
              </span>
              <span className="font-extrabold text-amber-600 text-lg tabular-nums">
                {offlineCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280]">خروج ثبت‌شده</span>
              <span className="font-extrabold text-lg tabular-nums">
                {completedCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280] inline-flex items-center gap-1">
                <UserX className="w-3.5 h-3.5 text-rose-600" />
                غایب
              </span>
              <span className="font-extrabold text-rose-600 text-lg tabular-nums">
                {absentStudents.length}
              </span>
            </div>
          </div>

          {alertNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-semibold">
              {alertNotice}
            </div>
          )}

          <div className="card-clean overflow-hidden">
            {filteredLiveRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                هنوز ترددی در کلاس آنلاین {selectedClassCode} ثبت نشده است.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                    <tr>
                      <th className="py-3.5 px-4 font-semibold">نام</th>
                      <th className="py-3.5 px-4 font-semibold">ساعت ورود</th>
                      <th className="py-3.5 px-4 font-semibold">ساعت خروج</th>
                      <th className="py-3.5 px-4 font-semibold">مدت حضور</th>
                      <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAEF]">
                    {filteredLiveRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F8F9FB]">
                        <td className="py-3.5 px-4">
                          <div className="font-bold">{rec.participantName}</div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] text-[10px] font-semibold">
                              {rec.roleLabel ||
                                (rec.role === "student" ? "دانش‌آموز" : "دبیر")}
                            </span>
                            {rec.period && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 text-[10px] font-semibold">
                                {
                                  CLASS_PERIODS.find((p) => p.id === rec.period)
                                    ?.label
                                }
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          <div>{formatTimeFa(rec.enteredAt)}</div>
                          {rec.verifications && rec.verifications.length > 0 && (
                            <div
                              className={`text-[10px] font-sans font-bold mt-0.5 ${
                                rec.verifications.some(
                                  (v) => v.status === "missed"
                                )
                                  ? "text-rose-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              تأیید حضور:{" "}
                              {
                                rec.verifications.filter(
                                  (v) => v.status === "confirmed"
                                ).length
                              }{" "}
                              از {rec.verifications.length}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          <div>
                            {rec.exitedAt
                              ? formatTimeFa(rec.exitedAt)
                              : rec.status === "offline"
                              ? "قطع ارتباط"
                              : "در کلاس"}
                          </div>
                          {rec.connectionEvents &&
                            rec.connectionEvents.length > 0 && (
                              <div className="text-[10px] font-sans text-[#6B7280] mt-0.5">
                                {rec.connectionEvents.length} رویداد قطع/وصل (آخرین:{" "}
                                {
                                  rec.connectionEvents[
                                    rec.connectionEvents.length - 1
                                  ]?.tehranTime
                                }
                                )
                              </div>
                            )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0F766E] tabular-nums">
                          {formatDurationFa(rec.durationSeconds, rec.status)}
                          {(() => {
                            const pb = getPingBadgeStyle(
                              rec.rttMs ?? rec.pingMs
                            );
                            return pb ? (
                              <span
                                className={`mr-2 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${pb.className}`}
                                dir="ltr"
                                title="پینگ اینترنت"
                              >
                                {pb.label}
                              </span>
                            ) : null;
                          })()}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            {rec.status !== "completed" &&
                              (() => {
                                const conn = getConnectionBadge(
                                  rec.lastSeenAt,
                                  {
                                    pingMs: rec.rttMs ?? rec.pingMs,
                                    online: rec.online,
                                    status: rec.status,
                                  }
                                );
                                return (
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${conn.badgeClass}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${conn.dotClass}`}
                                    />
                                    {conn.label}
                                  </span>
                                );
                              })()}
                            <span
                              className={`px-2.5 py-1 rounded-full font-semibold ${
                                rec.status === "in_class"
                                  ? "bg-emerald-500/10 text-emerald-600"
                                  : rec.status === "offline"
                                  ? "bg-rose-500/10 text-rose-600"
                                  : rec.durationSeconds <
                                    minDurationMinutes * 60
                                  ? "bg-rose-500/10 text-rose-600"
                                  : "bg-[#F4F5F7] text-[#6B7280]"
                              }`}
                            >
                              {rec.status === "in_class"
                                ? "حاضر"
                                : rec.status === "offline"
                                ? "قطع اتصال"
                                : rec.durationSeconds <
                                  minDurationMinutes * 60
                                ? "حضور ناقص"
                                : "حاضر کامل"}
                            </span>
                            {(rec.status === "offline" ||
                              (rec.status === "completed" &&
                                rec.durationSeconds <
                                  minDurationMinutes * 60)) && (
                              <button
                                onClick={() =>
                                  handleSendParentAlert(
                                    rec.participantName,
                                    rec.participantId,
                                    `حضور ناقص در کلاس ${selectedClassCode}`
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <BellRing className="w-3 h-3" />
                                اطلاع به ولی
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
          </div>

          {absentStudents.length > 0 && (
            <div className="card-clean p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-rose-600 inline-flex items-center gap-1.5">
                  <UserX className="w-4 h-4" />
                  غائبین کلاس {selectedClassCode} ({absentStudents.length} نفر)
                </h3>
                <button
                  onClick={handleBulkAlertAbsent}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  هشدار گروهی به غائبین
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {absentStudents.map((st) => (
                  <div
                    key={st.id}
                    className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/15 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold">{st.name}</span>
                      <span className="block text-[11px] text-[#6B7280] font-mono">
                        {st.nationalId}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        handleSendParentAlert(
                          st.name,
                          st.id,
                          `غیبت در کلاس آنلاین ${st.classCode}`
                        )
                      }
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 cursor-pointer"
                      title="ارسال هشدار به ولی"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {parentAlerts.length > 0 && (
            <div className="card-clean p-5 space-y-2 text-xs">
              <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-amber-600" />
                آخرین هشدارهای والدین ({parentAlerts.length})
              </h3>
              {parentAlerts.slice(0, 3).map((alt) => (
                <div
                  key={alt.id}
                  className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between"
                >
                  <span>
                    <strong>{alt.studentName}</strong> — {alt.reason}
                  </span>
                  <span className="font-mono text-[#6B7280]">
                    {alt.parentPhone}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {viewMode === "manual" && (
        <>
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl w-32 text-center tabular-nums"
              />
              <button
                onClick={setAllPresent}
                className="px-3 py-2 rounded-xl border border-[#E8EAEF] font-semibold cursor-pointer"
              >
                حاضر کردن همه
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[#6B7280] tabular-nums">
                حاضر: {manualCounts.present} • غایب:{" "}
                {manualCounts.absent_unexcused}
              </span>
              <button
                onClick={handleSaveManual}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "در حال ثبت..." : "ثبت نهایی"}
              </button>
            </div>
          </div>

          {saveMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-medium">
              {saveMessage}
            </div>
          )}

          <div className="card-clean overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                <tr>
                  <th className="py-3 px-4 font-semibold">کد ملی</th>
                  <th className="py-3 px-4 font-semibold">نام دانش‌آموز</th>
                  <th className="py-3 px-4 font-semibold">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAEF]">
                {classStudents.map((student) => {
                  const current = statuses[student.id] || "present";
                  return (
                    <tr key={student.id}>
                      <td className="py-3 px-4 font-mono text-[#6B7280]">
                        {student.nationalId}
                      </td>
                      <td className="py-3 px-4 font-bold">{student.name}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(
                            [
                              { id: "present", label: "حاضر", icon: Check, activeCls: "bg-emerald-600 text-white" },
                              { id: "late", label: "تاخیر", icon: Clock, activeCls: "bg-amber-600 text-white" },
                              { id: "absent_excused", label: "موجه", icon: FileCheck, activeCls: "bg-blue-600 text-white" },
                              { id: "absent_unexcused", label: "غایب", icon: XCircle, activeCls: "bg-rose-600 text-white" },
                            ] as const
                          ).map((btn) => {
                            const Icon = btn.icon;
                            return (
                              <button
                                key={btn.id}
                                type="button"
                                onClick={() =>
                                  setStatuses((prev) => ({
                                    ...prev,
                                    [student.id]: btn.id,
                                  }))
                                }
                                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                                  current === btn.id
                                    ? btn.activeCls
                                    : "bg-[#F4F5F7] text-[#6B7280]"
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                {btn.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
