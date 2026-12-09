import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb } from "@/lib/db";
import {
  getSessionFromRequest,
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { readLiveAttendanceRecords } from "@/lib/liveAttendanceServer";

const aiRequestSchema = z.object({
  mode: z.enum(["analyze", "chat"]).default("analyze"),
  studentId: z.string().max(60).optional(),
  classCode: z.string().max(40).optional(),
  question: z.string().max(600).optional(),
});

interface SubjectInsight {
  subject: string;
  score: number;
  status: "strong" | "average" | "needs_attention";
}

function buildStudentInsight(
  student: ReturnType<typeof resolveStudentsList>[number],
  db: Awaited<ReturnType<typeof readSchoolDb>>,
  liveRecords: Awaited<ReturnType<typeof readLiveAttendanceRecords>>
) {
  const scores = db.studentScores.filter((s) => s.studentId === student.id);
  const examResults = db.examResults.filter((r) => r.studentId === student.id);
  const myAttendance = liveRecords.filter((a) => a.participantId === student.id);

  const missedVerifications = myAttendance.reduce(
    (sum, r) =>
      sum + (r.verifications?.filter((v) => v.status === "missed").length ?? 0),
    0
  );
  const confirmedVerifications = myAttendance.reduce(
    (sum, r) =>
      sum +
      (r.verifications?.filter((v) => v.status === "confirmed").length ?? 0),
    0
  );
  const lateSessions = myAttendance.filter((r) => (r.lateMinutes ?? 0) > 0).length;
  const examFlags = examResults.filter((r) => r.flaggedForReview).length;

  const examAvg20 =
    examResults.length > 0
      ? Number(
          (
            examResults.reduce(
              (sum, r) => sum + (r.earnedPoints / Math.max(r.totalPoints, 1)) * 20,
              0
            ) / examResults.length
          ).toFixed(2)
        )
      : null;

  const effectiveGpa =
    scores.length > 0
      ? Number(
          (
            scores.reduce((sum, s) => sum + s.total * s.coefficient, 0) /
            Math.max(
              scores.reduce((sum, s) => sum + s.coefficient, 0),
              1
            )
          ).toFixed(2)
        )
      : examAvg20 ?? student.gpa;

  const subjectInsights: SubjectInsight[] = scores.map((s) => ({
    subject: s.subjectTitle,
    score: s.total,
    status:
      s.total >= 17 ? "strong" : s.total >= 14 ? "average" : "needs_attention",
  }));

  const weakSubjects = subjectInsights
    .filter((s) => s.status === "needs_attention")
    .map((s) => s.subject);
  const strongSubjects = subjectInsights
    .filter((s) => s.status === "strong")
    .map((s) => s.subject);

  // Risk Score 0..100 (higher = needs more attention)
  let riskScore = 10;
  if (effectiveGpa > 0 && effectiveGpa < 12) riskScore += 35;
  else if (effectiveGpa > 0 && effectiveGpa < 15) riskScore += 18;
  if (student.attendanceRate < 80) riskScore += 25;
  else if (student.attendanceRate < 90) riskScore += 12;
  if (missedVerifications > 0) riskScore += Math.min(20, missedVerifications * 7);
  if (lateSessions > 1) riskScore += Math.min(15, lateSessions * 4);
  if (examFlags > 0) riskScore += Math.min(20, examFlags * 10);
  riskScore = Math.min(100, riskScore);

  const riskLevel: "low" | "medium" | "high" =
    riskScore >= 55 ? "high" : riskScore >= 30 ? "medium" : "low";

  const recommendations: string[] = [];
  if (weakSubjects.length > 0) {
    recommendations.push(
      `تمرکز ویژه و مرور روزانه روی دروس ${weakSubjects.join("، ")} با حل تمرین‌های نمونه پیشنهاد می‌شود.`
    );
  }
  if (strongSubjects.length > 0) {
    recommendations.push(
      `عملکرد درخشان در ${strongSubjects.join("، ")} — برای المپیاد یا تست‌های سطح پیشرفته آماده است.`
    );
  }
  if (student.attendanceRate < 90 || missedVerifications > 0) {
    recommendations.push(
      `بهبود حضور فعال در کلاس آنلاین ضروری است (${missedVerifications} مورد عدم تأیید حضور دوره‌ای ثبت شده).`
    );
  }
  if (lateSessions > 0) {
    recommendations.push(
      `ورود به‌موقع در ابتدای زنگ‌های کلاسی توصیه می‌شود (${lateSessions} جلسه با تأخیر ثبت شده است).`
    );
  }
  if (examFlags > 0) {
    recommendations.push(
      `در ${examFlags} آزمون آنلاین هشدار تغییر تب/تمام‌صفحه ثبت شده است؛ رعایت محیط استاندارد آزمون توصیه می‌شود.`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "روند تحصیلی، حضور کلاسی و انضباط در سطح بسیار مطلوبی قرار دارد. استمرار برنامه مطالعاتی فعلی توصیه می‌شود."
    );
  }

  const studyPlan = [
    {
      day: "شنبه تا دوشنبه",
      focus:
        weakSubjects[0] || db.subjects[0]?.title || "مرور مباحث پایه",
      duration: "۹۰ دقیقه مرور + ۳۰ دقیقه تست زمان‌دار",
    },
    {
      day: "سه‌شنبه و چهارشنبه",
      focus:
        weakSubjects[1] || db.subjects[1]?.title || "حل تمرین تشریحی",
      duration: "۶۰ دقیقه جمع‌بندی + مرور جزوه کلاس آنلاین",
    },
    {
      day: "پنج‌شنبه و جمعه",
      focus: "آزمون شبیه‌ساز هفتگی و رفع اشکال",
      duration: "۴۵ دقیقه آزمون خودسنجی + تحلیل اشتباهات",
    },
  ];

  return {
    studentId: student.id,
    studentName: student.name,
    classCode: student.classCode,
    grade: student.grade,
    effectiveGpa,
    examAvg20,
    attendanceRate: student.attendanceRate,
    disciplineScore: student.disciplineScore,
    examsTaken: examResults.length,
    confirmedVerifications,
    missedVerifications,
    lateSessions,
    examFlags,
    riskScore,
    riskLevel,
    strongSubjects,
    weakSubjects,
    subjectInsights,
    recommendations,
    studyPlan,
  };
}

async function tryExternalLlmAnswer(
  prompt: string,
  contextJson: string
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        geminiKey
      )}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `تو یک مشاور تحصیلی و تحلیل‌گر هوشمند مدرسه در سامانه «مدرسه‌یار» هستی. به زبان فارسی روان، محترمانه، دقیق و کاربردی بر اساس داده‌های زیر پاسخ بده.\n\nداده‌های واقعی سامانه:\n${contextJson}\n\nسوال کاربر:\n${prompt}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const txt = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return txt || null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "احراز هویت انجام نشده است." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = aiRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "درخواست تحلیل هوشمند نامعتبر است." },
        { status: 400 }
      );
    }

    const [db, liveRecords] = await Promise.all([
      readSchoolDb(),
      readLiveAttendanceRecords(),
    ]);

    const allStudents = resolveStudentsList(db);
    const allClasses = resolveClassesList(db);
    const staff = resolveStaffList(db);

    let scopedStudents = allStudents;
    if (session.role === "student") {
      scopedStudents = allStudents.filter((s) => s.id === session.userId);
    } else if (session.role === "teacher") {
      const me = staff.find((s) => s.id === session.userId);
      const accessible = new Set(
        resolveAccessibleClassesForStaff(me, allClasses).map((c) => c.code)
      );
      if (accessible.size > 0) {
        scopedStudents = allStudents.filter((s) => accessible.has(s.classCode));
      }
    }

    if (parsed.data.classCode && session.role !== "student") {
      scopedStudents = scopedStudents.filter(
        (s) => s.classCode.toLowerCase() === parsed.data.classCode!.toLowerCase()
      );
    }

    const targetStudent =
      session.role === "student"
        ? scopedStudents[0]
        : parsed.data.studentId
        ? scopedStudents.find((s) => s.id === parsed.data.studentId) ||
          scopedStudents[0]
        : scopedStudents[0];

    const studentInsight = targetStudent
      ? buildStudentInsight(targetStudent, db, liveRecords)
      : null;

    // Class/School Level Insights for Staff
    const allInsights =
      session.role === "student"
        ? studentInsight
          ? [studentInsight]
          : []
        : scopedStudents.slice(0, 120).map((s) => buildStudentInsight(s, db, liveRecords));

    const atRiskStudents = allInsights
      .filter((i) => i.riskLevel !== "low")
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 12);

    const topPerformers = [...allInsights]
      .sort((a, b) => b.effectiveGpa - a.effectiveGpa)
      .slice(0, 8);

    const avgAttendance =
      allInsights.length > 0
        ? Math.round(
            allInsights.reduce((s, i) => s + i.attendanceRate, 0) /
              allInsights.length
          )
        : 100;

    if (parsed.data.mode === "chat" && parsed.data.question) {
      const q = parsed.data.question.trim();
      const contextSummary = JSON.stringify({
        role: session.role,
        studentInsight,
        atRiskCount: atRiskStudents.length,
        avgAttendance,
        totalStudentsAnalyzed: allInsights.length,
      });

      const llmReply = await tryExternalLlmAnswer(q, contextSummary);
      if (llmReply) {
        return NextResponse.json({
          ok: true,
          reply: llmReply,
          engine: "gemini-live",
          studentInsight,
        });
      }

      // Intelligent Deterministic Counseling Engine fallback
      const lower = q.toLowerCase();
      let reply = "";
      if (lower.includes("برنامه") || lower.includes("مطالعه") || lower.includes("پیشنهاد")) {
        const planText = (studentInsight?.studyPlan || [])
          .map((p) => `• ${p.day}: ${p.focus} (${p.duration})`)
          .join("\n");
        reply = `بر اساس تحلیل عملکرد ${studentInsight?.studentName || "شما"}:\n${planText}\n\nتوصیه کلیدی: ${
          studentInsight?.recommendations[0] || "استمرار در مرور هفتگی دروس اصلی."
        }`;
      } else if (lower.includes("ضعف") || lower.includes("افت") || lower.includes("ریسک")) {
        if (session.role === "student") {
          reply = studentInsight?.weakSubjects.length
            ? `دروس نیازمند تمرکز بیشتر برای شما: ${studentInsight.weakSubjects.join("، ")}. پیشنهاد می‌شود هر روز ۴۵ دقیقه تمرین حل مسئله برای این دروس اختصاص دهید.`
            : `در نمرات ثبت‌شده فعلی نقطه ضعف بحرانی مشاهده نشد! میانگین حضور شما ${studentInsight?.attendanceRate}% و شاخص ریسک تحصیلی شما ${studentInsight?.riskScore} از ۱۰۰ (مطلوب) است.`;
        } else {
          reply =
            atRiskStudents.length > 0
              ? `در تحلیل فعلی ${atRiskStudents.length} دانش‌آموز نیازمند پیگیری شناسایی شدند:\n` +
                atRiskStudents
                  .slice(0, 5)
                  .map(
                    (s) =>
                      `• ${s.studentName} (کلاس ${s.classCode}) — شاخص ریسک: ${s.riskScore}/100 | حضور: ${s.attendanceRate}%`
                  )
                  .join("\n")
              : "در حال حاضر دانش‌آموزی با ریسک بالا در کلاس‌های تحت پوشش شما شناسایی نشده است.";
        }
      } else if (lower.includes("حضور") || lower.includes("غیبت") || lower.includes("آزمون")) {
        reply = studentInsight
          ? `گزارش تحلیلی ${studentInsight.studentName}:\n• نرخ حضور: ${studentInsight.attendanceRate}%\n• جلسات با تأخیر: ${studentInsight.lateSessions}\n• تأیید حضور موفق: ${studentInsight.confirmedVerifications} (عدم پاسخ: ${studentInsight.missedVerifications})\n• آزمون‌های شرکت‌شده: ${studentInsight.examsTaken} (میانگین تراز ۲۰: ${studentInsight.examAvg20 ?? "ثبت نشده"})`
          : `میانگین حضور کلاس‌های بررسی‌شده ${avgAttendance}% است.`;
      } else {
        reply = studentInsight
          ? `جمع‌بندی هوشمند برای «${studentInsight.studentName}»:\n• وضعیت ریسک: ${
              studentInsight.riskLevel === "low"
                ? "مطلوب (سبز)"
                : studentInsight.riskLevel === "medium"
                ? "نیازمند توجه (زرد)"
                : "نیازمند پیگیری فوری (قرمز)"
            } (${studentInsight.riskScore}/100)\n• توصیه اول: ${
              studentInsight.recommendations[0]
            }\n\nمی‌توانید بپرسید: «برنامه مطالعه بده»، «نقاط ضعف چیست؟» یا «وضعیت حضور و آزمون‌ها چطور است؟».`
          : `تحلیل کلی آماده است: ${allInsights.length} دانش‌آموز بررسی شدند و میانگین حضور ${avgAttendance}% است.`;
      }

      return NextResponse.json({
        ok: true,
        reply,
        engine: "schoolcrm-ai-engine",
        studentInsight,
      });
    }

    return NextResponse.json({
      ok: true,
      studentInsight,
      schoolStats: {
        analyzedCount: allInsights.length,
        avgAttendance,
        atRiskCount: atRiskStudents.length,
        atRiskStudents,
        topPerformers,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در پردازش تحلیل هوشمند." },
      { status: 500 }
    );
  }
}
