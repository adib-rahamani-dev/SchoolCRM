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

export function SchoolCrmApp() {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>("admin");

  const [staff, setStaff] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(INITIAL_AUDIT_LOGS);

  const subscribeNoop = () => () => {};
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

  return (
    <div className="min-h-screen flex bg-[#F6F5F1] text-[#141B24]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-[#141B24] text-white border-l border-[#232D3B] no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-lg bg-[#0F6E5C] flex items-center justify-center text-white shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight">
              سامانه مدرسه‌یار
            </div>
            <div className="text-[11px] text-slate-400">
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
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0F6E5C] text-white font-semibold"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>وضعیت سپر امنیتی</span>
            <span className="text-emerald-400 font-semibold">ایمن / فعال</span>
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            SchoolCRM Core v1.0 • TLS/HMAC
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[#141B24] text-white flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <span className="text-sm font-bold">سامانه مدرسه‌یار</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-300"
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
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      active
                        ? "bg-[#0F6E5C] text-white font-semibold"
                        : "text-slate-300"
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
      <div className="flex-1 lg:pr-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#E4E2DA] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E4E2DA] text-[#141B24]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-[#141B24]">
                {activeNav?.label}
              </h1>
              <p className="text-[11px] text-[#5A6577] hidden sm:block">
                {todayPersian}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              ضدهک فعال
            </span>
            <select
              value={currentRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="px-3 py-1.5 text-xs bg-[#F6F5F1] border border-[#E4E2DA] rounded-lg font-medium text-[#141B24] focus:outline-none focus:border-[#0F6E5C]"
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
            <OnlineClassPanel sessions={ONLINE_SESSIONS} students={students} />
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
        </main>
      </div>
    </div>
  );
}
