import type { UserRole } from "@/lib/security";

export type AiToolRole = "admin" | "teacher" | "student" | "parent";
export type AiToolRiskLevel = "read" | "write_safe" | "write_sensitive";

export interface AiExecutedAction {
  tool: string;
  title: string;
  summary: string;
  linkUrl?: string;
  tabId?: string;
  refreshTargets?: string[];
}

export interface AiPendingAction {
  actionId: string;
  tool: string;
  title: string;
  summary: string;
  impactWarning: string;
  args: Record<string, unknown>;
  actorId: string;
  actorRole: AiToolRole;
  expiresAt: number;
  status?: "pending" | "confirmed" | "cancelled" | "expired";
}

export interface AiScopedKey {
  id: string;
  label: string;
  key: string;
  role: AiToolRole;
  actorId?: string;
  createdAt: string;
}

export type AiAgentMode = "muse_queue" | "external_llm";

export interface MuseHealthState {
  lastWakeAt: string | null;
  lastMethod: string | null;
  wakesToday: number;
  repliesToday: number;
  avgResponseSec: number;
  todayKey: string;
}

export interface MuseScheduleState {
  isAwake: boolean;
  windowLabel: string;
  lastWakeAt: string | null;
  isHealthy: boolean;
  minutesSinceWake: number | null;
}

export interface AiQueuedMessage {
  id: string;
  userId: string;
  userName: string;
  userRole: AiToolRole;
  channel: "assistant" | "counseling" | "study";
  message: string;
  contextSummary?: string;
  status: "pending" | "answered" | "failed";
  replyText?: string;
  executedActions?: AiExecutedAction[];
  createdAt: string;
  answeredAt?: string;
}

// ── 1. External AI Agent & Assistant ──
export interface AiAgentConfig {
  enabled: boolean;
  mode?: AiAgentMode;
  apiKey: string; // Bearer key for incoming /api/v1/ai-agent/* & /api/mcp calls (admin master)
  scopedKeys?: AiScopedKey[]; // Optional role-scoped Bearer keys for MCP / external connectors
  agentBaseUrl: string; // Outgoing OpenAI-compatible or custom webhook URL
  agentApiKey: string; // Outgoing Bearer key
  agentModel: string;
  systemPrompt: string;
  rateLimitPerMinute: number;
  updatedAt?: string;
}

export const DEFAULT_AI_AGENT_CONFIG: AiAgentConfig = {
  enabled: true,
  mode: "muse_queue",
  apiKey: "",
  scopedKeys: [],
  agentBaseUrl: "",
  agentApiKey: "",
  agentModel: "gpt-4o-mini",
  systemPrompt:
    "تو دستیار هوشمند آموزشی مدرسه هستی. به زبان فارسی روان، دقیق و محترمانه پاسخ بده.",
  rateLimitPerMinute: 30,
};

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
  source?: "internal" | "external_agent";
  queueMessageId?: string;
  executedActions?: AiExecutedAction[];
  pendingAction?: AiPendingAction | null;
}

// ── 2. AI Academic Counseling ──
export interface AiCounselingPlan {
  id: string;
  studentId: string;
  studentName: string;
  weekLabel: string; // e.g. "هفته اول آذر ۱۴۰۵"
  weakSubjects: string[];
  attendanceSummary: string;
  dailySchedule: {
    day: string;
    blocks: { time: string; subject: string; task: string; durationMin: number }[];
  }[];
  goals: { id: string; text: string; completed: boolean }[];
  counselorNote: string;
  createdAt: string;
}

// ── 3. AI Study Companion ──
export interface AiStudyFlashcard {
  id: string;
  front: string;
  back: string;
  mastered?: boolean;
}

export interface AiStudyQuizItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiStudySession {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  sourceNotes: string;
  summary: string;
  flashcards: AiStudyFlashcard[];
  quiz: AiStudyQuizItem[];
  bookmarkedWeakTopics: string[];
  createdAt: string;
}

// ── 4. Pro Hybrid Online Exam Engine & Question Bank ──
export type ProQuestionType =
  | "mcq"
  | "essay"
  | "upload"
  | "true_false"
  | "short_answer"
  | "matching";

export type QuestionDifficulty = "easy" | "medium" | "hard";

export interface QuestionBankItem {
  id: string;
  subject: string;
  chapter: string;
  difficulty: QuestionDifficulty;
  type: ProQuestionType;
  prompt: string;
  points: number;
  options?: string[];
  correctIndex?: number;
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  matchingPairs?: { left: string; right: string }[];
  explanation?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface ExamAutosaveState {
  examId: string;
  studentId: string;
  mcqAnswers: Record<string, number>;
  essayAnswers: Record<string, string>;
  trueFalseAnswers: Record<string, boolean>;
  shortAnswers: Record<string, string>;
  matchingAnswers: Record<string, Record<string, string>>;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  savedAt: string;
}

// ── 5. Report Cards, Top Ranks & Parent Sharing ──
export interface ReportCardShare {
  id: string;
  token: string;
  studentId: string;
  studentName: string;
  termLabel: string;
  pinCode?: string; // Optional PIN or nationalId last digits
  expiresAt?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  viewedAt?: string;
  viewCount: number;
}

// ── 6. Tuition & Financial Management ──
export interface TuitionInstallment {
  id: string;
  title: string;
  amount: number; // Toman
  dueDateJalali: string;
  status: "pending" | "paid" | "overdue";
}

export interface TuitionPlan {
  id: string;
  title: string;
  grade: string;
  classId?: string;
  totalAmount: number;
  discountPercent: number;
  installments: TuitionInstallment[];
  createdAt: string;
}

export interface TuitionPayment {
  id: string;
  studentId: string;
  studentName: string;
  classCode: string;
  planId?: string;
  installmentId?: string;
  amount: number;
  method: "card_to_card" | "bank_transfer" | "gateway_zarinpal" | "gateway_idpay" | "cash";
  trackingCode: string;
  receiptDataUrl?: string;
  note?: string;
  status: "pending_review" | "approved" | "rejected";
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  paidAt: string;
}

// ── 7. Student Dossier & Academic Records ──
export interface DossierNote {
  id: string;
  type: "behavioral" | "commendation" | "medical" | "academic";
  title: string;
  description: string;
  authorName: string;
  createdAt: string;
}

export interface DossierDocument {
  id: string;
  title: string;
  category: "id_card" | "photo" | "transcript" | "medical" | "other";
  fileName: string;
  filePath: string; // Stored safely under .data/uploads/
  sizeKb: number;
  uploadedAt: string;
}

export interface StudentDossier {
  studentId: string;
  guardianName?: string;
  guardianRelation?: string;
  medicalNotes?: string;
  emergencyPhone?: string;
  previousSchool?: string;
  notes: DossierNote[];
  documents: DossierDocument[];
  updatedAt: string;
}

// ── 8. Ticketing & Support System ──
export type TicketCategory = "education" | "finance" | "tech" | "admin";
export type TicketPriority = "normal" | "important" | "urgent";
export type TicketStatus = "open" | "in_progress" | "answered" | "closed";

export interface TicketReply {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  isInternalNote?: boolean;
  attachmentName?: string;
  attachmentDataUrl?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdById: string;
  createdByName: string;
  createdByRole: UserRole;
  assignedDepartment: TicketCategory;
  replies: TicketReply[];
  unreadByStaff: boolean;
  unreadByUser: boolean;
  createdAt: string;
  updatedAt: string;
}
