import type { StreamQuality, UserRole } from "@/lib/security";

export type AttendanceStatus =
  | "present"
  | "absent_unexcused"
  | "absent_excused"
  | "late";

export interface StaffMember {
  id: string;
  name: string;
  role: UserRole;
  roleTitle: string;
  department: string;
  phone: string;
  nationalId: string;
  status: "active" | "on_leave";
  assignedClasses: string[];
  twoFactorEnabled: boolean;
  streamQuality?: StreamQuality;
  bio?: string;
}

export interface SchoolClass {
  id: string;
  code: string;
  title: string;
  grade: string;
  field: string;
  homeroomTeacher: string;
  ownerId?: string;
  studentCount: number;
  capacity: number;
  roomNumber: string;
  avgGpa: number;
  attendanceRate: number;
}

export interface Student {
  id: string;
  studentCode: string;
  name: string;
  nationalId: string;
  classId: string;
  classCode: string;
  className: string;
  grade: string;
  parentPhone: string;
  studentPhone?: string;
  motherPhone?: string;
  homePhone?: string;
  emergencyContact?: string;
  address?: string;
  birthDate?: string;
  fieldOfStudy?: string;
  bio?: string;
  profileCompleted?: boolean;
  profileUpdatedAt?: string;
  gpa: number;
  attendanceRate: number;
  disciplineScore: number;
  tuitionStatus: "paid" | "partial" | "overdue";
  tuitionPaidPercent: number;
}

export interface ScheduleSlot {
  id: string;
  day: "شنبه" | "یکشنبه" | "دوشنبه" | "سه‌شنبه" | "چهارشنبه" | "پنج‌شنبه";
  period: 1 | 2 | 3 | 4;
  timeRange: string;
  classId: string;
  className: string;
  subject: string;
  teacherName: string;
  isOnline: boolean;
  roomOrLink: string;
}

export interface OnlineSession {
  id: string;
  title: string;
  subject: string;
  classId: string;
  className: string;
  teacherName: string;
  status: "live" | "scheduled" | "recorded";
  startTime: string;
  durationMinutes: number;
  attendeesCount: number;
  totalStudents: number;
  meetingCode: string;
  isEncrypted: boolean;
  recordingAvailable: boolean;
}

export type ExamQuestionType = "mcq" | "essay" | "upload";

export interface ExamQuestion {
  id: string;
  type?: ExamQuestionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  sampleAnswer?: string;
  points: number;
}

export interface OnlineExam {
  id: string;
  title: string;
  subject: string;
  description?: string;
  classId: string;
  className: string;
  teacherName: string;
  createdById?: string;
  date: string;
  startsAt?: string | null;
  endsAt?: string | null;
  durationMinutes: number;
  totalPoints: number;
  status: "active" | "upcoming" | "completed";
  antiCheatStrict: boolean;
  randomizeQuestions: boolean;
  requireFullscreen?: boolean;
  requireWebcam?: boolean;
  maxTabSwitches?: number;
  allowMultipleAttempts?: boolean;
  autoSubmitOnViolation?: boolean;
  watermarkEnabled?: boolean;
  participantsCount: number;
  averageScore?: number;
  questions: ExamQuestion[];
}

export interface ExamTelemetryEvent {
  type:
    | "exam_started"
    | "tab_switch"
    | "window_blur"
    | "fullscreen_exit"
    | "copy_attempt"
    | "paste_attempt"
    | "context_menu"
    | "devtools_shortcut"
    | "print_screen"
    | "webcam_snapshot"
    | "webcam_lost"
    | "auto_submit_violation"
    | "exam_submitted";
  at: string;
  tehranTime: string;
  detail?: string;
}

export interface SubjectGrade {
  subject: string;
  teacher: string;
  coefficient: number;
  midterm: number;
  finalExam: number;
  continuous: number;
  total: number;
  classAvg: number;
}

export interface AssignmentItem {
  id: string;
  title: string;
  subject: string;
  className: string;
  dueDate: string;
  submittedCount: number;
  totalCount: number;
  status: "open" | "grading" | "closed";
}

export interface BroadcastMessage {
  id: string;
  title: string;
  body: string;
  senderName: string;
  targetRole: "all" | "students" | "staff";
  targetClassCode?: string;
  priority: "normal" | "urgent";
  createdAt: string;
}

export type ChatMessageColor =
  | "default"
  | "emerald"
  | "blue"
  | "amber"
  | "purple"
  | "rose";

export interface RoomChatMessage {
  id: string;
  sender: string;
  text: string;
  color: ChatMessageColor;
  time: string;
  createdAt: string;
}

export interface DirectLetter {
  id: string;
  recipientId: string;
  recipientName: string;
  senderId: string;
  senderName: string;
  senderRoleTitle: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
}

export interface PeriodScheduleConfig {
  id: 1 | 2 | 3 | 4;
  label: string;
  startTime: string; // HH:MM e.g. "08:00"
  endTime: string; // HH:MM e.g. "09:30"
  graceMinutes: number;
}

export const DEFAULT_PERIOD_SCHEDULES: PeriodScheduleConfig[] = [
  { id: 1, label: "زنگ ۱", startTime: "08:00", endTime: "08:50", graceMinutes: 10 },
  { id: 2, label: "زنگ ۲", startTime: "09:00", endTime: "09:50", graceMinutes: 10 },
  { id: 3, label: "زنگ ۳", startTime: "10:00", endTime: "10:50", graceMinutes: 10 },
  { id: 4, label: "زنگ ۴", startTime: "11:00", endTime: "11:50", graceMinutes: 10 },
];

export interface SchoolSettings {
  schoolName: string;
  academicYear: string;
  welcomeBanner: string;
  allowStudentNameEdit: boolean;
  attendanceCheckIntervalMinutes?: number;
  minPresenceMinutes?: number;
  periodSchedules?: PeriodScheduleConfig[];
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: "مدرسه‌یار",
  academicYear: "۱۴۰۵-۱۴۰۶",
  welcomeBanner: "",
  allowStudentNameEdit: false,
  attendanceCheckIntervalMinutes: 10,
  minPresenceMinutes: 30,
  periodSchedules: DEFAULT_PERIOD_SCHEDULES,
};

export interface MaintenanceModeConfig {
  enabled: boolean;
  message: string;
  endsAt: string | null;
  durationMinutes?: number;
  updatedAt?: string;
}

export const DEFAULT_MAINTENANCE_MODE: MaintenanceModeConfig = {
  enabled: false,
  message: "سامانه در حال بروزرسانی و ارتقای زیرساخت است. لطفاً شکیبا باشید.",
  endsAt: null,
  durationMinutes: 15,
};

export interface OnlineRoomMeta {
  roomId: string;
  title: string;
  roomType: "class" | "staff_meeting" | "custom";
  allowedRoles: UserRole[];
  classCode?: string;
  createdById?: string;
  createdAt: string;
}

export interface FeatureFlags {
  aiAssistant: boolean;
  aiCounselingAndStudy: boolean;
  hybridExams: boolean;
  tuition: boolean;
  dossier: boolean;
  ticketing: boolean;
  commandPalette: boolean;
  liveMonitoringPolling: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  aiAssistant: false,
  aiCounselingAndStudy: false,
  hybridExams: true,
  tuition: true,
  dossier: true,
  ticketing: true,
  commandPalette: true,
  liveMonitoringPolling: true,
};
