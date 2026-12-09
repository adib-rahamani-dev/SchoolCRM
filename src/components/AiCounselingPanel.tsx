"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BrainCircuit,
  Sparkles,
  Send,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  Clock,
  Loader2,
  Users,
  MessageSquare,
} from "lucide-react";
import type { SchoolClass, Student } from "@/types/crm";

interface StudentInsight {
  studentId: string;
  studentName: string;
  classCode: string;
  grade: string;
  effectiveGpa: number;
  examAvg20: number | null;
  attendanceRate: number;
  disciplineScore: number;
  examsTaken: number;
  confirmedVerifications: number;
  missedVerifications: number;
  lateSessions: number;
  examFlags: number;
  riskScore: number;
  riskLevel: "low" | "medium" | "high";
  strongSubjects: string[];
  weakSubjects: string[];
  subjectInsights: {
    subject: string;
    score: number;
    status: "strong" | "average" | "needs_attention";
  }[];
  recommendations: string[];
  studyPlan: { day: string; focus: string; duration: string }[];
}

interface SchoolAiStats {
  analyzedCount: number;
  avgAttendance: number;
  atRiskCount: number;
  atRiskStudents: StudentInsight[];
  topPerformers: StudentInsight[];
}

interface AiCounselingPanelProps {
  isStudentMode?: boolean;
  students?: Student[];
  classes?: SchoolClass[];
  currentStudentId?: string;
}

export function AiCounselingPanel({
  isStudentMode = false,
  students = [],
  classes = [],
  currentStudentId,
}: AiCounselingPanelProps) {
  const [selectedClassCode, setSelectedClassCode] = useState("all");
  const [selectedStudentId, setSelectedStudentId] = useState(
    currentStudentId || students[0]?.id || ""
  );
  const [loading, setLoading] = useState(false);
  const [insight, setInsight] = useState<StudentInsight | null>(null);
  const [schoolStats, setSchoolStats] = useState<SchoolAiStats | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    { role: "user" | "ai"; text: string }[]
  >([
    {
      role: "ai",
      text: isStudentMode
        ? "سلام! من مشاور هوشمند تحصیلی شما هستم. بر اساس نمرات، آزمون‌ها و حضور شما آماده ارائه تحلیل و برنامه مطالعاتی هستم."
        : "سلام! من دستیار تحلیل آموزشی هوش مصنوعی هستم. وضعیت کلاس‌ها و دانش‌آموزان در معرض افت تحصیلی را می‌توانید در اینجا بررسی کنید.",
    },
  ]);

  const filteredStudents =
    selectedClassCode === "all"
      ? students
      : students.filter((s) => s.classCode === selectedClassCode);

  const runAnalysis = useCallback(
    async (studentId?: string, classCode?: string) => {
      setLoading(true);
      try {
        const res = await fetch("/api/ai/counseling", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "analyze",
            studentId: isStudentMode ? currentStudentId : studentId,
            classCode:
              !isStudentMode && classCode && classCode !== "all"
                ? classCode
                : undefined,
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          setInsight(data.studentInsight || null);
          setSchoolStats(data.schoolStats || null);
        }
      } finally {
        setLoading(false);
      }
    },
    [isStudentMode, currentStudentId]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void runAnalysis(selectedStudentId, selectedClassCode);
    }, 0);
    return () => clearTimeout(timer);
  }, [runAnalysis, selectedStudentId, selectedClassCode]);

  const handleAskAi = async (questionText?: string) => {
    const q = (questionText ?? chatInput).trim();
    if (!q || asking) return;
    if (!questionText) setChatInput("");
    setChatHistory((prev) => [...prev, { role: "user", text: q }]);
    setAsking(true);
    try {
      const res = await fetch("/api/ai/counseling", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          studentId: isStudentMode ? currentStudentId : selectedStudentId,
          classCode:
            !isStudentMode && selectedClassCode !== "all"
              ? selectedClassCode
              : undefined,
          question: q,
        }),
      });
      const data = await res.json();
      setChatHistory((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            res.ok && data.ok && data.reply
              ? data.reply
              : "خطا در دریافت پاسخ مشاور هوشمند.",
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="card-clean p-5 bg-gradient-to-l from-[#0F766E]/10 via-white to-indigo-500/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <BrainCircuit className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              تحلیل هوشمند و مشاوره تحصیلی (AI)
              <span className="px-2 py-0.5 rounded-full bg-[#0F766E]/15 text-[#0F766E] text-[10px] font-bold">
                تحلیل زنده داده‌ها
              </span>
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              تحلیل خودکار نمرات، آزمون‌ها، حضور غیاب، شناسایی ریسک افت تحصیلی و تولید برنامه مطالعاتی اختصاصی
            </p>
          </div>
        </div>

        {!isStudentMode && (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <select
              value={selectedClassCode}
              onChange={(e) => {
                setSelectedClassCode(e.target.value);
                const firstInClass = students.find(
                  (s) =>
                    e.target.value === "all" || s.classCode === e.target.value
                );
                if (firstInClass) setSelectedStudentId(firstInClass.id);
              }}
              className="px-3 py-2 rounded-xl bg-white border border-[#E8EAEF] font-semibold"
            >
              <option value="all">همه کلاس‌ها</option>
              {classes.map((c) => (
                <option key={c.id} value={c.code}>
                  کلاس {c.code}
                </option>
              ))}
            </select>

            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-[#E8EAEF] font-semibold max-w-[220px]"
            >
              {filteredStudents.slice(0, 120).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.classCode})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Staff Macro Analytics */}
      {!isStudentMode && schoolStats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="card-clean p-5 flex items-center justify-between">
            <div>
              <span className="text-[#6B7280] block">دانش‌آموزان تحلیل‌شده</span>
              <span className="text-2xl font-extrabold tabular-nums mt-1 block">
                {schoolStats.analyzedCount} نفر
              </span>
            </div>
            <Users className="w-7 h-7 text-[#0F766E]" />
          </div>
          <div className="card-clean p-5 flex items-center justify-between">
            <div>
              <span className="text-[#6B7280] block">میانگین حضور کلاس‌ها</span>
              <span className="text-2xl font-extrabold text-emerald-600 tabular-nums mt-1 block">
                {schoolStats.avgAttendance}%
              </span>
            </div>
            <TrendingUp className="w-7 h-7 text-emerald-600" />
          </div>
          <div className="card-clean p-5 flex items-center justify-between">
            <div>
              <span className="text-[#6B7280] block">نیازمند پیگیری مشاوره</span>
              <span className="text-2xl font-extrabold text-rose-600 tabular-nums mt-1 block">
                {schoolStats.atRiskCount} نفر
              </span>
            </div>
            <AlertTriangle className="w-7 h-7 text-rose-600" />
          </div>
        </div>
      )}

      {/* Main Split: Student Diagnostic + AI Advisor Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left/Main 2 Columns: Diagnostic & Study Plan */}
        <div className="lg:col-span-2 space-y-5">
          {loading && !insight ? (
            <div className="card-clean p-10 text-center text-xs text-[#6B7280]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0F766E]" />
              در حال تحلیل هوشمند داده‌ها...
            </div>
          ) : insight ? (
            <div className="card-clean p-6 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAEF] pb-4">
                <div>
                  <h3 className="text-base font-extrabold">
                    پرونده تحلیلی: {insight.studentName}
                  </h3>
                  <p className="text-[#6B7280] mt-0.5">
                    کلاس {insight.classCode} • پایه {insight.grade}
                  </p>
                </div>

                <span
                  className={`px-3 py-1.5 rounded-full font-extrabold inline-flex items-center gap-1.5 ${
                    insight.riskLevel === "high"
                      ? "bg-rose-500/10 text-rose-600"
                      : insight.riskLevel === "medium"
                      ? "bg-amber-500/10 text-amber-700"
                      : "bg-emerald-500/10 text-emerald-700"
                  }`}
                >
                  {insight.riskLevel === "low" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  شاخص ریسک افت تحصیلی: {insight.riskScore} / 100 (
                  {insight.riskLevel === "high"
                    ? "هشدار بالا"
                    : insight.riskLevel === "medium"
                    ? "نیازمند توجه"
                    : "وضعیت مطلوب"}
                  )
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                  <span className="text-[#6B7280] block">تراز / معدل</span>
                  <span className="text-lg font-extrabold text-[#0F766E] tabular-nums">
                    {insight.effectiveGpa > 0
                      ? insight.effectiveGpa.toFixed(2)
                      : "—"}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                  <span className="text-[#6B7280] block">حضور کلاسی</span>
                  <span className="text-lg font-extrabold tabular-nums">
                    {insight.attendanceRate}%
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                  <span className="text-[#6B7280] block">تأیید حضور</span>
                  <span className="text-lg font-extrabold text-emerald-600 tabular-nums">
                    {insight.confirmedVerifications} /{" "}
                    {insight.confirmedVerifications + insight.missedVerifications}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]">
                  <span className="text-[#6B7280] block">آزمون‌ها</span>
                  <span className="text-lg font-extrabold tabular-nums">
                    {insight.examsTaken} آزمون
                  </span>
                </div>
              </div>

              {/* Recommendations */}
              <div className="space-y-2">
                <h4 className="font-extrabold inline-flex items-center gap-1.5 text-[#0F766E]">
                  <Sparkles className="w-4 h-4" />
                  توصیه‌های تخصصی مشاور هوشمند
                </h4>
                <div className="space-y-2">
                  {insight.recommendations.map((rec, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-[#0F766E]/5 border border-[#0F766E]/15 leading-relaxed font-medium"
                    >
                      {rec}
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Study Plan */}
              <div className="space-y-2">
                <h4 className="font-extrabold inline-flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#0F766E]" />
                  برنامه مطالعاتی پیشنهادی هفته
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {insight.studyPlan.map((step) => (
                    <div
                      key={step.day}
                      className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-1"
                    >
                      <div className="font-bold text-[#0F766E]">{step.day}</div>
                      <div className="font-extrabold">{step.focus}</div>
                      <div className="text-[11px] text-[#6B7280] inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {step.duration}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* At-Risk List for Staff */}
          {!isStudentMode &&
            schoolStats &&
            schoolStats.atRiskStudents.length > 0 && (
              <div className="card-clean p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-rose-600 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  هشدار زودهنگام — دانش‌آموزان نیازمند مشاوره و پیگیری
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {schoolStats.atRiskStudents.slice(0, 6).map((st) => (
                    <button
                      key={st.studentId}
                      type="button"
                      onClick={() => setSelectedStudentId(st.studentId)}
                      className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 hover:border-rose-500 text-right flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <div className="font-bold">{st.studentName}</div>
                        <div className="text-[11px] text-[#6B7280]">
                          کلاس {st.classCode} • حضور: {st.attendanceRate}%
                        </div>
                      </div>
                      <span className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold tabular-nums">
                        ریسک {st.riskScore}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Right Column: Interactive AI Chat */}
        <div className="card-clean flex flex-col h-[560px] overflow-hidden text-xs">
          <div className="px-4 py-3.5 border-b border-[#E8EAEF] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0F766E]" />
            <h3 className="font-extrabold">گفتگو با مشاور هوشمند</h3>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatHistory.map((msg, i) => (
              <div
                key={i}
                className={`p-3 rounded-2xl leading-relaxed whitespace-pre-line ${
                  msg.role === "user"
                    ? "bg-[#0F766E] text-white mr-6"
                    : "bg-[#F8F9FB] border border-[#E8EAEF] ml-4"
                }`}
              >
                {msg.text}
              </div>
            ))}
            {asking && (
              <div className="p-3 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] inline-flex items-center gap-2 text-[#6B7280]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                در حال تحلیل و پاسخ...
              </div>
            )}
          </div>

          <div className="px-3 pt-2 border-t border-[#E8EAEF] flex flex-wrap gap-1.5">
            {[
              "برنامه مطالعه بده",
              "نقاط ضعف چیست؟",
              "وضعیت حضور و آزمون‌ها",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleAskAi(q)}
                className="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 text-[11px] font-semibold cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAskAi();
            }}
            className="p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="سوال خود را از مشاور AI بپرسید..."
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
            />
            <button
              type="submit"
              disabled={asking || !chatInput.trim()}
              className="p-2.5 rounded-xl bg-[#0F766E] text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
