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
  Sparkles,
  Calendar,
  FileText,
  Layers,
} from "lucide-react";
import {
  buildStandaloneAttendanceHtml,
  formatPresenceDurationFa,
  type AttendanceReportRow,
  type ReportAttendanceStatus,
} from "@/lib/attendanceReportHtml";
import type {
  AttendanceStatus,
  PeriodScheduleConfig,
  SchoolClass,
  Student,
} from "@/types/crm";
import type { LiveAttendanceRecord } from "@/app/api/attendance/live/route";
import type { ManualAttendanceSheet, ParentAlertRecord } from "@/lib/db";
import { getPingBadgeStyle } from "@/lib/netQuality";
import {
  buildClassPeriods,
  detectTehranPeriod,
  getConnectionBadge,
  getDefaultTehranPeriod,
  getTehranDateKey,
  getTehranPersianDate,
  getTehranTimeString,
  type PeriodNumber,
} from "@/lib/tehranTime";

interface AttendancePanelProps {
  classes: SchoolClass[];
  students: Student[];
  periodSchedules?: PeriodScheduleConfig[];
  minPresenceMinutes?: number;
  onAuditLog: (action: string, details: string) => void;
}

export function AttendancePanel({
  classes,
  students,
  periodSchedules,
  minPresenceMinutes = 30,
  onAuditLog,
}: AttendancePanelProps) {
  const periods = useMemo(
    () => buildClassPeriods(periodSchedules),
    [periodSchedules]
  );
  const activeTehranPeriod = useMemo(
    () => detectTehranPeriod(null, periodSchedules),
    [periodSchedules]
  );

  const [selectedClassCode, setSelectedClassCode] = useState<string | null>(
    null
  );
  const [viewMode, setViewMode] = useState<"online-logs" | "manual">(
    "online-logs"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "in_class" | "offline" | "incomplete" | "complete" | "late"
  >("all");
  const [searchName, setSearchName] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTehranDateKey()
  );
  const [selectedPeriod, setSelectedPeriod] = useState<string>("all");
  const [manualPeriod, setManualPeriod] = useState<PeriodNumber>(() =>
    getDefaultTehranPeriod(null, periodSchedules)
  );
  const [manualSubject, setManualSubject] = useState("");
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    {}
  );
  const [lateMinutesMap, setLateMinutesMap] = useState<Record<string, number>>(
    {}
  );
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [liveRecords, setLiveRecords] = useState<LiveAttendanceRecord[]>([]);
  const [savedSheets, setSavedSheets] = useState<ManualAttendanceSheet[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [minDurationMinutes, setMinDurationMinutes] =
    useState<number>(minPresenceMinutes);
  const [parentAlerts, setParentAlerts] = useState<ParentAlertRecord[]>([]);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const loadLiveRecords = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingLogs(true);
      try {
        const qDate = encodeURIComponent(selectedDate);
        const [liveRes, sheetsRes] = await Promise.all([
          fetch(`/api/attendance/live?date=${qDate}`, { cache: "no-store" }),
          fetch(`/api/attendance?date=${qDate}`, { cache: "no-store" }),
        ]);
        const data = await liveRes.json();
        if (liveRes.ok && data.ok && Array.isArray(data.records)) {
          setLiveRecords(data.records);
          setSyncWarning(
            data.stale
              ? "نمایش آخرین داده معتبر همیار (ارتباط لحظه‌ای ناپایدار)"
              : null
          );
        } else {
          setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
        }
        if (sheetsRes.ok) {
          const sData = await sheetsRes.json();
          if (sData.ok && Array.isArray(sData.sheets)) {
            setSavedSheets(sData.sheets);
          }
        }
      } catch {
        setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
      } finally {
        if (!silent) setLoadingLogs(false);
      }
    },
    [selectedDate]
  );

  useEffect(() => {
    let active = true;
    const qDate = encodeURIComponent(selectedDate);
    Promise.all([
      fetch(`/api/attendance/live?date=${qDate}`, { cache: "no-store" }).then(
        (r) => r.json()
      ),
      fetch(`/api/attendance?date=${qDate}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/crm/store", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([attData, sheetData, storeData]) => {
        if (!active) return;
        if (attData.ok && Array.isArray(attData.records)) {
          setLiveRecords(attData.records);
          setSyncWarning(
            attData.stale
              ? "نمایش آخرین داده معتبر همیار (ارتباط لحظه‌ای ناپایدار)"
              : null
          );
        }
        if (sheetData.ok && Array.isArray(sheetData.sheets)) {
          setSavedSheets(sheetData.sheets);
        }
        if (storeData.ok) setParentAlerts(storeData.parentAlerts || []);
      })
      .catch(() => {
        if (active) {
          setSyncWarning("خطای موقت در همگام‌سازی — نمایش آخرین وضعیت معتبر");
        }
      });

    const timer = setInterval(() => {
      const win = window as Window & { __schoolcrmClassroomOpen?: boolean };
      if (!active || document.hidden || win.__schoolcrmClassroomOpen) return;
      void loadLiveRecords(true);
    }, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadLiveRecords, selectedDate]);

  const availablePeriods = useMemo(() => {
    const map = new Map<number, { id: number; label: string; range: string }>();
    periods.forEach((p) => {
      map.set(p.id, { id: p.id, label: p.label, range: p.range });
    });
    liveRecords.forEach((r) => {
      if (typeof r.period === "number" && r.period > 0 && !map.has(r.period)) {
        map.set(r.period, { id: r.period, label: `زنگ ${r.period}`, range: "" });
      }
    });
    savedSheets.forEach((sh) => {
      if (typeof sh.period === "number" && sh.period > 0 && !map.has(sh.period)) {
        map.set(sh.period, { id: sh.period, label: `زنگ ${sh.period}`, range: "" });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }, [periods, liveRecords, savedSheets]);

  const getPeriodLabelFa = useCallback(
    (periodVal: number | null | undefined): string => {
      if (!periodVal || periodVal <= 0) return "سایر / نامشخص";
      const found = availablePeriods.find((p) => p.id === periodVal);
      return found ? found.label : `زنگ ${periodVal}`;
    },
    [availablePeriods]
  );

  const isAllClasses = selectedClassCode === "ALL";

  const selectedClassObj = useMemo(
    () =>
      !isAllClasses && selectedClassCode
        ? classes.find((c) => c.code === selectedClassCode) || null
        : null,
    [classes, selectedClassCode, isAllClasses]
  );

  const classCodeSet = useMemo(
    () => new Set(classes.map((c) => c.code.toLowerCase())),
    [classes]
  );

  const classStudents = useMemo(() => {
    if (!selectedClassCode) return [];
    if (isAllClasses) {
      return students.filter((s) => classCodeSet.has(s.classCode.toLowerCase()));
    }
    return students.filter((s) => s.classCode === selectedClassCode);
  }, [students, selectedClassCode, isAllClasses, classCodeSet]);

  // Hydrate manual sheet whenever selected class, date, or period changes
  useEffect(() => {
    if (!selectedClassCode || selectedClassCode === "ALL") return;
    const timer = setTimeout(() => {
      const matchSheet = savedSheets.find(
        (sh) =>
          sh.classCode === selectedClassCode &&
          sh.sessionDate === selectedDate &&
          sh.period === manualPeriod
      );
      const nextStatuses: Record<string, AttendanceStatus> = {};
      const nextLate: Record<string, number> = {};
      const nextNotes: Record<string, string> = {};

      classStudents.forEach((st) => {
        const found = matchSheet?.records.find((r) => r.studentId === st.id);
        nextStatuses[st.id] = found?.status || "present";
        nextLate[st.id] = found?.lateMinutes || 0;
        nextNotes[st.id] = found?.note || "";
      });
      setStatuses(nextStatuses);
      setLateMinutesMap(nextLate);
      setNotesMap(nextNotes);
      setManualSubject(matchSheet?.subject || "");
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedClassCode, selectedDate, manualPeriod, savedSheets, classStudents]);

  const classLiveRecords = useMemo(() => {
    if (!selectedClassCode) return [];
    return liveRecords.filter((r) => {
      const matchesClass = isAllClasses
        ? classes.some(
            (cls) =>
              r.classCode?.toLowerCase() === cls.code.toLowerCase() ||
              r.roomTitle.toLowerCase().includes(cls.code.toLowerCase())
          )
        : r.classCode?.toLowerCase() === selectedClassCode.toLowerCase() ||
          r.roomTitle.toLowerCase().includes(selectedClassCode.toLowerCase());
      if (!matchesClass) return false;
      const recDate = r.tehranDate || getTehranDateKey(r.enteredAt);
      if (selectedDate && recDate !== selectedDate) return false;
      if (selectedPeriod !== "all" && r.period !== Number(selectedPeriod)) {
        return false;
      }
      return true;
    });
  }, [liveRecords, selectedClassCode, isAllClasses, classes, selectedDate, selectedPeriod]);

  const filteredLiveRecords = useMemo(() => {
    return classLiveRecords.filter((r) => {
      const matchesName =
        !searchName.trim() || r.participantName.includes(searchName.trim());
      const isIncomplete =
        r.status === "completed" &&
        r.durationSeconds < minDurationMinutes * 60;
      const isLate = (r.lateMinutes ?? 0) > 0;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "in_class" && r.status === "in_class") ||
        (statusFilter === "offline" && r.status === "offline") ||
        (statusFilter === "incomplete" && isIncomplete) ||
        (statusFilter === "late" && isLate) ||
        (statusFilter === "complete" &&
          r.status === "completed" &&
          !isIncomplete);
      return matchesName && matchesStatus;
    });
  }, [classLiveRecords, searchName, statusFilter, minDurationMinutes]);

  const absentStudents = useMemo(() => {
    const presentIds = new Set(classLiveRecords.map((r) => r.participantId));
    return classStudents.filter((s) => !presentIds.has(s.id));
  }, [classStudents, classLiveRecords]);

  const classSavedSheets = useMemo(() => {
    if (!selectedClassCode) return [];
    if (isAllClasses) {
      return savedSheets.filter((sh) => classCodeSet.has(sh.classCode.toLowerCase()));
    }
    return savedSheets.filter((sh) => sh.classCode === selectedClassCode);
  }, [savedSheets, selectedClassCode, isAllClasses, classCodeSet]);

  const handleSyncManualFromOnline = () => {
    if (!selectedClassCode) return;
    const lower = selectedClassCode.toLowerCase();
    const matchingOnline = liveRecords.filter((r) => {
      const matchesClass =
        r.classCode?.toLowerCase() === lower ||
        r.roomTitle.toLowerCase().includes(lower);
      const recDate = r.tehranDate || getTehranDateKey(r.enteredAt);
      const matchesPeriod = r.period === manualPeriod || r.period === null;
      return matchesClass && recDate === selectedDate && matchesPeriod;
    });

    const byStudent = new Map<string, LiveAttendanceRecord>();
    matchingOnline.forEach((r) => {
      const prev = byStudent.get(r.participantId);
      if (!prev || r.durationSeconds > prev.durationSeconds) {
        byStudent.set(r.participantId, r);
      }
    });

    const nextStatuses: Record<string, AttendanceStatus> = {};
    const nextLate: Record<string, number> = {};
    const nextNotes: Record<string, string> = {};

    classStudents.forEach((st) => {
      const rec = byStudent.get(st.id);
      if (!rec) {
        nextStatuses[st.id] = "absent_unexcused";
        nextLate[st.id] = 0;
        nextNotes[st.id] = "عدم ورود به کلاس آنلاین";
      } else if ((rec.lateMinutes ?? 0) > 0) {
        nextStatuses[st.id] = "late";
        nextLate[st.id] = rec.lateMinutes ?? 0;
        nextNotes[st.id] = `ورود با ${rec.lateMinutes} دقیقه تأخیر در کلاس آنلاین`;
      } else if (
        rec.status === "completed" &&
        rec.durationSeconds < minDurationMinutes * 60
      ) {
        nextStatuses[st.id] = "late";
        nextLate[st.id] = 0;
        nextNotes[st.id] = `حضور ناقص (${Math.round(rec.durationSeconds / 60)} دقیقه)`;
      } else {
        nextStatuses[st.id] = "present";
        nextLate[st.id] = 0;
        nextNotes[st.id] = "";
      }
    });

    setStatuses(nextStatuses);
    setLateMinutesMap(nextLate);
    setNotesMap(nextNotes);
    setSaveMessage(
      `لیست دستی زنگ ${manualPeriod} بر اساس گزارش آنلاین همگام‌سازی شد. برای ذخیره نهایی دکمه «ثبت دفتر حضور و غیاب» را بزنید.`
    );
  };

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
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (status === "in_class") {
      return m > 0 ? `${m} دقیقه (در حال حضور)` : "در حال حضور...";
    }
    if (m === 0) return `${s} ثانیه`;
    return `${m} دقیقه و ${s} ثانیه`;
  };

  const getLiveStatusLabelFa = (rec: LiveAttendanceRecord): string => {
    if (rec.status === "in_class") return "حاضر";
    if (rec.status === "offline") return "قطع اتصال";
    if (rec.durationSeconds < minDurationMinutes * 60) return "حضور ناقص";
    return "حاضر کامل";
  };

  const handleExportCsv = () => {
    const header =
      "نام,کلاس,زنگ,ورود,خروج,دقیقه تاخیر,مدت حضور,تایید حضور,وضعیت\n";
    const rows = filteredLiveRecords
      .map((r) => {
        const conf =
          r.verifications?.filter((v) => v.status === "confirmed").length ?? 0;
        const tot = r.verifications?.length ?? 0;
        const clsLabel = r.classCode || r.roomTitle;
        return `"${r.participantName}","${clsLabel}","${
          r.period ? getPeriodLabelFa(r.period) : "—"
        }","${formatTimeFa(r.enteredAt)}","${formatTimeFa(r.exitedAt)}",${
          r.lateMinutes ?? 0
        },"${formatPresenceDurationFa(r.durationSeconds)}","${conf}/${tot}","${getLiveStatusLabelFa(r)}"`;
      })
      .join("\n");
    const absentRows = absentStudents
      .map((s) => `"${s.name}","${s.classCode}","—","—","—",0,"—","0/0","غایب"`)
      .join("\n");

    const blob = new Blob(
      ["\uFEFF" + header + rows + (absentRows ? "\n" + absentRows : "")],
      { type: "text/csv;charset=utf-8;" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${selectedClassCode === "ALL" ? "all-classes" : selectedClassCode || "all"}-${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHtml = (forceAll = false) => {
    const exportAll = forceAll || !selectedClassCode || selectedClassCode === "ALL";
    const targetClasses = exportAll
      ? classes
      : classes.filter((c) => c.code === selectedClassCode);
    const targetStudents = exportAll
      ? students.filter((s) =>
          classes.some((c) => c.code.toLowerCase() === s.classCode.toLowerCase())
        )
      : students.filter((s) => s.classCode === selectedClassCode);

    const persianDateStr = getTehranPersianDate(selectedDate);
    const rows: AttendanceReportRow[] = [];
    let rowNum = 0;

    targetStudents.forEach((st) => {
      const clsObj = targetClasses.find(
        (c) => c.code.toLowerCase() === st.classCode.toLowerCase()
      );
      const classNameLabel =
        clsObj?.title || st.className || `کلاس ${st.classCode}`;

      // Determine which periods apply to this student's class on selectedDate
      let periodKeysToEmit: number[] = [];
      if (selectedPeriod !== "all") {
        periodKeysToEmit = [Number(selectedPeriod)];
      } else {
        const clsPeriodSet = new Set<number>();
        liveRecords.forEach((r) => {
          const recDate = r.tehranDate || getTehranDateKey(r.enteredAt);
          if (recDate !== selectedDate) return;
          const matchesCls =
            r.classCode?.toLowerCase() === st.classCode.toLowerCase() ||
            r.roomTitle.toLowerCase().includes(st.classCode.toLowerCase());
          if (matchesCls) {
            clsPeriodSet.add(typeof r.period === "number" && r.period > 0 ? r.period : 0);
          }
        });
        savedSheets.forEach((sh) => {
          if (
            sh.sessionDate === selectedDate &&
            sh.classCode.toLowerCase() === st.classCode.toLowerCase()
          ) {
            clsPeriodSet.add(sh.period);
          }
        });
        periodKeysToEmit =
          clsPeriodSet.size > 0
            ? Array.from(clsPeriodSet).sort((a, b) => a - b)
            : [0];
      }

      periodKeysToEmit.forEach((pNum) => {
        rowNum += 1;
        const matchingLive = liveRecords.filter((r) => {
          const recDate = r.tehranDate || getTehranDateKey(r.enteredAt);
          if (recDate !== selectedDate) return false;
          if (pNum > 0 && r.period !== pNum) return false;
          if (pNum === 0 && r.period && r.period > 0) return false;
          return (
            r.participantId === st.id ||
            r.participantName.trim() === st.name.trim()
          );
        });

        const totalDurationSec = matchingLive.reduce(
          (maxSec, r) => (r.durationSeconds > maxSec ? r.durationSeconds : maxSec),
          0
        );
        const hasLateLive = matchingLive.some(
          (r) =>
            (r.lateMinutes ?? 0) > 0 ||
            (r.status === "completed" &&
              r.durationSeconds < minDurationMinutes * 60)
        );

        const matchingSheet =
          pNum > 0
            ? savedSheets.find(
                (sh) =>
                  sh.classCode.toLowerCase() === st.classCode.toLowerCase() &&
                  sh.sessionDate === selectedDate &&
                  sh.period === pNum
              )
            : undefined;
        const manualEntry = matchingSheet?.records.find(
          (r) => r.studentId === st.id
        );

        let finalStatus: ReportAttendanceStatus = "absent";
        if (manualEntry) {
          if (manualEntry.status === "present") finalStatus = "present";
          else if (manualEntry.status === "late") finalStatus = "late";
          else if (manualEntry.status === "absent_excused") finalStatus = "excused";
          else finalStatus = "absent";
        } else if (matchingLive.length > 0) {
          finalStatus = hasLateLive ? "late" : "present";
        }

        const periodLabel =
          pNum > 0 ? getPeriodLabelFa(pNum) : "ثبت‌نشده";

        rows.push({
          rowNumber: rowNum,
          studentName: st.name,
          nationalId: st.nationalId || st.studentCode,
          classCode: st.classCode,
          className: classNameLabel,
          periodKey: String(pNum),
          periodLabel,
          persianDate: persianDateStr,
          status: finalStatus,
          durationSeconds: totalDurationSec,
          durationLabel: formatPresenceDurationFa(totalDurationSec),
        });
      });
    });

    const periodSuffix =
      selectedPeriod !== "all"
        ? ` — ${getPeriodLabelFa(Number(selectedPeriod))}`
        : " — همه زنگ‌ها";
    const scopeLabel =
      (exportAll
        ? `همه کلاس‌ها (${targetClasses.length} کلاس)`
        : `کلاس ${selectedClassCode}`) + periodSuffix;
    const html = buildStandaloneAttendanceHtml({
      title: `گزارش حضور و غیاب — ${scopeLabel}`,
      persianDate: persianDateStr,
      fileDateKey: selectedDate,
      scopeLabel,
      rows,
    });

    const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const pSlug = selectedPeriod !== "all" ? `-p${selectedPeriod}` : "";
    a.download = `attendance-report-${exportAll ? "all-classes" : selectedClassCode}${pSlug}-${selectedDate}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onAuditLog(
      "خروجی گزارش HTML حضور و غیاب",
      `${scopeLabel} • تاریخ ${persianDateStr} (${rows.length} ردیف)`
    );
  };

  const setAllPresent = () => {
    const updated = { ...statuses };
    const updatedLate = { ...lateMinutesMap };
    classStudents.forEach((s) => {
      updated[s.id] = "present";
      updatedLate[s.id] = 0;
    });
    setStatuses(updated);
    setLateMinutesMap(updatedLate);
  };

  const handleSaveManual = async () => {
    if (!selectedClassObj || classStudents.length === 0) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const payload = {
        classId: selectedClassObj.id,
        classCode: selectedClassObj.code,
        sessionDate: selectedDate,
        period: manualPeriod,
        subject: manualSubject.trim() || undefined,
        records: classStudents.map((s) => ({
          studentId: s.id,
          status: statuses[s.id] || "present",
          lateMinutes:
            (statuses[s.id] || "present") === "late"
              ? lateMinutesMap[s.id] || 0
              : 0,
          note: notesMap[s.id]?.trim() || undefined,
        })),
      };
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.sheet) {
          setSavedSheets((prev) => [
            data.sheet as ManualAttendanceSheet,
            ...prev.filter((sh) => sh.id !== data.sheet.id),
          ]);
        }
        setSaveMessage(
          `دفتر حضور و غیاب کلاس ${selectedClassObj.code} برای زنگ ${manualPeriod} تاریخ ${getTehranPersianDate(
            selectedDate
          )} (${data.savedCount} نفر) در پایگاه داده ذخیره شد.`
        );
        onAuditLog(
          "ثبت دفتر حضور و غیاب کلاس",
          `کلاس ${selectedClassObj.code} • زنگ ${manualPeriod} • ${getTehranPersianDate(
            selectedDate
          )}`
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

  // ================= VIEW 1: CLASS CARDS =================
  if (!selectedClassCode) {
    return (
      <div dir="rtl" className="space-y-5">
        {/* Tehran Period Timing Bar */}
        <div className="card-clean p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-extrabold">
              <Clock className="w-4 h-4 text-[#0F766E]" />
              <span>تایم‌بندی رسمی زنگ‌های درسی (به وقت تهران)</span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#0F766E]/10 text-[#0F766E] font-bold">
              امروز: {getTehranPersianDate()} •{" "}
              {activeTehranPeriod
                ? `اکنون: ${activeTehranPeriod.label}`
                : "خارج از ساعت زنگ‌های کلاسی"}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {periods.map((p) => {
              const isNow = activeTehranPeriod?.id === p.id;
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    isNow
                      ? "bg-[#0F766E]/10 border-[#0F766E]"
                      : "bg-[#F8F9FB] border-[#E8EAEF]"
                  }`}
                >
                  <div>
                    <div className="font-bold">{p.label}</div>
                    <div className="text-[11px] text-[#6B7280] font-mono tabular-nums mt-0.5">
                      {p.range}
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white border border-[#E8EAEF] text-[#6B7280] tabular-nums">
                    مجاز تأخیر: {p.graceMinutes}د
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-clean p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">
              انتخاب کلاس برای مشاهده و مدیریت حضور و غیاب
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              روی هر کلاس کلیک کنید تا جزئیات حاضرین، دقیقه تأخیر، آفلاین‌ها، ضمانت حضور و ثبت دفتر دستی نمایش داده شود.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] text-xs font-semibold cursor-pointer"
              title="انتخاب زنگ"
            >
              <option value="all">همه زنگ‌ها</option>
              {availablePeriods.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.label}
                  {p.range ? ` (${p.range})` : ""}
                </option>
              ))}
            </select>
            {classes.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassCode("ALL");
                    setViewMode("online-logs");
                    setAlertNotice(null);
                    setSaveMessage(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  مشاهده همه کلاس‌ها با هم
                </button>
                <button
                  type="button"
                  onClick={() => handleExportHtml(true)}
                  className="px-4 py-2 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  خروجی گزارش HTML
                </button>
              </>
            )}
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
        </div>

        {classes.length === 0 ? (
          <div className="card-clean p-10 text-center space-y-2 text-xs text-[#6B7280]">
            <Users className="w-8 h-8 mx-auto text-[#0F766E]" />
            <p className="font-bold text-sm text-[#111827]">
              هنوز کلاسی به شما اختصاص داده نشده است
            </p>
            <p>
              از بخش «کلاس‌ها، کادر و دانش‌آموزان» می‌توانید کلاس جدید بسازید یا از مدیر بخواهید کلاس‌هایتان را تخصیص دهد.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {classes.map((cls) => {
              const totalSt = students.filter(
                (s) => s.classCode === cls.code
              ).length;
              const clsRecs = liveRecords.filter(
                (r) =>
                  (r.tehranDate || getTehranDateKey(r.enteredAt)) ===
                    selectedDate &&
                  (selectedPeriod === "all" ||
                    r.period === Number(selectedPeriod)) &&
                  (r.classCode?.toLowerCase() === cls.code.toLowerCase() ||
                    r.roomTitle.toLowerCase().includes(cls.code.toLowerCase()))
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
        )}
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
    <div dir="rtl" className="space-y-5">
      {/* Selected Class Top Header */}
      <div className="card-clean p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setSelectedClassCode(null)}
            className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            بازگشت به لیست کلاس‌ها
          </button>
          <select
            value={selectedClassCode}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedClassCode(next);
              if (next === "ALL") setViewMode("online-logs");
              setAlertNotice(null);
              setSaveMessage(null);
            }}
            className="px-3 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB] text-xs font-bold cursor-pointer"
            title="انتخاب کلاس"
          >
            <option value="ALL">همه کلاس‌ها ({classes.length} کلاس)</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.code}>
                کلاس {cls.code} (پایه {cls.grade})
              </option>
            ))}
          </select>
          <div>
            <h2 className="text-base font-extrabold">
              {isAllClasses
                ? "حضور و غیاب همه کلاس‌ها (نمای یکجا)"
                : `حضور و غیاب کلاس ${selectedClassCode}`}
            </h2>
            <p className="text-xs text-[#6B7280]">
              {isAllClasses
                ? `${classes.length} کلاس • ${classStudents.length} دانش‌آموز • ${getTehranPersianDate(
                    selectedDate
                  )}`
                : `پایه ${selectedClassObj?.grade} • ${classStudents.length} دانش‌آموز • ${getTehranPersianDate(
                    selectedDate
                  )}`}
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
            دفتر ثبت دستی ({classSavedSheets.length})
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
                  { id: "late", label: "دارای تاخیر" },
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
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
              >
                <option value="all">همه زنگ‌ها</option>
                {availablePeriods.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.label}
                    {p.range ? ` (${p.range})` : ""}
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
                خروجی اکسل (CSV)
              </button>
              <button
                type="button"
                onClick={() => handleExportHtml(false)}
                className="px-3 py-1.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                خروجی گزارش HTML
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

          {isAllClasses && classes.length > 0 && (
            <div className="card-clean p-4 space-y-2.5 text-xs">
              <div className="font-bold text-[#111827] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#0F766E]" />
                <span>جمع‌بندی آماری به تفکیک هر کلاس</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {classes.map((cls) => {
                  const clsStCount = students.filter(
                    (s) => s.classCode === cls.code
                  ).length;
                  const clsRecs = classLiveRecords.filter(
                    (r) =>
                      r.classCode?.toLowerCase() === cls.code.toLowerCase() ||
                      r.roomTitle.toLowerCase().includes(cls.code.toLowerCase())
                  );
                  const clsOnline = clsRecs.filter(
                    (r) => r.status === "in_class"
                  ).length;
                  const clsPresentIds = new Set(
                    clsRecs.map((r) => r.participantId)
                  );
                  const clsAbsent = students.filter(
                    (s) => s.classCode === cls.code && !clsPresentIds.has(s.id)
                  ).length;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClassCode(cls.code)}
                      className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] hover:border-[#0F766E] text-right flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <div className="font-bold">کلاس {cls.code}</div>
                        <div className="text-[11px] text-[#6B7280] tabular-nums">
                          کل: {clsStCount} نفر
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700">
                          حاضر: {clsPresentIds.size}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-700">
                          غایب: {clsAbsent}
                        </span>
                        {clsOnline > 0 && (
                          <span className="px-2 py-0.5 rounded-lg bg-teal-500/10 text-teal-700">
                            آنلاین: {clsOnline}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {alertNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-semibold">
              {alertNotice}
            </div>
          )}

          <div className="card-clean overflow-hidden">
            {filteredLiveRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                هنوز ترددی در کلاس آنلاین {selectedClassCode} برای این تاریخ و زنگ ثبت نشده است.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F8F9FB] border-b border-[#E8EAEF] text-[#6B7280]">
                    <tr>
                      <th className="py-3.5 px-4 font-semibold">نام</th>
                      {isAllClasses && (
                        <th className="py-3.5 px-4 font-semibold">کلاس</th>
                      )}
                      <th className="py-3.5 px-4 font-semibold">ساعت ورود و تاخیر</th>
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
                                  periods.find((p) => p.id === rec.period)
                                    ?.label
                                }
                              </span>
                            )}
                          </div>
                        </td>
                        {isAllClasses && (
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-1 rounded-lg bg-[#F4F5F7] text-[#111827] font-bold text-[11px]">
                              {rec.classCode || rec.roomTitle}
                            </span>
                          </td>
                        )}
                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{formatTimeFa(rec.enteredAt)}</span>
                            {(rec.lateMinutes ?? 0) > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 font-sans text-[10px] font-bold">
                                {rec.lateMinutes} دقیقه تاخیر
                              </span>
                            ) : rec.period ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 font-sans text-[10px] font-semibold">
                                به‌موقع
                              </span>
                            ) : null}
                          </div>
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
                          {(rec.disconnectCount ?? 0) > 0 && (
                            <div className="text-[10px] font-sans text-rose-600 font-semibold mt-0.5">
                              {rec.disconnectCount} بار قطع اتصال
                            </div>
                          )}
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
                                    connectionState: rec.connectionState,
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
                            {(() => {
                              const overrideEntry = classSavedSheets
                                .find(
                                  (sh) =>
                                    sh.sessionDate === selectedDate &&
                                    (rec.period ? sh.period === rec.period : true)
                                )
                                ?.records.find(
                                  (r) => r.studentId === rec.participantId
                                );
                              if (!overrideEntry) return null;
                              const labelMap: Record<AttendanceStatus, string> = {
                                present: "ثبت دستی: حاضر",
                                late: "ثبت دستی: تأخیر",
                                absent_excused: "ثبت دستی: غایب موجه",
                                absent_unexcused: "ثبت دستی: غایب",
                              };
                              return (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 text-[10px] font-bold">
                                  {labelMap[overrideEntry.status]}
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
                  {isAllClasses
                    ? `غائبین همه کلاس‌ها (${absentStudents.length} نفر)`
                    : `غائبین کلاس ${selectedClassCode} (${absentStudents.length} نفر)`}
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
                        {isAllClasses ? `کلاس ${st.classCode} • ` : ""}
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

      {viewMode === "manual" && isAllClasses && (
        <div className="card-clean p-6 text-center space-y-3 text-xs">
          <p className="font-bold text-sm text-[#111827]">
            ثبت دفتر حضور و غیاب دستی برای هر کلاس به صورت مجزا انجام می‌شود
          </p>
          <p className="text-[#6B7280]">
            در حالت «همه کلاس‌ها»، گزارش آنلاین و خروجی‌های HTML و اکسل برای تمام کلاس‌ها فعال است. برای ثبت دفتر دستی، یکی از کلاس‌های زیر را انتخاب کنید:
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {classes.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => setSelectedClassCode(cls.code)}
                className="px-3.5 py-2 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-bold hover:bg-[#0F766E] hover:text-white transition-colors cursor-pointer"
              >
                کلاس {cls.code}
              </button>
            ))}
          </div>
        </div>
      )}

      {viewMode === "manual" && !isAllClasses && (
        <>
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono"
              />
              <select
                value={manualPeriod}
                onChange={(e) =>
                  setManualPeriod(Number(e.target.value) as PeriodNumber)
                }
                className="px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.range})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manualSubject}
                onChange={(e) => setManualSubject(e.target.value)}
                placeholder="نام درس (اختیاری)..."
                className="px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl w-36"
              />
              <button
                type="button"
                onClick={handleSyncManualFromOnline}
                className="px-3 py-2 rounded-xl bg-indigo-500/10 text-indigo-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                title="پر کردن خودکار بر اساس حضور و تاخیر کلاس آنلاین"
              >
                <Sparkles className="w-3.5 h-3.5" />
                همگام‌سازی از حضور آنلاین
              </button>
              <button
                type="button"
                onClick={setAllPresent}
                className="px-3 py-2 rounded-xl border border-[#E8EAEF] font-semibold cursor-pointer"
              >
                حاضر کردن همه
              </button>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[#6B7280] tabular-nums">
                حاضر: {manualCounts.present} • تاخیر: {manualCounts.late} • موجه:{" "}
                {manualCounts.absent_excused} • غایب:{" "}
                {manualCounts.absent_unexcused}
              </span>
              <button
                onClick={handleSaveManual}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "در حال ذخیره..." : "ثبت دفتر حضور و غیاب"}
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
                  <th className="py-3 px-4 font-semibold">وضعیت و تاخیر</th>
                  <th className="py-3 px-4 font-semibold">توضیح دبیر</th>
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
                              {
                                id: "present",
                                label: "حاضر",
                                icon: Check,
                                activeCls: "bg-emerald-600 text-white",
                              },
                              {
                                id: "late",
                                label: "تاخیر",
                                icon: Clock,
                                activeCls: "bg-amber-600 text-white",
                              },
                              {
                                id: "absent_excused",
                                label: "موجه",
                                icon: FileCheck,
                                activeCls: "bg-blue-600 text-white",
                              },
                              {
                                id: "absent_unexcused",
                                label: "غایب",
                                icon: XCircle,
                                activeCls: "bg-rose-600 text-white",
                              },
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
                          {current === "late" && (
                            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 text-amber-800">
                              <input
                                type="number"
                                min={0}
                                max={120}
                                value={lateMinutesMap[student.id] ?? 0}
                                onChange={(e) =>
                                  setLateMinutesMap((prev) => ({
                                    ...prev,
                                    [student.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-12 bg-transparent text-center font-bold tabular-nums"
                              />
                              <span>دقیقه</span>
                            </label>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          value={notesMap[student.id] || ""}
                          onChange={(e) =>
                            setNotesMap((prev) => ({
                              ...prev,
                              [student.id]: e.target.value,
                            }))
                          }
                          placeholder="یادداشت..."
                          className="w-full min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {classSavedSheets.length > 0 && (
            <div className="card-clean p-5 space-y-3 text-xs">
              <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#0F766E]" />
                سوابق دفاتر حضور و غیاب ذخیره‌شده ({classSavedSheets.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {classSavedSheets.slice(0, 9).map((sh) => {
                  const pCount = sh.records.filter(
                    (r) => r.status === "present"
                  ).length;
                  const aCount = sh.records.filter(
                    (r) => r.status === "absent_unexcused"
                  ).length;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        setSelectedDate(sh.sessionDate);
                        setManualPeriod(sh.period);
                      }}
                      className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] hover:border-[#0F766E] text-right space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {sh.persianDate} • زنگ {sh.period}
                        </span>
                        <span className="text-[#0F766E] tabular-nums">
                          {pCount}/{sh.records.length} حاضر
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B7280] flex items-center justify-between">
                        <span>
                          {sh.subject ? `درس: ${sh.subject} • ` : ""}ثبت:{" "}
                          {sh.recordedByName}
                        </span>
                        {aCount > 0 && (
                          <span className="text-rose-600 font-semibold">
                            {aCount} غایب
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
