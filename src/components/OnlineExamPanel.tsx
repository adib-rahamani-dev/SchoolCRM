"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
} from "lucide-react";
import { SCHOOL_CLASSES } from "@/data/mockData";
import type {
  ExamQuestion,
  ExamQuestionType,
  OnlineExam,
} from "@/types/crm";
import type { StoredExamResult } from "@/lib/db";

interface OnlineExamPanelProps {
  exams: OnlineExam[];
  studentId?: string;
  studentName?: string;
  studentClassCode?: string;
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
}

export function OnlineExamPanel({
  exams: initialExams,
  studentId = "std-1",
  studentName = "دانش‌آموز",
  studentClassCode,
  isStudentMode = false,
  onAuditLog,
}: OnlineExamPanelProps) {
  const [subTab, setSubTab] = useState<"list" | "create" | "grading">("list");
  const [exams, setExams] = useState<OnlineExam[]>(initialExams);
  const [submittedResults, setSubmittedResults] = useState<StoredExamResult[]>(
    []
  );

  // Exam Runner State
  const [activeExam, setActiveExam] = useState<OnlineExam | null>(null);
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
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ExamResultSummary | null>(null);
  const [cheatWarning, setCheatWarning] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const examContainerRef = useRef<HTMLDivElement>(null);

  // Exam Builder State
  const [newTitle, setNewTitle] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newClassCode, setNewClassCode] = useState(
    SCHOOL_CLASSES[0]?.code || "101A"
  );
  const [newDuration, setNewDuration] = useState(20);
  const [reqFullscreen, setReqFullscreen] = useState(true);
  const [reqWebcam, setReqWebcam] = useState(true);
  const [reqRandomize, setReqRandomize] = useState(true);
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

  // Grading State
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});

  const loadExamsAndResults = useCallback(async () => {
    try {
      const res = await fetch("/api/exams");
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
    fetch("/api/exams")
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

  const stopProctorMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  const startExam = async (exam: OnlineExam) => {
    setCheatWarning(null);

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
        // Continue even if browser blocks auto-fullscreen without gesture
      }
    }

    const qs = [...exam.questions];
    if (exam.randomizeQuestions) {
      qs.sort(() => Math.random() - 0.5);
    }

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
      "شروع آزمون با قفل ضدهک",
      `آزمون «${exam.title}» توسط ${studentName} آغاز شد.`,
      "info"
    );
  };

  const submitExamToServer = useCallback(async () => {
    if (!activeExam || submitting || result) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: activeExam.id,
          studentId,
          studentName,
          answers: mcqAnswers,
          essayAnswers,
          uploadedFiles,
          tabSwitchCount,
          fullscreenExitCount,
          proctorSnapshots,
          durationSeconds: activeExam.durationMinutes * 60 - secondsLeft,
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
          `نمره تستی ${data.earnedPoints}/${data.totalPoints} — تخلف: ${
            tabSwitchCount + fullscreenExitCount
          }`,
          data.flaggedForReview ? "warning" : "info"
        );
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    activeExam,
    submitting,
    result,
    studentId,
    studentName,
    mcqAnswers,
    essayAnswers,
    uploadedFiles,
    tabSwitchCount,
    fullscreenExitCount,
    proctorSnapshots,
    secondsLeft,
    stopProctorMedia,
    loadExamsAndResults,
    onAuditLog,
  ]);

  // Anti-Cheat Listeners: Tab switch, Window blur, Fullscreen exit, Keyboard shortcuts
  useEffect(() => {
    if (!activeExam || result) return;

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          setCheatWarning(
            `هشدار ضدتقلب: خروج از تب آزمون ثبت شد! (تعداد: ${next})`
          );
          onAuditLog(
            "تشخیص تغییر تب در آزمون",
            `آزمون «${activeExam.title}» — اخطار ${next}`,
            next >= (activeExam.maxTabSwitches ?? 3) ? "critical" : "warning"
          );
          return next;
        });
      }
    };

    const handleFullscreenChange = () => {
      if (activeExam.requireFullscreen && !document.fullscreenElement) {
        setFullscreenExitCount((prev) => {
          const next = prev + 1;
          setCheatWarning(
            `هشدار ضدتقلب: خروج از حالت تمام‌صفحه ثبت شد! (تعداد: ${next})`
          );
          return next;
        });
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && ["I", "J", "C"].includes(e.key.toUpperCase())) ||
        (e.ctrlKey && ["c", "v", "x", "u", "p"].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        setCheatWarning("کلیدهای میانبر و ابزار توسعه در حین آزمون مسدود هستند.");
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeExam, result, onAuditLog]);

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
            const capturedAt = new Intl.DateTimeFormat("fa-IR", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }).format(new Date());
            setProctorSnapshots((prev) =>
              prev.length < 10 ? [...prev, { capturedAt, dataUrl }] : prev
            );
          }
        }
        scheduleNextSnapshot();
      }, delayMs);
    };

    scheduleNextSnapshot();
    return () => clearTimeout(timeoutId);
  }, [activeExam, result, webcamActive]);

  // Countdown Timer + Auto-Submit
  useEffect(() => {
    if (!activeExam || result) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          queueMicrotask(() => {
            submitExamToServer();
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
      SCHOOL_CLASSES.find((c) => c.code === newClassCode) || SCHOOL_CLASSES[0];
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          subject: newSubject.trim(),
          classId: cls.id,
          className: cls.code,
          teacherName: "دبیر / مدیریت",
          durationMinutes: newDuration,
          antiCheatStrict: true,
          randomizeQuestions: reqRandomize,
          requireFullscreen: reqFullscreen,
          requireWebcam: reqWebcam,
          maxTabSwitches: maxViolations,
          questions: draftQuestions,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBuilderMsg("آزمون با موفقیت تعریف و منتشر شد!");
        setNewTitle("");
        setNewSubject("");
        await loadExamsAndResults();
        setSubTab("list");
      } else {
        setBuilderMsg(data.error || "خطا در ثبت آزمون.");
      }
    } finally {
      setSavingExam(false);
    }
  };

  const handleSaveManualGrade = async (resultId: string) => {
    const val = Number(gradeInputs[resultId]);
    if (Number.isNaN(val) || val < 0) return;
    const res = await fetch("/api/exams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resultId, finalPoints: val }),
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

  // Visible exams (filtered by class in student mode)
  const visibleExams = isStudentMode && studentClassCode
    ? exams.filter(
        (e) => e.className.toLowerCase() === studentClassCode.toLowerCase()
      )
    : exams;

  // ================= ACTIVE PROCTORED EXAM RUNNER =================
  if (activeExam) {
    return (
      <div
        ref={examContainerRef}
        className="space-y-5 select-none"
        onCopy={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="card-clean p-4 bg-[#111827] text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold">{activeExam.title}</h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                کپی، کلیک راست، ابزار توسعه و تغییر تب قفل هستند.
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
                  دوربین و میکروفون فعال ({proctorSnapshots.length} عکس)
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
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {cheatWarning}
          </div>
        )}

        {result ? (
          <div className="card-clean p-6 space-y-5">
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
                    {result.hasManualQuestions
                      ? "بخش تستی تصحیح شد؛ سوالات تشریحی و آپلودی در انتظار نمره‌دهی دبیر است."
                      : "نمره نهایی شما در کارنامه ثبت شد."}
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
          <div className="space-y-4">
            {/* Exam Progress Strip */}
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
                onClick={submitExamToServer}
                disabled={submitting}
                className="px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "در حال ثبت..." : "ثبت نهایی برگه آزمون"}
              </button>
            </div>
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
            پشتیبانی از سوالات تستی، تشریحی، آپلود فایل پاسخ، قفل تمام‌صفحه و نظارت وب‌کم
          </p>
        </div>

        {!isStudentMode && (
          <div className="inline-flex p-1 rounded-xl bg-[#F4F5F7] gap-1">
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
              بررسی برگه‌ها ({submittedResults.length})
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

      {/* ================= TAB 1: EXAM LIST ================= */}
      {subTab === "list" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleExams.map((exam) => (
            <div
              key={exam.id}
              className="card-clean p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 text-[11px] font-bold">
                    کلاس {exam.className}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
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
                      ضدتقلب
                    </span>
                  </div>
                </div>

                <h3 className="text-base font-extrabold">{exam.title}</h3>
                <p className="text-xs text-[#6B7280]">
                  درس: {exam.subject} • {exam.questions.length} سوال •{" "}
                  {exam.totalPoints} نمره
                </p>
              </div>

              <div className="pt-3 border-t border-[#E8EAEF] flex items-center justify-between text-xs">
                <span className="text-[#6B7280] tabular-nums">
                  مدت: {exam.durationMinutes} دقیقه
                </span>
                {exam.questions.length > 0 && (
                  <button
                    onClick={() => startExam(exam)}
                    className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    شروع آزمون
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= TAB 2: EXAM BUILDER ================= */}
      {!isStudentMode && subTab === "create" && (
        <form onSubmit={handleCreateExam} className="space-y-6">
          <div className="card-clean p-6 space-y-5">
            <h3 className="text-sm font-extrabold">مشخصات و تنظیمات ضدتقلب</h3>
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
                  {SCHOOL_CLASSES.map((c) => (
                    <option key={c.id} value={c.code}>
                      کلاس {c.code}
                    </option>
                  ))}
                </select>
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
                  حداکثر اخطار خروج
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
                نظارت وب‌کم و میکروفون دانش‌آموز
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

      {/* ================= TAB 3: TEACHER GRADING REVIEW ================= */}
      {!isStudentMode && subTab === "grading" && (
        <div className="space-y-4">
          {submittedResults.length === 0 ? (
            <div className="card-clean p-10 text-center text-xs text-[#6B7280]">
              هنوز هیچ برگه‌ای توسط دانش‌آموزان ثبت نشده است.
            </div>
          ) : (
            submittedResults.map((res) => (
              <div key={res.id} className="card-clean p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAEF] pb-3">
                  <div>
                    <h4 className="text-sm font-bold">
                      {res.studentName || res.studentId} — {res.examTitle}
                    </h4>
                    <p className="text-[#6B7280] mt-0.5">
                      خروج از تب: {res.tabSwitchCount ?? 0} • خروج تمام‌صفحه:{" "}
                      {res.fullscreenExitCount ?? 0}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {res.flaggedForReview && (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 font-bold">
                        مشکوک به تقلب
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-extrabold tabular-nums">
                      نمره فعلی: {res.earnedPoints} / {res.totalPoints}
                    </span>
                  </div>
                </div>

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
                          className="px-3 py-1.5 rounded-lg bg-[#111827] text-white font-semibold"
                        >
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

                <div className="flex items-center gap-2 pt-2">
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
                  <button
                    onClick={() => handleSaveManualGrade(res.id)}
                    className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    ثبت نمره نهایی
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
