"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  Lock,
  Play,
  AlertTriangle,
  Plus,
  Trash2,
  Upload,
  Camera,
  Maximize,
  FileText,
  Check,
  Loader2,
  Calendar,
  Pencil,
  Eye,
  X,
  Users,
  Activity,
} from "lucide-react";
import { SCHOOL_CLASSES } from "@/data/mockData";
import type {
  ExamQuestion,
  ExamQuestionType,
  ExamTelemetryEvent,
  OnlineExam,
  SchoolClass,
} from "@/types/crm";
import type { StoredExamResult } from "@/lib/db";
import { formatTehranDateTime, getTehranTimeString } from "@/lib/tehranTime";

interface OnlineExamPanelProps {
  exams: OnlineExam[];
  classes?: SchoolClass[];
  studentId?: string;
  studentName?: string;
  studentClassCode?: string;
  currentUserName?: string;
  isStudentMode?: boolean;
  onAuditLog: (
    action: string,
    details: string,
    severity?: "info" | "warning" | "critical"
  ) => void;
}

interface ExamResultSummary {
  earnedPoints: number;
  totalPoints: number;
  correctCount: number;
  totalQuestions: number;
  hasManualQuestions: boolean;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  flaggedForReview: boolean;
  studentName?: string;
  classCode?: string;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function OnlineExamPanel({
  exams: initialExams,
  classes,
  studentId = "std-1",
  studentName = "دانش‌آموز",
  studentClassCode,
  currentUserName = "دبیر / مدیریت",
  isStudentMode = false,
  onAuditLog,
}: OnlineExamPanelProps) {
  const availableClasses = useMemo(
    () => (classes && classes.length > 0 ? classes : SCHOOL_CLASSES),
    [classes]
  );

  const [subTab, setSubTab] = useState<"list" | "create" | "grading">("list");
  const [exams, setExams] = useState<OnlineExam[]>(initialExams);
  const [submittedResults, setSubmittedResults] = useState<StoredExamResult[]>(
    []
  );

  // Exam Runner State
  const [activeExam, setActiveExam] = useState<OnlineExam | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [orderedQuestions, setOrderedQuestions] = useState<ExamQuestion[]>([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [essayAnswers, setEssayAnswers] = useState<Record<string, string>>({});
  const [uploadedFiles, setUploadedFiles] = useState<
    Record<string, { fileName: string; sizeKb: number; dataUrl?: string }>
  >({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(0);
  const [webcamActive, setWebcamActive] = useState(false);
  const [proctorSnapshots, setProctorSnapshots] = useState<
    { capturedAt: string; dataUrl: string }[]
  >([]);
  const [telemetryLogs, setTelemetryLogs] = useState<ExamTelemetryEvent[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);
  const [result, setResult] = useState<ExamResultSummary | null>(null);
  const [cheatWarning, setCheatWarning] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const examContainerRef = useRef<HTMLDivElement>(null);
  const tabSwitchRef = useRef(0);
  const fsExitRef = useRef(0);
  const telemetryRef = useRef<ExamTelemetryEvent[]>([]);
  const autoSubmittedRef = useRef(false);

  // Exam Builder State
  const [newTitle, setNewTitle] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newClassCode, setNewClassCode] = useState(
    availableClasses[0]?.code || "101A"
  );
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newEndsAt, setNewEndsAt] = useState("");
  const [newDuration, setNewDuration] = useState(20);
  const [reqFullscreen, setReqFullscreen] = useState(true);
  const [reqWebcam, setReqWebcam] = useState(true);
  const [reqRandomize, setReqRandomize] = useState(true);
  const [allowMultipleAttempts, setAllowMultipleAttempts] = useState(false);
  const [autoSubmitOnViolation, setAutoSubmitOnViolation] = useState(false);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [maxViolations, setMaxViolations] = useState(3);
  const [draftQuestions, setDraftQuestions] = useState<ExamQuestion[]>([
    {
      id: "dq-1",
      type: "mcq",
      prompt: "",
      options: ["", "", "", ""],
      correctIndex: 0,
      points: 5,
    },
  ]);
  const [savingExam, setSavingExam] = useState(false);
  const [builderMsg, setBuilderMsg] = useState<string | null>(null);

  // Exam Edit Modal State
  const [editingExam, setEditingExam] = useState<OnlineExam | null>(null);
  const [editExamTitle, setEditExamTitle] = useState("");
  const [editExamStartsAt, setEditExamStartsAt] = useState("");
  const [editExamEndsAt, setEditExamEndsAt] = useState("");
  const [editExamDuration, setEditExamDuration] = useState(20);
  const [editExamStatus, setEditExamStatus] = useState<
    "active" | "upcoming" | "completed"
  >("active");
  const [editExamAllowMulti, setEditExamAllowMulti] = useState(false);
  const [savingExamEdit, setSavingExamEdit] = useState(false);

  // Grading & Telemetry Inspection State
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>(
    {}
  );
  const [expandedLogsResultId, setExpandedLogsResultId] = useState<
    string | null
  >(null);
  const [gradingFilterClass, setGradingFilterClass] = useState("all");

  useEffect(() => {
    if (
      availableClasses.length > 0 &&
      !availableClasses.some((c) => c.code === newClassCode)
    ) {
      const targetCode = availableClasses[0].code;
      const timer = setTimeout(() => {
        setNewClassCode(targetCode);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [availableClasses, newClassCode]);

  const loadExamsAndResults = useCallback(async () => {
    try {
      const res = await fetch("/api/exams", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setExams(data.exams || initialExams);
        setSubmittedResults(data.results || []);
      }
    } catch {
      // Fallback to initialExams
    }
  }, [initialExams]);

  useEffect(() => {
    let active = true;
    fetch("/api/exams", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.ok) return;
        setExams(d.exams || initialExams);
        setSubmittedResults(d.results || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialExams]);

  const pushTelemetry = useCallback(
    (type: ExamTelemetryEvent["type"], detail?: string) => {
      const ev: ExamTelemetryEvent = {
        type,
        at: new Date().toISOString(),
        tehranTime: getTehranTimeString(),
        detail,
      };
      telemetryRef.current = [...telemetryRef.current, ev].slice(-150);
      setTelemetryLogs(telemetryRef.current);
    },
    []
  );

  const stopProctorMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  const startExam = async (exam: OnlineExam) => {
    if (startingExamId) return;
    setCheatWarning(null);
    setStartingExamId(exam.id);

    try {
      // 0. Validate window & single-attempt rule on server
      const startRes = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_attempt", examId: exam.id }),
      });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.ok) {
        setCheatWarning(
          startData.error || "امکان شروع آزمون در این زمان وجود ندارد."
        );
        return;
      }

      // 1. Webcam & Mic permission if required
      if (exam.requireWebcam) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
          streamRef.current = stream;
          setWebcamActive(true);
          setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          }, 100);
        } catch {
          setCheatWarning(
            "برای شروع این آزمون، اجازه دسترسی به دوربین و میکروفون الزامی است."
          );
          return;
        }
      }

      // 2. Fullscreen request if enabled
      if (exam.requireFullscreen && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          // Continue even if browser blocks auto-fullscreen
        }
      }

      const qs = [...exam.questions];
      if (exam.randomizeQuestions) {
        qs.sort(() => Math.random() - 0.5);
      }

      tabSwitchRef.current = 0;
      fsExitRef.current = 0;
      autoSubmittedRef.current = false;
      const startEv: ExamTelemetryEvent = {
        type: "exam_started",
        at: new Date().toISOString(),
        tehranTime: getTehranTimeString(),
        detail: `${studentName} (${studentClassCode || exam.className})`,
      };
      telemetryRef.current = [startEv];
      setTelemetryLogs([startEv]);

      setAttemptId(startData.attemptId || null);
      setOrderedQuestions(qs);
      setActiveExam(exam);
      setMcqAnswers({});
      setEssayAnswers({});
      setUploadedFiles({});
      setSecondsLeft(exam.durationMinutes * 60);
      setTabSwitchCount(0);
      setFullscreenExitCount(0);
      setProctorSnapshots([]);
      setResult(null);

      onAuditLog(
        "شروع آزمون با قفل امنیتی",
        `آزمون «${exam.title}» توسط ${studentName} (کلاس ${
          studentClassCode || exam.className
        }) آغاز شد.`,
        "info"
      );
    } finally {
      setStartingExamId(null);
    }
  };

  const submitExamToServer = useCallback(
    async (forcedByViolation = false) => {
      if (!activeExam || submitting || result) return;
      setSubmitting(true);
      const finalEvents: ExamTelemetryEvent[] = [
        ...telemetryRef.current,
        ...(forcedByViolation
          ? [
              {
                type: "auto_submit_violation" as const,
                at: new Date().toISOString(),
                tehranTime: getTehranTimeString(),
                detail: "تخطی از سقف مجاز تخلف",
              },
            ]
          : []),
        {
          type: "exam_submitted" as const,
          at: new Date().toISOString(),
          tehranTime: getTehranTimeString(),
          detail: forcedByViolation ? "ثبت خودکار امنیتی" : "ثبت توسط کاربر",
        },
      ];

      try {
        const deviceInfo =
          typeof navigator !== "undefined"
            ? `${navigator.platform || ""} • ${window.innerWidth}x${
                window.innerHeight
              }`
            : "";

        const res = await fetch("/api/exams/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            examId: activeExam.id,
            attemptId: attemptId || undefined,
            studentId,
            studentName,
            answers: mcqAnswers,
            essayAnswers,
            uploadedFiles,
            tabSwitchCount: tabSwitchRef.current,
            fullscreenExitCount: fsExitRef.current,
            proctorSnapshots,
            telemetryLogs: finalEvents.slice(-180),
            deviceInfo,
            durationSeconds: Math.max(
              1,
              activeExam.durationMinutes * 60 - secondsLeft
            ),
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setResult(data);
          stopProctorMedia();
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          await loadExamsAndResults();
          onAuditLog(
            "ثبت آزمون آنلاین",
            `نمره تستی ${data.earnedPoints}/${data.totalPoints} — ${studentName} (${
              studentClassCode || activeExam.className
            }) — تخلف: ${tabSwitchRef.current + fsExitRef.current}`,
            data.flaggedForReview ? "warning" : "info"
          );
        } else {
          setCheatWarning(data.error || "خطا در ثبت پاسخ‌نامه.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      activeExam,
      attemptId,
      submitting,
      result,
      studentId,
      studentName,
      studentClassCode,
      mcqAnswers,
      essayAnswers,
      uploadedFiles,
      proctorSnapshots,
      secondsLeft,
      stopProctorMedia,
      loadExamsAndResults,
      onAuditLog,
    ]
  );

  // Live exam attempt heartbeat
  useEffect(() => {
    if (!activeExam || !attemptId || result) return;
    const timer = setInterval(() => {
      fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "heartbeat_attempt",
          attemptId,
          tabSwitchCount: tabSwitchRef.current,
          fullscreenExitCount: fsExitRef.current,
        }),
      }).catch(() => {});
    }, 10000);
    return () => clearInterval(timer);
  }, [activeExam, attemptId, result]);

  // Anti-Cheat Listeners: Tab switch, Window blur, Fullscreen exit, Keyboard shortcuts, PrintScreen
  useEffect(() => {
    if (!activeExam || result) return;

    const checkAutoSubmit = (nextTabs: number, nextFs: number) => {
      const maxAllowed = activeExam.maxTabSwitches ?? 3;
      if (
        activeExam.autoSubmitOnViolation &&
        nextTabs + nextFs >= maxAllowed &&
        !autoSubmittedRef.current
      ) {
        autoSubmittedRef.current = true;
        setCheatWarning(
          "سقف مجاز تخلفات پر شد — برگه آزمون به صورت خودکار و امنیتی ثبت می‌شود!"
        );
        queueMicrotask(() => {
          void submitExamToServer(true);
        });
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        const next = tabSwitchRef.current + 1;
        tabSwitchRef.current = next;
        setTabSwitchCount(next);
        pushTelemetry("tab_switch", `خروج از تب شماره ${next}`);
        setCheatWarning(
          `هشدار ضدتقلب: خروج از تب آزمون ثبت شد! (تعداد: ${next})`
        );
        onAuditLog(
          "تشخیص تغییر تب در آزمون",
          `آزمون «${activeExam.title}» (${studentName}) — اخطار ${next}`,
          next >= (activeExam.maxTabSwitches ?? 3) ? "critical" : "warning"
        );
        checkAutoSubmit(next, fsExitRef.current);
      }
    };

    const handleWindowBlur = () => {
      if (!document.hidden) {
        pushTelemetry("window_blur", "خروج فوکوس از پنجره آزمون");
        setCheatWarning(
          "هشدار ضدتقلب: خروج فوکوس از پنجره آزمون ثبت شد!"
        );
      }
    };

    const handleFullscreenChange = () => {
      if (activeExam.requireFullscreen && !document.fullscreenElement) {
        const next = fsExitRef.current + 1;
        fsExitRef.current = next;
        setFullscreenExitCount(next);
        pushTelemetry("fullscreen_exit", `خروج از تمام‌صفحه شماره ${next}`);
        setCheatWarning(
          `هشدار ضدتقلب: خروج از حالت تمام‌صفحه ثبت شد! (تعداد: ${next})`
        );
        checkAutoSubmit(tabSwitchRef.current, next);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen") {
        e.preventDefault();
        pushTelemetry("print_screen", "تلاش برای گرفتن اسکرین‌شات");
        setCheatWarning("گرفتن تصویر از صفحه در حین آزمون مجاز نیست و ثبت شد.");
        return;
      }
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && ["I", "J", "C"].includes(e.key.toUpperCase())) ||
        (e.ctrlKey && ["c", "v", "x", "u", "p", "s"].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        pushTelemetry("devtools_shortcut", `کلید مسدودشده: ${e.key}`);
        setCheatWarning("کلیدهای میانبر، چاپ و ابزار توسعه در حین آزمون مسدود هستند.");
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeExam, result, studentName, onAuditLog, pushTelemetry, submitExamToServer]);

  // Random-interval Webcam Snapshot Capture while exam is active
  useEffect(() => {
    if (!activeExam || result || !webcamActive) return;
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNextSnapshot = () => {
      const delayMs = 15_000 + Math.floor(Math.random() * 15_000);
      timeoutId = setTimeout(() => {
        const video = videoRef.current;
        if (video && video.videoWidth > 0 && video.videoHeight > 0) {
          const canvas = document.createElement("canvas");
          canvas.width = 240;
          canvas.height = 180;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.5);
            const capturedAt = getTehranTimeString();
            setProctorSnapshots((prev) =>
              prev.length < 10 ? [...prev, { capturedAt, dataUrl }] : prev
            );
            pushTelemetry("webcam_snapshot", `تصویر نظارتی (${capturedAt})`);
          }
        }
        scheduleNextSnapshot();
      }, delayMs);
    };

    scheduleNextSnapshot();
    return () => clearTimeout(timeoutId);
  }, [activeExam, result, webcamActive, pushTelemetry]);

  // Countdown Timer + Auto-Submit
  useEffect(() => {
    if (!activeExam || result) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          queueMicrotask(() => {
            void submitExamToServer(false);
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam, result, submitExamToServer]);

  const handleFileUpload = (questionId: string, file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setCheatWarning("حجم فایل پاسخ نباید بیشتر از ۲ مگابایت باشد.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedFiles((prev) => ({
        ...prev,
        [questionId]: {
          fileName: file.name,
          sizeKb: Math.round(file.size / 1024),
          dataUrl:
            typeof reader.result === "string" ? reader.result : undefined,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  // Builder helpers
  const addDraftQuestion = (type: ExamQuestionType) => {
    setDraftQuestions((prev) => [
      ...prev,
      {
        id: `dq-${Date.now()}`,
        type,
        prompt: "",
        options: type === "mcq" ? ["", "", "", ""] : undefined,
        correctIndex: type === "mcq" ? 0 : undefined,
        sampleAnswer: type === "essay" ? "" : undefined,
        points: 5,
      },
    ]);
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExam(true);
    setBuilderMsg(null);
    const cls =
      availableClasses.find((c) => c.code === newClassCode) || availableClasses[0];
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          subject: newSubject.trim(),
          description: newDescription.trim() || undefined,
          classId: cls.id,
          className: cls.code,
          teacherName: currentUserName,
          startsAt: newStartsAt ? new Date(newStartsAt).toISOString() : null,
          endsAt: newEndsAt ? new Date(newEndsAt).toISOString() : null,
          durationMinutes: newDuration,
          antiCheatStrict: true,
          randomizeQuestions: reqRandomize,
          requireFullscreen: reqFullscreen,
          requireWebcam: reqWebcam,
          maxTabSwitches: maxViolations,
          allowMultipleAttempts,
          autoSubmitOnViolation,
          watermarkEnabled,
          questions: draftQuestions,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBuilderMsg("آزمون با موفقیت تعریف و منتشر شد!");
        setNewTitle("");
        setNewSubject("");
        setNewDescription("");
        setNewStartsAt("");
        setNewEndsAt("");
        await loadExamsAndResults();
        setSubTab("list");
      } else {
        setBuilderMsg(data.error || "خطا در ثبت آزمون.");
      }
    } finally {
      setSavingExam(false);
    }
  };

  const openEditExamModal = (exam: OnlineExam) => {
    setEditingExam(exam);
    setEditExamTitle(exam.title);
    setEditExamStartsAt(toDatetimeLocalValue(exam.startsAt));
    setEditExamEndsAt(toDatetimeLocalValue(exam.endsAt));
    setEditExamDuration(exam.durationMinutes);
    setEditExamStatus(exam.status);
    setEditExamAllowMulti(Boolean(exam.allowMultipleAttempts));
  };

  const handleSaveExamEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam || savingExamEdit) return;
    setSavingExamEdit(true);
    try {
      const res = await fetch("/api/exams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_exam",
          examId: editingExam.id,
          title: editExamTitle.trim(),
          startsAt: editExamStartsAt
            ? new Date(editExamStartsAt).toISOString()
            : null,
          endsAt: editExamEndsAt ? new Date(editExamEndsAt).toISOString() : null,
          durationMinutes: editExamDuration,
          status: editExamStatus,
          allowMultipleAttempts: editExamAllowMulti,
        }),
      });
      if (res.ok) {
        setEditingExam(null);
        await loadExamsAndResults();
      }
    } finally {
      setSavingExamEdit(false);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    const res = await fetch(`/api/exams?id=${encodeURIComponent(examId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadExamsAndResults();
    }
  };

  const handleSaveManualGrade = async (resultId: string) => {
    const target = submittedResults.find((r) => r.id === resultId);
    const val = Number(gradeInputs[resultId] ?? target?.earnedPoints);
    if (Number.isNaN(val) || val < 0) return;
    const res = await fetch("/api/exams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resultId,
        finalPoints: val,
        teacherFeedback: feedbackInputs[resultId] || undefined,
      }),
    });
    if (res.ok) {
      await loadExamsAndResults();
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const visibleExams = useMemo(() => {
    if (isStudentMode && studentClassCode) {
      return exams.filter(
        (e) => e.className.toLowerCase() === studentClassCode.toLowerCase()
      );
    }
    const allowedCodes = new Set(availableClasses.map((c) => c.code.toLowerCase()));
    return exams.filter((e) => allowedCodes.has(e.className.toLowerCase()));
  }, [exams, isStudentMode, studentClassCode, availableClasses]);

  const filteredGradingResults = useMemo(() => {
    if (gradingFilterClass === "all") return submittedResults;
    return submittedResults.filter(
      (r) => (r.classCode || "").toLowerCase() === gradingFilterClass.toLowerCase()
    );
  }, [submittedResults, gradingFilterClass]);

  const telemetryLabel = (type: ExamTelemetryEvent["type"]) => {
    const map: Record<ExamTelemetryEvent["type"], string> = {
      exam_started: "شروع آزمون",
      tab_switch: "تغییر تب مرورگر",
      window_blur: "خروج از پنجره",
      fullscreen_exit: "خروج از تمام‌صفحه",
      copy_attempt: "تلاش برای کپی",
      paste_attempt: "تلاش برای جای‌گذاری",
      context_menu: "کلیک راست",
      devtools_shortcut: "کلید میانبر / DevTools",
      print_screen: "تلاش اسکرین‌شات",
      webcam_snapshot: "ثبت تصویر دوربین",
      webcam_lost: "قطع دوربین",
      auto_submit_violation: "ثبت خودکار به علت تخلف",
      exam_submitted: "ارسال نهایی برگه",
    };
    return map[type] || type;
  };

  // ================= ACTIVE PROCTORED EXAM RUNNER =================
  if (activeExam) {
    return (
      <div
        ref={examContainerRef}
        className="space-y-5 select-none relative"
        onCopy={(e) => {
          e.preventDefault();
          pushTelemetry("copy_attempt", "تلاش برای کپی متن سوال");
          setCheatWarning("کپی کردن سوالات مجاز نیست و در لاگ امنیتی ثبت شد.");
        }}
        onPaste={(e) => {
          e.preventDefault();
          pushTelemetry("paste_attempt", "تلاش برای Paste");
        }}
        onCut={(e) => e.preventDefault()}
        onContextMenu={(e) => {
          e.preventDefault();
          pushTelemetry("context_menu", "تلاش برای باز کردن منوی راست‌کلیک");
        }}
      >
        {activeExam.watermarkEnabled !== false && (
          <div className="pointer-events-none fixed inset-0 z-10 opacity-[0.045] overflow-hidden flex flex-wrap items-center justify-around gap-12 p-8 select-none">
            {Array.from({ length: 12 }).map((_, i) => (
              <span
                key={i}
                className="text-sm font-extrabold -rotate-12 whitespace-nowrap"
              >
                {studentName} • {studentClassCode || activeExam.className} •{" "}
                {studentId}
              </span>
            ))}
          </div>
        )}

        <div className="card-clean p-4 bg-[#111827] text-white flex flex-wrap items-center justify-between gap-4 relative z-20">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold">{activeExam.title}</h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                شرکت‌کننده: {studentName} (کلاس {studentClassCode || activeExam.className}) • قفل امنیتی فعال
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {webcamActive && (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/10">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-9 h-7 rounded object-cover"
                />
                <span className="text-[11px] text-emerald-300 font-semibold">
                  دوربین فعال ({proctorSnapshots.length} عکس)
                </span>
              </div>
            )}

            <div className="text-xs px-3 py-1.5 rounded-xl bg-white/10 font-mono tabular-nums">
              تخلف: {tabSwitchCount + fullscreenExitCount} /{" "}
              {activeExam.maxTabSwitches ?? 3}
            </div>

            <div className="text-sm font-bold px-3.5 py-1.5 rounded-xl bg-[#0F766E] font-mono tabular-nums inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>
          </div>
        </div>

        {cheatWarning && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold flex items-center gap-2 relative z-20">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {cheatWarning}
          </div>
        )}

        {result ? (
          <div className="card-clean p-6 space-y-5 relative z-20">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    برگه آزمون با موفقیت ثبت شد
                  </h3>
                  <p className="text-xs text-[#6B7280]">
                    {result.studentName} (کلاس {result.classCode}) •{" "}
                    {result.hasManualQuestions
                      ? "بخش تستی تصحیح شد؛ سوالات تشریحی و آپلودی در انتظار نمره‌دهی دبیر است."
                      : "نمره نهایی شما در سامانه ثبت شد."}
                  </p>
                </div>
              </div>
              <div className="text-left">
                <span className="text-2xl font-extrabold text-[#0F766E] tabular-nums">
                  {result.earnedPoints} / {result.totalPoints}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                setActiveExam(null);
                stopProctorMedia();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#111827] text-white text-xs font-bold cursor-pointer"
            >
              بازگشت به لیست آزمون‌ها
            </button>
          </div>
        ) : (
          <div className="space-y-4 relative z-20">
            <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold">پیشرفت پاسخ‌دهی:</span>
                <span className="font-extrabold text-[#0F766E] tabular-nums">
                  {
                    orderedQuestions.filter(
                      (q) =>
                        mcqAnswers[q.id] !== undefined ||
                        (essayAnswers[q.id] || "").trim().length > 0 ||
                        Boolean(uploadedFiles[q.id])
                    ).length
                  }{" "}
                  از {orderedQuestions.length} سوال
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {orderedQuestions.map((q, i) => {
                  const answered =
                    mcqAnswers[q.id] !== undefined ||
                    (essayAnswers[q.id] || "").trim().length > 0 ||
                    Boolean(uploadedFiles[q.id]);
                  return (
                    <span
                      key={q.id}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold tabular-nums ${
                        answered
                          ? "bg-[#0F766E] text-white"
                          : "bg-[#F4F5F7] text-[#6B7280]"
                      }`}
                    >
                      {i + 1}
                    </span>
                  );
                })}
              </div>
            </div>

            {orderedQuestions.map((q, idx) => {
              const qType = q.type || "mcq";
              return (
                <div key={q.id} className="card-clean p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F766E]">
                      سوال {idx + 1} (
                      {qType === "mcq"
                        ? "تستی"
                        : qType === "essay"
                        ? "تشریحی"
                        : "آپلود فایل پاسخ"}
                      )
                    </span>
                    <span className="text-xs text-[#6B7280] tabular-nums">
                      {q.points} نمره
                    </span>
                  </div>

                  <p className="text-sm font-bold leading-relaxed">
                    {q.prompt}
                  </p>

                  {qType === "mcq" && q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = mcqAnswers[q.id] === optIdx;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() =>
                              setMcqAnswers((prev) => ({
                                ...prev,
                                [q.id]: optIdx,
                              }))
                            }
                            className={`p-3.5 rounded-xl border text-right text-xs font-medium transition-colors cursor-pointer ${
                              selected
                                ? "border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] font-bold"
                                : "border-[#E8EAEF] bg-[#F8F9FB] hover:border-[#0F766E]/40"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {qType === "essay" && (
                    <textarea
                      rows={4}
                      value={essayAnswers[q.id] || ""}
                      onChange={(e) =>
                        setEssayAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="پاسخ تشریحی خود را اینجا بنویسید..."
                      className="w-full p-3.5 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl focus:outline-none focus:border-[#0F766E]"
                    />
                  )}

                  {qType === "upload" && (
                    <div className="p-4 rounded-xl border border-dashed border-[#E8EAEF] bg-[#F8F9FB] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-[#6B7280]">
                        <Upload className="w-4 h-4 text-[#0F766E]" />
                        <span>
                          {uploadedFiles[q.id]
                            ? `فایل انتخاب‌شده: ${uploadedFiles[q.id].fileName} (${uploadedFiles[q.id].sizeKb} KB)`
                            : "تصویر یا PDF برگه حل خود را آپلود کنید (حداکثر ۲ مگابایت)"}
                        </span>
                      </div>
                      <label className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer text-center">
                        انتخاب فایل
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) =>
                            handleFileUpload(
                              q.id,
                              e.target.files?.[0] || null
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setActiveExam(null);
                  stopProctorMedia();
                  if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                  }
                }}
                className="px-4 py-2.5 rounded-xl border border-[#E8EAEF] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void submitExamToServer(false)}
                disabled={submitting}
                className="px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "در حال ثبت..." : "ثبت نهایی برگه آزمون"}
              </button>
            </div>

            {telemetryLogs.length > 0 && (
              <div className="text-[11px] text-[#6B7280] text-center">
                رویدادهای ثبت‌شده امنیتی در این نشست: {telemetryLogs.length} مورد
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="card-clean p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold">
            سامانه آزمون آنلاین و ضدتقلب پیشرفته
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            تعیین ساعت شروع و پایان، لاگ‌گیری لحظه‌ای تخلفات، واترمارک، قفل تمام‌صفحه و نظارت وب‌کم
          </p>
        </div>

        {!isStudentMode && (
          <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1 flex-wrap">
            <button
              onClick={() => setSubTab("list")}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === "list"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-[#6B7280]"
              }`}
            >
              آزمون‌ها ({visibleExams.length})
            </button>
            <button
              onClick={() => setSubTab("create")}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                subTab === "create"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-[#6B7280]"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              تعریف آزمون جدید
            </button>
            <button
              onClick={() => setSubTab("grading")}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === "grading"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-[#6B7280]"
              }`}
            >
              برگه‌ها و لاگ امنیتی ({submittedResults.length})
            </button>
          </div>
        )}
      </div>

      {cheatWarning && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {cheatWarning}
        </div>
      )}

      {/* ================= TAB 1: DETAILED EXAM CARDS ================= */}
      {subTab === "list" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleExams.length === 0 ? (
            <div className="md:col-span-2 card-clean p-10 text-center text-xs text-[#6B7280]">
              هنوز آزمونی برای کلاس‌های شما تعریف نشده است.
            </div>
          ) : (
            visibleExams.map((exam) => {
              const mcqCount = exam.questions.filter(
                (q) => (q.type || "mcq") === "mcq"
              ).length;
              const essayCount = exam.questions.filter(
                (q) => q.type === "essay"
              ).length;
              const uploadCount = exam.questions.filter(
                (q) => q.type === "upload"
              ).length;
              const myPrevResult = isStudentMode
                ? submittedResults.find(
                    (r) => r.examId === exam.id && r.studentId === studentId
                  )
                : undefined;
              const isUpcoming = exam.status === "upcoming";
              const isCompleted = exam.status === "completed";
              const blockedByAttempt =
                isStudentMode &&
                Boolean(myPrevResult) &&
                !exam.allowMultipleAttempts;

              return (
                <div
                  key={exam.id}
                  className={`card-clean p-6 flex flex-col justify-between gap-4 border-t-4 ${
                    isCompleted
                      ? "border-t-slate-400"
                      : isUpcoming
                      ? "border-t-amber-500"
                      : "border-t-[#0F766E]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 text-[11px] font-bold">
                          کلاس {exam.className}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            isCompleted
                              ? "bg-slate-500/10 text-[#6B7280]"
                              : isUpcoming
                              ? "bg-amber-500/10 text-amber-600"
                              : "bg-[#0F766E]/10 text-[#0F766E]"
                          }`}
                        >
                          {isCompleted
                            ? "پایان یافته"
                            : isUpcoming
                            ? "در انتظار شروع"
                            : "در حال برگزاری"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-[10px] text-[#6B7280] flex-wrap">
                        {exam.requireFullscreen && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F4F5F7]">
                            <Maximize className="w-3 h-3" />
                            تمام‌صفحه
                          </span>
                        )}
                        {exam.requireWebcam && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 font-semibold">
                            <Camera className="w-3 h-3" />
                            وب‌کم
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F4F5F7]">
                          <ShieldCheck className="w-3 h-3 text-[#0F766E]" />
                          سقف تخلف: {exam.maxTabSwitches ?? 3}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold">{exam.title}</h3>
                      {exam.description && (
                        <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                          {exam.description}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] text-[11px]">
                      <div>
                        <span className="text-[#6B7280] block">درس و دبیر</span>
                        <span className="font-bold">
                          {exam.subject} • {exam.teacherName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6B7280] block">سوالات و نمره</span>
                        <span className="font-bold tabular-nums">
                          {exam.questions.length} سوال ({exam.totalPoints} نمره)
                        </span>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <span className="text-[#6B7280] block">شرکت‌کنندگان</span>
                        <span className="font-bold inline-flex items-center gap-1 tabular-nums">
                          <Users className="w-3 h-3 text-[#0F766E]" />
                          {exam.participantsCount} نفر
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#0F766E]" />
                        {exam.startsAt
                          ? `شروع: ${formatTehranDateTime(exam.startsAt)}`
                          : "شروع: آزاد"}
                      </span>
                      <span>•</span>
                      <span>
                        {exam.endsAt
                          ? `پایان: ${formatTehranDateTime(exam.endsAt)}`
                          : exam.date}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                      {mcqCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 font-semibold">
                          {mcqCount} تستی
                        </span>
                      )}
                      {essayCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 font-semibold">
                          {essayCount} تشریحی
                        </span>
                      )}
                      {uploadCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 font-semibold">
                          {uploadCount} آپلودی
                        </span>
                      )}
                      {exam.autoSubmitOnViolation && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 font-semibold">
                          ثبت خودکار در تخلف
                        </span>
                      )}
                      {!exam.allowMultipleAttempts && (
                        <span className="px-2 py-0.5 rounded bg-[#F4F5F7] text-[#6B7280] font-semibold">
                          یک‌بار شرکت
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E8EAEF] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#6B7280] tabular-nums inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      مدت: {exam.durationMinutes} دقیقه
                    </span>

                    <div className="flex items-center gap-2">
                      {!isStudentMode && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditExamModal(exam)}
                            className="p-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827] cursor-pointer"
                            title="ویرایش زمان و تنظیمات آزمون"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteExam(exam.id)}
                            className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="حذف آزمون"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {blockedByAttempt && myPrevResult ? (
                        <span className="px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 font-bold tabular-nums">
                          ثبت‌شده: {myPrevResult.earnedPoints} /{" "}
                          {myPrevResult.totalPoints}
                        </span>
                      ) : exam.questions.length > 0 ? (
                        <button
                          onClick={() => void startExam(exam)}
                          disabled={
                            startingExamId === exam.id ||
                            (isStudentMode && (isUpcoming || isCompleted))
                          }
                          className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {startingExamId === exam.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {isStudentMode && isUpcoming
                            ? "هنوز شروع نشده"
                            : isStudentMode && isCompleted
                            ? "مهلت تمام شده"
                            : "شروع آزمون"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= TAB 2: EXAM BUILDER ================= */}
      {!isStudentMode && subTab === "create" && (
        <form onSubmit={handleCreateExam} className="space-y-6">
          <div className="card-clean p-6 space-y-5">
            <h3 className="text-sm font-extrabold">
              مشخصات، زمان‌بندی دقیق و تنظیمات امنیتی آزمون
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1.5">عنوان آزمون</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: آزمون جامع فصل ۲ ریاضی"
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">نام درس</label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="مثال: ریاضی ۱"
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">کلاس هدف</label>
                <select
                  value={newClassCode}
                  onChange={(e) => setNewClassCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-semibold"
                >
                  {availableClasses.map((c) => (
                    <option key={c.id} value={c.code}>
                      کلاس {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1.5">
                  ساعت و تاریخ شروع (اختیاری)
                </label>
                <input
                  type="datetime-local"
                  dir="ltr"
                  value={newStartsAt}
                  onChange={(e) => setNewStartsAt(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">
                  ساعت و تاریخ پایان (اختیاری)
                </label>
                <input
                  type="datetime-local"
                  dir="ltr"
                  value={newEndsAt}
                  onChange={(e) => setNewEndsAt(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">
                  مدت زمان (دقیقه)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={newDuration}
                  onChange={(e) => setNewDuration(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">
                  حداکثر اخطار خروج / تخلف
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxViolations}
                  onChange={(e) => setMaxViolations(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block font-semibold mb-1.5">
                  توضیحات یا نکات قبل از آزمون (اختیاری)
                </label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="مثال: ماشین حساب مجاز نیست؛ لطفاً در محیط ساکت آزمون دهید."
                  className="w-full px-3.5 py-2.5 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reqFullscreen}
                  onChange={(e) => setReqFullscreen(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                اجبار تمام‌صفحه (Fullscreen Lock)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reqWebcam}
                  onChange={(e) => setReqWebcam(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                نظارت وب‌کم و ثبت تصویر تصادفی
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reqRandomize}
                  onChange={(e) => setReqRandomize(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                چینش تصادفی سوالات
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={watermarkEnabled}
                  onChange={(e) => setWatermarkEnabled(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                واترمارک نام دانش‌آموز روی صفحه
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSubmitOnViolation}
                  onChange={(e) => setAutoSubmitOnViolation(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                ثبت خودکار آزمون در صورت تکمیل سقف تخلف
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowMultipleAttempts}
                  onChange={(e) => setAllowMultipleAttempts(e.target.checked)}
                  className="accent-[#0F766E] w-4 h-4"
                />
                اجازه شرکت مجدد دانش‌آموز
              </label>
            </div>
          </div>

          {/* Questions Builder */}
          <div className="space-y-4">
            {draftQuestions.map((q, idx) => (
              <div key={q.id} className="card-clean p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F766E]">
                    سوال {idx + 1} (
                    {q.type === "mcq"
                      ? "تستی با گزینه صحیح"
                      : q.type === "essay"
                      ? "تشریحی"
                      : "آپلود فایل پاسخ"}
                    )
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5">
                      <span>نمره:</span>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={q.points}
                        onChange={(e) =>
                          setDraftQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, points: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-[#F8F9FB] border border-[#E8EAEF] text-center tabular-nums"
                      />
                    </label>
                    {draftQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftQuestions((prev) =>
                            prev.filter((item) => item.id !== q.id)
                          )
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  rows={2}
                  required
                  value={q.prompt}
                  onChange={(e) =>
                    setDraftQuestions((prev) =>
                      prev.map((item) =>
                        item.id === q.id
                          ? { ...item, prompt: e.target.value }
                          : item
                      )
                    )
                  }
                  placeholder="متن صورت سوال را وارد کنید..."
                  className="w-full p-3 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                />

                {q.type === "mcq" && q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-${q.id}`}
                          checked={q.correctIndex === optIdx}
                          onChange={() =>
                            setDraftQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? { ...item, correctIndex: optIdx }
                                  : item
                              )
                            )
                          }
                          className="accent-[#0F766E] w-4 h-4"
                          title="گزینه صحیح"
                        />
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) =>
                            setDraftQuestions((prev) =>
                              prev.map((item) => {
                                if (item.id !== q.id || !item.options)
                                  return item;
                                const nextOpts = [...item.options];
                                nextOpts[optIdx] = e.target.value;
                                return { ...item, options: nextOpts };
                              })
                            )
                          }
                          placeholder={`گزینه ${optIdx + 1}`}
                          className="flex-1 px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {q.type === "essay" && (
                  <input
                    type="text"
                    value={q.sampleAnswer || ""}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((item) =>
                          item.id === q.id
                            ? { ...item, sampleAnswer: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="پاسخ نمونه جهت راهنمای تصحیح (اختیاری)"
                    className="w-full px-3 py-2 bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                  />
                )}
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => addDraftQuestion("mcq")}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#0F766E]" />
                  افزودن سوال تستی
                </button>
                <button
                  type="button"
                  onClick={() => addDraftQuestion("essay")}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  افزودن سوال تشریحی
                </button>
                <button
                  type="button"
                  onClick={() => addDraftQuestion("upload")}
                  className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  افزودن سوال آپلود پاسخ
                </button>
              </div>

              <button
                type="submit"
                disabled={savingExam}
                className="px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingExam ? "در حال انتشار..." : "انتشار آزمون آنلاین"}
              </button>
            </div>

            {builderMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 text-emerald-700 text-xs font-semibold">
                {builderMsg}
              </div>
            )}
          </div>
        </form>
      )}

      {/* ================= TAB 3: TEACHER GRADING & TELEMETRY LOGS ================= */}
      {!isStudentMode && subTab === "grading" && (
        <div className="space-y-4">
          <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold">
              بررسی برگه‌های امتحانی و لاگ امنیتی شرکت‌کنندگان ({filteredGradingResults.length})
            </span>
            <select
              value={gradingFilterClass}
              onChange={(e) => setGradingFilterClass(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-semibold"
            >
              <option value="all">همه کلاس‌ها</option>
              {availableClasses.map((c) => (
                <option key={c.id} value={c.code}>
                  کلاس {c.code}
                </option>
              ))}
            </select>
          </div>

          {filteredGradingResults.length === 0 ? (
            <div className="card-clean p-10 text-center text-xs text-[#6B7280]">
              هنوز هیچ برگه‌ای ثبت نشده است.
            </div>
          ) : (
            filteredGradingResults.map((res) => {
              const logs = res.telemetryLogs || [];
              const logsOpen = expandedLogsResultId === res.id;
              return (
                <div key={res.id} className="card-clean p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAEF] pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-extrabold">
                          {res.studentName || res.studentId}
                        </h4>
                        <span className="px-2 py-0.5 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-bold">
                          کلاس {res.classCode || "—"}
                        </span>
                        <span className="text-[#6B7280] font-semibold">
                          • {res.examTitle}
                        </span>
                      </div>
                      <p className="text-[#6B7280] mt-1 flex flex-wrap items-center gap-2">
                        <span>خروج تب: {res.tabSwitchCount ?? 0}</span>
                        <span>•</span>
                        <span>خروج تمام‌صفحه: {res.fullscreenExitCount ?? 0}</span>
                        {res.durationSeconds !== undefined && (
                          <>
                            <span>•</span>
                            <span>
                              مدت آزمون: {Math.max(1, Math.round(res.durationSeconds / 60))}{" "}
                              دقیقه
                            </span>
                          </>
                        )}
                        {res.ip && (
                          <>
                            <span>•</span>
                            <span className="font-mono">IP: {res.ip}</span>
                          </>
                        )}
                        <span>•</span>
                        <span>{formatTehranDateTime(res.submittedAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {res.flaggedForReview && (
                        <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 font-bold">
                          مشکوک به تقلب
                        </span>
                      )}
                      <span className="px-3 py-1 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-extrabold tabular-nums">
                        نمره: {res.earnedPoints} / {res.totalPoints}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLogsResultId(logsOpen ? null : res.id)
                        }
                        className="px-3 py-1 rounded-xl bg-[#F4F5F7] hover:bg-[#E5E7EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5 text-[#0F766E]" />
                        لاگ امنیتی ({logs.length})
                      </button>
                    </div>
                  </div>

                  {logsOpen && (
                    <div className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2">
                      <div className="font-bold text-[#0F766E] flex items-center justify-between">
                        <span>لاگ دقیق رفتار و امنیت دانش‌آموز حین آزمون</span>
                        {res.deviceInfo && (
                          <span className="text-[10px] font-mono text-[#6B7280]" dir="ltr">
                            {res.deviceInfo}
                          </span>
                        )}
                      </div>
                      {logs.length === 0 ? (
                        <p className="text-[#6B7280]">
                          لاگ جزئیاتی برای این برگه ثبت نشده است.
                        </p>
                      ) : (
                        <div className="max-h-48 overflow-y-auto space-y-1">
                          {logs.map((ev, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-2 py-1 border-b border-[#E8EAEF] last:border-b-0"
                            >
                              <span
                                className={`font-semibold ${
                                  ev.type === "tab_switch" ||
                                  ev.type === "fullscreen_exit" ||
                                  ev.type === "auto_submit_violation"
                                    ? "text-rose-600"
                                    : ev.type === "devtools_shortcut" ||
                                      ev.type === "copy_attempt"
                                    ? "text-amber-600"
                                    : "text-[#111827]"
                                }`}
                              >
                                {telemetryLabel(ev.type)}
                                {ev.detail ? ` — ${ev.detail}` : ""}
                              </span>
                              <span className="font-mono text-[#6B7280] shrink-0">
                                {ev.tehranTime}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {res.essayAnswers &&
                    Object.entries(res.essayAnswers).map(([qId, ans]) => (
                      <div
                        key={qId}
                        className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                      >
                        <span className="font-bold block mb-1">پاسخ تشریحی:</span>
                        <p>{ans || "بدون پاسخ"}</p>
                      </div>
                    ))}

                  {res.uploadedFiles &&
                    Object.entries(res.uploadedFiles).map(([qId, file]) => (
                      <div
                        key={qId}
                        className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between"
                      >
                        <span>
                          فایل ارسالی: <strong>{file.fileName}</strong> (
                          {file.sizeKb} KB)
                        </span>
                        {file.dataUrl && (
                          <a
                            href={file.dataUrl}
                            download={file.fileName}
                            className="px-3 py-1.5 rounded-lg bg-[#111827] text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            دانلود فایل
                          </a>
                        )}
                      </div>
                    ))}

                  {res.proctorSnapshots && res.proctorSnapshots.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-bold block text-[#6B7280]">
                        تصاویر تصادفی دوربین حین آزمون ({res.proctorSnapshots.length}):
                      </span>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {res.proctorSnapshots.map((snap, i) => (
                          <div
                            key={i}
                            className="shrink-0 rounded-xl overflow-hidden border border-[#E8EAEF] bg-[#F8F9FB] text-center"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={snap.dataUrl}
                              alt={`Snapshot ${i + 1}`}
                              className="w-24 h-18 object-cover"
                            />
                            <span className="block text-[10px] py-0.5 font-mono text-[#6B7280]">
                              {snap.capturedAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="number"
                      min={0}
                      max={res.totalPoints}
                      step={0.5}
                      value={gradeInputs[res.id] ?? String(res.earnedPoints)}
                      onChange={(e) =>
                        setGradeInputs((prev) => ({
                          ...prev,
                          [res.id]: e.target.value,
                        }))
                      }
                      className="w-24 px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] tabular-nums"
                    />
                    <input
                      type="text"
                      value={
                        feedbackInputs[res.id] ?? res.teacherFeedback ?? ""
                      }
                      onChange={(e) =>
                        setFeedbackInputs((prev) => ({
                          ...prev,
                          [res.id]: e.target.value,
                        }))
                      }
                      placeholder="بازخورد یا نظر دبیر روی برگه (اختیاری)..."
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                    />
                    <button
                      onClick={() => handleSaveManualGrade(res.id)}
                      className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      ثبت نمره نهایی
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Edit Exam Schedule/Settings Modal */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExamEdit}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">
                ویرایش زمان‌بندی و تنظیمات آزمون
              </h3>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">عنوان آزمون</label>
              <input
                type="text"
                required
                value={editExamTitle}
                onChange={(e) => setEditExamTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">زمان شروع</label>
                <input
                  type="datetime-local"
                  dir="ltr"
                  value={editExamStartsAt}
                  onChange={(e) => setEditExamStartsAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">زمان پایان</label>
                <input
                  type="datetime-local"
                  dir="ltr"
                  value={editExamEndsAt}
                  onChange={(e) => setEditExamEndsAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF] font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">مدت (دقیقه)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={editExamDuration}
                  onChange={(e) => setEditExamDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">وضعیت دستی</label>
                <select
                  value={editExamStatus}
                  onChange={(e) =>
                    setEditExamStatus(
                      e.target.value as "active" | "upcoming" | "completed"
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="active">فعال</option>
                  <option value="upcoming">در انتظار شروع</option>
                  <option value="completed">پایان یافته</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editExamAllowMulti}
                onChange={(e) => setEditExamAllowMulti(e.target.checked)}
                className="accent-[#0F766E]"
              />
              <span>اجازه شرکت مجدد دانش‌آموز</span>
            </label>
            <button
              type="submit"
              disabled={savingExamEdit}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {savingExamEdit ? "در حال ذخیره..." : "ذخیره تغییرات آزمون"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
