import crypto from "crypto";
import { z } from "zod";

export type UserRole = "admin" | "deputy" | "teacher" | "student";
export type StreamQuality = "standard" | "high" | "ultra";
export type AuditCategory =
  | "auth"
  | "profile"
  | "exam"
  | "attendance"
  | "grade"
  | "security"
  | "admin"
  | "communication"
  | "class";

export interface SessionPayload {
  userId: string;
  name: string;
  role: UserRole;
  nationalId: string;
  classId?: string;
  classCode?: string;
  assignedClasses?: string[];
  streamQuality?: StreamQuality;
  isSupervisor?: boolean;
  ghostMode?: boolean;
  realAdminId?: string;
  realAdminName?: string;
  realAdminRole?: UserRole;
  realAdminNationalId?: string;
  issuedAt: number;
  expiresAt: number;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  isoTimestamp?: string;
  actor: string;
  actorId?: string;
  targetUserId?: string;
  role: UserRole | "system";
  category?: AuditCategory;
  action: string;
  ip: string;
  userAgent?: string;
  severity: "info" | "warning" | "critical";
  details: string;
  meta?: Record<string, unknown>;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET || "school-crm-dev-secret-change-in-production-2026";

export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (Date.now() > parsed.expiresAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sanitizeText(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .trim();
}

export type PermissionKey =
  | "create_class"
  | "edit_class"
  | "delete_class"
  | "manage_class_members"
  | "manage_teachers"
  | "manage_students"
  | "manage_announcements"
  | "manage_grades"
  | "manage_maintenance_mode"
  | "access_classroom";

export type RolePermissionsConfig = Record<UserRole, PermissionKey[]>;

export const PERMISSION_METADATA: {
  key: PermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: "create_class",
    label: "ایجاد کلاس",
    description: "امکان ساخت کلاس جدید حضوری یا اتاق کلاس آنلاین",
  },
  {
    key: "edit_class",
    label: "ویرایش کلاس",
    description: "امکان ویرایش مشخصات و تنظیمات کلاس‌ها",
  },
  {
    key: "delete_class",
    label: "حذف کلاس",
    description: "امکان حذف کلاس از فهرست مدرسه",
  },
  {
    key: "manage_class_members",
    label: "مدیریت اعضای کلاس",
    description: "افزودن و حذف دبیر و دانش‌آموز در هر کلاس",
  },
  {
    key: "manage_teachers",
    label: "مدیریت دبیران و کادر",
    description: "افزودن، ویرایش، حذف و مدیریت دبیران",
  },
  {
    key: "manage_students",
    label: "مدیریت دانش‌آموزان",
    description: "ثبت‌نام، ویرایش، حذف و مدیریت پرونده دانش‌آموزان",
  },
  {
    key: "manage_announcements",
    label: "مدیریت اطلاعیه‌ها و پیام همگانی",
    description: "ایجاد، ویرایش، حذف و ارسال نوتیفیکیشن اطلاعیه",
  },
  {
    key: "manage_grades",
    label: "ثبت و ویرایش نمرات کارنامه",
    description: "امکان ثبت دستی نمرات و مدیریت کارنامه کلاس‌های مجاز",
  },
  {
    key: "manage_maintenance_mode",
    label: "مدیریت حالت آپدیت / بروزرسانی",
    description: "فعال‌سازی بنر بروزرسانی سراسری و تایمر شمارش معکوس",
  },
  {
    key: "access_classroom",
    label: "ورود به کلاس آنلاین",
    description: "دسترسی به محیط کلاس آنلاین و ارتباط صوتی/تصویری",
  },
];

export const DEFAULT_GRANULAR_PERMISSIONS: RolePermissionsConfig = {
  admin: [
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
  ],
  deputy: [
    "create_class",
    "edit_class",
    "delete_class",
    "manage_class_members",
    "manage_students",
    "manage_announcements",
    "manage_grades",
    "access_classroom",
  ],
  teacher: ["create_class", "edit_class", "manage_grades", "access_classroom"],
  student: ["access_classroom"],
};

export function hasGranularPermission(
  role: UserRole,
  permission: PermissionKey,
  config?: Partial<RolePermissionsConfig> | null
): boolean {
  const list = config?.[role] ?? DEFAULT_GRANULAR_PERMISSIONS[role] ?? [];
  return list.includes(permission);
}

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin: [
    "manage_staff",
    "manage_classes",
    "manage_schedule",
    "take_attendance",
    "host_online_class",
    "manage_exams",
    "issue_report_cards",
    "view_security_audit",
    "manage_finance",
  ],
  deputy: [
    "manage_classes",
    "manage_schedule",
    "take_attendance",
    "issue_report_cards",
    "view_security_audit",
  ],
  teacher: [
    "take_attendance",
    "host_online_class",
    "manage_exams",
    "grade_students",
  ],
  student: ["join_online_class", "take_exam", "view_own_report_card"],
};

export function hasPermission(role: UserRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const attendanceSubmissionSchema = z.object({
  classId: z.string().min(1).max(60),
  classCode: z.string().max(40).optional(),
  sessionDate: z.string().min(4).max(32),
  period: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(1),
  subject: z.string().max(100).optional(),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1).max(60),
        status: z.enum(["present", "absent_unexcused", "absent_excused", "late"]),
        lateMinutes: z.number().int().min(0).max(240).optional(),
        note: z.string().max(250).optional(),
      })
    )
    .min(1)
    .max(150),
});

export const examSubmissionSchema = z.object({
  examId: z.string().min(1).max(60),
  studentId: z.string().min(1).max(60),
  answers: z.record(z.string(), z.number().int().min(0).max(10)),
  tabSwitchCount: z.number().int().min(0).max(100),
  durationSeconds: z.number().int().min(0).max(18000),
});
