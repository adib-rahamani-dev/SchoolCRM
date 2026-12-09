import fs from "fs/promises";
import path from "path";
import {
  DEFAULT_MAINTENANCE_MODE,
  DEFAULT_SCHOOL_SETTINGS,
  type AssignmentItem,
  type AttendanceStatus,
  type BroadcastMessage,
  type DirectLetter,
  type ExamTelemetryEvent,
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
  type AuditEvent,
  type RolePermissionsConfig,
} from "@/lib/security";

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
  rolePermissions?: RolePermissionsConfig;
  maintenanceMode?: MaintenanceModeConfig;
  onlineRoomMeta?: Record<string, OnlineRoomMeta>;
  deletedHamyarRoomIds?: string[];
  supervisorProfile?: { name: string };
}

const DEFAULT_SUBJECTS: SubjectDefinition[] = [
  { id: "sub-1", title: "ریاضی ۱", code: "MATH-1", coefficient: 4, grade: "دهم", teacherName: "محمدرضا جليلوند (رياضي)" },
  { id: "sub-2", title: "فیزیک ۱", code: "PHYS-1", coefficient: 3, grade: "دهم", teacherName: "حسن آقاجاني" },
  { id: "sub-3", title: "ادبیات فارسی", code: "PERS-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "ابوالفضل رحماني(ادبيات)" },
  { id: "sub-4", title: "زیست‌شناسی", code: "BIO-1", coefficient: 3, grade: "همه پایه‌ها", teacherName: "اميررضا رحماني(زيست)" },
  { id: "sub-5", title: "زبان انگلیسی", code: "ENG-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "محمد طاهرخاني(زبان)" },
];

export const DATA_DIR = process.env.VERCEL
  ? "/tmp/schoolcrm-data"
  : path.join(process.cwd(), ".data");
export const DB_FILE = path.join(DATA_DIR, "school-db.json");

export async function readSchoolDb(): Promise<SchoolDbData> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SchoolDbData>;
    return {
      customExams: Array.isArray(parsed.customExams) ? parsed.customExams : [],
      examOverrides:
        parsed.examOverrides && typeof parsed.examOverrides === "object"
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
      roomChats:
        parsed.roomChats && typeof parsed.roomChats === "object"
          ? parsed.roomChats
          : {},
      roomPins:
        parsed.roomPins && typeof parsed.roomPins === "object"
          ? parsed.roomPins
          : {},
      subjects:
        Array.isArray(parsed.subjects) && parsed.subjects.length > 0
          ? parsed.subjects
          : DEFAULT_SUBJECTS,
      studentScores: Array.isArray(parsed.studentScores)
        ? parsed.studentScores
        : [],
      plainPasswords:
        parsed.plainPasswords && typeof parsed.plainPasswords === "object"
          ? parsed.plainPasswords
          : {},
      passwordHashes:
        parsed.passwordHashes && typeof parsed.passwordHashes === "object"
          ? parsed.passwordHashes
          : {},
      smsConfig: parsed.smsConfig || {
        provider: "disabled",
        senderNumber: "",
        apiKeySet: Boolean(process.env.SMS_API_KEY),
      },
      staffOverrides:
        parsed.staffOverrides && typeof parsed.staffOverrides === "object"
          ? parsed.staffOverrides
          : {},
      customStaff: Array.isArray(parsed.customStaff) ? parsed.customStaff : [],
      deletedStaffIds: Array.isArray(parsed.deletedStaffIds)
        ? parsed.deletedStaffIds
        : [],
      studentOverrides:
        parsed.studentOverrides && typeof parsed.studentOverrides === "object"
          ? parsed.studentOverrides
          : {},
      customStudents: Array.isArray(parsed.customStudents)
        ? parsed.customStudents
        : [],
      deletedStudentIds: Array.isArray(parsed.deletedStudentIds)
        ? parsed.deletedStudentIds
        : [],
      classOverrides:
        parsed.classOverrides && typeof parsed.classOverrides === "object"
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
        ...(parsed.schoolSettings && typeof parsed.schoolSettings === "object"
          ? parsed.schoolSettings
          : {}),
      },
      rolePermissions: {
        ...DEFAULT_GRANULAR_PERMISSIONS,
        ...(parsed.rolePermissions && typeof parsed.rolePermissions === "object"
          ? parsed.rolePermissions
          : {}),
      },
      maintenanceMode: {
        ...DEFAULT_MAINTENANCE_MODE,
        ...(parsed.maintenanceMode && typeof parsed.maintenanceMode === "object"
          ? parsed.maintenanceMode
          : {}),
      },
      onlineRoomMeta:
        parsed.onlineRoomMeta && typeof parsed.onlineRoomMeta === "object"
          ? parsed.onlineRoomMeta
          : {},
      deletedHamyarRoomIds: Array.isArray(parsed.deletedHamyarRoomIds)
        ? parsed.deletedHamyarRoomIds
        : [],
      supervisorProfile:
        parsed.supervisorProfile && typeof parsed.supervisorProfile === "object"
          ? parsed.supervisorProfile
          : undefined,
    };
  } catch {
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
      rolePermissions: { ...DEFAULT_GRANULAR_PERMISSIONS },
      maintenanceMode: { ...DEFAULT_MAINTENANCE_MODE },
      onlineRoomMeta: {},
      deletedHamyarRoomIds: [],
      supervisorProfile: undefined,
    };
  }
}

export async function writeSchoolDb(data: SchoolDbData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}
