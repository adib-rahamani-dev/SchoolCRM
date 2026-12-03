import fs from "fs/promises";
import path from "path";

export interface StoredExamResult {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentId: string;
  earnedPoints: number;
  totalPoints: number;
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

interface SchoolDbData {
  examResults: StoredExamResult[];
  parentAlerts: ParentAlertRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "school-db.json");

export async function readSchoolDb(): Promise<SchoolDbData> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SchoolDbData>;
    return {
      examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
      parentAlerts: Array.isArray(parsed.parentAlerts) ? parsed.parentAlerts : [],
    };
  } catch {
    return { examResults: [], parentAlerts: [] };
  }
}

export async function writeSchoolDb(data: SchoolDbData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}
