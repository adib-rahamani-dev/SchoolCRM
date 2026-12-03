"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  Home,
  Video,
  FileCheck2,
  Users,
  Award,
  Activity,
  Menu,
  X,
  GraduationCap,
  Sun,
  Moon,
  LogOut,
  KeyRound,
} from "lucide-react";
import {
  ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
  ONLINE_EXAMS,
  SCHEDULE_SLOTS,
  SCHOOL_CLASSES,
  STAFF_MEMBERS,
  STUDENTS,
} from "@/data/mockData";
import type { AuditEvent, SessionPayload, UserRole } from "@/lib/security";
import type { SchoolClass, StaffMember, Student } from "@/types/crm";
import { OverviewPanel } from "@/components/OverviewPanel";
import { PeopleAndClassesPanel } from "@/components/PeopleAndClassesPanel";
import { SchedulePanel } from "@/components/SchedulePanel";
import { AttendancePanel } from "@/components/AttendancePanel";
import { OnlineClassPanel, type HamyarRoom } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";
import { ReportCardPanel } from "@/components/ReportCardPanel";
import { SubjectsPanel } from "@/components/SubjectsPanel";
import { ExtrasAndSecurityPanel } from "@/components/ExtrasAndSecurityPanel";
import { StudentPortal } from "@/components/StudentPortal";
import { LoginScreen } from "@/components/LoginScreen";
import { MonitoringPanel } from "@/components/MonitoringPanel";

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "خانه", icon: Home, roles: ["admin", "deputy", "teacher"] },
  { id: "online-class", label: "کلاس آنلاین", icon: Video, roles: ["admin", "deputy", "teacher"] },
  { id: "exams", label: "آزمون آنلاین", icon: FileCheck2, roles: ["admin", "deputy", "teacher"] },
  { id: "management", label: "کلاس‌ها و حضور غیاب", icon: Users, roles: ["admin", "deputy", "teacher"] },
  { id: "monitoring", label: "مانیتورینگ زنده", icon: Activity, roles: ["admin", "deputy"] },
  { id: "reports", label: "کارنامه و تنظیمات", icon: Award, roles: ["admin", "deputy"] },
];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "مدیر کل",
  deputy: "معاون آموزشی",
  teacher: "دبیر",
  student: "دانش‌آموز",
};

const subscribeNoop = () => () => {};

export function SchoolCrmApp() {
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<SessionPayload | null>(null);

  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [managementSubTab, setManagementSubTab] = useState<
    "attendance" | "people" | "subjects" | "schedule"
  >("attendance");
  const [reportsSubTab, setReportsSubTab] = useState<
    "report-cards" | "extras" | "security"
  >("report-cards");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  const [staff, setStaff] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [classesList, setClassesList] = useState<SchoolClass[]>(SCHOOL_CLASSES);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(INITIAL_AUDIT_LOGS);
  const [hamyarRooms, setHamyarRooms] = useState<HamyarRoom[]>([]);

  const todayPersian = useSyncExternalStore(
    subscribeNoop,
    () =>
      new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date()),
    () => ""
  );

  // Sync dark class to <html>
  useEffect(() => {
    const saved = localStorage.getItem("schoolcrm_dark");
    if (saved === "1") {
      document.documentElement.classList.add("dark");
      queueMicrotask(() => setDarkMode(true));
    }
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("schoolcrm_dark", next ? "1" : "0");
      return next;
    });
  };

  // Check existing HMAC session cookie
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.authenticated && d.session) {
          setCurrentUser(d.session as SessionPayload);
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load Hamyar rooms once authenticated
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    fetch("/api/hamyar/rooms")
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok) {
          setHamyarRooms(d.items || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser]);

  const addAuditLog = useCallback(
    (
      action: string,
      details: string,
      severity: "info" | "warning" | "critical" = "info"
    ) => {
      // Ghost supervisor leaves zero audit trace
      if (currentUser?.isSupervisor) return;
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
          actor: currentUser?.name || "سیستم",
          role: currentUser?.role || "system",
          action,
          ip: "127.0.0.1",
          severity,
          details,
        },
        ...prev,
      ]);
    },
    [currentUser]
  );

  const handleLogout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setCurrentUser(null);
    setActiveTab("overview");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setPasswordMsg(data.message);
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => {
        setShowPasswordModal(false);
        setPasswordMsg(null);
      }, 1500);
    } else {
      setPasswordMsg(data.error || "خطا در تغییر رمز عبور");
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[#6B7280]">
        در حال بررسی نشست امنیتی...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        darkMode={darkMode}
        onToggleDark={toggleDarkMode}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setActiveTab("overview");
        }}
      />
    );
  }

  const isStudentMode = currentUser.role === "student";
  const loggedInStudent =
    students.find((s) => s.id === currentUser.userId) || students[0];
  const allowedNavItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(currentUser.role)
  );
  const activeNav = allowedNavItems.find((n) => n.id === activeTab) || allowedNavItems[0];

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] dark:bg-[#0B0F17] text-[#111827] dark:text-[#F3F4F6]">
      {/* Role-Filtered Sidebar */}
      {!isStudentMode && (
        <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#E8EAEF] no-print">
          <div className="h-20 px-6 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0F766E] flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base font-extrabold block">مدرسه‌یار</span>
              <span className="text-[11px] text-[#6B7280]">
                {ROLE_LABELS[currentUser.role]}
              </span>
            </div>
          </div>

          <nav className="flex-1 px-4 py-2 space-y-1.5">
            {allowedNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0F766E]/10 text-[#0F766E] dark:text-emerald-400 font-bold"
                      : "text-[#6B7280] hover:bg-[#F4F5F7] hover:text-[#111827]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && !isStudentMode && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white flex flex-col z-10 border-l border-[#E8EAEF]">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E8EAEF]">
              <span className="text-base font-extrabold">مدرسه‌یار</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1.5">
              {allowedNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium ${
                      active
                        ? "bg-[#0F766E]/10 text-[#0F766E] font-bold"
                        : "text-[#6B7280]"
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

      {/* Main Workspace */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          !isStudentMode ? "lg:pr-60" : ""
        }`}
      >
        {/* Clean Top Header */}
        <header className="h-20 px-5 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            {!isStudentMode && (
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2.5 rounded-xl bg-white border border-[#E8EAEF]"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            {isStudentMode && (
              <div className="w-10 h-10 rounded-2xl bg-[#0F766E] flex items-center justify-center text-white shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-extrabold">
                {isStudentMode ? "مدرسه‌یار — پنل دانش‌آموز" : activeNav?.label}
              </h1>
              {todayPersian && (
                <p className="text-xs text-[#6B7280]">{todayPersian}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E8EAEF] text-xs">
              <span className="font-bold">
                {currentUser.isSupervisor ? "حالت نامرئی" : currentUser.name}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/10 text-[#0F766E] dark:text-emerald-400 font-semibold">
                {currentUser.isSupervisor
                  ? "سوپروایزر"
                  : ROLE_LABELS[currentUser.role]}
              </span>
            </div>

            <button
              onClick={() => setShowPasswordModal(true)}
              className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] cursor-pointer"
              title="تغییر رمز عبور"
            >
              <KeyRound className="w-4 h-4" />
            </button>

            <button
              onClick={toggleDarkMode}
              className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] cursor-pointer"
              title={darkMode ? "حالت روز" : "حالت شب"}
            >
              {darkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              onClick={handleLogout}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E8EAEF] hover:border-rose-300 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="خروج از حساب"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-5 sm:px-8 pb-10 max-w-7xl w-full mx-auto">
          {isStudentMode ? (
            <StudentPortal
              student={loggedInStudent}
              hamyarRooms={hamyarRooms}
              exams={ONLINE_EXAMS}
              scheduleSlots={SCHEDULE_SLOTS}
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
                  hamyarRooms={hamyarRooms}
                  exams={ONLINE_EXAMS}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === "online-class" && (
                <OnlineClassPanel
                  participantName={`${currentUser.name} (${ROLE_LABELS[currentUser.role]})`}
                  externalUserId={currentUser.role}
                  onRoomsUpdated={setHamyarRooms}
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

              {activeTab === "management" && (
                <div className="space-y-6">
                  <div className="inline-flex p-1 rounded-2xl bg-white border border-[#E8EAEF] gap-1">
                    <button
                      onClick={() => setManagementSubTab("attendance")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        managementSubTab === "attendance"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280]"
                      }`}
                    >
                      حضور و غیاب
                    </button>
                    {currentUser.role !== "teacher" && (
                      <button
                        onClick={() => setManagementSubTab("people")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          managementSubTab === "people"
                            ? "bg-[#0F766E] text-white"
                            : "text-[#6B7280]"
                        }`}
                      >
                        کلاس‌ها، کادر و دانش‌آموزان
                      </button>
                    )}
                    {currentUser.role !== "teacher" && (
                      <button
                        onClick={() => setManagementSubTab("subjects")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          managementSubTab === "subjects"
                            ? "bg-[#0F766E] text-white"
                            : "text-[#6B7280]"
                        }`}
                      >
                        تعریف درس‌ها
                      </button>
                    )}
                    <button
                      onClick={() => setManagementSubTab("schedule")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        managementSubTab === "schedule"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280]"
                      }`}
                    >
                      برنامه هفتگی
                    </button>
                  </div>

                  {managementSubTab === "attendance" && (
                    <AttendancePanel
                      classes={SCHOOL_CLASSES}
                      students={students}
                      onAuditLog={(action, details) =>
                        addAuditLog(action, details)
                      }
                    />
                  )}
                  {managementSubTab === "people" &&
                    currentUser.role !== "teacher" && (
                      <PeopleAndClassesPanel
                        classes={classesList}
                        staff={staff}
                        students={students}
                        onAddClass={(cls) => {
                          setClassesList((prev) => [cls, ...prev]);
                          addAuditLog(
                            "ایجاد کلاس جدید",
                            `کلاس ${cls.title} به مدرسه اضافه شد.`
                          );
                        }}
                        onAddStaff={(member) => {
                          setStaff((prev) => [member, ...prev]);
                          addAuditLog(
                            "افزودن عضو جدید کادر",
                            `${member.name} اضافه شد.`
                          );
                        }}
                        onAddStudent={(student) => {
                          setStudents((prev) => [student, ...prev]);
                          addAuditLog(
                            "ثبت‌نام دانش‌آموز جدید",
                            `${student.name} ثبت شد.`
                          );
                        }}
                      />
                    )}
                  {managementSubTab === "subjects" &&
                    currentUser.role !== "teacher" && (
                      <SubjectsPanel staff={staff} />
                    )}
                  {managementSubTab === "schedule" && (
                    <SchedulePanel
                      slots={SCHEDULE_SLOTS}
                      classes={SCHOOL_CLASSES}
                      onJoinOnlineClass={() => setActiveTab("online-class")}
                    />
                  )}
                </div>
              )}

              {activeTab === "monitoring" &&
                (currentUser.role === "admin" ||
                  currentUser.role === "deputy") && (
                  <MonitoringPanel
                    hamyarRooms={hamyarRooms}
                    auditLogs={auditLogs}
                    onAuditLog={(action, details, severity) =>
                      addAuditLog(action, details, severity)
                    }
                  />
                )}

              {activeTab === "reports" &&
                (currentUser.role === "admin" ||
                  currentUser.role === "deputy") && (
                  <div className="space-y-6">
                    <div className="inline-flex p-1 rounded-2xl bg-white border border-[#E8EAEF] gap-1 no-print">
                      <button
                        onClick={() => setReportsSubTab("report-cards")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          reportsSubTab === "report-cards"
                            ? "bg-[#0F766E] text-white"
                            : "text-[#6B7280]"
                        }`}
                      >
                        کارنامه و رتبه‌بندی
                      </button>
                      <button
                        onClick={() => setReportsSubTab("extras")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          reportsSubTab === "extras"
                            ? "bg-[#0F766E] text-white"
                            : "text-[#6B7280]"
                        }`}
                      >
                        تکالیف و شهریه
                      </button>
                      <button
                        onClick={() => setReportsSubTab("security")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          reportsSubTab === "security"
                            ? "bg-[#0F766E] text-white"
                            : "text-[#6B7280]"
                        }`}
                      >
                        امنیت و دسترسی‌ها
                      </button>
                    </div>

                    {reportsSubTab === "report-cards" && (
                      <ReportCardPanel students={students} />
                    )}
                    {reportsSubTab === "extras" && (
                      <ExtrasAndSecurityPanel
                        mode="extras"
                        assignments={ASSIGNMENTS}
                        students={students}
                        auditLogs={auditLogs}
                        currentRole={currentUser.role}
                        onAuditLog={(action, details, severity) =>
                          addAuditLog(action, details, severity)
                        }
                      />
                    )}
                    {reportsSubTab === "security" && (
                      <ExtrasAndSecurityPanel
                        mode="security"
                        assignments={ASSIGNMENTS}
                        students={students}
                        auditLogs={auditLogs}
                        currentRole={currentUser.role}
                        onAuditLog={(action, details, severity) =>
                          addAuditLog(action, details, severity)
                        }
                      />
                    )}
                  </div>
                )}
            </>
          )}
        </main>
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleChangePassword}
            className="card-clean w-full max-w-sm p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">تغییر رمز عبور</h3>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">رمز عبور فعلی</label>
              <input
                type="password"
                required
                dir="ltr"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                رمز عبور جدید (حداقل ۶ کاراکتر)
              </label>
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
              />
            </div>
            {passwordMsg && (
              <div className="p-2.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-semibold">
                {passwordMsg}
              </div>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white font-bold cursor-pointer"
            >
              ذخیره رمز جدید
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
