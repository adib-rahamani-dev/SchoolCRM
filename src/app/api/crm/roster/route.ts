import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  resolveAssignments,
  resolveAuditLogs,
  resolveClassesList,
  resolveScheduleSlots,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { signSessionToken } from "@/lib/security";
import type {
  AssignmentItem,
  ScheduleSlot,
  SchoolClass,
  StaffMember,
  Student,
} from "@/types/crm";

const staffRoleEnum = z.enum(["admin", "deputy", "teacher"]);

const rosterActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_staff"),
    name: z.string().min(2).max(80),
    role: staffRoleEnum,
    roleTitle: z.string().min(2).max(80),
    department: z.string().min(2).max(60).default("دبیران"),
    phone: z.string().max(25).default("09120000000"),
    nationalId: z.string().min(4).max(30),
    assignedClasses: z.array(z.string().max(40)).optional(),
  }),
  z.object({
    action: z.literal("update_staff"),
    id: z.string().min(1).max(60),
    name: z.string().min(2).max(80),
    role: staffRoleEnum.optional(),
    roleTitle: z.string().min(1).max(80).optional(),
    department: z.string().min(1).max(60).optional(),
    phone: z.string().max(25).optional(),
    status: z.enum(["active", "on_leave"]).optional(),
    assignedClasses: z.array(z.string().max(40)).optional(),
    twoFactorEnabled: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("delete_staff"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("reset_staff_password"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("set_staff_password"),
    id: z.string().min(1).max(60),
    newPassword: z.string().min(4).max(80),
  }),
  z.object({
    action: z.literal("create_student"),
    name: z.string().min(2).max(80),
    nationalId: z.string().min(4).max(30),
    classId: z.string().min(1).max(60),
    parentPhone: z.string().max(25).default("09120000000"),
  }),
  z.object({
    action: z.literal("update_student"),
    id: z.string().min(1).max(60),
    name: z.string().min(2).max(80).optional(),
    classId: z.string().min(1).max(60).optional(),
    parentPhone: z.string().max(25).optional(),
    gpa: z.number().min(0).max(20).optional(),
    disciplineScore: z.number().min(0).max(20).optional(),
    tuitionStatus: z.enum(["paid", "partial", "overdue"]).optional(),
    tuitionPaidPercent: z.number().min(0).max(100).optional(),
  }),
  z.object({
    action: z.literal("delete_student"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("reset_student_password"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("set_student_password"),
    id: z.string().min(1).max(60),
    newPassword: z.string().min(4).max(80),
  }),
  z.object({
    action: z.literal("create_class"),
    title: z.string().min(1).max(40),
    grade: z.string().min(2).max(30),
    field: z.string().max(40).default("متوسطه"),
    homeroomTeacher: z.string().max(80).default("دبیر مربوطه"),
    capacity: z.number().int().min(5).max(100).default(35),
    roomNumber: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal("update_class"),
    id: z.string().min(1).max(60),
    title: z.string().min(1).max(40).optional(),
    grade: z.string().min(2).max(30).optional(),
    field: z.string().max(40).optional(),
    homeroomTeacher: z.string().max(80).optional(),
    capacity: z.number().int().min(5).max(100).optional(),
    roomNumber: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal("delete_class"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("upsert_slot"),
    id: z.string().max(60).optional(),
    day: z.enum(["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه"]),
    period: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    classId: z.string().min(1).max(60),
    subject: z.string().min(1).max(80),
    teacherName: z.string().min(1).max(80),
    isOnline: z.boolean(),
    roomOrLink: z.string().max(120).optional(),
  }),
  z.object({
    action: z.literal("delete_slot"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("create_assignment"),
    title: z.string().min(2).max(120),
    subject: z.string().min(1).max(80),
    className: z.string().min(1).max(40),
    dueDate: z.string().min(2).max(60),
    totalCount: z.number().int().min(1).max(200).default(30),
  }),
  z.object({
    action: z.literal("update_assignment"),
    id: z.string().min(1).max(60),
    status: z.enum(["open", "grading", "closed"]).optional(),
    submittedCount: z.number().int().min(0).max(200).optional(),
    title: z.string().min(2).max(120).optional(),
    dueDate: z.string().min(2).max(60).optional(),
  }),
  z.object({
    action: z.literal("delete_assignment"),
    id: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("update_settings"),
    schoolName: z.string().min(2).max(80),
    academicYear: z.string().min(2).max(30),
    welcomeBanner: z.string().max(300).default(""),
    allowStudentNameEdit: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("append_audit"),
    auditAction: z.string().min(2).max(120),
    details: z.string().min(2).max(500),
    severity: z.enum(["info", "warning", "critical"]).default("info"),
  }),
  z.object({
    action: z.literal("clear_audit"),
  }),
]);

const PERIOD_TIME_MAP: Record<1 | 2 | 3 | 4, string> = {
  1: "۰۸:۰۰ - ۰۹:۳۰",
  2: "۰۹:۴۵ - ۱۱:۱۵",
  3: "۱۱:۳۰ - ۱۳:۰۰",
  4: "۱۳:۳۰ - ۱۵:۰۰",
};

function buildPasswordMaps(
  db: Awaited<ReturnType<typeof readSchoolDb>>,
  role: string,
  staffList: StaffMember[],
  studentsList: Student[]
) {
  const staffPasswords: Record<string, string> = {};
  const studentPasswords: Record<string, string> = {};

  if (role === "admin") {
    for (const s of staffList) {
      staffPasswords[s.id] =
        db.plainPasswords[s.id] ??
        (db.passwordHashes[s.id] ? "•••• (رمز قبلی)" : s.nationalId);
    }
  }

  if (role === "admin" || role === "deputy") {
    for (const st of studentsList) {
      studentPasswords[st.id] =
        db.plainPasswords[st.id] ??
        (db.passwordHashes[st.id] ? "•••• (رمز قبلی)" : st.nationalId);
    }
  }

  return { staffPasswords, studentPasswords };
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "احراز هویت انجام نشده است." },
      { status: 401 }
    );
  }

  const db = await readSchoolDb();
  const classes = resolveClassesList(db);
  const scheduleSlots = resolveScheduleSlots(db);
  const assignments = resolveAssignments(db);

  if (session.role === "student") {
    const me = resolveStudentsList(db).find((s) => s.id === session.userId);
    return NextResponse.json({
      ok: true,
      classes,
      scheduleSlots,
      assignments,
      schoolSettings: db.schoolSettings,
      student: me || null,
    });
  }

  const staff = resolveStaffList(db);
  const students = resolveStudentsList(db);
  const { staffPasswords, studentPasswords } = buildPasswordMaps(
    db,
    session.role,
    staff,
    students
  );

  return NextResponse.json({
    ok: true,
    staff,
    students,
    classes,
    scheduleSlots,
    assignments,
    auditLogs: resolveAuditLogs(db),
    schoolSettings: db.schoolSettings,
    staffPasswords,
    studentPasswords,
  });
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
    const parsed = rosterActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات ارسالی معتبر نیست." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await readSchoolDb();
    const ip = getClientIpFromRequest(request);
    const isAdmin = session.role === "admin";
    const isAdminOrDeputy =
      session.role === "admin" || session.role === "deputy";

    // Permission checks
    if (
      [
        "create_staff",
        "update_staff",
        "delete_staff",
        "reset_staff_password",
        "set_staff_password",
        "update_settings",
        "clear_audit",
      ].includes(data.action) &&
      !isAdmin
    ) {
      return NextResponse.json(
        { ok: false, error: "این عملیات فقط برای مدیر کل مجاز است." },
        { status: 403 }
      );
    }

    if (
      [
        "create_student",
        "update_student",
        "delete_student",
        "reset_student_password",
        "set_student_password",
        "create_class",
        "update_class",
        "delete_class",
        "upsert_slot",
        "delete_slot",
      ].includes(data.action) &&
      !isAdminOrDeputy
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی کافی برای این عملیات وجود ندارد." },
        { status: 403 }
      );
    }

    if (
      [
        "create_assignment",
        "update_assignment",
        "delete_assignment",
      ].includes(data.action) &&
      session.role === "student"
    ) {
      return NextResponse.json(
        { ok: false, error: "دانش‌آموز مجاز به تغییر تکالیف نیست." },
        { status: 403 }
      );
    }

    let updatedSelfSession = null;

    switch (data.action) {
      case "create_staff": {
        const nid = cleanPlainText(data.nationalId);
        const existing = resolveStaffList(db).find((s) => s.nationalId === nid);
        if (existing) {
          return NextResponse.json(
            { ok: false, error: "عضوی با این کد پرسنلی/ملی از قبل وجود دارد." },
            { status: 409 }
          );
        }
        const member: StaffMember = {
          id: `st-${Date.now()}`,
          name: cleanPlainText(data.name),
          role: data.role,
          roleTitle: cleanPlainText(data.roleTitle),
          department: cleanPlainText(data.department),
          phone: cleanPlainText(data.phone) || "09120000000",
          nationalId: nid,
          status: "active",
          assignedClasses:
            data.assignedClasses && data.assignedClasses.length > 0
              ? data.assignedClasses.map(cleanPlainText)
              : ["همه"],
          twoFactorEnabled: true,
        };
        db.customStaff = [member, ...db.customStaff];
        appendDbAuditLog(
          db,
          session,
          "افزودن عضو جدید کادر",
          `${member.name} (${member.roleTitle}) به کادر مدرسه اضافه شد.`,
          "info",
          ip
        );
        break;
      }

      case "update_staff": {
        const currentList = resolveStaffList(db);
        const target = currentList.find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "عضو کادر یافت نشد." },
            { status: 404 }
          );
        }
        const newName = cleanPlainText(data.name);
        if (newName.length < 2) {
          return NextResponse.json(
            { ok: false, error: "نام واردشده معتبر نیست." },
            { status: 400 }
          );
        }
        const prevOverride = db.staffOverrides[data.id] || {};
        const nextOverride: Partial<StaffMember> = {
          ...prevOverride,
          name: newName,
        };
        if (data.role !== undefined) nextOverride.role = data.role;
        if (data.roleTitle !== undefined)
          nextOverride.roleTitle = cleanPlainText(data.roleTitle);
        if (data.department !== undefined)
          nextOverride.department = cleanPlainText(data.department);
        if (data.phone !== undefined)
          nextOverride.phone = cleanPlainText(data.phone);
        if (data.status !== undefined) nextOverride.status = data.status;
        if (data.assignedClasses !== undefined)
          nextOverride.assignedClasses = data.assignedClasses
            .map(cleanPlainText)
            .filter(Boolean);
        if (data.twoFactorEnabled !== undefined)
          nextOverride.twoFactorEnabled = data.twoFactorEnabled;

        db.staffOverrides[data.id] = nextOverride;

        // If admin edited their own staff record, refresh their session payload
        if (session.userId === data.id) {
          updatedSelfSession = {
            ...session,
            name: newName,
            role: nextOverride.role || session.role,
          };
        }

        appendDbAuditLog(
          db,
          session,
          "ویرایش مشخصات کادر",
          `مشخصات «${target.name}» به «${newName}» بروزرسانی شد.`,
          "info",
          ip
        );
        break;
      }

      case "delete_staff": {
        if (data.id === session.userId) {
          return NextResponse.json(
            { ok: false, error: "امکان حذف حساب کاربری فعلی خودتان وجود ندارد." },
            { status: 400 }
          );
        }
        const target = resolveStaffList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "عضو کادر یافت نشد." },
            { status: 404 }
          );
        }
        db.customStaff = db.customStaff.filter((s) => s.id !== data.id);
        if (!db.deletedStaffIds.includes(data.id)) {
          db.deletedStaffIds.push(data.id);
        }
        delete db.staffOverrides[data.id];
        appendDbAuditLog(
          db,
          session,
          "حذف عضو کادر",
          `${target.name} از فهرست کادر مدرسه حذف شد.`,
          "warning",
          ip
        );
        break;
      }

      case "reset_staff_password": {
        const target = resolveStaffList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "عضو کادر یافت نشد." },
            { status: 404 }
          );
        }
        delete db.passwordHashes[data.id];
        delete db.plainPasswords[data.id];
        appendDbAuditLog(
          db,
          session,
          "بازنشانی رمز عبور کادر",
          `رمز عبور «${target.name}» به کد پرسنلی بازنشانی شد.`,
          "warning",
          ip
        );
        break;
      }

      case "set_staff_password": {
        const target = resolveStaffList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "عضو کادر یافت نشد." },
            { status: 404 }
          );
        }
        db.plainPasswords[data.id] = data.newPassword.trim();
        delete db.passwordHashes[data.id];
        appendDbAuditLog(
          db,
          session,
          "تغییر رمز عبور کادر",
          `رمز عبور «${target.name}» توسط مدیر تغییر یافت.`,
          "warning",
          ip
        );
        break;
      }

      case "create_student": {
        const classes = resolveClassesList(db);
        const cls = classes.find((c) => c.id === data.classId) || classes[0];
        if (!cls) {
          return NextResponse.json(
            { ok: false, error: "کلاس انتخاب‌شده یافت نشد." },
            { status: 404 }
          );
        }
        const nid = cleanPlainText(data.nationalId);
        const student: Student = {
          id: `std-${Date.now()}`,
          studentCode: nid,
          name: cleanPlainText(data.name),
          nationalId: nid,
          classId: cls.id,
          classCode: cls.code,
          className: cls.title,
          grade: cls.grade,
          parentPhone: cleanPlainText(data.parentPhone) || "09120000000",
          gpa: 18.5,
          attendanceRate: 100,
          disciplineScore: 20,
          tuitionStatus: "paid",
          tuitionPaidPercent: 100,
        };
        db.customStudents = [student, ...db.customStudents];
        appendDbAuditLog(
          db,
          session,
          "ثبت‌نام دانش‌آموز جدید",
          `${student.name} در کلاس ${cls.code} ثبت‌نام شد.`,
          "info",
          ip
        );
        break;
      }

      case "update_student": {
        const target = resolveStudentsList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "دانش‌آموز یافت نشد." },
            { status: 404 }
          );
        }
        const prev = db.studentOverrides[data.id] || {};
        const next: Partial<Student> = { ...prev };
        if (data.name !== undefined) next.name = cleanPlainText(data.name);
        if (data.parentPhone !== undefined)
          next.parentPhone = cleanPlainText(data.parentPhone);
        if (data.gpa !== undefined) next.gpa = data.gpa;
        if (data.disciplineScore !== undefined)
          next.disciplineScore = data.disciplineScore;
        if (data.tuitionStatus !== undefined)
          next.tuitionStatus = data.tuitionStatus;
        if (data.tuitionPaidPercent !== undefined)
          next.tuitionPaidPercent = data.tuitionPaidPercent;
        if (data.classId !== undefined) {
          const cls = resolveClassesList(db).find((c) => c.id === data.classId);
          if (cls) {
            next.classId = cls.id;
            next.classCode = cls.code;
            next.className = cls.title;
            next.grade = cls.grade;
          }
        }
        db.studentOverrides[data.id] = next;
        appendDbAuditLog(
          db,
          session,
          "بروزرسانی پرونده دانش‌آموز",
          `مشخصات «${next.name || target.name}» ویرایش و ذخیره شد.`,
          "info",
          ip
        );
        break;
      }

      case "delete_student": {
        const target = resolveStudentsList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "دانش‌آموز یافت نشد." },
            { status: 404 }
          );
        }
        db.customStudents = db.customStudents.filter((s) => s.id !== data.id);
        if (!db.deletedStudentIds.includes(data.id)) {
          db.deletedStudentIds.push(data.id);
        }
        delete db.studentOverrides[data.id];
        appendDbAuditLog(
          db,
          session,
          "حذف پرونده دانش‌آموز",
          `پرونده «${target.name}» حذف شد.`,
          "warning",
          ip
        );
        break;
      }

      case "reset_student_password": {
        const target = resolveStudentsList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "دانش‌آموز یافت نشد." },
            { status: 404 }
          );
        }
        delete db.passwordHashes[data.id];
        delete db.plainPasswords[data.id];
        appendDbAuditLog(
          db,
          session,
          "بازنشانی رمز دانش‌آموز",
          `رمز عبور «${target.name}» به کد ملی بازنشانی شد.`,
          "warning",
          ip
        );
        break;
      }

      case "set_student_password": {
        const target = resolveStudentsList(db).find((s) => s.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "دانش‌آموز یافت نشد." },
            { status: 404 }
          );
        }
        db.plainPasswords[data.id] = data.newPassword.trim();
        delete db.passwordHashes[data.id];
        appendDbAuditLog(
          db,
          session,
          "تغییر رمز عبور دانش‌آموز",
          `رمز عبور «${target.name}» تغییر یافت.`,
          "warning",
          ip
        );
        break;
      }

      case "create_class": {
        const code = cleanPlainText(data.title).toUpperCase();
        const cls: SchoolClass = {
          id: `cls-${Date.now()}`,
          code,
          title: code,
          grade: cleanPlainText(data.grade),
          field: cleanPlainText(data.field),
          homeroomTeacher: cleanPlainText(data.homeroomTeacher),
          studentCount: 0,
          capacity: data.capacity,
          roomNumber: cleanPlainText(data.roomNumber || `کلاس ${code}`),
          avgGpa: 18.5,
          attendanceRate: 100,
        };
        db.customClasses = [cls, ...db.customClasses];
        appendDbAuditLog(
          db,
          session,
          "ایجاد کلاس جدید",
          `کلاس ${cls.title} (پایه ${cls.grade}) ایجاد شد.`,
          "info",
          ip
        );
        break;
      }

      case "update_class": {
        const target = resolveClassesList(db).find((c) => c.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "کلاس یافت نشد." },
            { status: 404 }
          );
        }
        const prev = db.classOverrides[data.id] || {};
        const next: Partial<SchoolClass> = { ...prev };
        if (data.title !== undefined) {
          const cleanTitle = cleanPlainText(data.title).toUpperCase();
          next.title = cleanTitle;
          next.code = cleanTitle;
        }
        if (data.grade !== undefined) next.grade = cleanPlainText(data.grade);
        if (data.field !== undefined) next.field = cleanPlainText(data.field);
        if (data.homeroomTeacher !== undefined)
          next.homeroomTeacher = cleanPlainText(data.homeroomTeacher);
        if (data.capacity !== undefined) next.capacity = data.capacity;
        if (data.roomNumber !== undefined)
          next.roomNumber = cleanPlainText(data.roomNumber);

        db.classOverrides[data.id] = next;
        appendDbAuditLog(
          db,
          session,
          "ویرایش مشخصات کلاس",
          `کلاس «${target.title}» بروزرسانی شد.`,
          "info",
          ip
        );
        break;
      }

      case "delete_class": {
        const target = resolveClassesList(db).find((c) => c.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "کلاس یافت نشد." },
            { status: 404 }
          );
        }
        db.customClasses = db.customClasses.filter((c) => c.id !== data.id);
        if (!db.deletedClassIds.includes(data.id)) {
          db.deletedClassIds.push(data.id);
        }
        delete db.classOverrides[data.id];
        appendDbAuditLog(
          db,
          session,
          "حذف کلاس",
          `کلاس «${target.title}» حذف شد.`,
          "warning",
          ip
        );
        break;
      }

      case "upsert_slot": {
        const cls = resolveClassesList(db).find((c) => c.id === data.classId);
        if (!cls) {
          return NextResponse.json(
            { ok: false, error: "کلاس انتخاب‌شده یافت نشد." },
            { status: 404 }
          );
        }
        const currentSlots = [...resolveScheduleSlots(db)];
        const slotObj: ScheduleSlot = {
          id: data.id || `sch-${Date.now()}`,
          day: data.day,
          period: data.period,
          timeRange: PERIOD_TIME_MAP[data.period],
          classId: cls.id,
          className: cls.title,
          subject: cleanPlainText(data.subject),
          teacherName: cleanPlainText(data.teacherName),
          isOnline: data.isOnline,
          roomOrLink: cleanPlainText(
            data.roomOrLink ||
              (data.isOnline ? `کلاس آنلاین ${cls.title}` : cls.roomNumber)
          ),
        };
        const existingIdx = data.id
          ? currentSlots.findIndex((s) => s.id === data.id)
          : -1;
        if (existingIdx >= 0) {
          currentSlots[existingIdx] = slotObj;
        } else {
          currentSlots.push(slotObj);
        }
        db.scheduleSlots = currentSlots;
        appendDbAuditLog(
          db,
          session,
          "بروزرسانی برنامه هفتگی",
          `${slotObj.subject} (${slotObj.day} زنگ ${slotObj.period}) برای کلاس ${slotObj.className} ذخیره شد.`,
          "info",
          ip
        );
        break;
      }

      case "delete_slot": {
        const currentSlots = resolveScheduleSlots(db);
        db.scheduleSlots = currentSlots.filter((s) => s.id !== data.id);
        appendDbAuditLog(
          db,
          session,
          "حذف زنگ از برنامه هفتگی",
          `یک زنگ کلاسی از برنامه هفتگی حذف شد.`,
          "info",
          ip
        );
        break;
      }

      case "create_assignment": {
        const currentAssignments = [...resolveAssignments(db)];
        const item: AssignmentItem = {
          id: `asg-${Date.now()}`,
          title: cleanPlainText(data.title),
          subject: cleanPlainText(data.subject),
          className: cleanPlainText(data.className),
          dueDate: cleanPlainText(data.dueDate),
          submittedCount: 0,
          totalCount: data.totalCount,
          status: "open",
        };
        db.assignments = [item, ...currentAssignments];
        appendDbAuditLog(
          db,
          session,
          "ثبت تکلیف جدید",
          `تکلیف «${item.title}» برای کلاس ${item.className} ثبت شد.`,
          "info",
          ip
        );
        break;
      }

      case "update_assignment": {
        const currentAssignments = [...resolveAssignments(db)];
        const idx = currentAssignments.findIndex((a) => a.id === data.id);
        if (idx === -1) {
          return NextResponse.json(
            { ok: false, error: "تکلیف یافت نشد." },
            { status: 404 }
          );
        }
        const cur = currentAssignments[idx];
        currentAssignments[idx] = {
          ...cur,
          status: data.status ?? cur.status,
          submittedCount: data.submittedCount ?? cur.submittedCount,
          title: data.title ? cleanPlainText(data.title) : cur.title,
          dueDate: data.dueDate ? cleanPlainText(data.dueDate) : cur.dueDate,
        };
        db.assignments = currentAssignments;
        break;
      }

      case "delete_assignment": {
        const currentAssignments = resolveAssignments(db);
        db.assignments = currentAssignments.filter((a) => a.id !== data.id);
        break;
      }

      case "update_settings": {
        db.schoolSettings = {
          schoolName: cleanPlainText(data.schoolName),
          academicYear: cleanPlainText(data.academicYear),
          welcomeBanner: cleanPlainText(data.welcomeBanner),
          allowStudentNameEdit: data.allowStudentNameEdit,
        };
        appendDbAuditLog(
          db,
          session,
          "بروزرسانی تنظیمات مدرسه",
          `تنظیمات عمومی سامانه (${db.schoolSettings.schoolName} - ${db.schoolSettings.academicYear}) ذخیره شد.`,
          "info",
          ip
        );
        break;
      }

      case "append_audit": {
        appendDbAuditLog(
          db,
          session,
          cleanPlainText(data.auditAction),
          cleanPlainText(data.details),
          data.severity,
          ip
        );
        break;
      }

      case "clear_audit": {
        db.auditLogs = [];
        break;
      }
    }

    await writeSchoolDb(db);

    const staff = resolveStaffList(db);
    const students = resolveStudentsList(db);
    const { staffPasswords, studentPasswords } = buildPasswordMaps(
      db,
      session.role,
      staff,
      students
    );

    const response = NextResponse.json({
      ok: true,
      staff,
      students,
      classes: resolveClassesList(db),
      scheduleSlots: resolveScheduleSlots(db),
      assignments: resolveAssignments(db),
      auditLogs: resolveAuditLogs(db),
      schoolSettings: db.schoolSettings,
      staffPasswords,
      studentPasswords,
      updatedSession: updatedSelfSession,
    });

    if (updatedSelfSession) {
      const token = signSessionToken(updatedSelfSession);
      const isHttps =
        request.headers.get("x-forwarded-proto") === "https" ||
        request.url.startsWith("https://");
      response.cookies.set("schoolcrm_session", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 60 * 12,
      });
    }

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در پردازش و ذخیره‌سازی اطلاعات." },
      { status: 500 }
    );
  }
}
