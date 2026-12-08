import {
  ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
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
  ip = "127.0.0.1"
): void {
  if (session?.isSupervisor || session?.ghostMode) return;
  const nowStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const existing = resolveAuditLogs(db);
  const entry: AuditEvent = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowStr,
    actor: session?.name || "سیستم",
    role: session?.role || "system",
    action,
    ip,
    severity,
    details,
  };
  db.auditLogs = [entry, ...existing].slice(0, 200);
}
