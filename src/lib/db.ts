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
  uploadedFiles?: Record<string, { fileName: string; sizeKb: number; dataUrl?: string }>;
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

interface SchoolDbData {
  customExams: OnlineExam[];
  examResults: StoredExamResult[];
  parentAlerts: ParentAlertRecord[];
  announcements: AnnouncementRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "school-db.json");

export async function readSchoolDb(): Promise<SchoolDbData> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SchoolDbData>;
    return {
      customExams: Array.isArray(parsed.customExams) ? parsed.customExams : [],
      examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
      parentAlerts: Array.isArray(parsed.parentAlerts) ? parsed.parentAlerts : [],
      announcements: Array.isArray(parsed.announcements)
        ? parsed.announcements
        : [],
    };
  } catch {
    return {
      customExams: [],
      examResults: [],
      parentAlerts: [],
      announcements: [],
    };
  }
}

export async function writeSchoolDb(data: SchoolDbData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}
