import crypto from "crypto";
import { z } from "zod";

export type UserRole = "admin" | "deputy" | "teacher" | "student";

export interface SessionPayload {
  userId: string;
  name: string;
  role: UserRole;
  nationalId: string;
  classId?: string;
  classCode?: string;
  isSupervisor?: boolean;
  ghostMode?: boolean;
  issuedAt: number;
  expiresAt: number;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole | "system";
  action: string;
  ip: string;
  severity: "info" | "warning" | "critical";
  details: string;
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
  classId: z.string().min(1).max(32),
  sessionDate: z.string().min(4).max(32),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1).max(32),
        status: z.enum(["present", "absent_unexcused", "absent_excused", "late"]),
      })
    )
    .min(1)
    .max(100),
});

export const examSubmissionSchema = z.object({
  examId: z.string().min(1).max(32),
  studentId: z.string().min(1).max(32),
  answers: z.record(z.string(), z.number().int().min(0).max(10)),
  tabSwitchCount: z.number().int().min(0).max(100),
  durationSeconds: z.number().int().min(0).max(18000),
});
