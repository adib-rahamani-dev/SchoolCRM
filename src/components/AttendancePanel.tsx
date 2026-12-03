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
} from "lucide-react";
import type { AttendanceStatus, SchoolClass, Student } from "@/types/crm";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import type { ParentAlertRecord } from "@/lib/db";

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
  const [viewMode, setViewMode] = useState<"manual" | "online-logs">(
    "online-logs"
  );
  const [logClassFilter, setLogClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "in_class" | "offline" | "incomplete" | "complete"
  >("all");
  const [searchName, setSearchName] = useState("");
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id || "cls-101a"
  );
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
  const [minDurationMinutes, setMinDurationMinutes] = useState<number>(30);
  const [parentAlerts, setParentAlerts] = useState<ParentAlertRecord[]>([]);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const loadLiveRecords = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch("/api/attendance/live");
      const data = await res.json();
      if (res.ok && data.ok) {
        setLiveRecords(data.records || []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/attendance/live").then((r) => r.json()),
      fetch("/api/crm/store").then((r) => r.json()),
    ])
      .then(([attData, storeData]) => {
        if (!active) return;
        if (attData.ok) setLiveRecords(attData.records || []);
        if (storeData.ok) setParentAlerts(storeData.parentAlerts || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
        studentId,
        studentName,
        parentPhone,
        reason,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setParentAlerts((prev) => [data.alert, ...prev]);
      setAlertNotice(`هشدار برای ولی «${studentName}» (${parentPhone}) ثبت شد.`);
      onAuditLog("ارسال هشدار به ولی", `${studentName}: ${reason}`);
    }
  };

  const filteredLiveRecords = useMemo(() => {
    return liveRecords.filter((r) => {
      const matchesClass =
        logClassFilter === "all" ||
        r.roomTitle.toLowerCase().includes(logClassFilter.toLowerCase());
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
      return matchesClass && matchesName && matchesStatus;
    });
  }, [liveRecords, logClassFilter, searchName, statusFilter, minDurationMinutes]);

  const absentStudents = useMemo(() => {
    const targetStudents =
      logClassFilter === "all"
        ? students
        : students.filter((s) => s.classCode === logClassFilter);

    const presentIds = new Set(
      filteredLiveRecords.map((r) => r.participantId)
    );
    return targetStudents.filter((s) => !presentIds.has(s.id));
  }, [students, logClassFilter, filteredLiveRecords]);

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

  const onlineCount = filteredLiveRecords.filter(
    (r) => r.status === "in_class"
  ).length;
  const offlineCount = filteredLiveRecords.filter(
    (r) => r.status === "offline"
  ).length;
  const completedCount = filteredLiveRecords.filter(
    (r) => r.status === "completed"
  ).length;

  const formatTimeFa = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(iso));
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

    const blob = new Blob(["\uFEFF" + header + rows + (absentRows ? "\n" + absentRows : "")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-report-${logClassFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const classStudents = students.filter((s) => s.classId === selectedClassId);

  const setAllPresent = () => {
    const updated = { ...statuses };
    classStudents.forEach((s) => {
      updated[s.id] = "present";
    });
    setStatuses(updated);
  };

  const handleSave = async () => {
    if (classStudents.length === 0) return;
    setSaving(true);
    setSaveMessage(null);

    try {
      const payload = {
        classId: selectedClassId,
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
          `لیست حضور و غیاب (${data.savedCount} نفر) با موفقیت در سرور ثبت شد.`
        );
        onAuditLog(
          "ثبت حضور و غیاب کلاس",
          `کلاس ${selectedClassId} برای تاریخ ${sessionDate}`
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

  const counts = classStudents.reduce(
    (acc, s) => {
      const st = statuses[s.id] || "present";
      acc[st] += 1;
      return acc;
    },
    { present: 0, late: 0, absent_excused: 0, absent_unexcused: 0 }
  );

  return (
    <div className="space-y-5">
      {/* Mode Switcher & Class Filter */}
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1">
          <button
            onClick={() => setViewMode("online-logs")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === "online-logs"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-[#6B7280]"
            }`}
          >
            <Video className="w-3.5 h-3.5 text-[#0F766E]" />
            گزارش آنلاین، آفلاین و غائبین ({filteredLiveRecords.length})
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
            ثبت دستی حضور و غیاب
          </button>
        </div>

        {viewMode === "online-logs" && (
          <div className="flex items-center gap-2 flex-wrap">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#6B7280] bg-[#F8F9FB] border border-[#E8EAEF] px-3 py-1.5 rounded-xl">
              <span>حداقل حضور (دقیقه):</span>
              <input
                type="number"
                min={1}
                max={180}
                value={minDurationMinutes}
                onChange={(e) => setMinDurationMinutes(Number(e.target.value))}
                className="w-12 bg-transparent font-bold text-[#111827] text-center focus:outline-none tabular-nums"
              />
            </label>

            <select
              value={logClassFilter}
              onChange={(e) => setLogClassFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
            >
              <option value="all">همه کلاس‌ها</option>
              {classes.map((c) => (
                <option key={c.id} value={c.code}>
                  کلاس {c.code}
                </option>
              ))}
            </select>

            <button
              onClick={loadLiveRecords}
              className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`}
              />
              بروزرسانی
            </button>

            <button
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی اکسل (CSV)
            </button>
          </div>
        )}
      </div>

      {/* Live Online Entry/Exit, Offline & Absent Report */}
      {viewMode === "online-logs" && (
        <>
          {/* 12-Class Quick Selector Chips */}
          <div className="card-clean p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                onClick={() => setLogClassFilter("all")}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  logClassFilter === "all"
                    ? "bg-[#0F766E] text-white"
                    : "bg-[#F4F5F7] text-[#6B7280]"
                }`}
              >
                همه کلاس‌ها
              </button>
              {classes.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setLogClassFilter(c.code)}
                  className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                    logClassFilter === c.code
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#F4F5F7] text-[#6B7280]"
                  }`}
                >
                  {c.code}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E8EAEF] text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: "همه وضعیت‌ها" },
                    { id: "in_class", label: "آنلاین" },
                    { id: "offline", label: "آفلاین" },
                    { id: "incomplete", label: "حضور ناقص" },
                    { id: "complete", label: "حاضر کامل" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      statusFilter === st.id
                        ? "bg-[#111827] text-white"
                        : "bg-[#F8F9FB] text-[#6B7280]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                placeholder="جستجوی نام دانش‌آموز..."
                className="px-3 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] text-xs w-48"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280]">حاضر در کلاس</span>
              <span className="font-extrabold text-emerald-600 text-lg tabular-nums">
                {onlineCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280] inline-flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                آفلاین / قطع‌شده
              </span>
              <span className="font-extrabold text-amber-600 text-lg tabular-nums">
                {offlineCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280]">خروج ثبت‌شده</span>
              <span className="font-extrabold text-[#111827] text-lg tabular-nums">
                {completedCount}
              </span>
            </div>
            <div className="card-clean p-4 flex items-center justify-between">
              <span className="text-[#6B7280] inline-flex items-center gap-1">
                <UserX className="w-3.5 h-3.5 text-rose-600" />
                غائبین کلاس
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
            <div className="px-5 py-4 border-b border-[#E8EAEF]">
              <h2 className="text-sm font-bold">
                گزارش ساعت ورود، خروج، مدت حضور و وضعیت اتصال
              </h2>
            </div>

            {filteredLiveRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                هنوز ترددی برای این فیلتر ثبت نشده است.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                    <tr>
                      <th className="py-3.5 px-4 font-semibold">نام</th>
                      <th className="py-3.5 px-4 font-semibold">کلاس</th>
                      <th className="py-3.5 px-4 font-semibold">ساعت ورود</th>
                      <th className="py-3.5 px-4 font-semibold">ساعت خروج</th>
                      <th className="py-3.5 px-4 font-semibold">مدت حضور</th>
                      <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAEF]">
                    {filteredLiveRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F8F9FB]">
                        <td className="py-3.5 px-4 font-bold">
                          {rec.participantName}
                        </td>
                        <td className="py-3.5 px-4 text-[#6B7280]">
                          {rec.roomTitle}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          {formatTimeFa(rec.enteredAt)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          {rec.exitedAt
                            ? formatTimeFa(rec.exitedAt)
                            : rec.status === "offline"
                            ? "قطع ارتباط"
                            : "در کلاس"}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0F766E] tabular-nums">
                          {formatDurationFa(rec.durationSeconds, rec.status)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-1 rounded-full font-semibold ${
                                rec.status === "in_class"
                                  ? "bg-emerald-500/10 text-emerald-600"
                                  : rec.status === "offline"
                                  ? "bg-amber-500/10 text-amber-600"
                                  : rec.durationSeconds <
                                    minDurationMinutes * 60
                                  ? "bg-rose-500/10 text-rose-600"
                                  : "bg-[#F4F5F7] text-[#6B7280]"
                              }`}
                            >
                              {rec.status === "in_class"
                                ? "آنلاین"
                                : rec.status === "offline"
                                ? "آفلاین / قطع‌شده"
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
                                    `حضور ناقص در کلاس ${rec.roomTitle} (${Math.round(
                                      rec.durationSeconds / 60
                                    )} دقیقه)`
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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

          {/* Absent Students List */}
          {absentStudents.length > 0 && (
            <div className="card-clean p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-rose-600 inline-flex items-center gap-1.5">
                  <UserX className="w-4 h-4" />
                  لیست غائبین ({absentStudents.length} نفر)
                </h3>
                <button
                  onClick={handleBulkAlertAbsent}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
                        کد ملی: {st.nationalId}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E8EAEF] font-semibold">
                        {st.classCode}
                      </span>
                      <button
                        onClick={() =>
                          handleSendParentAlert(
                            st.name,
                            st.id,
                            `غیبت در کلاس آنلاین ${st.classCode}`
                          )
                        }
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                        title="ارسال هشدار غیبت به ولی"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Sent Parent Alerts Feed */}
          {parentAlerts.length > 0 && (
            <div className="card-clean p-5 space-y-3">
              <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-amber-600" />
                هشدارهای ثبت‌شده برای والدین ({parentAlerts.length})
              </h3>
              <div className="space-y-2 text-xs">
                {parentAlerts.slice(0, 5).map((alt) => (
                  <div
                    key={alt.id}
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-bold">{alt.studentName}</span>
                      <span className="text-[#6B7280] mr-2">({alt.reason})</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#6B7280]">
                      {alt.parentPhone}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Manual Roll-Call */}
      {viewMode === "manual" && (
        <>
          <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold">ثبت دستی حضور و غیاب</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                انتخاب کلاس و ثبت وضعیت حضور دانش‌آموزان
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl w-32 text-center tabular-nums"
              />

              <button
                onClick={setAllPresent}
                className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E8EAEF] cursor-pointer"
              >
                حاضر کردن همه
              </button>

              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "در حال ثبت..." : "ثبت نهایی لیست"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">حاضر</span>
              <span className="font-bold text-emerald-600 text-base tabular-nums">
                {counts.present}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">تاخیر</span>
              <span className="font-bold text-amber-600 text-base tabular-nums">
                {counts.late}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">غایب موجه</span>
              <span className="font-bold text-blue-600 text-base tabular-nums">
                {counts.absent_excused}
              </span>
            </div>
            <div className="card-clean p-3.5 flex items-center justify-between">
              <span className="text-[#6B7280]">غایب غیرموجه</span>
              <span className="font-bold text-rose-600 text-base tabular-nums">
                {counts.absent_unexcused}
              </span>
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
                  <th className="py-3.5 px-4 font-semibold">کد دانش‌آموزی</th>
                  <th className="py-3.5 px-4 font-semibold">نام دانش‌آموز</th>
                  <th className="py-3.5 px-4 font-semibold">سابقه حضور</th>
                  <th className="py-3.5 px-4 font-semibold">وضعیت امروز</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAEF]">
                {classStudents.map((student) => {
                  const current = statuses[student.id] || "present";
                  return (
                    <tr key={student.id}>
                      <td className="py-3 px-4 font-mono text-[#6B7280]">
                        {student.studentCode}
                      </td>
                      <td className="py-3 px-4 font-semibold">{student.name}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7280]">
                        {student.attendanceRate}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "present",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "present"
                                ? "bg-emerald-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            حاضر
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "late",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "late"
                                ? "bg-amber-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            تاخیر
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "absent_excused",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "absent_excused"
                                ? "bg-blue-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <FileCheck className="w-3.5 h-3.5" />
                            موجه
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: "absent_unexcused",
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                              current === "absent_unexcused"
                                ? "bg-rose-600 text-white"
                                : "bg-[#F4F5F7] text-[#6B7280]"
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            غایب
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Sent Parent Alerts Feed */}
          {parentAlerts.length > 0 && (
            <div className="card-clean p-5 space-y-3">
              <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-amber-600" />
                هشدارهای ثبت‌شده برای والدین ({parentAlerts.length})
              </h3>
              <div className="space-y-2 text-xs">
                {parentAlerts.slice(0, 5).map((alt) => (
                  <div
                    key={alt.id}
                    className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-bold">{alt.studentName}</span>
                      <span className="text-[#6B7280] mr-2">({alt.reason})</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#6B7280]">
                      {alt.parentPhone}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
