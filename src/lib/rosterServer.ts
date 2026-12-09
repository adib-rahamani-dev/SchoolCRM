import {
  ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
  ONLINE_EXAMS,
  SCHEDULE_SLOTS,
  SCHOOL_CLASSES,
  STAFF_MEMBERS,
  STUDENTS,
} from "@/data/mockData";
import type { SchoolDbData } from "@/lib/db";
import {
  DEFAULT_GRANULAR_PERMISSIONS,
  hasGranularPermission,
  verifySessionToken,
  type AuditCategory,
  type AuditEvent,
  type PermissionKey,
  type RolePermissionsConfig,
  type SessionPayload,
  type UserRole,
} from "@/lib/security";
import {
  DEFAULT_MAINTENANCE_MODE,
  type AssignmentItem,
  type MaintenanceModeConfig,
  type OnlineExam,
  type ScheduleSlot,
  type SchoolClass,
  type StaffMember,
  type Student,
} from "@/types/crm";

export function getSessionFromRequest(request: Request): SessionPayload | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/schoolcrm_session=([^;]+)/);
  if (!match?.[1]) return null;
  return verifySessionToken(decodeURIComponent(match[1]));
}

export function getClientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "127.0.0.1";
  return request.headers.get("x-real-ip") || "127.0.0.1";
}

export function getUserAgentFromRequest(request: Request): string {
  return (request.headers.get("user-agent") || "").slice(0, 120);
}

export function cleanPlainText(value: string): string {
  return value.replace(/[<>]/g, "").trim();
}

export function resolveStaffList(db: SchoolDbData): StaffMember[] {
  const deleted = new Set(db.deletedStaffIds);
  const merged = [...db.customStaff, ...STAFF_MEMBERS]
    .filter((m) => !deleted.has(m.id))
    .map((m) => {
      const ov = db.staffOverrides[m.id];
      return ov ? { ...m, ...ov, id: m.id } : m;
    });
  return merged;
}

export function resolveStudentsList(db: SchoolDbData): Student[] {
  const deleted = new Set(db.deletedStudentIds);
  const merged = [...db.customStudents, ...STUDENTS]
    .filter((s) => !deleted.has(s.id))
    .map((s) => {
      const ov = db.studentOverrides[s.id];
      return ov ? { ...s, ...ov, id: s.id } : s;
    });
  return merged;
}

export function resolveClassesList(db: SchoolDbData): SchoolClass[] {
  const deleted = new Set(db.deletedClassIds);
  const merged = [...db.customClasses, ...SCHOOL_CLASSES]
    .filter((c) => !deleted.has(c.id))
    .map((c) => {
      const ov = db.classOverrides[c.id];
      return ov ? { ...c, ...ov, id: c.id } : c;
    });
  return merged;
}

/** Resolves which classes a staff member (especially teacher) owns/can access */
export function resolveAccessibleClassesForStaff(
  staffMember: Pick<StaffMember, "id" | "name" | "role" | "assignedClasses"> | null | undefined,
  allClasses: SchoolClass[]
): SchoolClass[] {
  if (!staffMember) return [];
  if (staffMember.role === "admin" || staffMember.role === "deputy") {
    return allClasses;
  }
  const assigned = staffMember.assignedClasses || [];
  if (
    assigned.some(
      (c) => c === "همه" || c === "همه کلاس‌ها" || c === "*"
    )
  ) {
    return allClasses;
  }
  const normalizedCodes = new Set(assigned.map((c) => c.trim().toLowerCase()));
  return allClasses.filter(
    (cls) =>
      cls.ownerId === staffMember.id ||
      cls.homeroomTeacher === staffMember.name ||
      normalizedCodes.has(cls.code.toLowerCase()) ||
      normalizedCodes.has(cls.title.toLowerCase())
  );
}

export function computeEffectiveExamStatus(
  exam: OnlineExam,
  nowMs = Date.now()
): "active" | "upcoming" | "completed" {
  if (exam.status === "completed") return "completed";
  if (exam.startsAt) {
    const startMs = new Date(exam.startsAt).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return "upcoming";
  }
  if (exam.endsAt) {
    const endMs = new Date(exam.endsAt).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return "completed";
  }
  return exam.status;
}

export function resolveExamsList(db: SchoolDbData): OnlineExam[] {
  const deleted = new Set(db.deletedExamIds || []);
  const overrides = db.examOverrides || {};
  const merged = [...db.customExams, ...ONLINE_EXAMS]
    .filter((ex) => !deleted.has(ex.id))
    .map((ex) => {
      const ov = overrides[ex.id];
      const combined = ov ? { ...ex, ...ov, id: ex.id } : ex;
      const effectiveStatus = computeEffectiveExamStatus(combined);
      const count = db.examResults.filter((r) => r.examId === combined.id).length;
      return {
        ...combined,
        status: effectiveStatus,
        participantsCount: Math.max(combined.participantsCount || 0, count),
      };
    });
  return merged;
}

export function resolveScheduleSlots(db: SchoolDbData): ScheduleSlot[] {
  return db.scheduleSlots ?? SCHEDULE_SLOTS;
}

export function resolveAssignments(db: SchoolDbData): AssignmentItem[] {
  return db.assignments ?? ASSIGNMENTS;
}

export function resolveAuditLogs(db: SchoolDbData): AuditEvent[] {
  return db.auditLogs ?? INITIAL_AUDIT_LOGS;
}

export function resolveRolePermissions(db: SchoolDbData): RolePermissionsConfig {
  return {
    admin: db.rolePermissions?.admin ?? DEFAULT_GRANULAR_PERMISSIONS.admin,
    deputy: db.rolePermissions?.deputy ?? DEFAULT_GRANULAR_PERMISSIONS.deputy,
    teacher: db.rolePermissions?.teacher ?? DEFAULT_GRANULAR_PERMISSIONS.teacher,
    student: db.rolePermissions?.student ?? DEFAULT_GRANULAR_PERMISSIONS.student,
  };
}

export function hasDbPermission(
  db: SchoolDbData,
  role: UserRole,
  permission: PermissionKey
): boolean {
  return hasGranularPermission(role, permission, resolveRolePermissions(db));
}

export function resolveMaintenanceMode(db: SchoolDbData): MaintenanceModeConfig {
  return {
    ...DEFAULT_MAINTENANCE_MODE,
    ...(db.maintenanceMode || {}),
  };
}

export function appendDbAuditLog(
  db: SchoolDbData,
  session: SessionPayload | null,
  action: string,
  details: string,
  severity: "info" | "warning" | "critical" = "info",
  ip = "127.0.0.1",
  meta?: {
    actorId?: string;
    actorName?: string;
    actorRole?: UserRole | "system";
    targetUserId?: string;
    category?: AuditCategory;
    userAgent?: string;
  }
): void {
  if (session?.isSupervisor || session?.ghostMode) return;
  const now = new Date();
  const nowStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);

  const existing = resolveAuditLogs(db);
  const entry: AuditEvent = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowStr,
    isoTimestamp: now.toISOString(),
    actor: meta?.actorName || session?.name || "سیستم",
    actorId: meta?.actorId || session?.userId,
    targetUserId: meta?.targetUserId,
    role: meta?.actorRole || session?.role || "system",
    category: meta?.category || "admin",
    action,
    ip,
    userAgent: meta?.userAgent,
    severity,
    details,
  };
  db.auditLogs = [entry, ...existing].slice(0, 1000);
}
