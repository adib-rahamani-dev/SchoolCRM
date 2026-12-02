"use client";

import React, { useCallback, useState, useSyncExternalStore } from "react";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardCheck,
  Video,
  FileCheck2,
  Award,
  Layers,
  ShieldCheck,
  Menu,
  X,
  Building2,
  GraduationCap,
} from "lucide-react";
import {
  ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
  ONLINE_EXAMS,
  ONLINE_SESSIONS,
  SCHEDULE_SLOTS,
  SCHOOL_CLASSES,
  STAFF_MEMBERS,
  STUDENTS,
} from "@/data/mockData";
import type { AuditEvent, UserRole } from "@/lib/security";
import type { StaffMember, Student } from "@/types/crm";
import { OverviewPanel } from "@/components/OverviewPanel";
import { PeopleAndClassesPanel } from "@/components/PeopleAndClassesPanel";
import { SchedulePanel } from "@/components/SchedulePanel";
import { AttendancePanel } from "@/components/AttendancePanel";
import { OnlineClassPanel } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";
import { ReportCardPanel } from "@/components/ReportCardPanel";
import { ExtrasAndSecurityPanel } from "@/components/ExtrasAndSecurityPanel";
import { StudentPortal } from "@/components/StudentPortal";

const NAV_ITEMS = [
  { id: "overview", label: "نمای کلی و داشبورد", icon: LayoutDashboard },
  { id: "crm", label: "کلاس‌ها، کادر و دانش‌آموزان", icon: Users },
  { id: "schedule", label: "برنامه هفتگی کلاس‌ها", icon: CalendarDays },
  { id: "attendance", label: "حضور و غیاب", icon: ClipboardCheck },
  { id: "online-class", label: "کلاس آنلاین", icon: Video },
  { id: "exams", label: "آزمون آنلاین ضدتقلب", icon: FileCheck2 },
  { id: "report-cards", label: "کارنامه و رتبه‌بندی", icon: Award },
  { id: "extras", label: "تکالیف و امور مالی", icon: Layers },
  { id: "security", label: "امنیت و ضدهک (WAF)", icon: ShieldCheck },
];

const ROLE_NAMES: Record<UserRole, string> = {
  admin: "دکتر سهراب مرادی (مدیر کل)",
  deputy: "مهندس فرهاد کریمی (معاون)",
  teacher: "استاد مریم شریفی (دبیر)",
  student: "امیرحسین رضایی (دانش‌آموز)",
};

const subscribeNoop = () => () => {};

export function SchoolCrmApp() {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>("admin");

  const [staff, setStaff] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(INITIAL_AUDIT_LOGS);

  const todayPersian = useSyncExternalStore(
    subscribeNoop,
    () =>
      new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(new Date()),
    () => ""
  );

  const addAuditLog = useCallback(
    (
      action: string,
      details: string,
      severity: "info" | "warning" | "critical" = "info"
    ) => {
      const nowStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date());

      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStr,
          actor: ROLE_NAMES[currentRole],
          role: currentRole,
          action,
          ip: "127.0.0.1",
          severity,
          details,
        },
        ...prev,
      ]);
    },
    [currentRole]
  );

  const handleRoleChange = async (role: UserRole) => {
    setCurrentRole(role);
    try {
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, name: ROLE_NAMES[role] }),
      });
      addAuditLog(
        "تغییر نشست کاربری (RBAC)",
        `توکن امنیتی جدید برای نقش «${ROLE_NAMES[role]}» صادر شد.`,
        "info"
      );
    } catch {
      // Ignore network errors in offline mode
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);
  const isStudentMode = currentRole === "student";

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-[#101828]">
      {/* Light Institutional Sidebar (hidden in Student Mode for simplicity) */}
      {!isStudentMode && (
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#EAECF0] no-print">
          <div className="h-16 px-5 flex items-center gap-3 border-b border-[#EAECF0]">
            <div className="w-9 h-9 rounded-xl bg-[#0D6E5B] flex items-center justify-center text-white shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#101828]">
                سامانه مدرسه‌یار
              </div>
              <div className="text-[11px] text-[#475467]">
                کنترل و مدیریت آموزشی
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0D6E5B]/10 text-[#0D6E5B] font-bold"
                      : "text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-[#EAECF0] space-y-2 bg-[#F8F9FB]">
            <div className="flex items-center justify-between text-[11px] text-[#475467]">
              <span>وضعیت سپر امنیتی</span>
              <span className="text-[#0D6E5B] font-bold">ایمن / فعال</span>
            </div>
            <div className="text-[10px] text-[#98A2B3] font-mono">
              SchoolCRM Core • TLS/HMAC
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && !isStudentMode && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white text-[#101828] flex flex-col z-10 border-l border-[#EAECF0]">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#EAECF0]">
              <span className="text-sm font-extrabold">سامانه مدرسه‌یار</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#475467]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                      active
                        ? "bg-[#0D6E5B]/10 text-[#0D6E5B] font-bold"
                        : "text-[#475467]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          !isStudentMode ? "lg:pr-64" : ""
        }`}
      >
        {/* Top Bar */}
        <header className="h-16 bg-white/95 backdrop-blur border-b border-[#EAECF0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3">
            {!isStudentMode && (
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[#EAECF0] text-[#101828]"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            {isStudentMode && (
              <div className="w-9 h-9 rounded-xl bg-[#0D6E5B] flex items-center justify-center text-white shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
            )}
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-[#101828]">
                {isStudentMode ? "پنل دانش‌آموز — مدرسه‌یار" : activeNav?.label}
              </h1>
              <p className="text-[11px] text-[#475467] hidden sm:block">
                {todayPersian}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Quick Mode Switcher: Admin vs Student Portal */}
            <div className="hidden sm:flex items-center p-1 rounded-xl bg-[#F2F4F7] border border-[#EAECF0] text-xs">
              <button
                onClick={() => handleRoleChange("admin")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  !isStudentMode
                    ? "bg-white text-[#101828] shadow-xs"
                    : "text-[#475467] hover:text-[#101828]"
                }`}
              >
                پنل مدیریت و دبیر
              </button>
              <button
                onClick={() => handleRoleChange("student")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  isStudentMode
                    ? "bg-[#0D6E5B] text-white shadow-xs"
                    : "text-[#475467] hover:text-[#101828]"
                }`}
              >
                پنل ساده دانش‌آموز
              </button>
            </div>

            <select
              value={currentRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="px-3 py-2 text-xs bg-[#F8F9FB] border border-[#EAECF0] rounded-xl font-semibold text-[#101828] focus:outline-none focus:border-[#0D6E5B]"
              aria-label="تغییر نقش کاربری"
            >
              <option value="admin">مدیر کل: دکتر مرادی</option>
              <option value="deputy">معاون: مهندس کریمی</option>
              <option value="teacher">دبیر: استاد شریفی</option>
              <option value="student">دانش‌آموز: امیرحسین رضایی</option>
            </select>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {isStudentMode ? (
            <StudentPortal
              student={students[0]}
              onlineSessions={ONLINE_SESSIONS}
              exams={ONLINE_EXAMS}
              scheduleSlots={SCHEDULE_SLOTS}
              assignments={ASSIGNMENTS}
              onAuditLog={(action, details, severity) =>
                addAuditLog(action, details, severity)
              }
            />
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewPanel
                  classes={SCHOOL_CLASSES}
                  students={students}
                  staff={staff}
                  onlineSessions={ONLINE_SESSIONS}
                  exams={ONLINE_EXAMS}
                  auditLogs={auditLogs}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === "crm" && (
                <PeopleAndClassesPanel
                  classes={SCHOOL_CLASSES}
                  staff={staff}
                  students={students}
                  onAddStaff={(member) => {
                    setStaff((prev) => [member, ...prev]);
                    addAuditLog(
                      "افزودن عضو جدید کادر",
                      `${member.name} با نقش ${member.roleTitle} به سامانه اضافه شد.`
                    );
                  }}
                  onAddStudent={(student) => {
                    setStudents((prev) => [student, ...prev]);
                    addAuditLog(
                      "ثبت‌نام دانش‌آموز جدید",
                      `${student.name} در کلاس ${student.className} ثبت شد.`
                    );
                  }}
                />
              )}

              {activeTab === "schedule" && (
                <SchedulePanel
                  slots={SCHEDULE_SLOTS}
                  classes={SCHOOL_CLASSES}
                  onJoinOnlineClass={() => setActiveTab("online-class")}
                />
              )}

              {activeTab === "attendance" && (
                <AttendancePanel
                  classes={SCHOOL_CLASSES}
                  students={students}
                  onAuditLog={(action, details) => addAuditLog(action, details)}
                />
              )}

              {activeTab === "online-class" && (
                <OnlineClassPanel
                  sessions={ONLINE_SESSIONS}
                  students={students}
                />
              )}

              {activeTab === "exams" && (
                <OnlineExamPanel
                  exams={ONLINE_EXAMS}
                  onAuditLog={(action, details, severity) =>
                    addAuditLog(action, details, severity)
                  }
                />
              )}

              {activeTab === "report-cards" && (
                <ReportCardPanel students={students} />
              )}

              {(activeTab === "extras" || activeTab === "security") && (
                <ExtrasAndSecurityPanel
                  mode={activeTab}
                  assignments={ASSIGNMENTS}
                  students={students}
                  auditLogs={auditLogs}
                  currentRole={currentRole}
                  onAuditLog={(action, details, severity) =>
                    addAuditLog(action, details, severity)
                  }
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
