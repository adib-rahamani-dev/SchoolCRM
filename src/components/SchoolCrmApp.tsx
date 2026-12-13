"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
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
  RefreshCw,
  Pencil,
  Loader2,
  CheckCircle2,
  AlertCircle,
  UserCog,
  Ghost,
  Megaphone,
  BellRing,
  Bell,
  Shield,
  Send,
  Mail,
  BrainCircuit,
  BookOpen,
  Database,
  CreditCard,
  FolderOpen,
  LifeBuoy,
  Bot,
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
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_MAINTENANCE_MODE,
  DEFAULT_SCHOOL_SETTINGS,
  type AssignmentItem,
  type BroadcastMessage,
  type DirectLetter,
  type FeatureFlags,
  type MaintenanceModeConfig,
  type OnlineExam,
  type ScheduleSlot,
  type SchoolClass,
  type SchoolSettings,
  type StaffMember,
  type Student,
} from "@/types/crm";
import {
  DEFAULT_GRANULAR_PERMISSIONS,
  hasGranularPermission,
  type AuditEvent,
  type RolePermissionsConfig,
  type SessionPayload,
  type UserRole,
} from "@/lib/security";
import type { AnnouncementRecord } from "@/lib/db";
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
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import { RolesAndPermissionsPanel } from "@/components/RolesAndPermissionsPanel";
import { AiCounselingPanel } from "@/components/AiCounselingPanel";
import { CommunicationsPanel } from "@/components/CommunicationsPanel";

const AiStudyCompanionPanel = dynamic(() => import("@/components/AiStudyCompanionPanel"), { ssr: false });
const AiAgentSettingsPanel = dynamic(() => import("@/components/AiAgentSettingsPanel"), { ssr: false });
const QuestionBankPanel = dynamic(() => import("@/components/QuestionBankPanel"), { ssr: false });
const TuitionPanel = dynamic(() => import("@/components/TuitionPanel"), { ssr: false });
const StudentDossierPanel = dynamic(() => import("@/components/StudentDossierPanel"), { ssr: false });
const TicketingPanel = dynamic(() => import("@/components/TicketingPanel"), { ssr: false });
const FloatingAiAssistant = dynamic(() => import("@/components/FloatingAiAssistant"), { ssr: false });
const CommandPalette = dynamic(() => import("@/components/CommandPalette"), { ssr: false });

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
  { id: "ai-counseling", label: "تحلیل و مشاوره AI", icon: BrainCircuit, roles: ["admin", "deputy", "teacher"] },
  { id: "communications", label: "پیام همگانی و نامه‌ها", icon: Mail, roles: ["admin", "deputy", "teacher"] },
  { id: "monitoring", label: "مانیتورینگ زنده", icon: Activity, roles: ["admin", "deputy"] },
  { id: "reports", label: "کارنامه و تنظیمات", icon: Award, roles: ["admin", "deputy", "teacher"] },
  { id: "ai-study", label: "درس با هوش مصنوعی", icon: BookOpen, roles: ["admin", "deputy", "teacher"] },
  { id: "question-bank", label: "بانک سوال", icon: Database, roles: ["admin", "deputy", "teacher"] },
  { id: "tuition", label: "شهریه و مالی", icon: CreditCard, roles: ["admin", "deputy"] },
  { id: "dossier", label: "پرونده تحصیلی", icon: FolderOpen, roles: ["admin", "deputy", "teacher"] },
  { id: "tickets", label: "تیکت پشتیبانی", icon: LifeBuoy, roles: ["admin", "deputy", "teacher"] },
  { id: "ai-agent-settings", label: "تنظیمات ایجنت AI", icon: Bot, roles: ["admin", "deputy"] },
  { id: "rbac", label: "مدیریت نقش‌ها و دسترسی‌ها", icon: Shield, roles: ["admin"] },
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

  useEffect(() => {
    const onAiAction = (e: Event) => {
      const detail = (e as CustomEvent<{ tabId?: string; refreshTargets?: string[] }>).detail;
      if (detail?.tabId) {
        setActiveTab(detail.tabId);
      }
      if (detail?.refreshTargets && detail.refreshTargets.length > 0) {
        window.dispatchEvent(new CustomEvent("schoolcrm:toast", {
          detail: { message: "داده‌های صفحه با موفقیت به‌روزرسانی شد.", type: "success" },
        }));
      }
    };
    window.addEventListener("schoolcrm:ai-action", onAiAction);
    return () => window.removeEventListener("schoolcrm:ai-action", onAiAction);
  }, []);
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
  const [savingPassword, setSavingPassword] = useState(false);

  // Self Profile Edit Modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileRoleTitle, setProfileRoleTitle] = useState("");
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Global Update / Sync Loading & Toast State
  const [syncing, setSyncing] = useState(false);
  const [togglingGhost, setTogglingGhost] = useState(false);
  const [showGhostModal, setShowGhostModal] = useState(false);
  const [ghostSearch, setGhostSearch] = useState("");
  const [ghostTargetId, setGhostTargetId] = useState("");
  const [ghostTargetType, setGhostTargetType] = useState<"staff" | "student">(
    "staff"
  );

  // Instant Broadcast Modal & Live Notification Popups
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastTarget, setBroadcastTarget] = useState<
    "all" | "students" | "staff"
  >("all");
  const [broadcastPriority, setBroadcastPriority] = useState<
    "normal" | "urgent"
  >("normal");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [livePopups, setLivePopups] = useState<BroadcastMessage[]>([]);
  const seenBroadcastIdsRef = useRef<Set<string>>(new Set());
  const broadcastInitRef = useRef(false);

  // Direct Full-Screen Letters State
  const [unreadLetters, setUnreadLetters] = useState<DirectLetter[]>([]);
  const alertedLetterIdsRef = useRef<Set<string>>(new Set());
  const [acknowledgingLetter, setAcknowledgingLetter] = useState(false);
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [letterRecipientSearch, setLetterRecipientSearch] = useState("");
  const [letterRecipientId, setLetterRecipientId] = useState("");
  const [letterTitle, setLetterTitle] = useState("");
  const [letterBody, setLetterBody] = useState("");
  const [letterUseRealName, setLetterUseRealName] = useState(true);
  const [sendingLetter, setSendingLetter] = useState(false);
  const [sentLetters, setSentLetters] = useState<DirectLetter[]>([]);
  const [updateBanner, setUpdateBanner] = useState<{
    state: "idle" | "updating" | "success" | "error";
    message: string;
  }>({ state: "idle", message: "" });
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [staff, setStaff] = useState<StaffMember[]>(STAFF_MEMBERS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [classesList, setClassesList] = useState<SchoolClass[]>(SCHOOL_CLASSES);
  const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlot[]>(SCHEDULE_SLOTS);
  const [assignments, setAssignments] = useState<AssignmentItem[]>(ASSIGNMENTS);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(INITIAL_AUDIT_LOGS);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsConfig>(
    DEFAULT_GRANULAR_PERMISSIONS
  );
  const [maintenanceMode, setMaintenanceMode] = useState<MaintenanceModeConfig>(
    DEFAULT_MAINTENANCE_MODE
  );
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [isClassroomOpen, setIsClassroomOpen] = useState(false);
  const [notificationsList, setNotificationsList] = useState<BroadcastMessage[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [staffPasswords, setStaffPasswords] = useState<Record<string, string>>({});
  const [studentPasswords, setStudentPasswords] = useState<Record<string, string>>({});
  const [hamyarRooms, setHamyarRooms] = useState<HamyarRoom[]>([]);
  const [exams, setExams] = useState<OnlineExam[]>(ONLINE_EXAMS);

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

  // Load feature flags and listen for instant admin updates & classroom state
  useEffect(() => {
    let active = true;
    fetch("/api/crm/features")
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.ok && d.featureFlags) {
          setFeatureFlags({ ...DEFAULT_FEATURE_FLAGS, ...d.featureFlags });
        }
      })
      .catch(() => {});

    const onFeaturesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<FeatureFlags>).detail;
      if (detail) {
        setFeatureFlags({ ...DEFAULT_FEATURE_FLAGS, ...detail });
      }
    };
    const onClassroomState = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      setIsClassroomOpen(Boolean(detail?.active));
    };

    window.addEventListener("schoolcrm:features-updated", onFeaturesUpdated);
    window.addEventListener("schoolcrm:classroom-state", onClassroomState);
    return () => {
      active = false;
      window.removeEventListener("schoolcrm:features-updated", onFeaturesUpdated);
      window.removeEventListener("schoolcrm:classroom-state", onClassroomState);
    };
  }, []);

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

  // Check existing HMAC session cookie + public maintenance mode status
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
    fetch("/api/crm/maintenance", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.maintenanceMode) {
          setMaintenanceMode(d.maintenanceMode as MaintenanceModeConfig);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const notifyUpdate = useCallback(
    (state: "updating" | "success" | "error", message: string) => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      setUpdateBanner({ state, message });
      if (state === "success" || state === "error") {
        bannerTimerRef.current = setTimeout(() => {
          setUpdateBanner({ state: "idle", message: "" });
        }, 3200);
      }
    },
    []
  );

  const applyRosterPayload = useCallback((d: Record<string, unknown>) => {
    if (Array.isArray(d.staff)) setStaff(d.staff as StaffMember[]);
    if (Array.isArray(d.students)) setStudents(d.students as Student[]);
    if (Array.isArray(d.classes)) setClassesList(d.classes as SchoolClass[]);
    if (Array.isArray(d.scheduleSlots)) setScheduleSlots(d.scheduleSlots as ScheduleSlot[]);
    if (Array.isArray(d.assignments)) setAssignments(d.assignments as AssignmentItem[]);
    if (Array.isArray(d.auditLogs)) setAuditLogs(d.auditLogs as AuditEvent[]);
    if (Array.isArray(d.exams)) setExams(d.exams as OnlineExam[]);
    if (d.schoolSettings && typeof d.schoolSettings === "object") {
      setSchoolSettings(d.schoolSettings as SchoolSettings);
    }
    if (d.rolePermissions && typeof d.rolePermissions === "object") {
      setRolePermissions(d.rolePermissions as RolePermissionsConfig);
    }
    if (d.maintenanceMode && typeof d.maintenanceMode === "object") {
      setMaintenanceMode(d.maintenanceMode as MaintenanceModeConfig);
    }
    if (d.staffPasswords && typeof d.staffPasswords === "object") {
      setStaffPasswords(d.staffPasswords as Record<string, string>);
    }
    if (d.studentPasswords && typeof d.studentPasswords === "object") {
      setStudentPasswords(d.studentPasswords as Record<string, string>);
    }
    if (d.updatedSession && typeof d.updatedSession === "object") {
      setCurrentUser(d.updatedSession as SessionPayload);
    }
  }, []);

  // Load Hamyar rooms & persisted SchoolCRM roster once authenticated
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    Promise.all([
      fetch("/api/hamyar/rooms")
        .then((r) => r.json())
        .catch(() => null),
      fetch("/api/crm/roster")
        .then((r) => r.json())
        .catch(() => null),
      fetch("/api/exams")
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([roomsData, rosterData, examsData]) => {
      if (!active) return;
      if (roomsData?.ok) {
        setHamyarRooms(roomsData.items || []);
      }
      if (rosterData?.ok) {
        applyRosterPayload(rosterData);
      }
      if (examsData?.ok && Array.isArray(examsData.exams)) {
        setExams(examsData.exams as OnlineExam[]);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser, applyRosterPayload]);

  const playNotificationChime = useCallback((urgent: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = urgent ? [659.25, 880, 1046.5] : [587.33, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.11;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 900);
    } catch {
      // Ignore audio autoplay blocks
    }
  }, []);

  // Poll instant broadcasts every 4 seconds for real-time notifications + chime
  const currentUserId = currentUser?.userId;
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;

    try {
      const saved = localStorage.getItem("schoolcrm_seen_broadcasts");
      if (saved) {
        const arr = JSON.parse(saved) as string[];
        arr.forEach((id) => seenBroadcastIdsRef.current.add(id));
      }
      const savedRead = localStorage.getItem("schoolcrm_read_notifications");
      if (savedRead) {
        const parsedRead = JSON.parse(savedRead) as string[];
        setTimeout(() => {
          if (active) setReadNotificationIds(parsedRead);
        }, 0);
      }
    } catch {
      // Ignore storage errors
    }

    const checkBroadcasts = () => {
      const win = window as Window & { __schoolcrmClassroomOpen?: boolean };
      if (document.hidden || isClassroomOpen || win.__schoolcrmClassroomOpen) {
        return;
      }
      fetch("/api/crm/broadcast", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (!active || !d.ok) return;
          if (d.maintenanceMode && typeof d.maintenanceMode === "object") {
            setMaintenanceMode(d.maintenanceMode as MaintenanceModeConfig);
          }

          const broadcastItems = Array.isArray(d.broadcasts)
            ? (d.broadcasts as BroadcastMessage[])
            : [];
          const announcementItems: BroadcastMessage[] = Array.isArray(
            d.announcements
          )
            ? (d.announcements as AnnouncementRecord[]).map((a) => ({
                id: a.id,
                title: a.title,
                body: a.body,
                senderName: a.author,
                targetRole:
                  a.targetClass === "teachers"
                    ? "staff"
                    : a.targetClass === "students"
                    ? "students"
                    : "all",
                priority: a.priority === "urgent" ? "urgent" : "normal",
                createdAt: a.createdAt,
              }))
            : [];

          const combined = [...broadcastItems, ...announcementItems].sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setNotificationsList(combined.slice(0, 25));

          const nowMs = Number(d.serverNow || Date.now());
          const fresh: BroadcastMessage[] = [];

          for (const msg of combined) {
            if (seenBroadcastIdsRef.current.has(msg.id)) continue;
            const ageMs = nowMs - new Date(msg.createdAt).getTime();
            // On initial load, only pop up messages sent in the last 90 seconds
            if (!broadcastInitRef.current && ageMs > 90_000) {
              seenBroadcastIdsRef.current.add(msg.id);
              continue;
            }
            seenBroadcastIdsRef.current.add(msg.id);
            fresh.push(msg);
          }

          broadcastInitRef.current = true;

          if (fresh.length > 0) {
            try {
              const allIds = Array.from(seenBroadcastIdsRef.current).slice(-100);
              localStorage.setItem(
                "schoolcrm_seen_broadcasts",
                JSON.stringify(allIds)
              );
            } catch {
              // Ignore storage errors
            }
            playNotificationChime(
              fresh.some((m) => m.priority === "urgent")
            );
            setLivePopups((prev) => [...fresh, ...prev].slice(0, 4));
            fresh.forEach((m) => {
              setTimeout(() => {
                setLivePopups((prev) => prev.filter((x) => x.id !== m.id));
              }, 12000);
            });
          }

          if (Array.isArray(d.unreadLetters)) {
            const incomingLetters = d.unreadLetters as DirectLetter[];
            setUnreadLetters(incomingLetters);
            const hasNewLetter = incomingLetters.some(
              (l) => !alertedLetterIdsRef.current.has(l.id)
            );
            if (hasNewLetter) {
              incomingLetters.forEach((l) =>
                alertedLetterIdsRef.current.add(l.id)
              );
              playNotificationChime(true);
            }
          }
        })
        .catch(() => {});
    };

    checkBroadcasts();
    const timer = featureFlags.liveMonitoringPolling
      ? setInterval(checkBroadcasts, 4000)
      : null;
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [currentUserId, playNotificationChime, isClassroomOpen, featureFlags.liveMonitoringPolling]);

  const handleGlobalSync = useCallback(async () => {
    if (!currentUser || syncing) return;
    setSyncing(true);
    notifyUpdate("updating", "در حال همگام‌سازی و بروزرسانی اطلاعات سامانه...");
    try {
      const [sessionRes, rosterRes, roomsRes, examsRes] = await Promise.all([
        fetch("/api/auth/session").then((r) => r.json()).catch(() => null),
        fetch("/api/crm/roster").then((r) => r.json()).catch(() => null),
        fetch("/api/hamyar/rooms").then((r) => r.json()).catch(() => null),
        fetch("/api/exams").then((r) => r.json()).catch(() => null),
      ]);
      if (sessionRes?.authenticated && sessionRes.session) {
        setCurrentUser(sessionRes.session as SessionPayload);
      }
      if (rosterRes?.ok) {
        applyRosterPayload(rosterRes);
      }
      if (roomsRes?.ok) {
        setHamyarRooms(roomsRes.items || []);
      }
      if (examsRes?.ok && Array.isArray(examsRes.exams)) {
        setExams(examsRes.exams as OnlineExam[]);
      }
      notifyUpdate("success", "اطلاعات سامانه با موفقیت بروزرسانی شد.");
    } catch {
      notifyUpdate("error", "خطا در همگام‌سازی اطلاعات.");
    } finally {
      setSyncing(false);
    }
  }, [currentUser, syncing, notifyUpdate, applyRosterPayload]);

  const runRosterAction = useCallback(
    async (payload: Record<string, unknown>, successMsg: string): Promise<boolean> => {
      notifyUpdate("updating", "در حال ذخیره و بروزرسانی اطلاعات...");
      try {
        const res = await fetch("/api/crm/roster", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notifyUpdate("error", data.error || "خطا در ذخیره تغییرات.");
          return false;
        }
        applyRosterPayload(data);
        notifyUpdate("success", successMsg);
        return true;
      } catch {
        notifyUpdate("error", "عدم دسترسی به سرور هنگام بروزرسانی.");
        return false;
      }
    },
    [notifyUpdate, applyRosterPayload]
  );

  const addAuditLog = useCallback(
    (
      action: string,
      details: string,
      severity: "info" | "warning" | "critical" = "info"
    ) => {
      // Ghost supervisor or admin ghost mode leaves zero audit trace
      if (currentUser?.isSupervisor || currentUser?.ghostMode) return;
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

      fetch("/api/crm/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "append_audit",
          auditAction: action,
          details,
          severity,
        }),
      }).catch(() => {});
    },
    [currentUser]
  );

  const handleLogout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setCurrentUser(null);
    setActiveTab("overview");
  };

  const openProfileEditor = () => {
    if (!currentUser) return;
    const myStaff = staff.find((s) => s.id === currentUser.userId);
    setProfileName(currentUser.name);
    setProfilePhone(myStaff?.phone || "");
    setProfileRoleTitle(myStaff?.roleTitle || "");
    setProfileMsg(null);
    setShowProfileModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim() || savingProfile) return;
    setSavingProfile(true);
    setProfileMsg(null);
    notifyUpdate("updating", "در حال بروزرسانی نام و مشخصات پروفایل...");
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profileName.trim(),
          phone: profilePhone.trim() || undefined,
          roleTitle: profileRoleTitle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.session) {
          setCurrentUser(data.session as SessionPayload);
        }
        if (data.staffMember) {
          const updated = data.staffMember as StaffMember;
          setStaff((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
        }
        setProfileMsg({ ok: true, text: data.message || "بروزرسانی انجام شد." });
        notifyUpdate("success", "نام و مشخصات شما با موفقیت بروزرسانی شد.");
        setTimeout(() => {
          setShowProfileModal(false);
          setProfileMsg(null);
        }, 900);
      } else {
        const err = data.error || "خطا در بروزرسانی پروفایل";
        setProfileMsg({ ok: false, text: err });
        notifyUpdate("error", err);
      }
    } catch {
      setProfileMsg({ ok: false, text: "خطای ارتباط با سرور" });
      notifyUpdate("error", "خطای ارتباط با سرور");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPassword) return;
    setSavingPassword(true);
    setPasswordMsg(null);
    notifyUpdate("updating", "در حال بروزرسانی رمز عبور...");
    try {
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
        notifyUpdate("success", "رمز عبور با موفقیت تغییر یافت.");
        setTimeout(() => {
          setShowPasswordModal(false);
          setPasswordMsg(null);
        }, 1200);
      } else {
        setPasswordMsg(data.error || "خطا در تغییر رمز عبور");
        notifyUpdate("error", data.error || "خطا در تغییر رمز عبور");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleGhostMode = async (opts?: {
    enabled: boolean;
    targetUserId?: string;
    targetType?: "staff" | "student";
  }) => {
    if (!currentUser || togglingGhost) return;
    const canToggle =
      currentUser.role === "admin" ||
      Boolean(currentUser.isSupervisor) ||
      Boolean(currentUser.realAdminId && currentUser.ghostMode);
    if (!canToggle) return;

    const nextEnabled = opts ? opts.enabled : !currentUser.ghostMode;
    setTogglingGhost(true);
    notifyUpdate(
      "updating",
      nextEnabled ? "در حال فعال‌سازی حالت روح..." : "در حال خروج از حالت روح..."
    );
    try {
      const res = await fetch("/api/auth/ghost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: nextEnabled,
          targetUserId: opts?.targetUserId,
          targetType: opts?.targetType,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.session) {
        const nextUser = data.session as SessionPayload;
        setCurrentUser(nextUser);
        setActiveTab("overview");
        setShowGhostModal(false);
        fetch("/api/crm/roster", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) applyRosterPayload(d);
          })
          .catch(() => {});
        fetch("/api/hamyar/rooms", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok) setHamyarRooms(d.items || []);
          })
          .catch(() => {});
        notifyUpdate(
          "success",
          nextEnabled
            ? nextUser.realAdminId && nextUser.userId !== nextUser.realAdminId
              ? `حالت روح فعال شد — در حال مشاهده پنل «${nextUser.name}»`
              : "حالت روح (ناظر مخفی) فعال شد."
            : "از حالت روح خارج شدید و به پنل مدیر کل بازگشتید."
        );
      } else {
        notifyUpdate("error", data.error || "خطا در تغییر حالت روح.");
      }
    } catch {
      notifyUpdate("error", "خطای ارتباط با سرور.");
    } finally {
      setTogglingGhost(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !broadcastTitle.trim() ||
      !broadcastBody.trim() ||
      sendingBroadcast
    )
      return;
    setSendingBroadcast(true);
    notifyUpdate("updating", "در حال ارسال پیام فوری برای همه...");
    try {
      const res = await fetch("/api/crm/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          body: broadcastBody.trim(),
          targetRole: broadcastTarget,
          priority: broadcastPriority,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.broadcast) {
        const msg = data.broadcast as BroadcastMessage;
        seenBroadcastIdsRef.current.add(msg.id);
        playNotificationChime(msg.priority === "urgent");
        setLivePopups((prev) => [msg, ...prev].slice(0, 4));
        setTimeout(() => {
          setLivePopups((prev) => prev.filter((x) => x.id !== msg.id));
        }, 12000);
        setBroadcastTitle("");
        setBroadcastBody("");
        setShowBroadcastModal(false);
        notifyUpdate("success", "پیام فوری با موفقیت برای همه منتشر شد.");
      } else {
        notifyUpdate("error", data.error || "خطا در انتشار پیام فوری.");
      }
    } catch {
      notifyUpdate("error", "خطای ارتباط با سرور.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const openLetterModal = useCallback(
    (preset?: { id: string; name: string }) => {
      setLetterRecipientSearch("");
      setLetterRecipientId(
        preset?.id ||
          staff.find((s) => s.id !== currentUser?.userId)?.id ||
          staff[0]?.id ||
          students[0]?.id ||
          ""
      );
      setLetterTitle("");
      setLetterBody("");
      setLetterUseRealName(true);
      setShowLetterModal(true);
      fetch("/api/crm/letters", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok && Array.isArray(d.sentLetters)) {
            setSentLetters(d.sentLetters as DirectLetter[]);
          }
        })
        .catch(() => {});
    },
    [staff, students, currentUser?.userId]
  );

  const handleSendLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !letterRecipientId ||
      !letterTitle.trim() ||
      !letterBody.trim() ||
      sendingLetter
    )
      return;
    setSendingLetter(true);
    notifyUpdate("updating", "در حال ارسال نامه فوری تمام‌صفحه...");
    try {
      const res = await fetch("/api/crm/letters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: letterRecipientId,
          title: letterTitle.trim(),
          body: letterBody.trim(),
          useRealName: letterUseRealName,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.letter) {
        setSentLetters((prev) => [data.letter as DirectLetter, ...prev]);
        setLetterTitle("");
        setLetterBody("");
        setShowLetterModal(false);
        notifyUpdate(
          "success",
          `نامه فوری برای «${data.letter.recipientName}» ارسال شد.`
        );
      } else {
        notifyUpdate("error", data.error || "خطا در ارسال نامه.");
      }
    } catch {
      notifyUpdate("error", "خطای ارتباط با سرور.");
    } finally {
      setSendingLetter(false);
    }
  };

  const handleAcknowledgeLetter = async (letter: DirectLetter) => {
    if (acknowledgingLetter) return;
    setAcknowledgingLetter(true);
    try {
      await fetch("/api/crm/letters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: letter.id }),
      });
      setUnreadLetters((prev) => prev.filter((l) => l.id !== letter.id));
    } finally {
      setAcknowledgingLetter(false);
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
        maintenanceMode={maintenanceMode}
        onToggleDark={toggleDarkMode}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setActiveTab("overview");
        }}
      />
    );
  }

  const isStudentMode = currentUser.role === "student";
  const isGhostActive = Boolean(
    currentUser.ghostMode || currentUser.isSupervisor
  );
  const loggedInStudent =
    students.find((s) => s.id === currentUser.userId) || students[0];
  const isTabAllowedByFlags = (tabId: string): boolean => {
    if (currentUser.role === "admin") return true;
    switch (tabId) {
      case "ai-counseling":
      case "ai-study":
        return featureFlags.aiCounselingAndStudy;
      case "exams":
      case "question-bank":
        return featureFlags.hybridExams;
      case "tuition":
        return featureFlags.tuition;
      case "dossier":
        return featureFlags.dossier;
      case "tickets":
        return featureFlags.ticketing;
      default:
        return true;
    }
  };
  const allowedNavItems = NAV_ITEMS.filter(
    (item) => item.roles.includes(currentUser.role) && isTabAllowedByFlags(item.id)
  );
  const activeNav = allowedNavItems.find((n) => n.id === activeTab) || allowedNavItems[0];
  const canEditOwnProfile =
    !isGhostActive && (!isStudentMode || schoolSettings.allowStudentNameEdit);
  const unreadNotificationsCount = notificationsList.filter(
    (n) => !readNotificationIds.includes(n.id)
  ).length;
  const markAllNotificationsRead = () => {
    const ids = Array.from(
      new Set([...readNotificationIds, ...notificationsList.map((n) => n.id)])
    ).slice(-100);
    setReadNotificationIds(ids);
    try {
      localStorage.setItem("schoolcrm_read_notifications", JSON.stringify(ids));
    } catch {
      // Ignore storage errors
    }
  };
  const canCreateClassPerm = hasGranularPermission(
    currentUser.role,
    "create_class",
    rolePermissions
  );
  const canDeleteClassPerm = hasGranularPermission(
    currentUser.role,
    "delete_class",
    rolePermissions
  );
  const canAccessClassroomPerm = hasGranularPermission(
    currentUser.role,
    "access_classroom",
    rolePermissions
  );
  const canManageAnnouncementsPerm = hasGranularPermission(
    currentUser.role,
    "manage_announcements",
    rolePermissions
  );
  const canManageGradesPerm = hasGranularPermission(
    currentUser.role,
    "manage_grades",
    rolePermissions
  );
  const canViewPeopleTab =
    currentUser.role !== "teacher" ||
    canCreateClassPerm ||
    hasGranularPermission(currentUser.role, "manage_class_members", rolePermissions) ||
    hasGranularPermission(currentUser.role, "manage_teachers", rolePermissions) ||
    hasGranularPermission(currentUser.role, "manage_students", rolePermissions);

  const currentStaffMember = staff.find((s) => s.id === currentUser.userId);
  const accessibleClasses = (() => {
    if (currentUser.role !== "teacher") return classesList;
    const assigned = currentStaffMember?.assignedClasses || [];
    if (assigned.includes("همه")) return classesList;
    return classesList.filter(
      (c) =>
        c.ownerId === currentUser.userId ||
        c.homeroomTeacher === currentUser.name ||
        assigned.some((a) => a === c.code || a === c.title)
    );
  })();
  const accessibleStudents =
    currentUser.role !== "teacher"
      ? students
      : students.filter((st) =>
          accessibleClasses.some(
            (c) => c.id === st.classId || c.code === st.classCode
          )
        );
  const resolveNavLabel = (item: NavItem) =>
    currentUser.role === "teacher" && item.id === "reports"
      ? "ثبت نمره و کارنامه"
      : item.label;

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] dark:bg-[#0B0F17] text-[#111827] dark:text-[#F3F4F6]">
      {/* Global Update Progress Bar */}
      {updateBanner.state === "updating" && (
        <div className="fixed top-0 inset-x-0 h-1 z-[60] bg-[#0F766E]/20 overflow-hidden no-print">
          <div className="h-full w-1/2 bg-[#0F766E] animate-pulse rounded-full" />
        </div>
      )}

      {/* Role-Filtered Sidebar */}
      {!isStudentMode && (
        <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#E8EAEF] no-print">
          <div className="h-20 px-6 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0F766E] flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-base font-extrabold block truncate">
                {schoolSettings.schoolName || "مدرسه‌یار"}
              </span>
              <span className="text-[11px] text-[#6B7280] block truncate">
                {isGhostActive
                  ? "حالت روح • نامرئی"
                  : `${ROLE_LABELS[currentUser.role]} • ${schoolSettings.academicYear}`}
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
                  <span>{resolveNavLabel(item)}</span>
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
              <span className="text-base font-extrabold">
                {schoolSettings.schoolName || "مدرسه‌یار"}
              </span>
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
                    <span>{resolveNavLabel(item)}</span>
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
        <MaintenanceBanner maintenanceMode={maintenanceMode} />
        {currentUser.ghostMode && (
          <div className="w-full bg-[#111827] text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 z-40 no-print border-b border-white/10">
            <div className="flex items-center gap-2">
              <Ghost className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold">
                {currentUser.realAdminId &&
                currentUser.userId !== currentUser.realAdminId
                  ? `حالت روح فعال است — در حال مشاهده پنل «${currentUser.name}» (${ROLE_LABELS[currentUser.role]})`
                  : "حالت روح (ناظر مخفی) فعال است — ورود به کلاس‌ها بدون ثبت حضور انجام می‌شود."}
              </span>
            </div>
            <button
              type="button"
              disabled={togglingGhost}
              onClick={() => void handleToggleGhostMode({ enabled: false })}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {togglingGhost && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              خروج از حالت روح (بازگشت به مدیر کل)
            </button>
          </div>
        )}
        {/* Clean Responsive Top Header */}
        <header className="min-h-16 sm:h-20 px-3 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {!isStudentMode && (
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#E8EAEF] shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            {isStudentMode && (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#0F766E] flex items-center justify-center text-white shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold truncate">
                {isStudentMode
                  ? `${schoolSettings.schoolName || "مدرسه‌یار"} — پنل دانش‌آموز`
                  : (activeNav ? resolveNavLabel(activeNav) : "")}
              </h1>
              {todayPersian && (
                <p className="text-[11px] sm:text-xs text-[#6B7280] truncate">{todayPersian}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
            {(currentUser.role === "admin" ||
              Boolean(currentUser.isSupervisor) ||
              Boolean(currentUser.realAdminId && currentUser.ghostMode)) && (
              <button
                onClick={() => {
                  if (currentUser.ghostMode) {
                    void handleToggleGhostMode({ enabled: false });
                  } else {
                    setGhostSearch("");
                    setGhostTargetId("");
                    setGhostTargetType("staff");
                    setShowGhostModal(true);
                  }
                }}
                disabled={togglingGhost}
                className={`px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                  isGhostActive
                    ? "bg-[#111827] border-[#111827] text-white"
                    : "bg-white border-[#E8EAEF] hover:border-[#0F766E]/40 text-[#6B7280] hover:text-[#111827]"
                }`}
                title={
                  currentUser.ghostMode
                    ? "خروج از شبیه‌سازی حالت روح"
                    : "حالت روح / شبیه‌سازی پنل کاربران"
                }
              >
                {togglingGhost ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Ghost className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">
                  {currentUser.ghostMode
                    ? "خروج از شبیه‌سازی"
                    : isGhostActive
                    ? "روح • شبیه‌سازی"
                    : "حالت روح"}
                </span>
              </button>
            )}

            {canEditOwnProfile ? (
              <button
                onClick={openProfileEditor}
                className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E8EAEF] hover:border-[#0F766E]/40 text-xs transition-colors cursor-pointer group"
                title="کلیک برای ویرایش نام و پروفایل"
              >
                <span className="font-bold">{currentUser.name}</span>
                <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/10 text-[#0F766E] dark:text-emerald-400 font-semibold">
                  {ROLE_LABELS[currentUser.role]}
                </span>
                <Pencil className="w-3.5 h-3.5 text-[#6B7280] group-hover:text-[#0F766E] transition-colors" />
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E8EAEF] text-xs">
                <span className="font-bold inline-flex items-center gap-1.5">
                  {isGhostActive && <Ghost className="w-3.5 h-3.5 text-[#0F766E]" />}
                  {isGhostActive ? "حالت روح" : currentUser.name}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/10 text-[#0F766E] dark:text-emerald-400 font-semibold">
                  {isGhostActive ? "نامرئی" : ROLE_LABELS[currentUser.role]}
                </span>
              </div>
            )}

            {canEditOwnProfile && (
              <button
                onClick={openProfileEditor}
                className="sm:hidden p-2.5 rounded-xl bg-white border border-[#E8EAEF] cursor-pointer"
                title="ویرایش نام و پروفایل"
              >
                <UserCog className="w-4 h-4" />
              </button>
            )}

            {!isStudentMode && (
              <>
                <button
                  onClick={() => openLetterModal()}
                  className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] hover:border-[#0F766E]/40 text-[#0F766E] cursor-pointer"
                  title="ارسال نامه فوری تمام‌صفحه به شخص خاص"
                >
                  <Mail className="w-4 h-4" />
                </button>
                {canManageAnnouncementsPerm && (
                  <button
                    onClick={() => setShowBroadcastModal(true)}
                    className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] hover:border-[#0F766E]/40 text-[#0F766E] cursor-pointer"
                    title="انتشار پیام فوری (نوتیفیکیشن با صدا برای همه)"
                  >
                    <Megaphone className="w-4 h-4" />
                  </button>
                )}
              </>
            )}

            {/* Notification Bell with Unread Badge */}
            <div className="relative">
              <button
                onClick={() => setShowNotificationsMenu((v) => !v)}
                className="relative p-2.5 rounded-xl bg-white border border-[#E8EAEF] hover:border-[#0F766E]/40 text-[#111827] cursor-pointer"
                title="اعلان‌ها و اطلاعیه‌ها"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount > 9 ? "۹+" : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {showNotificationsMenu && (
                <div className="absolute left-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] card-clean p-4 shadow-xl space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-2.5">
                    <span className="font-extrabold inline-flex items-center gap-1.5">
                      <BellRing className="w-3.5 h-3.5 text-[#0F766E]" />
                      اعلان‌ها ({unreadNotificationsCount} خوانده‌نشده)
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
                      >
                        خوانده شد
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {notificationsList.length === 0 ? (
                      <p className="text-[#6B7280] text-center py-4">
                        اعلانی ثبت نشده است.
                      </p>
                    ) : (
                      notificationsList.slice(0, 12).map((n) => {
                        const isUnread = !readNotificationIds.includes(n.id);
                        return (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded-xl border space-y-1 ${
                              isUnread
                                ? "bg-[#0F766E]/5 border-[#0F766E]/30"
                                : "bg-[#F8F9FB] border-[#E8EAEF]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{n.title}</span>
                              {n.priority === "urgent" && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[10px] font-bold">
                                  فوری
                                </span>
                              )}
                            </div>
                            <p className="text-[#6B7280] leading-relaxed">
                              {n.body}
                            </p>
                            <span className="text-[10px] text-[#9CA3AF] block">
                              از طرف {n.senderName}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleGlobalSync}
              disabled={syncing}
              className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] hover:border-[#0F766E]/40 cursor-pointer disabled:opacity-60"
              title="بروزرسانی و همگام‌سازی اطلاعات سامانه"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncing ? "animate-spin text-[#0F766E]" : ""}`}
              />
            </button>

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
        <main className="flex-1 px-3.5 sm:px-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {isStudentMode ? (
            <StudentPortal
              student={loggedInStudent}
              hamyarRooms={hamyarRooms}
              exams={exams}
              scheduleSlots={scheduleSlots}
              assignments={assignments}
              featureFlags={featureFlags}
              canAccessClassroom={canAccessClassroomPerm}
              isGhostMode={isGhostActive}
              allowStudentNameEdit={schoolSettings.allowStudentNameEdit}
              checkIntervalMinutes={
                schoolSettings.attendanceCheckIntervalMinutes ?? 10
              }
              onStudentUpdated={(updated) =>
                setStudents((prev) =>
                  prev.map((s) => (s.id === updated.id ? updated : s))
                )
              }
              onAuditLog={(action, details, severity) =>
                addAuditLog(action, details, severity)
              }
            />
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewPanel
                  classes={accessibleClasses}
                  students={accessibleStudents}
                  hamyarRooms={hamyarRooms}
                  exams={exams}
                  authorName={isGhostActive ? "مدیریت سامانه" : currentUser.name}
                  canManageAnnouncements={canManageAnnouncementsPerm}
                  welcomeBanner={schoolSettings.welcomeBanner}
                  onNotify={notifyUpdate}
                  onNavigate={setActiveTab}
                  onOpenBroadcast={() => setActiveTab("communications")}
                  onOpenLetter={() => openLetterModal()}
                />
              )}

              {activeTab === "online-class" && (
                <OnlineClassPanel
                  participantName={
                    isGhostActive
                      ? "حالت روح"
                      : `${currentUser.name} (${ROLE_LABELS[currentUser.role]})`
                  }
                  externalUserId={
                    isGhostActive ? "ghost-admin" : currentUser.userId
                  }
                  canCreateClass={canCreateClassPerm}
                  canDeleteClass={canDeleteClassPerm}
                  canAccessClassroom={canAccessClassroomPerm}
                  isGhostMode={isGhostActive}
                  streamQuality={currentUser.streamQuality || "standard"}
                  classesList={accessibleClasses}
                  checkIntervalMinutes={
                    schoolSettings.attendanceCheckIntervalMinutes ?? 10
                  }
                  onSendBroadcast={() => setActiveTab("communications")}
                  onSendLetterTo={(person) => openLetterModal(person)}
                  onRoomsUpdated={setHamyarRooms}
                />
              )}

              {activeTab === "exams" && isTabAllowedByFlags("exams") && (
                <OnlineExamPanel
                  exams={exams}
                  classes={accessibleClasses}
                  currentUserName={isGhostActive ? "ناظر سامانه" : currentUser.name}
                  onAuditLog={(action, details, severity) =>
                    addAuditLog(action, details, severity)
                  }
                />
              )}

              {activeTab === "management" && (
                <div className="space-y-6">
                  <div className="inline-flex p-1 rounded-2xl bg-white border border-[#E8EAEF] gap-1 flex-wrap">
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
                    {canViewPeopleTab && (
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
                      classes={accessibleClasses}
                      students={accessibleStudents}
                      periodSchedules={schoolSettings.periodSchedules}
                      minPresenceMinutes={schoolSettings.minPresenceMinutes ?? 15}
                      onAuditLog={(action, details) =>
                        addAuditLog(action, details)
                      }
                    />
                  )}
                  {managementSubTab === "people" && canViewPeopleTab && (
                      <PeopleAndClassesPanel
                        classes={accessibleClasses}
                        staff={staff}
                        students={accessibleStudents}
                        staffPasswords={staffPasswords}
                        studentPasswords={studentPasswords}
                        currentRole={currentUser.role}
                        currentUserId={currentUser.userId}
                        rolePermissions={rolePermissions}
                        isGhostMode={isGhostActive}
                        onSendLetterTo={(person) => openLetterModal(person)}
                        onRosterAction={runRosterAction}
                        onAddClass={async (cls) => {
                          await runRosterAction(
                            {
                              action: "create_class",
                              title: cls.title,
                              grade: cls.grade,
                              field: cls.field,
                              homeroomTeacher:
                                currentUser.role === "teacher"
                                  ? currentUser.name
                                  : cls.homeroomTeacher,
                              capacity: cls.capacity,
                              roomNumber: cls.roomNumber,
                            },
                            `کلاس ${cls.title} با موفقیت اضافه شد.`
                          );
                        }}
                        onAddStaff={async (member) => {
                          await runRosterAction(
                            {
                              action: "create_staff",
                              name: member.name,
                              role: member.role,
                              roleTitle: member.roleTitle,
                              department: member.department,
                              phone: member.phone,
                              nationalId: member.nationalId,
                              assignedClasses: member.assignedClasses,
                              streamQuality: member.streamQuality,
                            },
                            `${member.name} به کادر مدرسه اضافه شد.`
                          );
                        }}
                        onAddStudent={async (student) => {
                          await runRosterAction(
                            {
                              action: "create_student",
                              name: student.name,
                              nationalId: student.nationalId,
                              classId: student.classId,
                              parentPhone: student.parentPhone,
                            },
                            `دانش‌آموز ${student.name} ثبت‌نام شد.`
                          );
                        }}
                      />
                    )}
                  {managementSubTab === "subjects" &&
                    currentUser.role !== "teacher" && (
                      <SubjectsPanel
                        staff={staff}
                        canEdit={
                          currentUser.role === "admin" ||
                          currentUser.role === "deputy"
                        }
                        onNotify={notifyUpdate}
                      />
                    )}
                  {managementSubTab === "schedule" && (
                    <SchedulePanel
                      slots={scheduleSlots}
                      classes={accessibleClasses}
                      staff={staff}
                      periodSchedules={schoolSettings.periodSchedules}
                      canEdit={
                        currentUser.role === "admin" ||
                        currentUser.role === "deputy"
                      }
                      onRosterAction={runRosterAction}
                      onJoinOnlineClass={() => setActiveTab("online-class")}
                    />
                  )}
                </div>
              )}

              {activeTab === "ai-counseling" && isTabAllowedByFlags("ai-counseling") && (
                <AiCounselingPanel
                  students={accessibleStudents}
                  classes={accessibleClasses}
                />
              )}

              {activeTab === "communications" && (
                <CommunicationsPanel
                  currentUserId={currentUser.userId}
                  currentUserName={currentUser.name}
                  currentRole={currentUser.role}
                  isGhostMode={isGhostActive}
                  classes={accessibleClasses}
                  students={accessibleStudents}
                  staff={staff}
                  onNotify={notifyUpdate}
                />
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
                (currentUser.role !== "teacher" || canManageGradesPerm) && (
                <div className="space-y-6">
                  {currentUser.role !== "teacher" && (
                    <div className="inline-flex p-1 rounded-2xl bg-white border border-[#E8EAEF] gap-1 no-print flex-wrap">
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
                        امنیت و حافظه
                      </button>
                    </div>
                  )}

                  {(currentUser.role === "teacher" ||
                    reportsSubTab === "report-cards") && (
                    <ReportCardPanel
                      students={accessibleStudents}
                      classes={accessibleClasses}
                      schoolName={schoolSettings.schoolName}
                      currentRole={currentUser.role}
                      onNotify={notifyUpdate}
                    />
                  )}
                  {currentUser.role !== "teacher" &&
                    reportsSubTab === "extras" && (
                      <ExtrasAndSecurityPanel
                        mode="extras"
                        assignments={assignments}
                        students={students}
                        classes={classesList}
                        auditLogs={auditLogs}
                        currentRole={currentUser.role}
                        schoolSettings={schoolSettings}
                        onRosterAction={runRosterAction}
                        onNotify={notifyUpdate}
                        onAuditLog={(action, details, severity) =>
                          addAuditLog(action, details, severity)
                        }
                      />
                    )}
                  {currentUser.role !== "teacher" &&
                    reportsSubTab === "security" && (
                      <ExtrasAndSecurityPanel
                        mode="security"
                        assignments={assignments}
                        students={students}
                        classes={classesList}
                        auditLogs={auditLogs}
                        currentRole={currentUser.role}
                        schoolSettings={schoolSettings}
                        onRosterAction={runRosterAction}
                        onNotify={notifyUpdate}
                        onAuditLog={(action, details, severity) =>
                          addAuditLog(action, details, severity)
                        }
                      />
                    )}
                </div>
              )}

              {activeTab === "rbac" && currentUser.role === "admin" && (
                <RolesAndPermissionsPanel
                  rolePermissions={rolePermissions}
                  maintenanceMode={maintenanceMode}
                  onSavePermissions={async (next) => {
                    const ok = await runRosterAction(
                      { action: "update_role_permissions", rolePermissions: next },
                      "ماتریس نقش‌ها و دسترسی‌ها با موفقیت ذخیره شد."
                    );
                    if (ok) setRolePermissions(next);
                    return ok;
                  }}
                  onSaveMaintenance={async (payload) => {
                    notifyUpdate("updating", "در حال ذخیره وضعیت بروزرسانی...");
                    try {
                      const res = await fetch("/api/crm/maintenance", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                      });
                      const data = await res.json();
                      if (res.ok && data.ok && data.maintenanceMode) {
                        setMaintenanceMode(data.maintenanceMode);
                        notifyUpdate(
                          "success",
                          "وضعیت بروزرسانی سراسری با موفقیت اعمال شد."
                        );
                        return true;
                      }
                      notifyUpdate(
                        "error",
                        data.error || "خطا در ذخیره وضعیت بروزرسانی."
                      );
                      return false;
                    } catch {
                      notifyUpdate("error", "خطا در ارتباط با سرور.");
                      return false;
                    }
                  }}
                />
              )}

              {activeTab === "ai-study" && isTabAllowedByFlags("ai-study") && <AiStudyCompanionPanel />}
              {activeTab === "question-bank" && isTabAllowedByFlags("question-bank") && <QuestionBankPanel />}
              {activeTab === "tuition" && isTabAllowedByFlags("tuition") && (currentUser.role === "admin" || currentUser.role === "deputy") && (
                <TuitionPanel role={currentUser.role} userId={currentUser.userId} userName={currentUser.name} />
              )}
              {activeTab === "dossier" && isTabAllowedByFlags("dossier") && (
                <StudentDossierPanel role={currentUser.role} userId={currentUser.userId} />
              )}
              {activeTab === "tickets" && isTabAllowedByFlags("tickets") && <TicketingPanel role={currentUser.role} />}
              {activeTab === "ai-agent-settings" && (currentUser.role === "admin" || currentUser.role === "deputy") && (
                <AiAgentSettingsPanel />
              )}
              {featureFlags.aiAssistant && (
                <FloatingAiAssistant userName={currentUser.name} userRole={currentUser.role} />
              )}
              {featureFlags.commandPalette && (
                <CommandPalette
                  role={currentUser.role}
                  students={students}
                  classes={accessibleClasses}
                  exams={exams}
                  onSelectTab={(tabId) => setActiveTab(tabId)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating Update / Loading Toast */}
      {updateBanner.state !== "idle" && (
        <div
          className={`fixed bottom-20 lg:bottom-5 left-4 lg:left-5 z-[60] px-4 py-3 rounded-2xl border shadow-lg text-xs font-bold inline-flex items-center gap-2.5 no-print transition-all ${
            updateBanner.state === "updating"
              ? "bg-white border-[#E8EAEF] text-[#111827]"
              : updateBanner.state === "success"
              ? "bg-emerald-600 border-emerald-500 text-white"
              : "bg-rose-600 border-rose-500 text-white"
          }`}
        >
          {updateBanner.state === "updating" && (
            <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
          )}
          {updateBanner.state === "success" && (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {updateBanner.state === "error" && (
            <AlertCircle className="w-4 h-4" />
          )}
          <span>{updateBanner.message}</span>
        </div>
      )}

      {/* Self Profile Edit Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfile}
            className="card-clean w-full max-w-sm p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold">ویرایش نام و مشخصات من</h3>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">
                نام و نام خانوادگی نمایشی
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="نام خود را وارد کنید..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>
            {!isStudentMode && !currentUser.isSupervisor && (
              <>
                {currentUser.role === "admin" && (
                  <div>
                    <label className="block font-semibold mb-1">
                      عنوان سمت
                    </label>
                    <input
                      type="text"
                      value={profileRoleTitle}
                      onChange={(e) => setProfileRoleTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold mb-1">شماره تماس</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF] font-mono"
                  />
                </div>
              </>
            )}
            {profileMsg && (
              <div
                className={`p-2.5 rounded-xl font-semibold ${
                  profileMsg.ok
                    ? "bg-[#0F766E]/10 text-[#0F766E]"
                    : "bg-rose-500/10 text-rose-600"
                }`}
              >
                {profileMsg.text}
              </div>
            )}
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              {savingProfile ? "در حال بروزرسانی..." : "ذخیره و بروزرسانی نام"}
            </button>
          </form>
        </div>
      )}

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
                رمز عبور جدید (حداقل ۴ کاراکتر)
              </label>
              <input
                type="password"
                required
                minLength={4}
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
              disabled={savingPassword}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              {savingPassword ? "در حال بروزرسانی..." : "ذخیره رمز جدید"}
            </button>
          </form>
        </div>
      )}

      {/* Broadcast Instant Message Modal */}
      {showBroadcastModal && !isStudentMode && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendBroadcast}
            className="card-clean w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#0F766E]" />
                انتشار پیام فوری برای همه (نوتیفیکیشن با صدا)
              </h3>
              <button
                type="button"
                onClick={() => setShowBroadcastModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">عنوان پیام</label>
              <input
                type="text"
                required
                minLength={2}
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                placeholder="مثال: اطلاعیه فوری برگزاری کلاس"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">متن پیام</label>
              <textarea
                rows={3}
                required
                minLength={2}
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                placeholder="متن پیام که درجا به صورت نوتیفیکیشن با صدا نمایش داده می‌شود..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">مخاطبان</label>
                <select
                  value={broadcastTarget}
                  onChange={(e) =>
                    setBroadcastTarget(
                      e.target.value as "all" | "students" | "staff"
                    )
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="all">همه کاربران</option>
                  <option value="students">فقط دانش‌آموزان</option>
                  <option value="staff">فقط کادر و دبیران</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">نوع اعلان</label>
                <select
                  value={broadcastPriority}
                  onChange={(e) =>
                    setBroadcastPriority(
                      e.target.value as "normal" | "urgent"
                    )
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <option value="normal">عادی</option>
                  <option value="urgent">فوری / مهم</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {sendingBroadcast ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {sendingBroadcast ? "در حال ارسال..." : "ارسال فوری برای همه"}
            </button>
          </form>
        </div>
      )}

      {/* Live Incoming Broadcast Notification Popups */}
      {livePopups.length > 0 && (
        <div className="fixed top-5 left-5 z-[70] space-y-2.5 w-80 max-w-[calc(100vw-2rem)] no-print">
          {livePopups.map((msg) => (
            <div
              key={msg.id}
              className={`card-clean p-4 shadow-xl border-2 text-xs space-y-1.5 ${
                msg.priority === "urgent"
                  ? "border-amber-500 bg-amber-50/95 dark:bg-[#1a2232]"
                  : "border-[#0F766E] bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold text-sm">
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                      msg.priority === "urgent"
                        ? "bg-amber-500 text-white"
                        : "bg-[#0F766E] text-white"
                    }`}
                  >
                    <BellRing className="w-4 h-4 animate-bounce" />
                  </span>
                  <span>{msg.title}</span>
                </div>
                <button
                  onClick={() =>
                    setLivePopups((prev) => prev.filter((x) => x.id !== msg.id))
                  }
                  className="text-[#6B7280] hover:text-[#111827] cursor-pointer p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[#111827] leading-relaxed pr-9">{msg.body}</p>
              <div className="flex items-center justify-between text-[10px] text-[#6B7280] pr-9 pt-1">
                <span>از طرف: {msg.senderName}</span>
                <span>
                  {msg.priority === "urgent" ? "پیام فوری" : "اطلاع‌رسانی زنده"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Direct Full-Screen Letter Sender Modal */}
      {showLetterModal && !isStudentMode && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-lg p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#0F766E]" />
                ارسال نامه فوری به شخص خاص (تمام‌صفحه)
              </h3>
              <button
                type="button"
                onClick={() => setShowLetterModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendLetter} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[#6B7280]">از طرف: </span>
                  <strong className="text-[#0F766E]">
                    {isGhostActive && !letterUseRealName
                      ? "مدیریت سامانه"
                      : currentUser.name}
                  </strong>
                </div>
                {isGhostActive && !currentUser.isSupervisor && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={letterUseRealName}
                      onChange={(e) => setLetterUseRealName(e.target.checked)}
                      className="accent-[#0F766E]"
                    />
                    <span>ارسال با نام خودم ({currentUser.name})</span>
                  </label>
                )}
              </div>

              <div className="space-y-2">
                <label className="block font-semibold">
                  جستجو و انتخاب گیرنده (دبیر، کادر یا دانش‌آموز)
                </label>
                <input
                  type="text"
                  value={letterRecipientSearch}
                  onChange={(e) => setLetterRecipientSearch(e.target.value)}
                  placeholder="جستجوی نام گیرنده..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E8EAEF] bg-[#F8F9FB]"
                />
                <select
                  required
                  value={letterRecipientId}
                  onChange={(e) => setLetterRecipientId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] font-semibold"
                >
                  <optgroup label="معلمان و کادر مدرسه">
                    {staff
                      .filter(
                        (s) =>
                          !letterRecipientSearch.trim() ||
                          s.name.includes(letterRecipientSearch.trim()) ||
                          s.roleTitle.includes(letterRecipientSearch.trim())
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.roleTitle})
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="دانش‌آموزان">
                    {students
                      .filter(
                        (st) =>
                          !letterRecipientSearch.trim() ||
                          st.name.includes(letterRecipientSearch.trim()) ||
                          st.classCode
                            .toLowerCase()
                            .includes(
                              letterRecipientSearch.trim().toLowerCase()
                            )
                      )
                      .slice(0, 80)
                      .map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name} — کلاس {st.classCode}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] text-[#6B7280] block">
                  پیام‌های آماده سریع:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      title: "هشدار صوتی کلاس",
                      body: "صدایتان در کلاس پخش نمی‌شود؛ لطفاً میکروفون خود را وصل کنید.",
                    },
                    {
                      title: "روشن کردن دوربین",
                      body: "لطفاً دوربین خود را در کلاس آنلاین روشن کنید.",
                    },
                    {
                      title: "حضور در کلاس آنلاین",
                      body: "کلاس آغاز شده است؛ لطفاً همین الان وارد کلاس شوید.",
                    },
                    {
                      title: "پیام مدیریت",
                      body: "لطفاً پس از اتمام جلسه با دفتر مدیریت هماهنگ کنید.",
                    },
                  ].map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => {
                        setLetterTitle(preset.title);
                        setLetterBody(preset.body);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 text-[11px] font-semibold cursor-pointer"
                    >
                      + {preset.title}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">عنوان نامه</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={letterTitle}
                  onChange={(e) => setLetterTitle(e.target.value)}
                  placeholder="مثال: یادآوری وصل کردن میکروفون"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">متن نامه</label>
                <textarea
                  rows={3}
                  required
                  minLength={2}
                  value={letterBody}
                  onChange={(e) => setLetterBody(e.target.value)}
                  placeholder="این متن کل صفحه گیرنده را با صدا می‌گیرد تا متوجه شود..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8EAEF]"
                />
              </div>

              <button
                type="submit"
                disabled={sendingLetter}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {sendingLetter ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sendingLetter ? "در حال ارسال نامه..." : "ارسال نامه تمام‌صفحه"}
              </button>
            </form>

            {sentLetters.length > 0 && (
              <div className="pt-3 border-t border-[#E8EAEF] space-y-2">
                <div className="font-bold text-[#6B7280]">
                  آخرین نامه‌های ارسالی شما ({sentLetters.length})
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {sentLetters.slice(0, 6).map((l) => (
                    <div
                      key={l.id}
                      className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          به: {l.recipientName} — {l.title}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">
                          {l.body}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          l.readAt
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-amber-500/10 text-amber-600"
                        }`}
                      >
                        {l.readAt ? "خوانده شد" : "در انتظار"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Incoming Direct Letter Overlay */}
      {unreadLetters.length > 0 && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="card-clean w-full max-w-xl p-8 space-y-6 border-2 border-[#0F766E] shadow-2xl text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center mx-auto shadow-lg">
              <BellRing className="w-8 h-8 animate-bounce" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 text-xs font-extrabold">
                <span>نامه فوری مستقیم</span>
                {unreadLetters.length > 1 && (
                  <span>({unreadLetters.length} نامه جدید)</span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#111827]">
                {unreadLetters[0].title}
              </h2>
            </div>

            <div className="p-5 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] text-sm sm:text-base leading-relaxed text-[#111827] font-medium">
              {unreadLetters[0].body}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#6B7280]">
              <span className="px-3.5 py-1.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] font-extrabold">
                از طرف: {unreadLetters[0].senderName} (
                {unreadLetters[0].senderRoleTitle})
              </span>
              <span className="font-mono tabular-nums">
                {new Intl.DateTimeFormat("fa-IR", {
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(unreadLetters[0].createdAt))}
              </span>
            </div>

            <button
              type="button"
              disabled={acknowledgingLetter}
              onClick={() => handleAcknowledgeLetter(unreadLetters[0])}
              className="w-full py-3.5 rounded-2xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {acknowledgingLetter && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {acknowledgingLetter
                ? "در حال ثبت..."
                : "متوجه شدم و بستن نامه"}
            </button>
          </div>
        </div>
      )}
      {/* Ghost Mode Selection Modal (Admin Only) */}
      {showGhostModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="card-clean w-full max-w-md p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[#E8EAEF] pb-3">
              <div className="flex items-center gap-2">
                <Ghost className="w-5 h-5 text-[#0F766E]" />
                <h3 className="text-sm font-extrabold">
                  حالت روح — نظارت مخفی و شبیه‌سازی پنل
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGhostModal(false)}
                className="text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-2.5">
              <div className="font-bold text-[#111827]">
                ۱. ورود مخفی به کلاس آنلاین (بدون تغییر پنل)
              </div>
              <p className="text-[#6B7280] leading-relaxed">
                با فعال‌سازی این گزینه، می‌توانید به صورت ناظر مخفی وارد کلاس‌ها شوید بدون اینکه نام شما در لیست حضور و غیاب یا تعداد حاضرین ثبت شود.
              </p>
              <button
                type="button"
                disabled={togglingGhost}
                onClick={() => void handleToggleGhostMode({ enabled: true })}
                className="w-full py-2.5 rounded-xl bg-[#111827] hover:bg-black text-white font-bold cursor-pointer disabled:opacity-60"
              >
                فعال‌سازی ناظر مخفی
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAEF] space-y-3">
              <div className="font-bold text-[#111827]">
                ۲. ورود به پنل دبیر یا دانش‌آموز (شبیه‌سازی کامل)
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGhostTargetType("staff");
                    setGhostTargetId("");
                  }}
                  className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                    ghostTargetType === "staff"
                      ? "bg-[#0F766E]/10 border-[#0F766E] text-[#0F766E]"
                      : "bg-white border-[#E8EAEF] text-[#6B7280]"
                  }`}
                >
                  دبیران و کادر
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGhostTargetType("student");
                    setGhostTargetId("");
                  }}
                  className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                    ghostTargetType === "student"
                      ? "bg-[#0F766E]/10 border-[#0F766E] text-[#0F766E]"
                      : "bg-white border-[#E8EAEF] text-[#6B7280]"
                  }`}
                >
                  دانش‌آموزان
                </button>
              </div>
              <input
                type="text"
                value={ghostSearch}
                onChange={(e) => setGhostSearch(e.target.value)}
                placeholder="جستجوی نام..."
                className="w-full px-3 py-2 rounded-xl border border-[#E8EAEF] bg-white"
              />
              <select
                value={ghostTargetId}
                onChange={(e) => setGhostTargetId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8EAEF] bg-white font-semibold"
              >
                <option value="">انتخاب کاربر هدف...</option>
                {ghostTargetType === "staff"
                  ? staff
                      .filter(
                        (m) =>
                          m.id !== currentUser.userId &&
                          (!ghostSearch.trim() ||
                            m.name.includes(ghostSearch.trim()))
                      )
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.roleTitle})
                        </option>
                      ))
                  : students
                      .filter(
                        (s) =>
                          !ghostSearch.trim() ||
                          s.name.includes(ghostSearch.trim())
                      )
                      .slice(0, 80)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (کلاس {s.classCode})
                        </option>
                      ))}
              </select>
              <button
                type="button"
                disabled={!ghostTargetId || togglingGhost}
                onClick={() =>
                  void handleToggleGhostMode({
                    enabled: true,
                    targetUserId: ghostTargetId,
                    targetType: ghostTargetType,
                  })
                }
                className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                ورود به پنل کاربر انتخاب‌شده
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Responsive Mobile Bottom Bar (< 768px) */}
      {!isStudentMode && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E8EAEF] px-1.5 py-1.5 flex items-center justify-around no-print">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
              activeTab === "overview" ? "text-[#0F766E] bg-[#0F766E]/10" : "text-[#6B7280]"
            }`}
          >
            <Home className="w-4 h-4" />
            <span>خانه</span>
          </button>
          <button
            onClick={() => setActiveTab("management")}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
              activeTab === "management" ? "text-[#0F766E] bg-[#0F766E]/10" : "text-[#6B7280]"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>کلاس‌ها</span>
          </button>
          {isTabAllowedByFlags("exams") && (
            <button
              onClick={() => setActiveTab("exams")}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                activeTab === "exams" ? "text-[#0F766E] bg-[#0F766E]/10" : "text-[#6B7280]"
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>آزمون</span>
            </button>
          )}
          {featureFlags.aiAssistant && (
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("schoolcrm:open-ai"))}
              className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold text-indigo-600 cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>دستیار AI</span>
            </button>
          )}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold text-[#6B7280] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span>منو</span>
          </button>
        </nav>
      )}
    </div>
  );
}
