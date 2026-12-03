import { REAL_STUDENTS, REAL_TEACHERS } from "@/data/realRoster";
import type { AuditEvent } from "@/lib/security";
import type {
  AssignmentItem,
  OnlineExam,
  OnlineSession,
  ScheduleSlot,
  SchoolClass,
  StaffMember,
  Student,
  SubjectGrade,
} from "@/types/crm";

export const STAFF_MEMBERS: StaffMember[] = [
  {
    id: "st-1",
    name: "مدیریت مجتمع آموزشی",
    role: "admin",
    roleTitle: "مدیر کل سامانه",
    department: "مدیریت کل",
    phone: "09120000000",
    nationalId: "0078123456",
    status: "active",
    assignedClasses: ["همه کلاس‌ها"],
    twoFactorEnabled: true,
  },
  {
    id: "st-2",
    name: "معاونت آموزشی",
    role: "deputy",
    roleTitle: "معاون آموزشی و فناوری",
    department: "آموزش و سامانه",
    phone: "09120000001",
    nationalId: "0081234567",
    status: "active",
    assignedClasses: ["دهم", "یازدهم", "دوازدهم"],
    twoFactorEnabled: true,
  },
  ...REAL_TEACHERS,
];

export const STUDENTS: Student[] = REAL_STUDENTS;

const countByClass = (code: string) =>
  REAL_STUDENTS.filter((s) => s.classCode === code).length;

export const SCHOOL_CLASSES: SchoolClass[] = [
  { id: "cls-101a", code: "101A", title: "101A", grade: "دهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("101A"), capacity: 35, roomNumber: "کلاس 101A", avgGpa: 18.5, attendanceRate: 97 },
  { id: "cls-101b", code: "101B", title: "101B", grade: "دهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("101B"), capacity: 35, roomNumber: "کلاس 101B", avgGpa: 18.5, attendanceRate: 96 },
  { id: "cls-102", code: "102", title: "102", grade: "دهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("102"), capacity: 35, roomNumber: "کلاس 102", avgGpa: 18.5, attendanceRate: 96 },
  { id: "cls-103", code: "103", title: "103", grade: "دهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("103"), capacity: 35, roomNumber: "کلاس 103", avgGpa: 18.5, attendanceRate: 95 },
  { id: "cls-201a", code: "201A", title: "201A", grade: "یازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("201A"), capacity: 35, roomNumber: "کلاس 201A", avgGpa: 18.5, attendanceRate: 96 },
  { id: "cls-201b", code: "201B", title: "201B", grade: "یازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("201B"), capacity: 35, roomNumber: "کلاس 201B", avgGpa: 18.5, attendanceRate: 95 },
  { id: "cls-202", code: "202", title: "202", grade: "یازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("202"), capacity: 35, roomNumber: "کلاس 202", avgGpa: 18.5, attendanceRate: 97 },
  { id: "cls-203", code: "203", title: "203", grade: "یازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("203"), capacity: 35, roomNumber: "کلاس 203", avgGpa: 18.5, attendanceRate: 94 },
  { id: "cls-301a", code: "301A", title: "301A", grade: "دوازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("301A"), capacity: 35, roomNumber: "کلاس 301A", avgGpa: 18.5, attendanceRate: 98 },
  { id: "cls-301b", code: "301B", title: "301B", grade: "دوازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("301B"), capacity: 35, roomNumber: "کلاس 301B", avgGpa: 18.5, attendanceRate: 96 },
  { id: "cls-302", code: "302", title: "302", grade: "دوازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("302"), capacity: 35, roomNumber: "کلاس 302", avgGpa: 18.5, attendanceRate: 97 },
  { id: "cls-303", code: "303", title: "303", grade: "دوازدهم", field: "متوسطه", homeroomTeacher: "دبیر مربوطه", studentCount: countByClass("303"), capacity: 35, roomNumber: "کلاس 303", avgGpa: 18.5, attendanceRate: 95 },
];

export const SCHEDULE_SLOTS: ScheduleSlot[] = [
  { id: "sch-1", day: "شنبه", period: 1, timeRange: "۰۸:۰۰ - ۰۹:۳۰", classId: "cls-101a", className: "101A", subject: "ریاضی ۱", teacherName: "استاد مریم شریفی", isOnline: true, roomOrLink: "کلاس آنلاین 101A" },
  { id: "sch-2", day: "شنبه", period: 2, timeRange: "۰۹:۴۵ - ۱۱:۱۵", classId: "cls-101b", className: "101B", subject: "ریاضی ۱", teacherName: "استاد مریم شریفی", isOnline: true, roomOrLink: "کلاس آنلاین 101B" },
  { id: "sch-3", day: "یکشنبه", period: 1, timeRange: "۰۸:۰۰ - ۰۹:۳۰", classId: "cls-102", className: "102", subject: "فیزیک ۱", teacherName: "استاد علیرضا ناصری", isOnline: true, roomOrLink: "کلاس آنلاین 102" },
  { id: "sch-4", day: "دوشنبه", period: 2, timeRange: "۰۹:۴۵ - ۱۱:۱۵", classId: "cls-201a", className: "201A", subject: "حسابان ۱", teacherName: "استاد مریم شریفی", isOnline: true, roomOrLink: "کلاس آنلاین 201A" },
  { id: "sch-5", day: "سه‌شنبه", period: 1, timeRange: "۰۸:۰۰ - ۰۹:۳۰", classId: "cls-301a", className: "301A", subject: "حسابان ۲", teacherName: "مهندس پویا رستگار", isOnline: true, roomOrLink: "کلاس آنلاین 301A" },
];

export const ONLINE_SESSIONS: OnlineSession[] = [];

export const ONLINE_EXAMS: OnlineExam[] = [
  {
    id: "exm-1",
    title: "آزمون میان‌ترم ریاضی ۱",
    subject: "ریاضی ۱",
    classId: "cls-101a",
    className: "101A",
    teacherName: "استاد مریم شریفی",
    date: "امروز - تا ساعت ۲۲:۰۰",
    durationMinutes: 15,
    totalPoints: 20,
    status: "active",
    antiCheatStrict: true,
    randomizeQuestions: true,
    requireFullscreen: true,
    requireWebcam: true,
    participantsCount: 2,
    questions: [
      { id: "q-1", prompt: "اگر دامنه تابع f(x) = √(x - 3) را در نظر بگیریم، کوچک‌ترین مقدار ممکن برای x کدام است؟", options: ["۰", "۳", "-۳", "۱"], correctIndex: 1, points: 5 },
      { id: "q-2", prompt: "معادله خطی که از نقطه (2, 5) می‌گذرد و شیب آن برابر با ۳ است کدام است؟", options: ["y = 3x - 1", "y = 3x + 1", "y = 2x + 1", "y = 3x - 5"], correctIndex: 0, points: 5 },
      { id: "q-3", prompt: "در یک دنباله حسابی با جمله اول ۴ و قدر نسبت ۳، جمله دهم کدام است؟", options: ["۳۴", "۳۱", "۲۸", "۳۷"], correctIndex: 1, points: 5 },
      { id: "q-4", prompt: "اگر sin(α) = 1/2 و زاویه α در ربع اول باشد، مقدار cos(α) کدام است؟", options: ["۱/۲", "√2 / 2", "√3 / 2", "۱"], correctIndex: 2, points: 5 },
    ],
  },
  {
    id: "exm-2",
    title: "آزمون کلاسی ریاضی 101B",
    subject: "ریاضی ۱",
    classId: "cls-101b",
    className: "101B",
    teacherName: "استاد مریم شریفی",
    date: "امروز - تا ساعت ۲۳:۰۰",
    durationMinutes: 20,
    totalPoints: 20,
    status: "active",
    antiCheatStrict: true,
    randomizeQuestions: true,
    requireFullscreen: true,
    requireWebcam: true,
    participantsCount: 2,
    questions: [
      { id: "q-101", prompt: "مقدار sin(30°) برابر با کدام گزینه است؟", options: ["۱", "۱/۲", "√3 / 2", "۰"], correctIndex: 1, points: 10 },
      { id: "q-102", prompt: "اگر x + y = 10 و x - y = 2 باشد، مقدار x کدام است؟", options: ["۴", "۶", "۸", "۵"], correctIndex: 1, points: 10 },
    ],
  },
];

export const SAMPLE_SUBJECT_GRADES: Record<string, SubjectGrade[]> = {
  "std-1": [
    { subject: "ریاضی ۱", teacher: "استاد مریم شریفی", coefficient: 4, midterm: 19.5, finalExam: 20, continuous: 20, total: 19.85, classAvg: 17.4 },
    { subject: "فیزیک ۱", teacher: "استاد علیرضا ناصری", coefficient: 3, midterm: 19, finalExam: 19.75, continuous: 20, total: 19.55, classAvg: 16.9 },
    { subject: "ادبیات فارسی", teacher: "استاد نرگس افشار", coefficient: 2, midterm: 19.5, finalExam: 20, continuous: 20, total: 19.8, classAvg: 18.1 },
  ],
};

export const ASSIGNMENTS: AssignmentItem[] = [
  { id: "asg-1", title: "سری تمرین سوم مثلثات", subject: "ریاضی ۱", className: "101A", dueDate: "فردا - ۲۳:۵۹", submittedCount: 2, totalCount: 2, status: "open" },
  { id: "asg-2", title: "تمرین دینامیک و قوانین نیوتن", subject: "فیزیک ۱", className: "102", dueDate: "۳ روز دیگر", submittedCount: 1, totalCount: 1, status: "open" },
];

export const INITIAL_AUDIT_LOGS: AuditEvent[] = [
  {
    id: "aud-1",
    timestamp: "۱۴۰۵/۰۹/۱۱ - ۰۸:۱۲:۴۴",
    actor: "دکتر سهراب مرادی",
    role: "admin",
    action: "ورود موفق با کد ملی",
    ip: "185.143.233.42",
    severity: "info",
    details: "نشست امضاشده با HMAC-SHA256 صادر شد.",
  },
  {
    id: "aud-2",
    timestamp: "۱۴۰۵/۰۹/۱۱ - ۰۹:۰۵:۱۱",
    actor: "فایروال برنامه (WAF)",
    role: "system",
    action: "مسدودسازی تلاش تزریق SQL / XSS",
    ip: "91.108.4.19",
    severity: "critical",
    details: "درخواست مشکوک مسدود شد (HTTP 403).",
  },
];
