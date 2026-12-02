"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  Home,
  Video,
  FileCheck2,
  Users,
  Award,
  Menu,
  X,
  GraduationCap,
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
import type { AuditEvent, UserRole } from "@/lib/security";
import type { StaffMember, Student } from "@/types/crm";
import { OverviewPanel } from "@/components/OverviewPanel";
import { PeopleAndClassesPanel } from "@/components/PeopleAndClassesPanel";
import { SchedulePanel } from "@/components/SchedulePanel";
import { AttendancePanel } from "@/components/AttendancePanel";
import { OnlineClassPanel, type HamyarRoom } from "@/components/OnlineClassPanel";
import { OnlineExamPanel } from "@/components/OnlineExamPanel";
import { ReportCardPanel } from "@/components/ReportCardPanel";
import { ExtrasAndSecurityPanel } from "@/components/ExtrasAndSecurityPanel";
import { StudentPortal } from "@/components/StudentPortal";

const NAV_ITEMS = [
  { id: "overview", label: "خانه", icon: Home },
  { id: "online-class", label: "کلاس آنلاین", icon: Video },
  { id: "exams", label: "آزمون آنلاین", icon: FileCheck2 },
  { id: "management", label: "کلاس‌ها و حضور غیاب", icon: Users },
  { id: "reports", label: "کارنامه و تنظیمات", icon: Award },
];

const subscribeNoop = () => () => {};

export function SchoolCrmApp() {
  const [activeTab, setActiveTab] = useState("overview");
  const [managementSubTab, setManagementSubTab] = useState<
    "attendance" | "people" | "schedule"
  >("attendance");
  const [reportsSubTab, setReportsSubTab] = useState<
    "report-cards" | "extras" | "security"
  >("report-cards");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>("admin");

  const [staff, setStaff] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(INITIAL_AUDIT_LOGS);
  const [hamyarRooms, setHamyarRooms] = useState<HamyarRoom[]>([]);

  useEffect(() => {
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
  }, []);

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
          actor: currentRole === "student" ? "دانش‌آموز" : "مدیریت",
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

  const handleModeSwitch = async (role: UserRole) => {
    setCurrentRole(role);
    try {
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          name: role === "student" ? "امیرحسین رضایی" : "دکتر سهراب مرادی",
        }),
      });
    } catch {
      // Ignore offline errors
    }
  };

  const isStudentMode = currentRole === "student";
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] text-[#111827]">
      {/* Minimal 5-Item Sidebar */}
      {!isStudentMode && (
        <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#E8EAEF] no-print">
          <div className="h-20 px-6 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0F766E] flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="text-base font-extrabold text-[#111827]">
              مدرسه‌یار
            </span>
          </div>

          <nav className="flex-1 px-4 py-2 space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0F766E]/10 text-[#0F766E] font-bold"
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
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white text-[#111827] flex flex-col z-10 border-l border-[#E8EAEF]">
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
                className="lg:hidden p-2.5 rounded-xl bg-white border border-[#E8EAEF] text-[#111827]"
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
              <h1 className="text-lg font-extrabold text-[#111827]">
                {isStudentMode ? "مدرسه‌یار — پنل دانش‌آموز" : activeNav?.label}
              </h1>
              {todayPersian && (
                <p className="text-xs text-[#6B7280]">{todayPersian}</p>
              )}
            </div>
          </div>

          {/* Single Clean Mode Switcher */}
          <div className="flex items-center p-1 rounded-2xl bg-white border border-[#E8EAEF] text-xs">
            <button
              onClick={() => handleModeSwitch("admin")}
              className={`px-4 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
                !isStudentMode
                  ? "bg-[#111827] text-white"
                  : "text-[#6B7280] hover:text-[#111827]"
              }`}
            >
              پنل مدیریت
            </button>
            <button
              onClick={() => handleModeSwitch("student")}
              className={`px-4 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
                isStudentMode
                  ? "bg-[#0F766E] text-white"
                  : "text-[#6B7280] hover:text-[#111827]"
              }`}
            >
              پنل دانش‌آموز
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-5 sm:px-8 pb-10 max-w-7xl w-full mx-auto">
          {isStudentMode ? (
            <StudentPortal
              student={students[0]}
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
                  participantName="دکتر سهراب مرادی (مدیر)"
                  externalUserId="admin-1"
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
                          : "text-[#6B7280] hover:text-[#111827]"
                      }`}
                    >
                      حضور و غیاب
                    </button>
                    <button
                      onClick={() => setManagementSubTab("people")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        managementSubTab === "people"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280] hover:text-[#111827]"
                      }`}
                    >
                      کلاس‌ها، کادر و دانش‌آموزان
                    </button>
                    <button
                      onClick={() => setManagementSubTab("schedule")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        managementSubTab === "schedule"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280] hover:text-[#111827]"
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
                  {managementSubTab === "people" && (
                    <PeopleAndClassesPanel
                      classes={SCHOOL_CLASSES}
                      staff={staff}
                      students={students}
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
                  {managementSubTab === "schedule" && (
                    <SchedulePanel
                      slots={SCHEDULE_SLOTS}
                      classes={SCHOOL_CLASSES}
                      onJoinOnlineClass={() => setActiveTab("online-class")}
                    />
                  )}
                </div>
              )}

              {activeTab === "reports" && (
                <div className="space-y-6">
                  <div className="inline-flex p-1 rounded-2xl bg-white border border-[#E8EAEF] gap-1 no-print">
                    <button
                      onClick={() => setReportsSubTab("report-cards")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        reportsSubTab === "report-cards"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280] hover:text-[#111827]"
                      }`}
                    >
                      کارنامه و رتبه‌بندی
                    </button>
                    <button
                      onClick={() => setReportsSubTab("extras")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        reportsSubTab === "extras"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280] hover:text-[#111827]"
                      }`}
                    >
                      تکالیف و شهریه
                    </button>
                    <button
                      onClick={() => setReportsSubTab("security")}
                      className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        reportsSubTab === "security"
                          ? "bg-[#0F766E] text-white"
                          : "text-[#6B7280] hover:text-[#111827]"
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
                      currentRole={currentRole}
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
                      currentRole={currentRole}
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
    </div>
  );
}
