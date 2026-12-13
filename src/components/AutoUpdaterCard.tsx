"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Download,
  Wrench,
  GitBranch,
  Loader2,
  ShieldCheck,
  Clock,
} from "lucide-react";

interface CommitSummary {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
}

interface DiagnosticCheck {
  id: string;
  name: string;
  status: "ok" | "warning" | "error" | "repaired";
  message: string;
  repairedAction?: string;
}

interface DiagnosticReport {
  timestamp: string;
  overallStatus: "healthy" | "repaired" | "issues_found";
  repairedCount: number;
  errorCount: number;
  checks: DiagnosticCheck[];
}

interface UpdaterState {
  config: {
    autoCheckEnabled: boolean;
    autoUpdateEnabled: boolean;
    autoRepairEnabled: boolean;
    checkIntervalMinutes: number;
    branch: string;
  };
  lastCheckedAt: string | null;
  lastUpdatedAt: string | null;
  lastStatus: "idle" | "up_to_date" | "update_available" | "updating" | "error";
  lastError: string | null;
  localCommit: CommitSummary | null;
  remoteCommit: CommitSummary | null;
  behindCount: number;
  aheadCount: number;
  pendingCommits: CommitSummary[];
  repoUrl: string;
  lastDiagnostics: DiagnosticReport | null;
}

export function AutoUpdaterCard() {
  const [state, setState] = useState<UpdaterState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<
    null | "check" | "update" | "diagnose" | "config"
  >(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/system/update", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; state?: UpdaterState };
      if (data.ok && data.state) {
        setState(data.state);
      }
    } catch {
      // ignore initial fetch error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  const runAction = async (
    action: "check" | "update" | "diagnose" | "config",
    extra?: Record<string, unknown>
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        state?: UpdaterState;
        updated?: boolean;
        error?: string;
      };
      if (data.ok && data.state) {
        setState(data.state);
        if (action === "check") {
          setFeedback(
            data.state.behindCount > 0
              ? `${data.state.behindCount} نسخه جدید در گیت‌هاب یافت شد.`
              : "سیستم روی آخرین نسخه گیت‌هاب قرار دارد."
          );
        } else if (action === "update") {
          setFeedback(
            data.updated
              ? "به‌روزرسانی از گیت‌هاب و عیب‌یابی خودکار با موفقیت انجام شد."
              : "سیستم از قبل به‌روز بود و سلامت آن بررسی شد."
          );
        } else if (action === "diagnose") {
          setFeedback("بررسی سلامت سیستم و رفع خودکار مشکلات انجام شد.");
        }
      } else if (data.error) {
        setFeedback(data.error);
      }
    } catch {
      setFeedback("خطا در ارتباط با سرویس به‌روزرسانی");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading || !state) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری وضعیت به‌روزرسانی گیت‌هاب...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <GitBranch className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              به‌روزرسانی خودکار و عیب‌یابی سیستم (GitHub)
            </h3>
            <p className="text-xs text-slate-500">
              بررسی خودکار سورس گیت‌هاب، دریافت آپدیت‌ها و رفع خودکار خطاهای احتمالی
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("check")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {busyAction === "check" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>بررسی گیت‌هاب</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("diagnose", { autoRepair: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            {busyAction === "diagnose" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wrench className="h-3.5 w-3.5" />
            )}
            <span>عیب‌یابی و تعمیر خودکار</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("update")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busyAction === "update" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {state.behindCount > 0
                ? `نصب آپدیت (${state.behindCount})`
                : "به‌روزرسانی و همگام‌سازی"}
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-medium text-indigo-800">
          {feedback}
        </div>
      )}

      {state.lastError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          خطا: {state.lastError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <div className="text-[11px] text-slate-500">نسخه فعلی (Commit)</div>
          <div className="mt-1 font-mono text-xs font-bold text-slate-800">
            {state.localCommit?.shortHash || "نامشخص"}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-slate-500">
            {state.localCommit?.message || "—"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <div className="text-[11px] text-slate-500">وضعیت مخزن گیت‌هاب</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">
            {state.behindCount > 0 ? (
              <span className="text-amber-600">
                {state.behindCount} کامیت جدید موجود است
              </span>
            ) : (
              <span className="text-emerald-600">به‌روز (Up to date)</span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
            <Clock className="h-3 w-3" />
            <span>
              آخرین بررسی:{" "}
              {state.lastCheckedAt
                ? new Date(state.lastCheckedAt).toLocaleString("fa-IR")
                : "هنوز بررسی نشده"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-2">
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
            <span>بررسی خودکار گیت‌هاب</span>
            <input
              type="checkbox"
              checked={state.config.autoCheckEnabled}
              onChange={(e) =>
                void runAction("config", {
                  config: { autoCheckEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-indigo-600"
            />
          </label>
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
            <span>آپدیت خودکار هنگام وجود نسخه جدید</span>
            <input
              type="checkbox"
              checked={state.config.autoUpdateEnabled}
              onChange={(e) =>
                void runAction("config", {
                  config: { autoUpdateEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-indigo-600"
            />
          </label>
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
            <span>عیب‌یابی و تعمیر خودکار مشکلات</span>
            <input
              type="checkbox"
              checked={state.config.autoRepairEnabled}
              onChange={(e) =>
                void runAction("config", {
                  config: { autoRepairEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-indigo-600"
            />
          </label>
        </div>
      </div>

      {state.lastDiagnostics && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>گزارش سلامت و عیب‌یابی سیستم</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {new Date(state.lastDiagnostics.timestamp).toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {state.lastDiagnostics.checks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
              >
                {chk.status === "ok" || chk.status === "repaired" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">{chk.name}</div>
                  <div className="text-[11px] text-slate-600 break-words">
                    {chk.message}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
