"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  CreditCard,
  FileCheck2,
  FolderOpen,
  GraduationCap,
  Home,
  LifeBuoy,
  Search,
  Server,
  Shield,
  Users,
  Video,
  X,
} from "lucide-react";

export interface CommandPaletteItem {
  id: string;
  label: string;
  sublabel?: string;
  category: "صفحه" | "دانش‌آموز" | "کلاس" | "آزمون" | "مدیریت";
  tabId?: string;
  href?: string;
  openAi?: boolean;
}

interface Props {
  role?: string;
  students?: { id: string; name: string; classCode: string }[];
  classes?: { id: string; code: string; title: string }[];
  exams?: { id: string; title: string; subject: string }[];
  onSelectTab?: (tabId: string) => void;
}

const STATIC_ITEMS: CommandPaletteItem[] = [
  { id: "nav-overview", label: "داشبورد و خانه", category: "صفحه", tabId: "overview" },
  { id: "nav-online-class", label: "کلاس آنلاین", category: "صفحه", tabId: "online-class" },
  { id: "nav-exams", label: "آزمون آنلاین", category: "صفحه", tabId: "exams" },
  { id: "nav-management", label: "کلاس‌ها و حضور غیاب", category: "صفحه", tabId: "management" },
  { id: "nav-reports", label: "کارنامه و تنظیمات", category: "صفحه", tabId: "reports" },
  { id: "nav-ai-study", label: "درس با هوش مصنوعی (AI Study Companion)", category: "صفحه", tabId: "ai-study" },
  { id: "nav-tickets", label: "تیکت پشتیبانی", category: "صفحه", tabId: "tickets" },
  { id: "nav-tuition", label: "شهریه و امور مالی", category: "صفحه", tabId: "tuition" },
  { id: "nav-dossier", label: "پرونده تحصیلی دانش‌آموزان", category: "صفحه", tabId: "dossier" },
  { id: "nav-ai-open", label: "باز کردن دستیار هوشمند (AI Copilot)", category: "صفحه", openAi: true },
];

const ADMIN_ITEMS: CommandPaletteItem[] = [
  { id: "adm-cmd", label: "اتاق فرمان زنده و آپدیت سرور", sublabel: "/admin/command-center", category: "مدیریت", href: "/admin/command-center" },
  { id: "adm-analytics", label: "تحلیل دیتا و هوش تجاری", sublabel: "/admin/analytics", category: "مدیریت", href: "/admin/analytics" },
  { id: "adm-security", label: "مرکز امنیت و لاگ‌ها", sublabel: "/admin/security", category: "مدیریت", href: "/admin/security" },
  { id: "adm-agent", label: "تنظیمات ایجنت AI و Meta Muse MCP", category: "مدیریت", tabId: "ai-agent-settings" },
  { id: "adm-rbac", label: "مدیریت نقش‌ها و دسترسی‌ها", category: "مدیریت", tabId: "rbac" },
];

function getIcon(item: CommandPaletteItem) {
  if (item.openAi) return <Bot className="h-4 w-4 text-violet-500" />;
  if (item.category === "دانش‌آموز") return <GraduationCap className="h-4 w-4 text-sky-500" />;
  if (item.category === "کلاس") return <Users className="h-4 w-4 text-emerald-500" />;
  if (item.category === "آزمون") return <FileCheck2 className="h-4 w-4 text-amber-500" />;
  if (item.href === "/admin/command-center") return <Server className="h-4 w-4 text-indigo-500" />;
  if (item.href === "/admin/security") return <Shield className="h-4 w-4 text-rose-500" />;
  if (item.href === "/admin/analytics") return <Activity className="h-4 w-4 text-indigo-500" />;
  if (item.tabId === "online-class") return <Video className="h-4 w-4 text-indigo-500" />;
  if (item.tabId === "reports") return <Award className="h-4 w-4 text-amber-500" />;
  if (item.tabId === "ai-study") return <BookOpen className="h-4 w-4 text-violet-500" />;
  if (item.tabId === "tuition") return <CreditCard className="h-4 w-4 text-emerald-500" />;
  if (item.tabId === "dossier") return <FolderOpen className="h-4 w-4 text-sky-500" />;
  if (item.tabId === "tickets") return <LifeBuoy className="h-4 w-4 text-rose-500" />;
  return <Home className="h-4 w-4 text-slate-400" />;
}

export default function CommandPalette({
  role = "admin",
  students = [],
  classes = [],
  exams = [],
  onSelectTab,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenEvt = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("schoolcrm:open-palette", onOpenEvt);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("schoolcrm:open-palette", onOpenEvt);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo(() => {
    const isAdmin = role === "admin" || role === "deputy";
    const list: CommandPaletteItem[] = [
      ...STATIC_ITEMS,
      ...(isAdmin ? ADMIN_ITEMS : []),
      ...students.slice(0, 60).map((s) => ({
        id: `st-${s.id}`,
        label: s.name,
        sublabel: `کلاس ${s.classCode}`,
        category: "دانش‌آموز" as const,
        tabId: "dossier",
      })),
      ...classes.slice(0, 40).map((c) => ({
        id: `cls-${c.id}`,
        label: c.title,
        sublabel: `کد ${c.code}`,
        category: "کلاس" as const,
        tabId: "management",
      })),
      ...exams.slice(0, 40).map((ex) => ({
        id: `ex-${ex.id}`,
        label: ex.title,
        sublabel: ex.subject,
        category: "آزمون" as const,
        tabId: "exams",
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          (it.sublabel && it.sublabel.toLowerCase().includes(q)) ||
          it.category.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [role, students, classes, exams, query]);

  function handleSelect(item: CommandPaletteItem) {
    setOpen(false);
    if (item.openAi) {
      window.dispatchEvent(new CustomEvent("schoolcrm:open-ai"));
      return;
    }
    if (item.href) {
      window.location.href = item.href;
      return;
    }
    if (item.tabId) {
      if (onSelectTab) {
        onSelectTab(item.tabId);
      } else {
        window.dispatchEvent(
          new CustomEvent("schoolcrm:ai-action", { detail: { tabId: item.tabId } })
        );
      }
    }
  }

  if (!open) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/50 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سریع دانش‌آموز، کلاس، آزمون، کارنامه یا صفحه مدیریت..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <kbd className="hidden rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 sm:inline dark:border-slate-700 dark:bg-slate-800">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              موردی با این عبارت یافت نشد.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right text-xs transition hover:bg-indigo-50/80 dark:hover:bg-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  {getIcon(item)}
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="text-[11px] text-slate-500">{item.sublabel}</div>
                    )}
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
