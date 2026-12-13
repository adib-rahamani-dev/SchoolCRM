import fs from "fs/promises";
import path from "path";
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_MAINTENANCE_MODE,
  DEFAULT_SCHOOL_SETTINGS,
  type AssignmentItem,
  type AttendanceStatus,
  type BroadcastMessage,
  type DirectLetter,
  type ExamTelemetryEvent,
  type FeatureFlags,
  type MaintenanceModeConfig,
  type OnlineExam,
  type OnlineRoomMeta,
  type RoomChatMessage,
  type ScheduleSlot,
  type SchoolClass,
  type SchoolSettings,
  type StaffMember,
  type Student,
} from "@/types/crm";
import {
  DEFAULT_GRANULAR_PERMISSIONS,
  markSessionRevokedInCache,
  syncRevokedSessionsCache,
  type AuditEvent,
  type RolePermissionsConfig,
} from "@/lib/security";
import {
  DEFAULT_AI_AGENT_CONFIG,
  type AiAgentConfig,
  type AiChatMessage,
  type AiCounselingPlan,
  type AiPendingAction,
  type AiQueuedMessage,
  type AiStudySession,
  type MuseHealthState,
  type ExamAutosaveState,
  type QuestionBankItem,
  type ReportCardShare,
  type StudentDossier,
  type SupportTicket,
  type TuitionPayment,
  type TuitionPlan,
} from "@/types/platform";

export type { SchoolSettings };

export interface StoredExamResult {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentId: string;
  studentName?: string;
  classCode?: string;
  className?: string;
  earnedPoints: number;
  totalPoints: number;
  durationSeconds?: number;
  mcqAnswers?: Record<string, number>;
  essayAnswers?: Record<string, string>;
  uploadedFiles?: Record<
    string,
    { fileName: string; sizeKb: number; dataUrl?: string }
  >;
  tabSwitchCount?: number;
  fullscreenExitCount?: number;
  proctorSnapshots?: { capturedAt: string; dataUrl: string }[];
  telemetryLogs?: ExamTelemetryEvent[];
  deviceInfo?: string;
  ip?: string;
  teacherFeedback?: string;
  flaggedForReview?: boolean;
  gradingStatus?: "auto_graded" | "pending_manual" | "graded";
  submittedAt: string;
}

export interface ExamAttemptSession {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  classCode: string;
  startedAt: string;
  lastHeartbeatAt: string;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  status: "in_progress" | "submitted";
  ip: string;
}

export interface ManualAttendanceEntry {
  studentId: string;
  studentName?: string;
  status: AttendanceStatus;
  lateMinutes?: number;
  note?: string;
}

export interface ManualAttendanceSheet {
  id: string;
  classId: string;
  classCode: string;
  sessionDate: string; // YYYY-MM-DD Tehran
  persianDate: string;
  period: 1 | 2 | 3 | 4;
  subject?: string;
  recordedById: string;
  recordedByName: string;
  records: ManualAttendanceEntry[];
  updatedAt: string;
}

export interface ParentAlertRecord {
  id: string;
  studentId: string;
  studentName: string;
  parentPhone: string;
  reason: string;
  sentAt: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  targetClass: string;
  priority?: "normal" | "urgent";
  author: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SubjectDefinition {
  id: string;
  title: string;
  code: string;
  coefficient: number;
  grade: string;
  teacherName: string;
}

export interface StudentSubjectScore {
  studentId: string;
  subjectId: string;
  subjectTitle: string;
  coefficient: number;
  midterm: number;
  finalExam: number;
  continuous: number;
  total: number;
  term?: "term1" | "term2" | "final";
  note?: string;
  gradedBy?: string;
  updatedAt?: string;
}

export interface SmsConfig {
  provider: "disabled" | "kavenegar" | "melipayamak";
  senderNumber: string;
  apiKeySet: boolean;
}

export interface SchoolDbData {
  customExams: OnlineExam[];
  examOverrides?: Record<string, Partial<OnlineExam>>;
  deletedExamIds?: string[];
  examResults: StoredExamResult[];
  examAttemptSessions?: ExamAttemptSession[];
  manualAttendanceSheets?: ManualAttendanceSheet[];
  parentAlerts: ParentAlertRecord[];
  announcements: AnnouncementRecord[];
  broadcastMessages: BroadcastMessage[];
  directLetters: DirectLetter[];
  roomChats: Record<string, RoomChatMessage[]>;
  roomPins: Record<string, RoomChatMessage>;
  subjects: SubjectDefinition[];
  studentScores: StudentSubjectScore[];
  plainPasswords: Record<string, string>;
  passwordHashes: Record<string, string>;
  smsConfig: SmsConfig;
  staffOverrides: Record<string, Partial<StaffMember>>;
  customStaff: StaffMember[];
  deletedStaffIds: string[];
  studentOverrides: Record<string, Partial<Student>>;
  customStudents: Student[];
  deletedStudentIds: string[];
  classOverrides: Record<string, Partial<SchoolClass>>;
  customClasses: SchoolClass[];
  deletedClassIds: string[];
  scheduleSlots: ScheduleSlot[] | null;
  assignments: AssignmentItem[] | null;
  auditLogs: AuditEvent[] | null;
  schoolSettings: SchoolSettings;
  featureFlags?: FeatureFlags;
  rolePermissions?: RolePermissionsConfig;
  maintenanceMode?: MaintenanceModeConfig;
  onlineRoomMeta?: Record<string, OnlineRoomMeta>;
  deletedHamyarRoomIds?: string[];
  supervisorProfile?: { name: string };
  schemaVersion?: number;
  aiAgentConfig?: AiAgentConfig;
  aiChatHistories?: Record<string, AiChatMessage[]>;
  aiMessageQueue?: AiQueuedMessage[];
  museHealth?: MuseHealthState;
  aiPendingActions?: Record<string, AiPendingAction>;
  aiCounselingPlans?: AiCounselingPlan[];
  aiStudySessions?: AiStudySession[];
  questionBank?: QuestionBankItem[];
  examAutosaves?: Record<string, ExamAutosaveState>;
  reportCardShares?: ReportCardShare[];
  tuitionPlans?: TuitionPlan[];
  tuitionPayments?: TuitionPayment[];
  studentDossiers?: Record<string, StudentDossier>;
  tickets?: SupportTicket[];
  revokedSessions?: { jti: string; expiresAt: number }[];
}

const DEFAULT_SUBJECTS: SubjectDefinition[] = [
  { id: "sub-1", title: "ریاضی ۱", code: "MATH-1", coefficient: 4, grade: "دهم", teacherName: "محمدرضا جليلوند (رياضي)" },
  { id: "sub-2", title: "فیزیک ۱", code: "PHYS-1", coefficient: 3, grade: "دهم", teacherName: "حسن آقاجاني" },
  { id: "sub-3", title: "ادبیات فارسی", code: "PERS-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "ابوالفضل رحماني(ادبيات)" },
  { id: "sub-4", title: "زیست‌شناسی", code: "BIO-1", coefficient: 3, grade: "همه پایه‌ها", teacherName: "اميررضا رحماني(زيست)" },
  { id: "sub-5", title: "زبان انگلیسی", code: "ENG-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "محمد طاهرخاني(زبان)" },
];

const resolvedDbPath =
  process.env.SCHOOL_DB_PATH && process.env.SCHOOL_DB_PATH.trim().length > 0
    ? path.resolve(process.env.SCHOOL_DB_PATH.trim())
    : path.resolve(process.cwd(), ".data", "school-db.json");

export const DB_FILE = resolvedDbPath;
export const DATA_DIR = path.dirname(DB_FILE);

const globalForDb = globalThis as typeof globalThis & {
  __schoolDbPathLogged?: boolean;
};
if (!globalForDb.__schoolDbPathLogged) {
  globalForDb.__schoolDbPathLogged = true;
  console.info(`[SchoolCRM DB] Resolved DB_FILE path: ${DB_FILE}`);
}

export function createDefaultDb(): SchoolDbData {
  return {
    customExams: [],
    examOverrides: {},
    deletedExamIds: [],
    examResults: [],
    examAttemptSessions: [],
    manualAttendanceSheets: [],
    parentAlerts: [],
    announcements: [],
    broadcastMessages: [],
    directLetters: [],
    roomChats: {},
    roomPins: {},
    subjects: DEFAULT_SUBJECTS,
    studentScores: [],
    plainPasswords: {},
    passwordHashes: {},
    smsConfig: {
      provider: "disabled",
      senderNumber: "",
      apiKeySet: Boolean(process.env.SMS_API_KEY),
    },
    staffOverrides: {},
    customStaff: [],
    deletedStaffIds: [],
    studentOverrides: {},
    customStudents: [],
    deletedStudentIds: [],
    classOverrides: {},
    customClasses: [],
    deletedClassIds: [],
    scheduleSlots: null,
    assignments: null,
    auditLogs: null,
    schoolSettings: { ...DEFAULT_SCHOOL_SETTINGS },
    featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    rolePermissions: { ...DEFAULT_GRANULAR_PERMISSIONS },
    maintenanceMode: { ...DEFAULT_MAINTENANCE_MODE },
    onlineRoomMeta: {},
    deletedHamyarRoomIds: [],
    supervisorProfile: undefined,
    schemaVersion: 2,
    aiAgentConfig: { ...DEFAULT_AI_AGENT_CONFIG },
    aiChatHistories: {},
    aiMessageQueue: [],
    aiCounselingPlans: [],
    aiStudySessions: [],
    questionBank: [],
    examAutosaves: {},
    reportCardShares: [],
    tuitionPlans: [],
    tuitionPayments: [],
    studentDossiers: {},
    tickets: [],
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Hydrates a parsed DB object by preserving all existing arrays/records and
 * only filling in missing top-level keys introduced in newer schema versions.
 */
export function hydrateDb(parsed: Partial<SchoolDbData>): SchoolDbData {
  return {
    ...parsed,
    customExams: Array.isArray(parsed.customExams) ? parsed.customExams : [],
    examOverrides: isPlainObject(parsed.examOverrides)
      ? parsed.examOverrides
      : {},
    deletedExamIds: Array.isArray(parsed.deletedExamIds)
      ? parsed.deletedExamIds
      : [],
    examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
    examAttemptSessions: Array.isArray(parsed.examAttemptSessions)
      ? parsed.examAttemptSessions
      : [],
    manualAttendanceSheets: Array.isArray(parsed.manualAttendanceSheets)
      ? parsed.manualAttendanceSheets
      : [],
    parentAlerts: Array.isArray(parsed.parentAlerts) ? parsed.parentAlerts : [],
    announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
    broadcastMessages: Array.isArray(parsed.broadcastMessages)
      ? parsed.broadcastMessages
      : [],
    directLetters: Array.isArray(parsed.directLetters)
      ? parsed.directLetters
      : [],
    roomChats: isPlainObject(parsed.roomChats) ? parsed.roomChats : {},
    roomPins: isPlainObject(parsed.roomPins) ? parsed.roomPins : {},
    subjects: Array.isArray(parsed.subjects)
      ? parsed.subjects
      : DEFAULT_SUBJECTS,
    studentScores: Array.isArray(parsed.studentScores)
      ? parsed.studentScores
      : [],
    plainPasswords: isPlainObject(parsed.plainPasswords)
      ? parsed.plainPasswords
      : {},
    passwordHashes: isPlainObject(parsed.passwordHashes)
      ? parsed.passwordHashes
      : {},
    smsConfig: parsed.smsConfig ?? {
      provider: "disabled",
      senderNumber: "",
      apiKeySet: Boolean(process.env.SMS_API_KEY),
    },
    staffOverrides: isPlainObject(parsed.staffOverrides)
      ? parsed.staffOverrides
      : {},
    customStaff: Array.isArray(parsed.customStaff) ? parsed.customStaff : [],
    deletedStaffIds: Array.isArray(parsed.deletedStaffIds)
      ? parsed.deletedStaffIds
      : [],
    studentOverrides: isPlainObject(parsed.studentOverrides)
      ? parsed.studentOverrides
      : {},
    customStudents: Array.isArray(parsed.customStudents)
      ? parsed.customStudents
      : [],
    deletedStudentIds: Array.isArray(parsed.deletedStudentIds)
      ? parsed.deletedStudentIds
      : [],
    classOverrides: isPlainObject(parsed.classOverrides)
      ? parsed.classOverrides
      : {},
    customClasses: Array.isArray(parsed.customClasses)
      ? parsed.customClasses
      : [],
    deletedClassIds: Array.isArray(parsed.deletedClassIds)
      ? parsed.deletedClassIds
      : [],
    scheduleSlots: Array.isArray(parsed.scheduleSlots)
      ? parsed.scheduleSlots
      : null,
    assignments: Array.isArray(parsed.assignments)
      ? parsed.assignments
      : null,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : null,
    schoolSettings: {
      ...DEFAULT_SCHOOL_SETTINGS,
      ...(isPlainObject(parsed.schoolSettings) ? parsed.schoolSettings : {}),
    },
    featureFlags: {
      ...DEFAULT_FEATURE_FLAGS,
      ...(isPlainObject(parsed.featureFlags) ? parsed.featureFlags : {}),
    },
    rolePermissions: {
      ...DEFAULT_GRANULAR_PERMISSIONS,
      ...(isPlainObject(parsed.rolePermissions) ? parsed.rolePermissions : {}),
    },
    maintenanceMode: {
      ...DEFAULT_MAINTENANCE_MODE,
      ...(isPlainObject(parsed.maintenanceMode) ? parsed.maintenanceMode : {}),
    },
    onlineRoomMeta: isPlainObject(parsed.onlineRoomMeta)
      ? parsed.onlineRoomMeta
      : {},
    deletedHamyarRoomIds: Array.isArray(parsed.deletedHamyarRoomIds)
      ? parsed.deletedHamyarRoomIds
      : [],
    supervisorProfile: isPlainObject(parsed.supervisorProfile)
      ? parsed.supervisorProfile
      : undefined,
    schemaVersion:
      typeof parsed.schemaVersion === "number" ? parsed.schemaVersion : 2,
    aiAgentConfig: {
      ...DEFAULT_AI_AGENT_CONFIG,
      ...(isPlainObject(parsed.aiAgentConfig) ? parsed.aiAgentConfig : {}),
      mode:
        isPlainObject(parsed.aiAgentConfig) && parsed.aiAgentConfig.mode
          ? parsed.aiAgentConfig.mode
          : isPlainObject(parsed.aiAgentConfig) &&
            typeof parsed.aiAgentConfig.agentApiKey === "string" &&
            parsed.aiAgentConfig.agentApiKey.trim().length > 0
          ? "external_llm"
          : "muse_queue",
    },
    aiChatHistories: isPlainObject(parsed.aiChatHistories)
      ? parsed.aiChatHistories
      : {},
    aiMessageQueue: Array.isArray(parsed.aiMessageQueue)
      ? parsed.aiMessageQueue
      : [],
    museHealth: isPlainObject(parsed.museHealth)
      ? (parsed.museHealth as unknown as MuseHealthState)
      : undefined,
    aiCounselingPlans: Array.isArray(parsed.aiCounselingPlans)
      ? parsed.aiCounselingPlans
      : [],
    aiStudySessions: Array.isArray(parsed.aiStudySessions)
      ? parsed.aiStudySessions
      : [],
    questionBank: Array.isArray(parsed.questionBank) ? parsed.questionBank : [],
    examAutosaves: isPlainObject(parsed.examAutosaves)
      ? parsed.examAutosaves
      : {},
    reportCardShares: Array.isArray(parsed.reportCardShares)
      ? parsed.reportCardShares
      : [],
    tuitionPlans: Array.isArray(parsed.tuitionPlans) ? parsed.tuitionPlans : [],
    tuitionPayments: Array.isArray(parsed.tuitionPayments)
      ? parsed.tuitionPayments
      : [],
    studentDossiers: isPlainObject(parsed.studentDossiers)
      ? parsed.studentDossiers
      : {},
    tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
  };
}

async function quarantineCorruptDbFile(rawContent?: string): Promise<string | null> {
  try {
    const backupDir = path.join(DATA_DIR, "backups");
    await fs.mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const corruptPath = path.join(backupDir, `corrupt-${stamp}.json`);
    try {
      await fs.copyFile(DB_FILE, corruptPath);
    } catch {
      if (typeof rawContent === "string") {
        await fs.writeFile(corruptPath, rawContent, "utf8");
      } else {
        return null;
      }
    }
    return corruptPath;
  } catch {
    return null;
  }
}

async function loadLatestValidBackup(): Promise<{
  data: SchoolDbData;
  backupPath: string;
} | null> {
  try {
    const backupDir = path.join(DATA_DIR, "backups");
    const entries = await fs.readdir(backupDir);
    const candidates = entries
      .filter((f) => f.endsWith(".json") && !f.startsWith("corrupt-"))
      .sort()
      .reverse();

    for (const fileName of candidates) {
      const candidatePath = path.join(backupDir, fileName);
      try {
        const raw = await fs.readFile(candidatePath, "utf8");
        const parsed = JSON.parse(raw) as unknown;
        if (isPlainObject(parsed)) {
          return {
            data: hydrateDb(parsed as Partial<SchoolDbData>),
            backupPath: candidatePath,
          };
        }
      } catch {
        // Try next older backup
      }
    }
    return null;
  } catch {
    return null;
  }
}

let cachedDb: SchoolDbData | null = null;
let cachedMtimeMs = 0;
let lastStatCheckMs = 0;

export async function readSchoolDb(): Promise<SchoolDbData> {
  const now = Date.now();
  if (cachedDb && now - lastStatCheckMs < 1500) {
    return cachedDb;
  }
  if (cachedDb) {
    try {
      const st = await fs.stat(DB_FILE);
      lastStatCheckMs = Date.now();
      if (st.mtimeMs === cachedMtimeMs) {
        return cachedDb;
      }
    } catch {
      // Fall through to full read & recovery
    }
  }

  let raw: string | undefined;
  try {
    raw = await fs.readFile(DB_FILE, "utf8");
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr?.code === "ENOENT") {
      const initialDb = createDefaultDb();
      await writeSchoolDb(initialDb);
      return initialDb;
    }
    const corruptCopy = await quarantineCorruptDbFile();
    const recovered = await loadLatestValidBackup();
    if (recovered) {
      console.error(
        `[SchoolCRM DB] Failed to read ${DB_FILE} (${nodeErr?.code || "READ_ERROR"}). Quarantined to ${corruptCopy ?? "N/A"} and recovered from backup ${recovered.backupPath}.`
      );
      return recovered.data;
    }
    throw new Error(
      `Failed to read school database at ${DB_FILE} (${nodeErr?.code || nodeErr?.message || "unknown error"}) and no valid backup was found in ${path.join(DATA_DIR, "backups")}.`
    );
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      throw new Error("Database JSON root must be a plain object.");
    }
    const typedParsed = parsed as Partial<SchoolDbData>;
    syncRevokedSessionsCache(typedParsed.revokedSessions);
    if (typedParsed.schemaVersion !== 2) {
      void createRollingBackup(raw);
    }
    const hydrated = hydrateDb(typedParsed);
    try {
      const st = await fs.stat(DB_FILE);
      cachedMtimeMs = st.mtimeMs;
    } catch {
      cachedMtimeMs = 0;
    }
    cachedDb = hydrated;
    lastStatCheckMs = Date.now();
    return hydrated;
  } catch (parseErr) {
    const corruptCopy = await quarantineCorruptDbFile(raw);
    const recovered = await loadLatestValidBackup();
    if (recovered) {
      console.error(
        `[SchoolCRM DB] Corrupt JSON/schema in ${DB_FILE}. Copied to ${corruptCopy ?? "N/A"} and recovered from backup ${recovered.backupPath}.`
      );
      return recovered.data;
    }
    const reason =
      parseErr instanceof Error ? parseErr.message : "Invalid JSON/schema";
    throw new Error(
      `School database at ${DB_FILE} is unreadable or corrupt (${reason}). Quarantined copy: ${corruptCopy ?? "failed to copy"}. No valid backup exists in ${path.join(DATA_DIR, "backups")}.`
    );
  }
}

export async function createRollingBackup(rawContent: string): Promise<void> {
  try {
    const backupDir = path.join(DATA_DIR, "backups");
    await fs.mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = path.join(backupDir, `school-db.backup.${stamp}.json`);
    await fs.writeFile(backupPath, rawContent, "utf8");
    const files = (await fs.readdir(backupDir))
      .filter((f) => f.startsWith("school-db.backup.") && f.endsWith(".json"))
      .sort();
    if (files.length > 5) {
      const toDelete = files.slice(0, files.length - 5);
      await Promise.all(
        toDelete.map((f) => fs.unlink(path.join(backupDir, f)).catch(() => {}))
      );
    }
  } catch {
    // Non-fatal if backup dir cannot be written
  }
}

let writeQueue: Promise<void> = Promise.resolve();

export async function writeSchoolDb(data: SchoolDbData): Promise<void> {
  const next = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const now = Date.now();
    const activeRevoked = (data.revokedSessions ?? []).filter(
      (r) => r.jti && typeof r.expiresAt === "number" && r.expiresAt > now
    );
    syncRevokedSessionsCache(activeRevoked);
    const payload = JSON.stringify(
      {
        ...data,
        ...(activeRevoked.length > 0 ? { revokedSessions: activeRevoked } : {}),
        schemaVersion: data.schemaVersion ?? 2,
      },
      null,
      2
    );
    const tmpFile = `${DB_FILE}.tmp.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tmpFile, payload, "utf8");
    await fs.rename(tmpFile, DB_FILE);
    const hydrated = hydrateDb({
      ...data,
      ...(activeRevoked.length > 0 ? { revokedSessions: activeRevoked } : {}),
      schemaVersion: data.schemaVersion ?? 2,
    });
    try {
      const st = await fs.stat(DB_FILE);
      cachedMtimeMs = st.mtimeMs;
    } catch {
      cachedMtimeMs = Date.now();
    }
    cachedDb = hydrated;
    lastStatCheckMs = Date.now();
  });
  writeQueue = next.catch(() => {});
  return next;
}

export async function revokeSessionInDb(
  jti: string,
  expiresAt: number
): Promise<void> {
  if (!jti || expiresAt <= Date.now()) return;
  markSessionRevokedInCache(jti, expiresAt);
  const db = await readSchoolDb();
  const now = Date.now();
  const list = (db.revokedSessions ?? []).filter(
    (r) => r.jti !== jti && r.expiresAt > now
  );
  list.push({ jti, expiresAt });
  db.revokedSessions = list.slice(-500);
  await writeSchoolDb(db);
}

export async function appendAuditLog(entry: {
  actorId: string;
  actor: string;
  role: AuditEvent["role"];
  category: AuditEvent["category"];
  action: string;
  targetUserId?: string;
  ip: string;
  userAgent?: string;
  severity?: AuditEvent["severity"];
  details: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const db = await readSchoolDb();
  const tehranTime = new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });
  const event: AuditEvent = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: tehranTime,
    isoTimestamp: new Date().toISOString(),
    actor: entry.actor,
    actorId: entry.actorId,
    targetUserId: entry.targetUserId,
    role: entry.role,
    category: entry.category,
    action: entry.action,
    ip: entry.ip,
    userAgent: entry.userAgent,
    severity: entry.severity ?? "info",
    details: entry.details,
    ...(entry.meta ? { meta: entry.meta } : {}),
  };
  db.auditLogs = [event, ...(db.auditLogs ?? [])].slice(0, 1000);
  await writeSchoolDb(db);
}
