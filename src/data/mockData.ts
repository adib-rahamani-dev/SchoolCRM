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
    name: "دکتر سهراب مرادی",
    role: "admin",
    roleTitle: "مدیر مجتمع آموزشی",
    department: "مدیریت کل",
    phone: "09123456701",
    nationalId: "0078123456",
    status: "active",
    assignedClasses: ["همه کلاس‌ها"],
    twoFactorEnabled: true,
  },
  {
    id: "st-2",
    name: "مهندس فرهاد کریمی",
    role: "deputy",
    roleTitle: "معاون آموزشی و فناوری",
    department: "آموزش و سامانه",
    phone: "09123456702",
    nationalId: "0081234567",
    status: "active",
    assignedClasses: ["دهم", "یازدهم", "دوازدهم"],
    twoFactorEnabled: true,
  },
  {
    id: "st-3",
    name: "استاد مریم شریفی",
    role: "teacher",
    roleTitle: "دبیر ارشد ریاضی و حسابان",
    department: "گروه ریاضی",
    phone: "09123456703",
    nationalId: "0069876543",
    status: "active",
    assignedClasses: ["101A", "101B", "201A", "201B"],
    twoFactorEnabled: true,
  },
  {
    id: "st-4",
    name: "استاد علیرضا ناصری",
    role: "teacher",
    roleTitle: "دبیر فیزیک و آزمایشگاه",
    department: "گروه علوم پایه",
    phone: "09123456704",
    nationalId: "0054321987",
    status: "active",
    assignedClasses: ["102", "202", "302"],
    twoFactorEnabled: true,
  },
];

export const SCHOOL_CLASSES: SchoolClass[] = [
  { id: "cls-101a", code: "101A", title: "101A", grade: "دهم", field: "ریاضی فیزیک", homeroomTeacher: "استاد مریم شریفی", studentCount: 2, capacity: 30, roomNumber: "اتاق ۱۰۱ الف", avgGpa: 19.2, attendanceRate: 97 },
  { id: "cls-101b", code: "101B", title: "101B", grade: "دهم", field: "ریاضی فیزیک", homeroomTeacher: "استاد مریم شریفی", studentCount: 2, capacity: 30, roomNumber: "اتاق ۱۰۱ ب", avgGpa: 18.6, attendanceRate: 95 },
  { id: "cls-102", code: "102", title: "102", grade: "دهم", field: "علوم تجربی", homeroomTeacher: "استاد علیرضا ناصری", studentCount: 1, capacity: 30, roomNumber: "اتاق ۱۰۲", avgGpa: 19.1, attendanceRate: 96 },
  { id: "cls-103", code: "103", title: "103", grade: "دهم", field: "علوم انسانی", homeroomTeacher: "استاد نرگس افشار", studentCount: 1, capacity: 30, roomNumber: "اتاق ۱۰۳", avgGpa: 18.4, attendanceRate: 94 },
  { id: "cls-201a", code: "201A", title: "201A", grade: "یازدهم", field: "ریاضی فیزیک", homeroomTeacher: "استاد مریم شریفی", studentCount: 1, capacity: 30, roomNumber: "اتاق ۲۰۱ الف", avgGpa: 18.9, attendanceRate: 96 },
  { id: "cls-201b", code: "201B", title: "201B", grade: "یازدهم", field: "ریاضی فیزیک", homeroomTeacher: "استاد مریم شریفی", studentCount: 1, capacity: 30, roomNumber: "اتاق ۲۰۱ ب", avgGpa: 18.2, attendanceRate: 93 },
  { id: "cls-202", code: "202", title: "202", grade: "یازدهم", field: "علوم تجربی", homeroomTeacher: "استاد علیرضا ناصری", studentCount: 1, capacity: 30, roomNumber: "اتاق ۲۰۲", avgGpa: 19.0, attendanceRate: 97 },
  { id: "cls-203", code: "203", title: "203", grade: "یازدهم", field: "علوم انسانی", homeroomTeacher: "استاد نرگس افشار", studentCount: 1, capacity: 30, roomNumber: "اتاق ۲۰۳", avgGpa: 18.0, attendanceRate: 92 },
  { id: "cls-301a", code: "301A", title: "301A", grade: "دوازدهم", field: "ریاضی فیزیک", homeroomTeacher: "مهندس پویا رستگار", studentCount: 1, capacity: 30, roomNumber: "اتاق ۳۰۱ الف", avgGpa: 19.4, attendanceRate: 98 },
  { id: "cls-301b", code: "301B", title: "301B", grade: "دوازدهم", field: "ریاضی فیزیک", homeroomTeacher: "مهندس پویا رستگار", studentCount: 1, capacity: 30, roomNumber: "اتاق ۳۰۱ ب", avgGpa: 18.7, attendanceRate: 95 },
  { id: "cls-302", code: "302", title: "302", grade: "دوازدهم", field: "علوم تجربی", homeroomTeacher: "استاد علیرضا ناصری", studentCount: 1, capacity: 30, roomNumber: "اتاق ۳۰۲", avgGpa: 19.3, attendanceRate: 97 },
  { id: "cls-303", code: "303", title: "303", grade: "دوازدهم", field: "علوم انسانی", homeroomTeacher: "استاد نرگس افشار", studentCount: 1, capacity: 30, roomNumber: "اتاق ۳۰۳", avgGpa: 18.5, attendanceRate: 94 },
];

export const STUDENTS: Student[] = [
  { id: "std-1", studentCode: "40310101", name: "امیرحسین رضایی", nationalId: "0451234561", classId: "cls-101a", classCode: "101A", className: "101A", grade: "دهم", parentPhone: "09121112233", gpa: 19.65, attendanceRate: 98.5, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-2", studentCode: "40310102", name: "کیانوش محمدی", nationalId: "0451234562", classId: "cls-101a", classCode: "101A", className: "101A", grade: "دهم", parentPhone: "09121112244", gpa: 18.92, attendanceRate: 96.0, disciplineScore: 19.5, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-3", studentCode: "40310103", name: "پارسا حسینی", nationalId: "0451234563", classId: "cls-101b", classCode: "101B", className: "101B", grade: "دهم", parentPhone: "09121112255", gpa: 17.85, attendanceRate: 91.5, disciplineScore: 18.5, tuitionStatus: "partial", tuitionPaidPercent: 65 },
  { id: "std-4", studentCode: "40310104", name: "سینا جلالی", nationalId: "0451234564", classId: "cls-101b", classCode: "101B", className: "101B", grade: "دهم", parentPhone: "09121112266", gpa: 19.34, attendanceRate: 99.0, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-5", studentCode: "40310201", name: "آرمان تهرانی", nationalId: "0451234565", classId: "cls-102", classCode: "102", className: "102", grade: "دهم", parentPhone: "09121112277", gpa: 19.12, attendanceRate: 97.0, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-6", studentCode: "40310301", name: "مهدی قاسمی", nationalId: "0451234566", classId: "cls-103", classCode: "103", className: "103", grade: "دهم", parentPhone: "09121112288", gpa: 18.4, attendanceRate: 94.0, disciplineScore: 19, tuitionStatus: "overdue", tuitionPaidPercent: 40 },
  { id: "std-7", studentCode: "40320101", name: "دانیال یوسفی", nationalId: "0451234567", classId: "cls-201a", classCode: "201A", className: "201A", grade: "یازدهم", parentPhone: "09121112299", gpa: 18.9, attendanceRate: 96.0, disciplineScore: 19.5, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-8", studentCode: "40320102", name: "مانی فرهادی", nationalId: "0451234568", classId: "cls-201b", classCode: "201B", className: "201B", grade: "یازدهم", parentPhone: "09121112300", gpa: 18.2, attendanceRate: 93.0, disciplineScore: 19, tuitionStatus: "partial", tuitionPaidPercent: 75 },
  { id: "std-9", studentCode: "40320201", name: "رامتین کریمی", nationalId: "0451234569", classId: "cls-202", classCode: "202", className: "202", grade: "یازدهم", parentPhone: "09121112301", gpa: 19.0, attendanceRate: 97.0, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-10", studentCode: "40320301", name: "ایلیا بهرامی", nationalId: "0451234570", classId: "cls-203", classCode: "203", className: "203", grade: "یازدهم", parentPhone: "09121112302", gpa: 18.0, attendanceRate: 92.0, disciplineScore: 18.5, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-11", studentCode: "40330101", name: "سپهر اکبری", nationalId: "0451234571", classId: "cls-301a", classCode: "301A", className: "301A", grade: "دوازدهم", parentPhone: "09121112303", gpa: 19.48, attendanceRate: 98.0, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-12", studentCode: "40330102", name: "شایان نظری", nationalId: "0451234572", classId: "cls-301b", classCode: "301B", className: "301B", grade: "دوازدهم", parentPhone: "09121112304", gpa: 18.7, attendanceRate: 95.0, disciplineScore: 19.5, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-13", studentCode: "40330201", name: "آرین موسوی", nationalId: "0451234573", classId: "cls-302", classCode: "302", className: "302", grade: "دوازدهم", parentPhone: "09121112305", gpa: 19.3, attendanceRate: 97.0, disciplineScore: 20, tuitionStatus: "paid", tuitionPaidPercent: 100 },
  { id: "std-14", studentCode: "40330301", name: "نیما کاظمی", nationalId: "0451234574", classId: "cls-303", classCode: "303", className: "303", grade: "دوازدهم", parentPhone: "09121112306", gpa: 18.5, attendanceRate: 94.0, disciplineScore: 19, tuitionStatus: "partial", tuitionPaidPercent: 80 },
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
