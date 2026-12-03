import fs from "fs/promises";
import path from "path";
import type { OnlineExam } from "@/types/crm";

export interface StoredExamResult {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentId: string;
  studentName?: string;
  earnedPoints: number;
  totalPoints: number;
  mcqAnswers?: Record<string, number>;
  essayAnswers?: Record<string, string>;
  uploadedFiles?: Record<
    string,
    { fileName: string; sizeKb: number; dataUrl?: string }
  >;
  tabSwitchCount?: number;
  fullscreenExitCount?: number;
  proctorSnapshots?: { capturedAt: string; dataUrl: string }[];
  flaggedForReview?: boolean;
  gradingStatus?: "auto_graded" | "pending_manual" | "graded";
  submittedAt: string;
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
  author: string;
  createdAt: string;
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
}

export interface SmsConfig {
  provider: "disabled" | "kavenegar" | "melipayamak";
  senderNumber: string;
  apiKeySet: boolean;
}

interface SchoolDbData {
  customExams: OnlineExam[];
  examResults: StoredExamResult[];
  parentAlerts: ParentAlertRecord[];
  announcements: AnnouncementRecord[];
  subjects: SubjectDefinition[];
  studentScores: StudentSubjectScore[];
  passwordHashes: Record<string, string>;
  smsConfig: SmsConfig;
}

const DEFAULT_SUBJECTS: SubjectDefinition[] = [
  { id: "sub-1", title: "ریاضی ۱", code: "MATH-1", coefficient: 4, grade: "دهم", teacherName: "محمدرضا جليلوند (رياضي)" },
  { id: "sub-2", title: "فیزیک ۱", code: "PHYS-1", coefficient: 3, grade: "دهم", teacherName: "حسن آقاجاني" },
  { id: "sub-3", title: "ادبیات فارسی", code: "PERS-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "ابوالفضل رحماني(ادبيات)" },
  { id: "sub-4", title: "زیست‌شناسی", code: "BIO-1", coefficient: 3, grade: "همه پایه‌ها", teacherName: "اميررضا رحماني(زيست)" },
  { id: "sub-5", title: "زبان انگلیسی", code: "ENG-1", coefficient: 2, grade: "همه پایه‌ها", teacherName: "محمد طاهرخاني(زبان)" },
];

const DATA_DIR = process.env.VERCEL
  ? "/tmp/schoolcrm-data"
  : path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "school-db.json");

export async function readSchoolDb(): Promise<SchoolDbData> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SchoolDbData>;
    return {
      customExams: Array.isArray(parsed.customExams) ? parsed.customExams : [],
      examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
      parentAlerts: Array.isArray(parsed.parentAlerts) ? parsed.parentAlerts : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      subjects:
        Array.isArray(parsed.subjects) && parsed.subjects.length > 0
          ? parsed.subjects
          : DEFAULT_SUBJECTS,
      studentScores: Array.isArray(parsed.studentScores)
        ? parsed.studentScores
        : [],
      passwordHashes:
        parsed.passwordHashes && typeof parsed.passwordHashes === "object"
          ? parsed.passwordHashes
          : {},
      smsConfig: parsed.smsConfig || {
        provider: "disabled",
        senderNumber: "",
        apiKeySet: Boolean(process.env.SMS_API_KEY),
      },
    };
  } catch {
    return {
      customExams: [],
      examResults: [],
      parentAlerts: [],
      announcements: [],
      subjects: DEFAULT_SUBJECTS,
      studentScores: [],
      passwordHashes: {},
      smsConfig: {
        provider: "disabled",
        senderNumber: "",
        apiKeySet: Boolean(process.env.SMS_API_KEY),
      },
    };
  }
}

export async function writeSchoolDb(data: SchoolDbData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}
