import { NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import {
  appendDbAuditLog,
  cleanPlainText,
  getClientIpFromRequest,
  getSessionFromRequest,
  getUserAgentFromRequest,
  hasDbPermission,
  resolveAccessibleClassesForStaff,
  resolveAssignments,
  resolveAuditLogs,
  resolveClassesList,
  resolveExamsList,
  resolveMaintenanceMode,
  resolveRolePermissions,
  resolveScheduleSlots,
  resolveStaffList,
  resolveStudentsList,
} from "@/lib/rosterServer";
import { signSessionToken, type PermissionKey } from "@/lib/security";
import type {
  AssignmentItem,
  ScheduleSlot,
  SchoolClass,
  StaffMember,
  Student,
} from "@/types/crm";

const permissionKeyEnum = z.enum([
  "create_class",
  "edit_class",
  "delete_class",
  "manage_class_members",
  "manage_teachers",
  "manage_students",
  "manage_announcements",
  "manage_grades",
  "manage_maintenance_mode",
  "access_classroom",
]);

const staffRoleEnum = z.enum(["admin", "deputy", "teacher"]);
const qualityEnum = z.enum(["standard", "high", "ultra"]);

const periodScheduleSchema = z.object({
  id: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  label: z.string().min(1).max(40),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  graceMinutes: z.number().int().min(0).max(60),
});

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
    streamQuality: qualityEnum.optional(),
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
    streamQuality: qualityEnum.optional(),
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
    studentPhone: z.string().max(25).optional(),
  }),
  z.object({
    action: z.literal("update_student"),
    id: z.string().min(1).max(60),
    name: z.string().min(2).max(80).optional(),
    classId: z.string().min(1).max(60).optional(),
    parentPhone: z.string().max(25).optional(),
    studentPhone: z.string().max(25).optional(),
    motherPhone: z.string().max(25).optional(),
    homePhone: z.string().max(25).optional(),
    address: z.string().max(300).optional(),
    birthDate: z.string().max(40).optional(),
    fieldOfStudy: z.string().max(60).optional(),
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
    attendanceCheckIntervalMinutes: z.number().int().min(5).max(30).optional(),
    minPresenceMinutes: z.number().int().min(5).max(120).optional(),
    periodSchedules: z.array(periodScheduleSchema).length(4).optional(),
  }),
  z.object({
    action: z.literal("append_audit"),
    auditAction: z.string().min(2).max(120),
    details: z.string().min(2).max(500),
    severity: z.enum(["info", "warning", "critical"]).default("info"),
    targetUserId: z.string().max(60).optional(),
    category: z
      .enum([
        "auth",
        "profile",
        "exam",
        "attendance",
        "grade",
        "security",
        "admin",
        "communication",
        "class",
      ])
      .optional(),
  }),
  z.object({
    action: z.literal("clear_audit"),
  }),
  z.object({
    action: z.literal("update_role_permissions"),
    rolePermissions: z.object({
      admin: z.array(permissionKeyEnum),
      deputy: z.array(permissionKeyEnum),
      teacher: z.array(permissionKeyEnum),
      student: z.array(permissionKeyEnum),
    }),
  }),
  z.object({
    action: z.literal("add_class_member"),
    classId: z.string().min(1).max(60),
    memberType: z.enum(["student", "teacher"]),
    memberId: z.string().min(1).max(60),
  }),
  z.object({
    action: z.literal("remove_class_member"),
    classId: z.string().min(1).max(60),
    memberType: z.enum(["student", "teacher"]),
    memberId: z.string().min(1).max(60),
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

  const url = new URL(request.url);
  const userLogsFor = url.searchParams.get("userLogsFor");

  const db = await readSchoolDb();
  const classes = resolveClassesList(db);
  const scheduleSlots = resolveScheduleSlots(db);
  const assignments = resolveAssignments(db);
  const allAuditLogs = resolveAuditLogs(db);
  const exams = resolveExamsList(db);

  if (userLogsFor) {
    const canViewUserLogs =
      session.role === "admin" ||
      session.role === "deputy" ||
      session.role === "teacher" ||
      userLogsFor === session.userId;
    if (!canViewUserLogs) {
      return NextResponse.json(
        { ok: false, error: "دسترسی به لاگ کاربر مجاز نیست." },
        { status: 403 }
      );
    }
    const staffMember = resolveStaffList(db).find((s) => s.id === userLogsFor);
    const studentMember = resolveStudentsList(db).find((s) => s.id === userLogsFor);
    const targetName = staffMember?.name || studentMember?.name || "";
    const userLogs = allAuditLogs.filter(
      (log) =>
        log.actorId === userLogsFor ||
        log.targetUserId === userLogsFor ||
        (targetName &&
          (log.actor === targetName || log.details.includes(targetName)))
    );
    return NextResponse.json({
      ok: true,
      userLogs: userLogs.slice(0, 150),
    });
  }

  if (session.role === "student") {
    const me = resolveStudentsList(db).find((s) => s.id === session.userId);
    const myLogs = allAuditLogs
      .filter(
        (log) =>
          log.actorId === session.userId ||
          log.targetUserId === session.userId ||
          (me && (log.actor === me.name || log.details.includes(me.name)))
      )
      .slice(0, 80);

    return NextResponse.json({
      ok: true,
      classes,
      scheduleSlots,
      assignments: assignments.filter(
        (a) =>
          !session.classCode ||
          a.className.toLowerCase() === session.classCode.toLowerCase()
      ),
      exams: exams
        .filter(
          (e) =>
            !session.classCode ||
            e.className.toLowerCase() === session.classCode.toLowerCase()
        )
        .map((e) => ({
          ...e,
          questions: e.questions.map((q) => ({
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            options: q.options,
            points: q.points,
          })),
        })),
      schoolSettings: db.schoolSettings,
      rolePermissions: resolveRolePermissions(db),
      maintenanceMode: resolveMaintenanceMode(db),
      student: me || null,
      myLogs,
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
    exams,
    auditLogs: allAuditLogs,
    schoolSettings: db.schoolSettings,
    rolePermissions: resolveRolePermissions(db),
    maintenanceMode: resolveMaintenanceMode(db),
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
    const userAgent = getUserAgentFromRequest(request);
    const isAdmin = session.role === "admin";
    const isAdminOrDeputy =
      session.role === "admin" || session.role === "deputy";

    if (
      ["update_settings", "clear_audit", "update_role_permissions"].includes(
        data.action
      ) &&
      !isAdmin
    ) {
      return NextResponse.json(
        { ok: false, error: "این عملیات فقط برای مدیر کل مجاز است." },
        { status: 403 }
      );
    }

    if (
      [
        "create_staff",
        "update_staff",
        "delete_staff",
        "reset_staff_password",
        "set_staff_password",
      ].includes(data.action)
    ) {
      if (!isAdmin) {
        if (!hasDbPermission(db, session.role, "manage_teachers")) {
          return NextResponse.json(
            { ok: false, error: "دسترسی مدیریت دبیران برای نقش شما فعال نیست." },
            { status: 403 }
          );
        }
        if (data.action === "create_staff" && data.role !== "teacher") {
          return NextResponse.json(
            { ok: false, error: "شما فقط مجاز به مدیریت دبیران هستید." },
            { status: 403 }
          );
        }
        if ("id" in data) {
          const targetStaff = resolveStaffList(db).find((s) => s.id === data.id);
          if (targetStaff && targetStaff.role !== "teacher") {
            return NextResponse.json(
              { ok: false, error: "شما فقط مجاز به مدیریت دبیران هستید." },
              { status: 403 }
            );
          }
        }
      }
    }

    if (
      [
        "create_student",
        "update_student",
        "delete_student",
        "reset_student_password",
        "set_student_password",
      ].includes(data.action) &&
      !hasDbPermission(db, session.role, "manage_students")
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی مدیریت دانش‌آموزان برای نقش شما فعال نیست." },
        { status: 403 }
      );
    }

    if (
      data.action === "create_class" &&
      !hasDbPermission(db, session.role, "create_class")
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی ایجاد کلاس برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    if (
      data.action === "update_class" &&
      !hasDbPermission(db, session.role, "edit_class")
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی ویرایش کلاس برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    if (
      data.action === "delete_class" &&
      !hasDbPermission(db, session.role, "delete_class")
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی حذف کلاس برای نقش شما غیرفعال است." },
        { status: 403 }
      );
    }

    if (
      ["add_class_member", "remove_class_member"].includes(data.action) &&
      !hasDbPermission(db, session.role, "manage_class_members") &&
      !(session.role === "teacher" && hasDbPermission(db, "teacher", "create_class"))
    ) {
      return NextResponse.json(
        { ok: false, error: "دسترسی مدیریت اعضای کلاس برای نقش شما فعال نیست." },
        { status: 403 }
      );
    }

    if (
      ["upsert_slot", "delete_slot"].includes(data.action) &&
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
          streamQuality: data.streamQuality || "standard",
        };
        db.customStaff = [member, ...db.customStaff];
        appendDbAuditLog(
          db,
          session,
          "افزودن عضو جدید کادر",
          `${member.name} (${member.roleTitle}) به کادر مدرسه اضافه شد.`,
          "info",
          ip,
          { actorId: session.userId, targetUserId: member.id, category: "admin", userAgent }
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
        if (data.streamQuality !== undefined)
          nextOverride.streamQuality = data.streamQuality;

        db.staffOverrides[data.id] = nextOverride;

        if (session.userId === data.id) {
          updatedSelfSession = {
            ...session,
            name: newName,
            role: nextOverride.role || session.role,
            assignedClasses:
              nextOverride.assignedClasses || session.assignedClasses,
            streamQuality: nextOverride.streamQuality || session.streamQuality,
          };
        }

        appendDbAuditLog(
          db,
          session,
          "ویرایش مشخصات کادر",
          `مشخصات «${target.name}» به «${newName}» بروزرسانی شد${
            data.streamQuality ? ` (کیفیت پخش: ${data.streamQuality})` : ""
          }.`,
          "info",
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "profile", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "admin", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "security", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "security", userAgent }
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
          studentPhone: data.studentPhone ? cleanPlainText(data.studentPhone) : undefined,
          gpa: 0,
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
          ip,
          { actorId: session.userId, targetUserId: student.id, category: "admin", userAgent }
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
        if (data.studentPhone !== undefined)
          next.studentPhone = cleanPlainText(data.studentPhone);
        if (data.motherPhone !== undefined)
          next.motherPhone = cleanPlainText(data.motherPhone);
        if (data.homePhone !== undefined)
          next.homePhone = cleanPlainText(data.homePhone);
        if (data.address !== undefined)
          next.address = cleanPlainText(data.address);
        if (data.birthDate !== undefined)
          next.birthDate = cleanPlainText(data.birthDate);
        if (data.fieldOfStudy !== undefined)
          next.fieldOfStudy = cleanPlainText(data.fieldOfStudy);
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "profile", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "admin", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "security", userAgent }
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
          ip,
          { actorId: session.userId, targetUserId: target.id, category: "security", userAgent }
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
          homeroomTeacher:
            session.role === "teacher"
              ? session.name
              : cleanPlainText(data.homeroomTeacher),
          ownerId: session.userId,
          studentCount: 0,
          capacity: data.capacity,
          roomNumber: cleanPlainText(data.roomNumber || `کلاس ${code}`),
          avgGpa: 0,
          attendanceRate: 100,
        };
        db.customClasses = [cls, ...db.customClasses];

        // If created by a teacher, automatically assign this class to them!
        if (session.role === "teacher") {
          const me = resolveStaffList(db).find((s) => s.id === session.userId);
          if (me) {
            const cleanExisting = me.assignedClasses.filter(
              (c) => !/^\d+\s*کلاس$/.test(c) && c !== "کادر"
            );
            const updatedClasses = Array.from(new Set([...cleanExisting, cls.code]));
            db.staffOverrides[me.id] = {
              ...(db.staffOverrides[me.id] || {}),
              assignedClasses: updatedClasses,
            };
            updatedSelfSession = {
              ...session,
              assignedClasses: updatedClasses,
            };
          }
        }

        appendDbAuditLog(
          db,
          session,
          "ایجاد کلاس جدید",
          `کلاس ${cls.title} (پایه ${cls.grade}) ایجاد شد.`,
          "info",
          ip,
          { actorId: session.userId, category: "class", userAgent }
        );
        break;
      }

      case "update_class": {
        const allClasses = resolveClassesList(db);
        const target = allClasses.find((c) => c.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "کلاس یافت نشد." },
            { status: 404 }
          );
        }
        if (session.role === "teacher") {
          const me = resolveStaffList(db).find((s) => s.id === session.userId);
          const accessible = resolveAccessibleClassesForStaff(me, allClasses);
          if (!accessible.some((c) => c.id === target.id)) {
            return NextResponse.json(
              { ok: false, error: "شما فقط مجاز به ویرایش کلاس‌های خود هستید." },
              { status: 403 }
            );
          }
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
          ip,
          { actorId: session.userId, category: "class", userAgent }
        );
        break;
      }

      case "delete_class": {
        const allClasses = resolveClassesList(db);
        const target = allClasses.find((c) => c.id === data.id);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "کلاس یافت نشد." },
            { status: 404 }
          );
        }
        if (session.role === "teacher" && target.ownerId !== session.userId) {
          return NextResponse.json(
            { ok: false, error: "شما فقط می‌توانید کلاس‌هایی که خودتان ساخته‌اید حذف کنید." },
            { status: 403 }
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
          ip,
          { actorId: session.userId, category: "class", userAgent }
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
        const configuredPeriod = db.schoolSettings.periodSchedules?.find(
          (p) => p.id === data.period
        );
        const slotObj: ScheduleSlot = {
          id: data.id || `sch-${Date.now()}`,
          day: data.day,
          period: data.period,
          timeRange: configuredPeriod
            ? `${configuredPeriod.startTime} - ${configuredPeriod.endTime}`
            : PERIOD_TIME_MAP[data.period],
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
          ip,
          { actorId: session.userId, category: "class", userAgent }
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
          ip,
          { actorId: session.userId, category: "class", userAgent }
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
          ip,
          { actorId: session.userId, category: "class", userAgent }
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
          attendanceCheckIntervalMinutes:
            data.attendanceCheckIntervalMinutes ??
            db.schoolSettings.attendanceCheckIntervalMinutes ??
            10,
          minPresenceMinutes:
            data.minPresenceMinutes ??
            db.schoolSettings.minPresenceMinutes ??
            30,
          periodSchedules:
            data.periodSchedules ?? db.schoolSettings.periodSchedules,
        };
        appendDbAuditLog(
          db,
          session,
          "بروزرسانی تنظیمات مدرسه",
          `تنظیمات عمومی سامانه و زمان‌بندی زنگ‌ها (${db.schoolSettings.schoolName}) ذخیره شد.`,
          "info",
          ip,
          { actorId: session.userId, category: "admin", userAgent }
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
          ip,
          {
            actorId: session.userId,
            targetUserId: data.targetUserId,
            category: data.category || "security",
            userAgent,
          }
        );
        break;
      }

      case "clear_audit": {
        db.auditLogs = [];
        break;
      }

      case "update_role_permissions": {
        db.rolePermissions = {
          admin: Array.from(new Set(data.rolePermissions.admin)) as PermissionKey[],
          deputy: Array.from(new Set(data.rolePermissions.deputy)) as PermissionKey[],
          teacher: Array.from(new Set(data.rolePermissions.teacher)) as PermissionKey[],
          student: Array.from(new Set(data.rolePermissions.student)) as PermissionKey[],
        };
        appendDbAuditLog(
          db,
          session,
          "بروزرسانی ماتریس نقش‌ها و دسترسی‌ها",
          "تنظیمات دسترسی نقش‌های کاربری توسط مدیر کل بروزرسانی شد.",
          "warning",
          ip,
          { actorId: session.userId, category: "security", userAgent }
        );
        break;
      }

      case "add_class_member": {
        const cls = resolveClassesList(db).find((c) => c.id === data.classId);
        if (!cls) {
          return NextResponse.json(
            { ok: false, error: "کلاس مورد نظر یافت نشد." },
            { status: 404 }
          );
        }
        if (data.memberType === "student") {
          const target = resolveStudentsList(db).find(
            (s) => s.id === data.memberId
          );
          if (!target) {
            return NextResponse.json(
              { ok: false, error: "دانش‌آموز یافت نشد." },
              { status: 404 }
            );
          }
          const prev = db.studentOverrides[data.memberId] || {};
          db.studentOverrides[data.memberId] = {
            ...prev,
            classId: cls.id,
            classCode: cls.code,
            className: cls.title,
            grade: cls.grade,
          };
          appendDbAuditLog(
            db,
            session,
            "افزودن دانش‌آموز به کلاس",
            `«${target.name}» به کلاس ${cls.code} اضافه شد.`,
            "info",
            ip,
            { actorId: session.userId, targetUserId: target.id, category: "class", userAgent }
          );
        } else {
          const target = resolveStaffList(db).find(
            (m) => m.id === data.memberId
          );
          if (!target) {
            return NextResponse.json(
              { ok: false, error: "دبیر یافت نشد." },
              { status: 404 }
            );
          }
          const currentClasses = target.assignedClasses.filter(
            (c) => c !== "همه" && c !== "همه کلاس‌ها" && !/^\d+\s*کلاس$/.test(c) && c !== "کادر"
          );
          const updatedClasses = currentClasses.includes(cls.code)
            ? currentClasses
            : [...currentClasses, cls.code];
          const prev = db.staffOverrides[data.memberId] || {};
          db.staffOverrides[data.memberId] = {
            ...prev,
            assignedClasses: updatedClasses,
          };
          appendDbAuditLog(
            db,
            session,
            "افزودن دبیر به کلاس",
            `«${target.name}» به کلاس ${cls.code} اختصاص داده شد.`,
            "info",
            ip,
            { actorId: session.userId, targetUserId: target.id, category: "class", userAgent }
          );
        }
        break;
      }

      case "remove_class_member": {
        const cls = resolveClassesList(db).find((c) => c.id === data.classId);
        if (!cls) {
          return NextResponse.json(
            { ok: false, error: "کلاس مورد نظر یافت نشد." },
            { status: 404 }
          );
        }
        if (data.memberType === "student") {
          const target = resolveStudentsList(db).find(
            (s) => s.id === data.memberId
          );
          if (!target) {
            return NextResponse.json(
              { ok: false, error: "دانش‌آموز یافت نشد." },
              { status: 404 }
            );
          }
          const prev = db.studentOverrides[data.memberId] || {};
          db.studentOverrides[data.memberId] = {
            ...prev,
            classId: "unassigned",
            classCode: "بدون کلاس",
            className: "بدون کلاس",
          };
          appendDbAuditLog(
            db,
            session,
            "حذف دانش‌آموز از کلاس",
            `«${target.name}» از کلاس ${cls.code} خارج شد.`,
            "warning",
            ip,
            { actorId: session.userId, targetUserId: target.id, category: "class", userAgent }
          );
        } else {
          const target = resolveStaffList(db).find(
            (m) => m.id === data.memberId
          );
          if (!target) {
            return NextResponse.json(
              { ok: false, error: "دبیر یافت نشد." },
              { status: 404 }
            );
          }
          const updatedClasses = target.assignedClasses.filter(
            (c) => c !== cls.code
          );
          const prev = db.staffOverrides[data.memberId] || {};
          db.staffOverrides[data.memberId] = {
            ...prev,
            assignedClasses: updatedClasses,
          };
          appendDbAuditLog(
            db,
            session,
            "حذف دبیر از کلاس",
            `«${target.name}» از کلاس ${cls.code} حذف شد.`,
            "warning",
            ip,
            { actorId: session.userId, targetUserId: target.id, category: "class", userAgent }
          );
        }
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
      exams: resolveExamsList(db),
      auditLogs: resolveAuditLogs(db),
      schoolSettings: db.schoolSettings,
      rolePermissions: resolveRolePermissions(db),
      maintenanceMode: resolveMaintenanceMode(db),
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
