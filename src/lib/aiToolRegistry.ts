import crypto from "crypto";
import fs from "fs/promises";
import { z } from "zod";
import {
  appendAuditLog,
  createRollingBackup,
  DB_FILE,
  readSchoolDb,
  writeSchoolDb,
  type ManualAttendanceSheet,
  type SchoolDbData,
} from "@/lib/db";
import { hamyarFetch } from "@/lib/hamyar";
import { checkGitHubUpdates, readUpdaterState } from "@/lib/autoUpdater";
import {
  resolveAccessibleClassesForStaff,
  resolveClassesList,
  resolveScheduleSlots,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { hashPassword, sanitizeText } from "@/lib/security";
import { getTehranDateKey, getTehranPersianDate } from "@/lib/tehranTime";
import type {
  AiChatMessage,
  AiExecutedAction,
  AiPendingAction,
  AiToolRiskLevel,
  AiToolRole,
  QuestionBankItem,
  ReportCardShare,
  SupportTicket,
} from "@/types/platform";
import type { OnlineExam, SchoolClass, StaffMember, Student } from "@/types/crm";

export interface AiToolContext {
  actorId: string;
  actorName: string;
  actorRole: AiToolRole;
  ip: string;
  userAgent: string;
  via?: "ai_agent" | "mcp";
}

export interface AiToolResult {
  title: string;
  summary: string;
  data: unknown;
  linkUrl?: string;
  tabId?: string;
  refreshTargets?: string[];
}

export interface AiToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  description: string;
  inputSchema: TSchema;
  allowedRoles: AiToolRole[];
  riskLevel: AiToolRiskLevel;
  impactWarning?: (args: z.infer<TSchema>) => string;
  execute: (args: z.infer<TSchema>, ctx: AiToolContext) => Promise<AiToolResult>;
}

function defineTool<TSchema extends z.ZodTypeAny>(
  def: AiToolDefinition<TSchema>
): AiToolDefinition<TSchema> {
  return def;
}

function toCleanJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _omit, ...rest } = raw;
  return rest;
}

function resolveTeacherScope(db: SchoolDbData, ctx: AiToolContext) {
  const staff = resolveStaffList(db).find((s) => s.id === ctx.actorId);
  const allClasses = resolveClassesList(db);
  const accessibleClasses =
    ctx.actorRole === "admin"
      ? allClasses
      : resolveAccessibleClassesForStaff(
          staff ?? {
            id: ctx.actorId,
            name: ctx.actorName,
            role: "teacher",
            assignedClasses: [],
          },
          allClasses
        );
  const classCodes = new Set(accessibleClasses.map((c) => c.code.toLowerCase()));
  const classIds = new Set(accessibleClasses.map((c) => c.id));
  const students = resolveStudentsList(db).filter(
    (s) => classIds.has(s.classId) || classCodes.has(s.classCode.toLowerCase())
  );
  return { staff, accessibleClasses, classCodes, classIds, students };
}

function findStudentClass(db: SchoolDbData, studentId: string) {
  const students = resolveStudentsList(db);
  const student = students.find((s) => s.id === studentId);
  return { student, students };
}

// ── STUDENT TOOLS (strictly scoped to ctx.actorId) ──────────────────────────

const getMyScheduleTool = defineTool({
  name: "get_my_schedule",
  description: "دریافت برنامه هفتگی کلاس دانش‌آموز جاری (فقط کلاس خود دانش‌آموز).",
  inputSchema: z.object({}),
  allowedRoles: ["student"],
  riskLevel: "read",
  async execute(_args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    if (!student) {
      throw new Error("پروفایل دانش‌آموز در سامانه یافت نشد.");
    }
    const slots = resolveScheduleSlots(db).filter(
      (s) =>
        s.classId === student.classId ||
        s.className.toLowerCase() === student.className.toLowerCase()
    );
    return {
      title: "برنامه هفتگی من",
      summary: `${slots.length} زنگ درسی برای کلاس ${student.classCode} یافت شد.`,
      data: { classCode: student.classCode, className: student.className, slots },
      tabId: "schedule",
    };
  },
});

const getMyAttendanceTool = defineTool({
  name: "get_my_attendance",
  description: "دریافت سوابق حضور و غیاب و وضعیت تاخیر دانش‌آموز جاری.",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(30).optional().describe("تعداد جلسات اخیر"),
  }),
  allowedRoles: ["student"],
  riskLevel: "read",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const sheets = (db.manualAttendanceSheets ?? [])
      .filter((sh) => sh.records.some((r) => r.studentId === ctx.actorId))
      .slice(0, args.limit ?? 15)
      .map((sh) => {
        const rec = sh.records.find((r) => r.studentId === ctx.actorId)!;
        return {
          date: sh.persianDate || sh.sessionDate,
          period: sh.period,
          subject: sh.subject || "",
          status: rec.status,
          lateMinutes: rec.lateMinutes ?? 0,
          note: rec.note || "",
        };
      });
    return {
      title: "سوابق حضور و غیاب",
      summary: `میزان حضور ثبت‌شده: ${student.attendanceRate}% (${sheets.length} جلسه اخیر).`,
      data: { attendanceRate: student.attendanceRate, sessions: sheets },
      tabId: "attendance",
    };
  },
});

const getMyReportCardTool = defineTool({
  name: "get_my_report_card",
  description: "دریافت نمرات دروس، معدل و وضعیت کارنامه دانش‌آموز جاری.",
  inputSchema: z.object({}),
  allowedRoles: ["student"],
  riskLevel: "read",
  async execute(_args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const scores = db.studentScores.filter((s) => s.studentId === ctx.actorId);
    const totalCoeff = scores.reduce((acc, s) => acc + (s.coefficient || 1), 0);
    const weighted = scores.reduce((acc, s) => acc + s.total * (s.coefficient || 1), 0);
    const gpa = totalCoeff > 0 ? Number((weighted / totalCoeff).toFixed(2)) : student.gpa;
    return {
      title: "کارنامه و نمرات من",
      summary: `معدل محاسبه‌شده: ${gpa} (${scores.length} درس ثبت‌شده).`,
      data: { studentName: student.name, classCode: student.classCode, gpa, scores },
      tabId: "reports",
    };
  },
});

const getMyTuitionStatusTool = defineTool({
  name: "get_my_tuition_status",
  description: "مشاهده وضعیت شهریه، اقساط و فیش‌های پرداختی دانش‌آموز جاری.",
  inputSchema: z.object({}),
  allowedRoles: ["student", "parent"],
  riskLevel: "read",
  async execute(_args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const plans = (db.tuitionPlans ?? []).filter(
      (p) => !p.classId || p.classId === student.classId || p.grade === student.grade
    );
    const payments = (db.tuitionPayments ?? []).filter((p) => p.studentId === ctx.actorId);
    const approvedSum = payments
      .filter((p) => p.status === "approved")
      .reduce((acc, p) => acc + p.amount, 0);
    return {
      title: "وضعیت شهریه",
      summary: `مجموع پرداختی تاییدشده: ${approvedSum.toLocaleString("fa-IR")} تومان (${payments.length} تراکنش).`,
      data: { plans, payments, approvedSum },
      tabId: "tuition",
    };
  },
});

const getMyExamsTool = defineTool({
  name: "get_my_exams",
  description: "دریافت لیست آزمون‌های آنلاین فعال، پیش‌رو و نتایج آزمون‌های قبلی دانش‌آموز.",
  inputSchema: z.object({}),
  allowedRoles: ["student"],
  riskLevel: "read",
  async execute(_args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const exams = db.customExams.filter(
      (e) =>
        !(db.deletedExamIds ?? []).includes(e.id) &&
        (!e.classId || e.classId === student.classId || e.className === student.className || e.className === "همه")
    );
    const results = db.examResults.filter((r) => r.studentId === ctx.actorId);
    return {
      title: "آزمون‌های من",
      summary: `${exams.length} آزمون مرتبط و ${results.length} نتیجه ثبت‌شده یافت شد.`,
      data: {
        exams: exams.map((e) => ({
          id: e.id,
          title: e.title,
          subject: e.subject,
          status: e.status,
          durationMinutes: e.durationMinutes,
          startsAt: e.startsAt,
        })),
        results: results.map((r) => ({
          examTitle: r.examTitle,
          subject: r.subject,
          earnedPoints: r.earnedPoints,
          totalPoints: r.totalPoints,
          submittedAt: r.submittedAt,
        })),
      },
      tabId: "exams",
    };
  },
});

const createMyStudyPlanTool = defineTool({
  name: "create_my_study_plan",
  description: "ساخت برنامه مطالعاتی هفتگی شخصی برای دانش‌آموز جاری بر اساس دروس ضعیف و هدف.",
  inputSchema: z.object({
    weekLabel: z.string().min(2).max(80).describe("عنوان هفته، مثلاً هفته دوم آذر"),
    focusSubjects: z.array(z.string()).min(1).max(6).describe("لیست دروس مورد تمرکز"),
    dailyHours: z.number().min(1).max(10).optional().describe("ساعت مطالعه روزانه"),
  }),
  allowedRoles: ["student"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { student } = findStudentClass(db, ctx.actorId);
    const hours = args.dailyHours ?? 3;
    const days = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه"];
    const planId = `plan-${Date.now()}`;
    const dailySchedule = days.map((day, idx) => ({
      day,
      blocks: args.focusSubjects.slice(0, 3).map((subj, sIdx) => ({
        time: `${16 + sIdx * 2}:00`,
        subject: subj,
        task: idx % 2 === 0 ? "مرور جزوه و حل تمرین" : "تست زمان‌دار و جمع‌بندی",
        durationMin: Math.round((hours * 60) / Math.min(3, args.focusSubjects.length)),
      })),
    }));
    const newPlan = {
      id: planId,
      studentId: ctx.actorId,
      studentName: student?.name ?? ctx.actorName,
      weekLabel: sanitizeText(args.weekLabel),
      weakSubjects: args.focusSubjects.map(sanitizeText),
      attendanceSummary: `نرخ حضور: ${student?.attendanceRate ?? 100}%`,
      dailySchedule,
      goals: args.focusSubjects.map((s, i) => ({
        id: `g-${i + 1}`,
        text: `تسلط کامل بر مباحث ${sanitizeText(s)}`,
        completed: false,
      })),
      counselorNote: "تولیدشده توسط دستیار هوشمند مطالعه",
      createdAt: new Date().toISOString(),
    };
    db.aiCounselingPlans = [newPlan, ...(db.aiCounselingPlans ?? [])].slice(0, 200);
    await writeSchoolDb(db);
    return {
      title: "برنامه مطالعاتی شخصی ساخته شد",
      summary: `برنامه «${newPlan.weekLabel}» برای دروس ${newPlan.weakSubjects.join("، ")} ثبت شد.`,
      data: newPlan,
      tabId: "counseling",
      refreshTargets: ["counseling"],
    };
  },
});

const generateMyFlashcardsTool = defineTool({
  name: "generate_my_flashcards",
  description: "ساخت فلش‌کارت‌های مرور سریع در بخش همیار مطالعه برای دانش‌آموز جاری.",
  inputSchema: z.object({
    subject: z.string().min(2).max(60).describe("نام درس"),
    topic: z.string().min(2).max(120).describe("موضوع یا فصل"),
    cards: z
      .array(
        z.object({
          front: z.string().min(1).max(300),
          back: z.string().min(1).max(600),
        })
      )
      .min(2)
      .max(10)
      .describe("لیست فلش‌کارت‌ها (رو و پشت کارت)"),
  }),
  allowedRoles: ["student"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const sessionItem = {
      id: `study-${Date.now()}`,
      userId: ctx.actorId,
      subject: sanitizeText(args.subject),
      topic: sanitizeText(args.topic),
      sourceNotes: "تولیدشده توسط دستیار هوشمند",
      summary: `مرور فشرده ${sanitizeText(args.topic)} در درس ${sanitizeText(args.subject)}`,
      flashcards: args.cards.map((c, idx) => ({
        id: `fc-${Date.now()}-${idx}`,
        front: sanitizeText(c.front),
        back: sanitizeText(c.back),
        mastered: false,
      })),
      quiz: [],
      bookmarkedWeakTopics: [],
      createdAt: new Date().toISOString(),
    };
    db.aiStudySessions = [sessionItem, ...(db.aiStudySessions ?? [])].slice(0, 200);
    await writeSchoolDb(db);
    return {
      title: "فلش‌کارت‌های مرور ساخته شد",
      summary: `${sessionItem.flashcards.length} فلش‌کارت برای «${sessionItem.topic}» ذخیره شد.`,
      data: { id: sessionItem.id, count: sessionItem.flashcards.length },
      tabId: "ai-study",
      refreshTargets: ["ai-study"],
    };
  },
});

const createSupportTicketTool = defineTool({
  name: "create_support_ticket",
  description: "ثبت تیکت پشتیبانی جدید در سامانه برای پیگیری آموزشی، مالی یا فنی.",
  inputSchema: z.object({
    title: z.string().min(3).max(150).describe("عنوان تیکت"),
    category: z.enum(["education", "finance", "tech", "admin"]).describe("دسته‌بندی تیکت"),
    priority: z.enum(["normal", "important", "urgent"]).optional().describe("اولویت"),
    message: z.string().min(5).max(2000).describe("متن پیام تیکت"),
  }),
  allowedRoles: ["student", "parent", "admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      ticketNumber: `T-${Math.floor(10000 + Math.random() * 89999)}`,
      title: sanitizeText(args.title),
      category: args.category,
      priority: args.priority ?? "normal",
      status: "open",
      createdById: ctx.actorId,
      createdByName: ctx.actorName,
      createdByRole: ctx.actorRole === "parent" ? "student" : ctx.actorRole,
      assignedDepartment: args.category,
      replies: [
        {
          id: `rep-${Date.now()}`,
          authorId: ctx.actorId,
          authorName: ctx.actorName,
          authorRole: ctx.actorRole === "parent" ? "student" : ctx.actorRole,
          message: sanitizeText(args.message),
          createdAt: now,
        },
      ],
      unreadByStaff: true,
      unreadByUser: false,
      createdAt: now,
      updatedAt: now,
    };
    db.tickets = [ticket, ...(db.tickets ?? [])].slice(0, 500);
    await writeSchoolDb(db);
    return {
      title: `تیکت ${ticket.ticketNumber} ثبت شد`,
      summary: `تیکت «${ticket.title}» با اولویت ${ticket.priority} ایجاد گردید.`,
      data: { id: ticket.id, ticketNumber: ticket.ticketNumber },
      tabId: "tickets",
      refreshTargets: ["tickets"],
    };
  },
});

// ── TEACHER TOOLS (scoped to assigned classes/students; NO class creation) ──

const getMyClassesTool = defineTool({
  name: "get_my_classes",
  description: "دریافت لیست کلاس‌های تخصیص‌داده‌شده به دبیر و تعداد دانش‌آموزان هر کلاس.",
  inputSchema: z.object({}),
  allowedRoles: ["teacher"],
  riskLevel: "read",
  async execute(_args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses, students } = resolveTeacherScope(db, ctx);
    const classesWithCounts = accessibleClasses.map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      grade: c.grade,
      studentCount: students.filter(
        (s) => s.classId === c.id || s.classCode.toLowerCase() === c.code.toLowerCase()
      ).length,
    }));
    return {
      title: "کلاس‌های من",
      summary: `${classesWithCounts.length} کلاس در دسترس شما قرار دارد.`,
      data: { classes: classesWithCounts },
      tabId: "management",
    };
  },
});

const getClassAttendanceTool = defineTool({
  name: "get_class_attendance",
  description: "دریافت گزارش حضور و غیاب یک کلاس مجاز برای دبیر.",
  inputSchema: z.object({
    classCode: z.string().min(1).max(50).describe("کد کلاس، مثلاً 10-A"),
  }),
  allowedRoles: ["teacher"],
  riskLevel: "read",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses } = resolveTeacherScope(db, ctx);
    const cls = accessibleClasses.find(
      (c) => c.code.toLowerCase() === args.classCode.trim().toLowerCase() || c.id === args.classCode
    );
    if (!cls) {
      throw new Error("شما به این کلاس دسترسی ندارید یا کلاس یافت نشد.");
    }
    const sheets = (db.manualAttendanceSheets ?? [])
      .filter((s) => s.classId === cls.id || s.classCode.toLowerCase() === cls.code.toLowerCase())
      .slice(0, 10);
    return {
      title: `حضور و غیاب کلاس ${cls.code}`,
      summary: `${sheets.length} لیست حضور و غیاب اخیر برای ${cls.title} یافت شد.`,
      data: { classCode: cls.code, className: cls.title, sheets },
      tabId: "management",
    };
  },
});

const getClassExamAnalyticsTool = defineTool({
  name: "get_class_exam_analytics",
  description: "تحلیل میانگین نمرات و وضعیت آزمون‌های کلاس‌های دبیر.",
  inputSchema: z.object({
    classCode: z.string().optional().describe("کد کلاس اختیاری"),
  }),
  allowedRoles: ["teacher"],
  riskLevel: "read",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses, classCodes } = resolveTeacherScope(db, ctx);
    if (args.classCode && !classCodes.has(args.classCode.trim().toLowerCase())) {
      throw new Error("دسترسی به این کلاس مجاز نیست.");
    }
    const targetCodes = args.classCode
      ? new Set([args.classCode.trim().toLowerCase()])
      : classCodes;
    const results = db.examResults.filter(
      (r) => r.classCode && targetCodes.has(r.classCode.toLowerCase())
    );
    const avgPercent =
      results.length > 0
        ? Math.round(
            results.reduce(
              (acc, r) => acc + (r.totalPoints > 0 ? (r.earnedPoints / r.totalPoints) * 100 : 0),
              0
            ) / results.length
          )
        : 0;
    return {
      title: "تحلیل آزمون‌های کلاس",
      summary: `میانگین نمره در ${results.length} برگه آزمون: ${avgPercent}٪`,
      data: {
        classes: accessibleClasses.map((c) => c.code),
        submissionCount: results.length,
        avgPercent,
        recentResults: results.slice(0, 15).map((r) => ({
          examTitle: r.examTitle,
          studentName: r.studentName,
          classCode: r.classCode,
          earnedPoints: r.earnedPoints,
          totalPoints: r.totalPoints,
        })),
      },
      tabId: "exams",
    };
  },
});

const getStudentProgressTool = defineTool({
  name: "get_student_progress",
  description: "مشاهده پیشرفت تحصیلی، معدل و حضور یک دانش‌آموز در کلاس‌های دبیر.",
  inputSchema: z.object({
    studentIdOrName: z.string().min(1).max(80).describe("شناسه یا بخشی از نام دانش‌آموز"),
  }),
  allowedRoles: ["teacher"],
  riskLevel: "read",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { students } = resolveTeacherScope(db, ctx);
    const q = args.studentIdOrName.trim().toLowerCase();
    const student = students.find(
      (s) => s.id.toLowerCase() === q || s.name.toLowerCase().includes(q)
    );
    if (!student) {
      throw new Error("دانش‌آموز در کلاس‌های شما یافت نشد.");
    }
    const scores = db.studentScores.filter((sc) => sc.studentId === student.id);
    return {
      title: `وضعیت تحصیلی ${student.name}`,
      summary: `کلاس ${student.classCode} | معدل: ${student.gpa} | حضور: ${student.attendanceRate}%`,
      data: { student, scores },
      tabId: "dossier",
    };
  },
});

const addQuestionToBankTool = defineTool({
  name: "add_question_to_bank",
  description: "افزودن یک سوال جدید به بانک سوالات مدرسه.",
  inputSchema: z.object({
    subject: z.string().min(2).max(60).describe("نام درس"),
    chapter: z.string().min(1).max(80).describe("فصل یا مبحث"),
    difficulty: z.enum(["easy", "medium", "hard"]).describe("سطح دشواری"),
    type: z.enum(["mcq", "essay", "true_false", "short_answer"]).describe("نوع سوال"),
    prompt: z.string().min(5).max(1000).describe("متن سوال"),
    points: z.number().min(0.25).max(20).optional().describe("بارم"),
    options: z.array(z.string()).optional().describe("گزینه‌ها برای سوال تستی"),
    correctIndex: z.number().int().min(0).max(5).optional().describe("ایندکس گزینه صحیح"),
    explanation: z.string().optional().describe("پاسخ تشریحی"),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const item: QuestionBankItem = {
      id: `qb-${Date.now()}`,
      subject: sanitizeText(args.subject),
      chapter: sanitizeText(args.chapter),
      difficulty: args.difficulty,
      type: args.type,
      prompt: sanitizeText(args.prompt),
      points: args.points ?? 2,
      options: args.options?.map(sanitizeText),
      correctIndex: args.correctIndex,
      explanation: args.explanation ? sanitizeText(args.explanation) : undefined,
      createdById: ctx.actorId,
      createdByName: ctx.actorName,
      createdAt: new Date().toISOString(),
    };
    db.questionBank = [item, ...(db.questionBank ?? [])];
    await writeSchoolDb(db);
    return {
      title: "سوال به بانک سوالات اضافه شد",
      summary: `سوال ${item.subject} (${item.chapter}) با بارم ${item.points} ثبت شد.`,
      data: item,
      tabId: "question-bank",
      refreshTargets: ["question-bank"],
    };
  },
});

const createExamDraftTool = defineTool({
  name: "create_exam_draft",
  description: "ساخت پیش‌نویس آزمون آنلاین برای یکی از کلاس‌های مجاز دبیر.",
  inputSchema: z.object({
    title: z.string().min(3).max(120).describe("عنوان آزمون"),
    subject: z.string().min(2).max(60).describe("نام درس"),
    classCode: z.string().min(1).max(40).describe("کد کلاس"),
    durationMinutes: z.number().int().min(5).max(240).optional().describe("مدت آزمون به دقیقه"),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses } = resolveTeacherScope(db, ctx);
    const cls = accessibleClasses.find(
      (c) => c.code.toLowerCase() === args.classCode.trim().toLowerCase()
    );
    if (!cls) throw new Error("شما به این کلاس دسترسی ندارید.");
    const exam: OnlineExam = {
      id: `exam-${Date.now()}`,
      title: sanitizeText(args.title),
      subject: sanitizeText(args.subject),
      classId: cls.id,
      className: cls.title,
      teacherName: ctx.actorName,
      createdById: ctx.actorId,
      date: getTehranPersianDate(),
      durationMinutes: args.durationMinutes ?? 30,
      totalPoints: 20,
      status: "upcoming",
      startsAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      antiCheatStrict: true,
      randomizeQuestions: false,
      participantsCount: 0,
      questions: [],
    };
    db.customExams = [exam, ...db.customExams];
    await writeSchoolDb(db);
    return {
      title: "پیش‌نویس آزمون ایجاد شد",
      summary: `آزمون «${exam.title}» برای کلاس ${cls.code} ثبت شد.`,
      data: exam,
      tabId: "exams",
      refreshTargets: ["exams"],
    };
  },
});

const sendClassAnnouncementTool = defineTool({
  name: "send_class_announcement",
  description: "ارسال اطلاعیه به دانش‌آموزان یکی از کلاس‌های مجاز دبیر.",
  inputSchema: z.object({
    classCode: z.string().min(1).max(40).describe("کد کلاس"),
    title: z.string().min(2).max(120).describe("عنوان اطلاعیه"),
    body: z.string().min(5).max(1500).describe("متن اطلاعیه"),
    priority: z.enum(["normal", "urgent"]).optional(),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses } = resolveTeacherScope(db, ctx);
    const cls = accessibleClasses.find(
      (c) => c.code.toLowerCase() === args.classCode.trim().toLowerCase()
    );
    if (!cls) throw new Error("شما به این کلاس دسترسی ندارید.");
    const rec = {
      id: `ann-${Date.now()}`,
      title: sanitizeText(args.title),
      body: sanitizeText(args.body),
      targetClass: cls.code,
      priority: args.priority ?? "normal",
      author: ctx.actorName,
      createdAt: new Date().toISOString(),
    };
    db.announcements = [rec, ...db.announcements];
    await writeSchoolDb(db);
    return {
      title: `اطلاعیه کلاس ${cls.code} ارسال شد`,
      summary: `اطلاعیه «${rec.title}» در تابلوی کلاس منتشر شد.`,
      data: rec,
      tabId: "communications",
      refreshTargets: ["announcements"],
    };
  },
});

const sendStudentStudyPlanTool = defineTool({
  name: "send_student_study_plan",
  description: "ثبت و ارسال برنامه مطالعاتی از طرف دبیر برای یک دانش‌آموز در کلاس‌های خودش.",
  inputSchema: z.object({
    studentId: z.string().min(1).describe("شناسه دانش‌آموز"),
    weekLabel: z.string().min(2).max(80),
    weakSubjects: z.array(z.string()).min(1).max(6),
    counselorNote: z.string().min(3).max(600),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { students } = resolveTeacherScope(db, ctx);
    const student = students.find((s) => s.id === args.studentId);
    if (!student) throw new Error("دانش‌آموز در کلاس‌های مجاز شما یافت نشد.");
    const plan = {
      id: `plan-${Date.now()}`,
      studentId: student.id,
      studentName: student.name,
      weekLabel: sanitizeText(args.weekLabel),
      weakSubjects: args.weakSubjects.map(sanitizeText),
      attendanceSummary: `نرخ حضور: ${student.attendanceRate}%`,
      dailySchedule: [],
      goals: args.weakSubjects.map((s, i) => ({
        id: `g-${i + 1}`,
        text: `تقویت درس ${sanitizeText(s)}`,
        completed: false,
      })),
      counselorNote: sanitizeText(args.counselorNote),
      createdAt: new Date().toISOString(),
    };
    db.aiCounselingPlans = [plan, ...(db.aiCounselingPlans ?? [])].slice(0, 200);
    await writeSchoolDb(db);
    return {
      title: `برنامه مطالعاتی برای ${student.name} ثبت شد`,
      summary: `توصیه دبیر برای هفته «${plan.weekLabel}» ذخیره شد.`,
      data: plan,
      tabId: "ai-counseling",
      refreshTargets: ["counseling"],
    };
  },
});

const updateStudentScoreTool = defineTool({
  name: "update_student_score",
  description: "تغییر یا ثبت نمره درس برای یک دانش‌آموز در کارنامه (عملیات حساس).",
  inputSchema: z.object({
    studentId: z.string().min(1).describe("شناسه دانش‌آموز"),
    subjectTitle: z.string().min(2).max(60).describe("نام درس"),
    midterm: z.number().min(0).max(20).describe("نمره میان‌ترم از ۲۰"),
    finalExam: z.number().min(0).max(20).describe("نمره پایان‌ترم از ۲۰"),
    continuous: z.number().min(0).max(20).optional().describe("نمره مستمر از ۲۰"),
    note: z.string().max(200).optional(),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    `نمره درس «${args.subjectTitle}» دانش‌آموز ${args.studentId} در کارنامه رسمی تغییر خواهد کرد (میان‌ترم: ${args.midterm}، پایان‌ترم: ${args.finalExam}).`,
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { students } = resolveTeacherScope(db, ctx);
    const student = students.find((s) => s.id === args.studentId);
    if (!student) throw new Error("دانش‌آموز در محدوده دسترسی شما نیست.");
    const subj = db.subjects.find(
      (s) => s.title.toLowerCase() === args.subjectTitle.trim().toLowerCase()
    );
    const subjectId = subj?.id ?? `sub-${Date.now()}`;
    const continuous = args.continuous ?? args.midterm;
    const total = Number(((args.midterm * 0.25 + continuous * 0.25 + args.finalExam * 0.5)).toFixed(2));
    const idx = db.studentScores.findIndex(
      (s) => s.studentId === student.id && (s.subjectId === subjectId || s.subjectTitle === args.subjectTitle)
    );
    const entry = {
      studentId: student.id,
      subjectId,
      subjectTitle: subj?.title ?? sanitizeText(args.subjectTitle),
      coefficient: subj?.coefficient ?? 2,
      midterm: args.midterm,
      finalExam: args.finalExam,
      continuous,
      total,
      note: args.note ? sanitizeText(args.note) : undefined,
      gradedBy: ctx.actorName,
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) db.studentScores[idx] = entry;
    else db.studentScores.push(entry);
    await writeSchoolDb(db);
    return {
      title: `نمره ${student.name} ثبت شد`,
      summary: `نمره کل درس ${entry.subjectTitle}: ${total} از ۲۰`,
      data: entry,
      tabId: "reports",
      refreshTargets: ["reports"],
    };
  },
});

const markClassAttendanceTool = defineTool({
  name: "mark_class_attendance",
  description: "ثبت یا ویرایش لیست حضور و غیاب یک زنگ کلاس (عملیات حساس).",
  inputSchema: z.object({
    classCode: z.string().min(1).max(40).describe("کد کلاس"),
    period: z.number().int().min(1).max(4).describe("شماره زنگ (۱ تا ۴)"),
    absentStudentIds: z.array(z.string()).describe("لیست شناسه دانش‌آموزان غایب"),
    lateStudentIds: z.array(z.string()).optional().describe("لیست شناسه دانش‌آموزان با تاخیر"),
  }),
  allowedRoles: ["teacher", "admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    `لیست حضور و غیاب کلاس ${args.classCode} برای زنگ ${args.period} با ${args.absentStudentIds.length} غایب ثبت خواهد شد.`,
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const { accessibleClasses, students } = resolveTeacherScope(db, ctx);
    const cls = accessibleClasses.find(
      (c) => c.code.toLowerCase() === args.classCode.trim().toLowerCase()
    );
    if (!cls) throw new Error("کلاس در محدوده دسترسی شما نیست.");
    const classStudents = students.filter(
      (s) => s.classId === cls.id || s.classCode.toLowerCase() === cls.code.toLowerCase()
    );
    const absentSet = new Set(args.absentStudentIds);
    const lateSet = new Set(args.lateStudentIds ?? []);
    const sessionDate = getTehranDateKey();
    const persianDate = getTehranPersianDate();
    const sheet: ManualAttendanceSheet = {
      id: `att-${cls.id}-${sessionDate}-p${args.period}`,
      classId: cls.id,
      classCode: cls.code,
      sessionDate,
      persianDate,
      period: args.period as 1 | 2 | 3 | 4,
      recordedById: ctx.actorId,
      recordedByName: ctx.actorName,
      records: classStudents.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        status: absentSet.has(s.id)
          ? ("absent_unexcused" as const)
          : lateSet.has(s.id)
          ? ("late" as const)
          : ("present" as const),
      })),
      updatedAt: new Date().toISOString(),
    };
    const prev = db.manualAttendanceSheets ?? [];
    const existingIdx = prev.findIndex((x) => x.id === sheet.id);
    if (existingIdx >= 0) prev[existingIdx] = sheet;
    else prev.unshift(sheet);
    db.manualAttendanceSheets = prev;
    await writeSchoolDb(db);
    return {
      title: `حضور و غیاب کلاس ${cls.code} ثبت شد`,
      summary: `زنگ ${args.period} (${persianDate}): ${classStudents.length - absentSet.size} حاضر، ${absentSet.size} غایب.`,
      data: { sheetId: sheet.id, total: classStudents.length, absent: absentSet.size },
      tabId: "management",
      refreshTargets: ["attendance"],
    };
  },
});

// ── ADMIN TOOLS (Executive Operations Copilot) ──────────────────────────────

const getSchoolOverviewTool = defineTool({
  name: "get_school_overview",
  description: "دریافت خلاصه وضعیت کل مدرسه شامل تعداد دانش‌آموزان، کادر، کلاس‌ها، آزمون‌ها و تیکت‌های باز.",
  inputSchema: z.object({}),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute() {
    const db = await readSchoolDb();
    const students = resolveStudentsList(db);
    const staff = resolveStaffList(db);
    const classes = resolveClassesList(db);
    const openTickets = (db.tickets ?? []).filter((t) => t.status !== "closed").length;
    const pendingPayments = (db.tuitionPayments ?? []).filter(
      (p) => p.status === "pending_review"
    ).length;
    return {
      title: "نمای کلی مدرسه",
      summary: `${students.length} دانش‌آموز، ${staff.length} پرسنل، ${classes.length} کلاس و ${openTickets} تیکت باز.`,
      data: {
        studentCount: students.length,
        staffCount: staff.length,
        classCount: classes.length,
        examCount: db.customExams.length,
        openTickets,
        pendingPayments,
        maintenanceEnabled: Boolean(db.maintenanceMode?.enabled),
      },
      tabId: "overview",
    };
  },
});

const getLiveClassroomsTool = defineTool({
  name: "get_live_classrooms",
  description: "دریافت وضعیت کلاس‌های آنلاین زنده از سرور همیار (LiveKit/Hamyar).",
  inputSchema: z.object({}),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute() {
    const res = await hamyarFetch<{ rooms?: unknown[]; items?: unknown[] }>("/monitoring/live");
    if (!res.ok) {
      return {
        title: "وضعیت کلاس‌های زنده همیار",
        summary: res.error || "عدم دسترسی موقت به سرویس مانیتورینگ همیار",
        data: { ok: false, error: res.error, rooms: [] },
        linkUrl: "/admin/command-center",
      };
    }
    const rooms = res.data?.rooms ?? res.data?.items ?? [];
    return {
      title: "کلاس‌های آنلاین زنده",
      summary: `${Array.isArray(rooms) ? rooms.length : 0} کلاس در حال برگزاری در سرور همیار گزارش شد.`,
      data: res.data,
      linkUrl: "/admin/command-center",
    };
  },
});

const getAttendanceReportTool = defineTool({
  name: "get_attendance_report",
  description: "دریافت گزارش کلی حضور و غیاب مدرسه و غیبت‌های اخیر.",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(30).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute(args) {
    const db = await readSchoolDb();
    const sheets = (db.manualAttendanceSheets ?? []).slice(0, args.limit ?? 10);
    return {
      title: "گزارش حضور و غیاب مدرسه",
      summary: `${sheets.length} برگه حضور و غیاب اخیر بازیابی شد.`,
      data: sheets.map((s) => ({
        classCode: s.classCode,
        persianDate: s.persianDate,
        period: s.period,
        absentCount: s.records.filter(
          (r) => r.status === "absent_unexcused" || r.status === "absent_excused"
        ).length,
        presentCount: s.records.filter((r) => r.status === "present").length,
      })),
      tabId: "management",
    };
  },
});

const getStudentDossierTool = defineTool({
  name: "get_student_dossier",
  description: "دریافت پرونده کامل دانش‌آموز (مشخصات، نمرات، شهریه و یادداشت‌های انضباطی).",
  inputSchema: z.object({
    studentIdOrName: z.string().min(1).max(80),
  }),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute(args) {
    const db = await readSchoolDb();
    const q = args.studentIdOrName.trim().toLowerCase();
    const student = resolveStudentsList(db).find(
      (s) => s.id.toLowerCase() === q || s.name.toLowerCase().includes(q)
    );
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const dossier = db.studentDossiers?.[student.id] ?? null;
    const scores = db.studentScores.filter((s) => s.studentId === student.id);
    const payments = (db.tuitionPayments ?? []).filter((p) => p.studentId === student.id);
    return {
      title: `پرونده ${student.name}`,
      summary: `کلاس ${student.classCode} | معدل ${student.gpa} | حضور ${student.attendanceRate}%`,
      data: { student, dossier, scores, payments },
      tabId: "dossier",
    };
  },
});

const getTuitionAlertsTool = defineTool({
  name: "get_tuition_alerts",
  description: "دریافت فیش‌های شهریه در انتظار بررسی و هشدارهای مالی.",
  inputSchema: z.object({}),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute() {
    const db = await readSchoolDb();
    const pending = (db.tuitionPayments ?? []).filter((p) => p.status === "pending_review");
    return {
      title: "هشدارها و فیش‌های شهریه",
      summary: `${pending.length} فیش شهریه در انتظار تایید مدیر است.`,
      data: pending,
      tabId: "tuition",
    };
  },
});

const getAtRiskStudentsTool = defineTool({
  name: "get_at_risk_students",
  description: "شناسایی دانش‌آموزان نیازمند توجه ویژه (معدل پایین‌تر از ۱۴ یا حضور کمتر از ۸۵٪).",
  inputSchema: z.object({
    minGpa: z.number().min(0).max(20).optional(),
    minAttendance: z.number().min(0).max(100).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute(args) {
    const db = await readSchoolDb();
    const gpaThreshold = args.minGpa ?? 14;
    const attThreshold = args.minAttendance ?? 85;
    const atRisk = resolveStudentsList(db).filter(
      (s) => s.gpa < gpaThreshold || s.attendanceRate < attThreshold
    );
    return {
      title: "دانش‌آموزان نیازمند پیگیری",
      summary: `${atRisk.length} دانش‌آموز با معدل زیر ${gpaThreshold} یا حضور زیر ${attThreshold}٪ شناسایی شد.`,
      data: atRisk.slice(0, 30),
      tabId: "ai-counseling",
    };
  },
});

const getSystemUpdateStatusTool = defineTool({
  name: "get_system_update_status",
  description: "دریافت وضعیت به‌روزرسانی گیت‌هاب، کامیت فعلی و سلامت سیستم.",
  inputSchema: z.object({
    checkRemote: z.boolean().optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute(args) {
    const state = args.checkRemote ? await checkGitHubUpdates() : readUpdaterState();
    return {
      title: "وضعیت آپدیت سرور",
      summary: `وضعیت: ${state.lastStatus} | عقب‌ماندگی از مخزن: ${state.behindCount} کامیت.`,
      data: {
        lastStatus: state.lastStatus,
        behindCount: state.behindCount,
        localCommit: state.localCommit,
        remoteCommit: state.remoteCommit,
        lastCheckedAt: state.lastCheckedAt,
      },
      linkUrl: "/admin/command-center",
    };
  },
});

const createStudentTool = defineTool({
  name: "create_student",
  description: "ثبت‌نام دانش‌آموز جدید در مدرسه.",
  inputSchema: z.object({
    name: z.string().min(2).max(80),
    nationalId: z.string().min(8).max(12),
    classCode: z.string().min(1).max(40),
    parentPhone: z.string().min(8).max(20).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args) {
    const db = await readSchoolDb();
    const cls = resolveClassesList(db).find(
      (c) => c.code.toLowerCase() === args.classCode.trim().toLowerCase()
    );
    const id = `st-${Date.now()}`;
    const student: Student = {
      id,
      studentCode: `ST-${Math.floor(1000 + Math.random() * 9000)}`,
      name: sanitizeText(args.name),
      nationalId: sanitizeText(args.nationalId),
      classId: cls?.id ?? "cls-custom",
      classCode: cls?.code ?? sanitizeText(args.classCode),
      className: cls?.title ?? sanitizeText(args.classCode),
      grade: cls?.grade ?? "دهم",
      parentPhone: args.parentPhone ? sanitizeText(args.parentPhone) : "09120000000",
      attendanceRate: 100,
      gpa: 18,
      disciplineScore: 20,
      tuitionStatus: "paid",
      tuitionPaidPercent: 100,
    };
    db.customStudents.unshift(student);
    db.passwordHashes[id] = hashPassword(student.nationalId);
    await writeSchoolDb(db);
    return {
      title: `دانش‌آموز «${student.name}» ثبت شد`,
      summary: `دانش‌آموز در کلاس ${student.classCode} با کدملی ${student.nationalId} ایجاد شد.`,
      data: student,
      tabId: "management",
      refreshTargets: ["roster"],
    };
  },
});

const createTeacherTool = defineTool({
  name: "create_teacher",
  description: "افزودن دبیر جدید به کادر آموزشی مدرسه.",
  inputSchema: z.object({
    name: z.string().min(2).max(80),
    nationalId: z.string().min(8).max(12),
    subject: z.string().min(2).max(60),
    assignedClasses: z.array(z.string()).optional(),
    phone: z.string().optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args) {
    const db = await readSchoolDb();
    const id = `staff-${Date.now()}`;
    const teacher: StaffMember = {
      id,
      name: sanitizeText(args.name),
      role: "teacher",
      roleTitle: `دبیر ${sanitizeText(args.subject)}`,
      department: sanitizeText(args.subject),
      nationalId: sanitizeText(args.nationalId),
      phone: args.phone ? sanitizeText(args.phone) : "09120000000",
      assignedClasses: args.assignedClasses ?? [],
      twoFactorEnabled: false,
      status: "active",
    };
    db.customStaff.unshift(teacher);
    db.passwordHashes[id] = hashPassword(teacher.nationalId);
    await writeSchoolDb(db);
    return {
      title: `دبیر «${teacher.name}» اضافه شد`,
      summary: `دبیر درس ${teacher.department} در سامانه ثبت شد.`,
      data: teacher,
      tabId: "management",
      refreshTargets: ["roster"],
    };
  },
});

const createClassTool = defineTool({
  name: "create_class",
  description: "ایجاد کلاس درسی جدید در مدرسه (فقط مدیر).",
  inputSchema: z.object({
    code: z.string().min(1).max(30),
    title: z.string().min(2).max(80),
    grade: z.string().min(2).max(40),
    homeroomTeacher: z.string().optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args) {
    const db = await readSchoolDb();
    const newClass: SchoolClass = {
      id: `cls-${Date.now()}`,
      code: sanitizeText(args.code),
      title: sanitizeText(args.title),
      grade: sanitizeText(args.grade),
      field: "عمومی",
      homeroomTeacher: args.homeroomTeacher ? sanitizeText(args.homeroomTeacher) : "تعیین‌نشده",
      studentCount: 0,
      capacity: 30,
      roomNumber: "۱۰۱",
      avgGpa: 18,
      attendanceRate: 100,
    };
    db.customClasses.unshift(newClass);
    await writeSchoolDb(db);
    return {
      title: `کلاس «${newClass.title}» ایجاد شد`,
      summary: `کلاس با کد ${newClass.code} در پایه ${newClass.grade} ثبت گردید.`,
      data: newClass,
      tabId: "management",
      refreshTargets: ["roster"],
    };
  },
});

const createOnlineRoomTool = defineTool({
  name: "create_online_room",
  description: "ایجاد اتاق کلاس آنلاین جدید در سرویس همیار.",
  inputSchema: z.object({
    title: z.string().min(2).max(100),
    classCode: z.string().min(1).max(40),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args) {
    const res = await hamyarFetch<{ room?: unknown }>("/rooms", {
      method: "POST",
      body: JSON.stringify({
        title: sanitizeText(args.title),
        externalRoomId: `schoolcrm-${args.classCode}-${Date.now()}`,
      }),
    });
    if (!res.ok) {
      throw new Error(res.error || "خطا در ایجاد اتاق در سرویس همیار");
    }
    return {
      title: "اتاق کلاس آنلاین ایجاد شد",
      summary: `اتاق «${args.title}» برای کلاس ${args.classCode} در همیار ساخته شد.`,
      data: res.data,
      tabId: "online-class",
      refreshTargets: ["rooms"],
    };
  },
});

const createReportCardShareLinkTool = defineTool({
  name: "create_report_card_share_link",
  description: "تولید لینک امن اشتراک‌گذاری کارنامه دانش‌آموز برای والدین.",
  inputSchema: z.object({
    studentId: z.string().min(1),
    termLabel: z.string().min(2).max(60).optional(),
    expiresInDays: z.number().int().min(1).max(90).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const student = resolveStudentsList(db).find((s) => s.id === args.studentId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const token = crypto.randomBytes(16).toString("hex");
    const share: ReportCardShare = {
      id: `rc-${Date.now()}`,
      token,
      studentId: student.id,
      studentName: student.name,
      termLabel: sanitizeText(args.termLabel ?? "نیمسال اول"),
      expiresAt: new Date(Date.now() + (args.expiresInDays ?? 14) * 86400_000).toISOString(),
      createdById: ctx.actorId,
      createdByName: ctx.actorName,
      createdAt: new Date().toISOString(),
      viewCount: 0,
    };
    db.reportCardShares = [share, ...(db.reportCardShares ?? [])];
    await writeSchoolDb(db);
    return {
      title: `لینک کارنامه ${student.name} ساخته شد`,
      summary: `لینک اشتراک‌گذاری برای ${share.termLabel} آماده ارسال است.`,
      data: { ...share, sharePath: `/report-cards/share/${token}` },
      linkUrl: `/report-cards/share/${token}`,
      tabId: "reports",
    };
  },
});

const sendStudentRecommendationTool = defineTool({
  name: "send_student_recommendation",
  description: "ارسال پیام مشاوره‌ای و توصیه آموزشی برای دانش‌آموز.",
  inputSchema: z.object({
    studentId: z.string().min(1),
    title: z.string().min(2).max(100),
    message: z.string().min(5).max(1000),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const student = resolveStudentsList(db).find((s) => s.id === args.studentId);
    if (!student) throw new Error("دانش‌آموز یافت نشد.");
    const letter = {
      id: `ltr-${Date.now()}`,
      senderId: ctx.actorId,
      senderName: ctx.actorName,
      senderRoleTitle: "مدیر مدرسه",
      recipientId: student.id,
      recipientName: student.name,
      title: sanitizeText(args.title),
      body: sanitizeText(args.message),
      createdAt: new Date().toISOString(),
    };
    db.directLetters = [letter, ...db.directLetters];
    await writeSchoolDb(db);
    return {
      title: `توصیه برای ${student.name} ارسال شد`,
      summary: `نامه «${letter.title}» به کارتابل دانش‌آموز ارسال گردید.`,
      data: letter,
      tabId: "communications",
    };
  },
});

const approveOrRejectTuitionReceiptTool = defineTool({
  name: "approve_or_reject_tuition_receipt",
  description: "تایید یا رد فیش واریزی شهریه دانش‌آموز (عملیات مالی حساس).",
  inputSchema: z.object({
    paymentId: z.string().min(1).describe("شناسه فیش پرداختی"),
    decision: z.enum(["approved", "rejected"]).describe("تصمیم: تایید یا رد"),
    reviewNote: z.string().max(300).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    `وضعیت فیش شهریه ${args.paymentId} به «${args.decision === "approved" ? "تایید شده" : "رد شده"}» تغییر می‌یابد.`,
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const payments = db.tuitionPayments ?? [];
    const idx = payments.findIndex((p) => p.id === args.paymentId);
    if (idx < 0) throw new Error("فیش پرداختی یافت نشد.");
    payments[idx] = {
      ...payments[idx],
      status: args.decision,
      reviewNote: args.reviewNote ? sanitizeText(args.reviewNote) : undefined,
      reviewedBy: ctx.actorName,
      reviewedAt: new Date().toISOString(),
    };
    db.tuitionPayments = payments;
    await writeSchoolDb(db);
    return {
      title: `فیش شهریه ${args.decision === "approved" ? "تایید" : "رد"} شد`,
      summary: `تراکنش ${payments[idx].trackingCode} برای ${payments[idx].studentName} به‌روزرسانی شد.`,
      data: payments[idx],
      tabId: "tuition",
      refreshTargets: ["tuition"],
    };
  },
});

const toggleMaintenanceBannerTool = defineTool({
  name: "toggle_maintenance_banner",
  description: "فعال یا غیرفعال‌سازی بنر وضعیت تعمیر و نگهداری سامانه (عملیات حساس).",
  inputSchema: z.object({
    enabled: z.boolean(),
    title: z.string().max(120).optional(),
    message: z.string().max(400).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    args.enabled
      ? "بنر وضعیت تعمیر و نگهداری برای تمام کاربران سامانه نمایش داده خواهد شد."
      : "بنر وضعیت تعمیر و نگهداری غیرفعال خواهد شد.",
  async execute(args) {
    const db = await readSchoolDb();
    db.maintenanceMode = {
      ...(db.maintenanceMode ?? {
        enabled: false,
        message: "سامانه در حال ارتقای فنی است.",
        endsAt: null,
        updatedAt: new Date().toISOString(),
      }),
      enabled: args.enabled,
      ...(args.message ? { message: sanitizeText(args.message) } : {}),
      updatedAt: new Date().toISOString(),
    };
    await writeSchoolDb(db);
    return {
      title: args.enabled ? "بنر تعمیرات فعال شد" : "بنر تعمیرات غیرفعال شد",
      summary: `حالت نگهداری سامانه اکنون ${args.enabled ? "فعال" : "غیرفعال"} است.`,
      data: db.maintenanceMode,
      tabId: "reports",
    };
  },
});

const sendSchoolBroadcastTool = defineTool({
  name: "send_school_broadcast",
  description: "ارسال پیام همگانی به کل مدرسه یا نقش خاص (عملیات حساس).",
  inputSchema: z.object({
    title: z.string().min(2).max(120),
    body: z.string().min(5).max(1500),
    targetAudience: z.enum(["all", "teachers", "students"]).optional(),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    `پیام همگانی «${args.title}» برای مخاطبان (${args.targetAudience ?? "all"}) ارسال خواهد شد.`,
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const targetRole =
      args.targetAudience === "teachers"
        ? ("staff" as const)
        : args.targetAudience === "students"
        ? ("students" as const)
        : ("all" as const);
    const msg = {
      id: `bc-${Date.now()}`,
      title: sanitizeText(args.title),
      body: sanitizeText(args.body),
      targetRole,
      priority: "normal" as const,
      senderName: ctx.actorName,
      createdAt: new Date().toISOString(),
    };
    db.broadcastMessages = [msg, ...db.broadcastMessages];
    await writeSchoolDb(db);
    return {
      title: "پیام همگانی مدرسه ارسال شد",
      summary: `پیام «${msg.title}» منتشر گردید.`,
      data: msg,
      tabId: "communications",
      refreshTargets: ["broadcasts"],
    };
  },
});

const triggerDbBackupTool = defineTool({
  name: "trigger_db_backup",
  description: "ایجاد نسخه پشتیبان فوری از فایل پایگاه داده school-db.json (عملیات حساس).",
  inputSchema: z.object({}),
  allowedRoles: ["admin"],
  riskLevel: "write_sensitive",
  impactWarning: () => "یک نسخه پشتیبان فوری از پایگاه داده در پوشه .data/backups ذخیره می‌شود.",
  async execute() {
    const raw = await fs.readFile(DB_FILE, "utf8");
    await createRollingBackup(raw);
    return {
      title: "پشتیبان‌گیری انجام شد",
      summary: "نسخه پشتیبان پایگاه داده با موفقیت در .data/backups ذخیره شد.",
      data: { backedUpAt: new Date().toISOString(), sizeKb: Math.round(raw.length / 1024) },
      linkUrl: "/admin/command-center",
    };
  },
});

const getPendingAiMessagesTool = defineTool({
  name: "get_pending_ai_messages",
  description:
    "دریافت پیام‌های در انتظار پاسخ از صف دستیار میوز (به ترتیب قدیمی‌ترین به جدیدترین) همراه با نقش و خلاصه زمینه ایمن هر کاربر.",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(50).optional().describe("حداکثر تعداد پیام‌ها (پیش‌فرض ۲۰)"),
  }),
  allowedRoles: ["admin"],
  riskLevel: "read",
  async execute(args) {
    const db = await readSchoolDb();
    const limit = args.limit ?? 20;
    const allStudents = resolveStudentsList(db);
    const allStaff = resolveStaffList(db);

    const pending = (db.aiMessageQueue ?? [])
      .filter((m) => m.status === "pending")
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(0, limit)
      .map((item) => {
        let roleContext = "";
        if (item.userRole === "student") {
          const st = allStudents.find((s) => s.id === item.userId);
          roleContext = st
            ? `دانش‌آموز کلاس ${st.classCode} | معدل: ${st.gpa} | حضور: ${st.attendanceRate}%`
            : "دانش‌آموز";
        } else if (item.userRole === "teacher") {
          const staff = allStaff.find((s) => s.id === item.userId);
          roleContext = staff
            ? `${staff.roleTitle} | کلاس‌های مجاز: ${staff.assignedClasses.join("، ") || "نامشخص"}`
            : "دبیر";
        } else if (item.userRole === "admin") {
          roleContext = `مدیر کل | ${allStudents.length} دانش‌آموز، ${allStaff.length} پرسنل`;
        } else {
          roleContext = "اولیا";
        }

        const sanitizedSummary = [roleContext, item.contextSummary]
          .filter(Boolean)
          .join(" | ")
          .slice(0, 400);

        return {
          id: item.id,
          userId: item.userId,
          userName: item.userName,
          userRole: item.userRole,
          channel: item.channel,
          message: item.message,
          contextSummary: sanitizedSummary,
          createdAt: item.createdAt,
        };
      });

    return {
      title: "صف پیام‌های در انتظار میوز",
      summary: `${pending.length} پیام در انتظار پاسخ میوز یافت شد.`,
      data: { count: pending.length, items: pending },
      tabId: "ai-agent-settings",
    };
  },
});

const replyToAiMessageTool = defineTool({
  name: "reply_to_ai_message",
  description:
    "ارسال پاسخ میوز به یک پیام در صف انتظار، ثبت در تاریخچه گفتگوی کاربر و ارسال اعلان درون‌برنامه‌ای.",
  inputSchema: z.object({
    messageId: z.string().min(1).describe("شناسه پیام در صف"),
    replyText: z.string().min(1).max(6000).describe("متن پاسخ فارسی میوز"),
    executedActions: z
      .array(
        z.object({
          tool: z.string(),
          title: z.string(),
          summary: z.string(),
          linkUrl: z.string().optional(),
          tabId: z.string().optional(),
        })
      )
      .optional()
      .describe("لیست اکشن‌های انجام‌شده توسط میوز (اختیاری)"),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_safe",
  async execute(args, ctx) {
    const db = await readSchoolDb();
    const queue = db.aiMessageQueue ?? [];
    const idx = queue.findIndex((m) => m.id === args.messageId);
    if (idx < 0) {
      throw new Error(`پیام با شناسه «${args.messageId}» در صف یافت نشد.`);
    }

    const item = queue[idx];
    const now = new Date().toISOString();
    const cleanReply = args.replyText.trim();
    const actions: AiExecutedAction[] = (args.executedActions ?? []).map((a) => ({
      tool: a.tool,
      title: a.title,
      summary: a.summary,
      ...(a.linkUrl ? { linkUrl: a.linkUrl } : {}),
      ...(a.tabId ? { tabId: a.tabId } : {}),
    }));

    queue[idx] = {
      ...item,
      status: "answered",
      replyText: cleanReply,
      ...(actions.length > 0 ? { executedActions: actions } : {}),
      answeredAt: now,
    };
    db.aiMessageQueue = queue;

    const assistantMsg: AiChatMessage = {
      id: `msg-muse-${item.id}`,
      role: "assistant",
      content: cleanReply,
      createdAt: now,
      source: "external_agent",
      queueMessageId: item.id,
      ...(actions.length > 0 ? { executedActions: actions } : {}),
    };

    const existingHistory = db.aiChatHistories?.[item.userId] ?? [];
    const alreadyPresent = existingHistory.some(
      (m) => m.queueMessageId === item.id || m.id === assistantMsg.id
    );
    db.aiChatHistories = {
      ...(db.aiChatHistories ?? {}),
      [item.userId]: alreadyPresent
        ? existingHistory
        : [...existingHistory, assistantMsg].slice(-50),
    };

    db.directLetters = [
      {
        id: `ltr-muse-${Date.now()}`,
        recipientId: item.userId,
        recipientName: item.userName,
        senderId: ctx.actorId,
        senderName: "دستیار هوشمند میوز",
        senderRoleTitle: "دستیار هوش مصنوعی",
        title: "پاسخ جدید از دستیار میوز",
        body: cleanReply.slice(0, 500),
        createdAt: now,
      },
      ...db.directLetters,
    ].slice(0, 500);

    await writeSchoolDb(db);

    return {
      title: `پاسخ به ${item.userName} ثبت شد`,
      summary: `پیام ${item.id} پاسخ داده شد و اعلان درون‌برنامه‌ای ارسال گردید.`,
      data: {
        messageId: item.id,
        userId: item.userId,
        userName: item.userName,
        answeredAt: now,
      },
      tabId: "ai-agent-settings",
    };
  },
});

const revokeReportCardLinkTool = defineTool({
  name: "revoke_report_card_link",
  description: "لغو و غیرفعال‌سازی لینک اشتراک‌گذاری کارنامه (عملیات حساس).",
  inputSchema: z.object({
    tokenOrId: z.string().min(1).describe("توکن یا شناسه لینک کارنامه"),
  }),
  allowedRoles: ["admin"],
  riskLevel: "write_sensitive",
  impactWarning: (args) =>
    `لینک اشتراک کارنامه (${args.tokenOrId}) بلافاصله ابطال و غیرقابل دسترس می‌شود.`,
  async execute(args) {
    const db = await readSchoolDb();
    const shares = db.reportCardShares ?? [];
    const before = shares.length;
    db.reportCardShares = shares.filter(
      (s) => s.id !== args.tokenOrId && s.token !== args.tokenOrId
    );
    if (db.reportCardShares.length === before) {
      throw new Error("لینک کارنامه با این مشخصات یافت نشد.");
    }
    await writeSchoolDb(db);
    return {
      title: "لینک کارنامه لغو شد",
      summary: "لینک اشتراک‌گذاری کارنامه با موفقیت حذف و باطل گردید.",
      data: { revoked: args.tokenOrId },
      tabId: "reports",
    };
  },
});

// ── CENTRAL REGISTRY ─────────────────────────────────────────────────────────

export const AI_TOOL_REGISTRY: AiToolDefinition[] = [
  // Student
  getMyScheduleTool,
  getMyAttendanceTool,
  getMyReportCardTool,
  getMyTuitionStatusTool,
  getMyExamsTool,
  createMyStudyPlanTool,
  generateMyFlashcardsTool,
  createSupportTicketTool,
  // Teacher
  getMyClassesTool,
  getClassAttendanceTool,
  getClassExamAnalyticsTool,
  getStudentProgressTool,
  addQuestionToBankTool,
  createExamDraftTool,
  sendClassAnnouncementTool,
  sendStudentStudyPlanTool,
  updateStudentScoreTool,
  markClassAttendanceTool,
  // Admin
  getSchoolOverviewTool,
  getLiveClassroomsTool,
  getAttendanceReportTool,
  getStudentDossierTool,
  getTuitionAlertsTool,
  getAtRiskStudentsTool,
  getSystemUpdateStatusTool,
  createStudentTool,
  createTeacherTool,
  createClassTool,
  createOnlineRoomTool,
  createReportCardShareLinkTool,
  sendStudentRecommendationTool,
  approveOrRejectTuitionReceiptTool,
  toggleMaintenanceBannerTool,
  sendSchoolBroadcastTool,
  triggerDbBackupTool,
  revokeReportCardLinkTool,
  getPendingAiMessagesTool,
  replyToAiMessageTool,
];

export function getToolsForRole(role: AiToolRole): AiToolDefinition[] {
  return AI_TOOL_REGISTRY.filter((t) => t.allowedRoles.includes(role));
}

export function getOpenAiToolsForRole(role: AiToolRole) {
  return getToolsForRole(role).map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: toCleanJsonSchema(t.inputSchema),
    },
  }));
}

export function getMcpToolsForRole(role: AiToolRole) {
  return getToolsForRole(role).map((t) => ({
    name: t.name,
    description: `${t.description} [risk: ${t.riskLevel}]`,
    inputSchema: toCleanJsonSchema(t.inputSchema),
  }));
}

export function getRoleSystemPrompt(
  role: AiToolRole,
  actorName: string,
  customSystemPrompt?: string
): string {
  const base = customSystemPrompt?.trim()
    ? `${customSystemPrompt.trim()}\n\n`
    : "";
  if (role === "admin") {
    return `${base}تو کوپایلت اجرایی مدیر کل مدرسه هستی (کاربر فعلی: ${actorName}). با لحن حرفه‌ای، دقیق و فارسی پاسخ بده. برای گزارش‌ها، ثبت‌نام، ساخت کلاس، بررسی شهریه و وضعیت سرور از ابزارهای مجاز استفاده کن.`;
  }
  if (role === "teacher") {
    return `${base}تو دستیار هوشمند آموزشی دبیر هستی (کاربر فعلی: ${actorName}). با لحن محترمانه و کاربردی پاسخ بده. فقط به کلاس‌ها و دانش‌آموزان تخصیص‌داده‌شده دسترسی داری و امکان ساخت کلاس جدید نداری.`;
  }
  if (role === "parent") {
    return `${base}تو دستیار هوشمند اولیا هستی (کاربر فعلی: ${actorName}). با لحن محترمانه و شفاف درباره شهریه و پیگیری تیکت‌ها راهنمایی کن.`;
  }
  return `${base}تو مربی و همیار مهربان و انگیزه‌بخش مطالعه دانش‌آموز هستی (کاربر فعلی: ${actorName}). به زبان فارسی صمیمی و روان کمک کن؛ فقط به اطلاعات خود دانش‌آموز دسترسی داری.`;
}

export type ToolExecutionOutcome =
  | {
      status: "executed";
      result: AiToolResult;
      executedAction: AiExecutedAction;
    }
  | {
      status: "pending_confirmation";
      pendingAction: AiPendingAction;
    };

export async function executeAiTool(
  toolName: string,
  rawArgs: unknown,
  ctx: AiToolContext,
  options?: { confirmSensitive?: boolean }
): Promise<ToolExecutionOutcome> {
  const tool = AI_TOOL_REGISTRY.find((t) => t.name === toolName);
  if (!tool) {
    throw new Error(`ابزار «${toolName}» در رجیستری یافت نشد.`);
  }
  if (!tool.allowedRoles.includes(ctx.actorRole)) {
    throw new Error(`دسترسی به ابزار «${toolName}» برای نقش «${ctx.actorRole}» مجاز نیست.`);
  }

  const parsed = tool.inputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    throw new Error(`ورودی ابزار «${toolName}» نامعتبر است: ${parsed.error.message}`);
  }

  if (tool.riskLevel === "write_sensitive" && !options?.confirmSensitive) {
    const actionId = `act-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const warning =
      tool.impactWarning?.(parsed.data) ??
      `اجرای عملیات حساس «${tool.name}» نیازمند تایید مستقیم شماست.`;
    const pendingAction: AiPendingAction = {
      actionId,
      tool: tool.name,
      title: tool.description.split("(")[0].trim(),
      summary: warning,
      impactWarning: warning,
      args: (parsed.data as Record<string, unknown>) ?? {},
      actorId: ctx.actorId,
      actorRole: ctx.actorRole,
      expiresAt: Date.now() + 5 * 60_000,
      status: "pending",
    };

    const db = await readSchoolDb();
    const now = Date.now();
    const cleaned: Record<string, AiPendingAction> = {};
    for (const [k, v] of Object.entries(db.aiPendingActions ?? {})) {
      if (v.expiresAt > now && v.status === "pending") cleaned[k] = v;
    }
    cleaned[actionId] = pendingAction;
    db.aiPendingActions = cleaned;
    await writeSchoolDb(db);

    return { status: "pending_confirmation", pendingAction };
  }

  const result = await tool.execute(parsed.data, ctx);

  await appendAuditLog({
    actorId: ctx.actorId,
    actor: ctx.actorName,
    role: ctx.actorRole === "parent" ? "student" : ctx.actorRole,
    category: "admin",
    action: `AI_TOOL_${tool.name.toUpperCase()}`,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    severity: tool.riskLevel === "write_sensitive" ? "warning" : "info",
    details: `${result.title}: ${result.summary}`,
    meta: {
      via: ctx.via ?? "ai_agent",
      tool: tool.name,
      riskLevel: tool.riskLevel,
    },
  });

  return {
    status: "executed",
    result,
    executedAction: {
      tool: tool.name,
      title: result.title,
      summary: result.summary,
      linkUrl: result.linkUrl,
      tabId: result.tabId,
      refreshTargets: result.refreshTargets,
    },
  };
}

export async function resolvePendingAction(
  actionId: string,
  decision: "confirm" | "cancel",
  ctx: AiToolContext
): Promise<{
  ok: boolean;
  status: "confirmed" | "cancelled";
  executedAction?: AiExecutedAction;
  message: string;
}> {
  const db = await readSchoolDb();
  const pending = db.aiPendingActions?.[actionId];
  if (!pending) {
    throw new Error("درخواست تایید یافت نشد یا منقضی شده است.");
  }
  if (pending.actorId !== ctx.actorId) {
    throw new Error("شما مجاز به تایید یا لغو عملیات کاربر دیگر نیستید.");
  }
  if (Date.now() > pending.expiresAt) {
    delete db.aiPendingActions![actionId];
    await writeSchoolDb(db);
    throw new Error("مهلت ۵ دقیقه‌ای تایید این عملیات به پایان رسیده است.");
  }

  delete db.aiPendingActions![actionId];
  await writeSchoolDb(db);

  if (decision === "cancel") {
    await appendAuditLog({
      actorId: ctx.actorId,
      actor: ctx.actorName,
      role: ctx.actorRole === "parent" ? "student" : ctx.actorRole,
      category: "admin",
      action: `AI_TOOL_${pending.tool.toUpperCase()}_CANCELLED`,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      severity: "info",
      details: `عملیات «${pending.title}» توسط کاربر لغو شد.`,
      meta: { via: ctx.via ?? "ai_agent", tool: pending.tool },
    });
    return {
      ok: true,
      status: "cancelled",
      message: `عملیات «${pending.title}» لغو شد.`,
    };
  }

  const outcome = await executeAiTool(pending.tool, pending.args, ctx, {
    confirmSensitive: true,
  });
  if (outcome.status !== "executed") {
    throw new Error("خطا در اجرای عملیات تاییدشده.");
  }
  return {
    ok: true,
    status: "confirmed",
    executedAction: outcome.executedAction,
    message: outcome.result.summary,
  };
}
