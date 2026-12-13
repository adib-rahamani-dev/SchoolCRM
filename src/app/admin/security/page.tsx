"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Database, HardDriveDownload, Search, ShieldAlert } from "lucide-react";

interface AuditLogItem {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  category?: string;
  action: string;
  ip: string;
  details: string;
}

export default function AdminSecurityPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [backups, setBackups] = useState<{ name: string; sizeKb: number }[]>([]);
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(q = "") {
    const res = await fetch(`/api/admin/security?q=${encodeURIComponent(q)}`);
    if (!res.ok) {
      setError("این بخش فقط برای مدیر کل (Super Admin) قابل دسترسی است.");
      return;
    }
    const d = await res.json();
    setLogs(d.logs ?? []);
    setBackups(d.backups ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleBackup() {
    setMsg(null);
    const res = await fetch("/api/admin/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_backup" }),
    });
    if (res.ok) {
      setMsg("بکاپ دستی با موفقیت ایجاد شد.");
      await load(query);
    }
  }

  if (error) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-rose-600">
        {error}
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 p-4 sm:p-8 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-rose-600" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              مرکز امنیت، ممیزی و بکاپ (Super Admin)
            </h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleBackup}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <HardDriveDownload className="h-4 w-4" />
              ایجاد بکاپ دستی DB
            </button>
            <Link
              href="/admin/command-center"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              اتاق فرمان
            </Link>
          </div>
        </div>

        {msg && (
          <div className="rounded-xl bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700">
            {msg}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold">بکاپ‌های اخیر (.data/backups)</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {backups.map((b) => (
              <div
                key={b.name}
                dir="ltr"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
              >
                {b.name} ({b.sizeKb} KB)
              </div>
            ))}
            {backups.length === 0 && (
              <span className="text-xs text-slate-400">بکاپی یافت نشد.</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">لاگ‌های ممیزی امنیتی ({logs.length})</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load(query)}
                placeholder="جستجو بر اساس کاربر، عملیات یا IP..."
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => void load(query)}
                className="rounded-xl bg-slate-900 p-2 text-white"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {logs.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div>
                  <span className="font-bold text-indigo-600">{l.actor}</span> ({l.role}) —{" "}
                  <span className="font-mono text-[11px]">{l.action}</span>
                  <div className="mt-0.5 text-slate-600 dark:text-slate-300">{l.details}</div>
                </div>
                <div className="text-left text-[11px] text-slate-400">
                  <div>{l.timestamp}</div>
                  <div dir="ltr">{l.ip}</div>
                </div>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">
                لاگی ثبت نشده است.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
