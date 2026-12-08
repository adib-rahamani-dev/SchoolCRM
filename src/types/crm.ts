import type { UserRole } from "@/lib/security";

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
}

export interface SchoolClass {
  id: string;
  code: string;
  title: string;
  grade: string;
  field: string;
  homeroomTeacher: string;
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
  classId: string;
  className: string;
  teacherName: string;
  date: string;
  durationMinutes: number;
  totalPoints: number;
  status: "active" | "upcoming" | "completed";
  antiCheatStrict: boolean;
  randomizeQuestions: boolean;
  requireFullscreen?: boolean;
  requireWebcam?: boolean;
  maxTabSwitches?: number;
  participantsCount: number;
  averageScore?: number;
  questions: ExamQuestion[];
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

export interface SchoolSettings {
  schoolName: string;
  academicYear: string;
  welcomeBanner: string;
  allowStudentNameEdit: boolean;
  attendanceCheckIntervalMinutes?: number;
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: "مدرسه‌یار",
  academicYear: "۱۴۰۵-۱۴۰۶",
  welcomeBanner: "",
  allowStudentNameEdit: false,
  attendanceCheckIntervalMinutes: 10,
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
  createdAt: string;
}
