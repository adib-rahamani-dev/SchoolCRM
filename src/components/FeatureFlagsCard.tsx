"use client";

import { useEffect, useState } from "react";
import { Sliders, Zap, Sparkles, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { DEFAULT_FEATURE_FLAGS, type FeatureFlags } from "@/types/crm";

interface FlagMeta {
  key: keyof FeatureFlags;
  label: string;
  description: string;
  heavy?: boolean;
}

const FLAG_ITEMS: FlagMeta[] = [
  {
    key: "aiAssistant",
    label: "دستیار شناور هوشمند (همیار AI)",
    description: "چت‌بات شناور پایین صفحه و پایش خودکار صف پیام‌های آن",
    heavy: true,
  },
  {
    key: "aiCounselingAndStudy",
    label: "مشاوره و همیار مطالعه AI",
    description: "بخش‌های تحلیل و مشاوره هوشمند و درس با هوش مصنوعی",
    heavy: true,
  },
  {
    key: "commandPalette",
    label: "جستجوی سریع (Ctrl+K)",
    description: "پالت دستورات و ناوبری سریع صفحه‌کلید",
    heavy: true,
  },
  {
    key: "liveMonitoringPolling",
    label: "پایش زنده حضور و مانیتورینگ",
    description: "درخواست‌های دوره‌ای بروزرسانی حضور و غیاب و وضعیت زنده",
    heavy: true,
  },
  {
    key: "hybridExams",
    label: "آزمون آنلاین و بانک سوال",
    description: "برگزاری آزمون‌های ترکیبی و دسترسی به بانک سوالات",
  },
  {
    key: "tuition",
    label: "شهریه و امور مالی",
    description: "مدیریت پلن‌های شهریه، پرداخت‌ها و سوابق مالی",
  },
  {
    key: "dossier",
    label: "پرونده تحصیلی و سوابق",
    description: "پرونده جامع تحصیلی و سوابق انضباطی دانش‌آموزان",
  },
  {
    key: "ticketing",
    label: "سیستم تیکت و پشتیبانی",
    description: "ارسال و پیگیری تیکت‌های پشتیبانی کاربران",
  },
];

export function FeatureFlagsCard() {
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/features", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.ok && d.featureFlags) {
          setFlags({ ...DEFAULT_FEATURE_FLAGS, ...d.featureFlags });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveFlags(nextFlags: FeatureFlags, successText: string) {
    const prevFlags = flags;
    setFlags(nextFlags);
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/crm/features", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextFlags),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setFlags(prevFlags);
        setFeedback({
          ok: false,
          text: data?.error || "خطا در ذخیره تنظیمات قابلیت‌ها.",
        });
        return;
      }
      const saved: FeatureFlags = {
        ...DEFAULT_FEATURE_FLAGS,
        ...(data.featureFlags ?? nextFlags),
      };
      setFlags(saved);
      window.dispatchEvent(
        new CustomEvent("schoolcrm:features-updated", { detail: saved })
      );
      setFeedback({ ok: true, text: successText });
    } catch {
      setFlags(prevFlags);
      setFeedback({ ok: false, text: "خطای ارتباط با سرور." });
    } finally {
      setSaving(false);
    }
  }

  function handleToggle(key: keyof FeatureFlags) {
    const nextFlags: FeatureFlags = { ...flags, [key]: !flags[key] };
    void saveFlags(nextFlags, "تغییر وضعیت قابلیت با موفقیت اعمال شد.");
  }

  function applyUltraLightPreset() {
    const nextFlags: FeatureFlags = {
      ...flags,
      aiAssistant: false,
      aiCounselingAndStudy: false,
      commandPalette: false,
      liveMonitoringPolling: false,
    };
    void saveFlags(
      nextFlags,
      "حالت فوق‌سبک کلاس‌های شلوغ فعال شد (سرویس‌های سنگین و پایش پس‌زمینه متوقف شدند)."
    );
  }

  function applyFullPreset() {
    const nextFlags: FeatureFlags = {
      aiAssistant: true,
      aiCounselingAndStudy: true,
      hybridExams: true,
      tuition: true,
      dossier: true,
      ticketing: true,
      commandPalette: true,
      liveMonitoringPolling: true,
    };
    void saveFlags(nextFlags, "حالت کامل فعال شد (تمامی قابلیت‌های سامانه روشن هستند).");
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-teal-600" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              مدیریت قابلیت‌های سایت (فعال / غیرفعال)
            </h3>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            خاموش کردن قابلیت‌های غیرضروری در ساعات اوج کلاس‌ها، مصرف حافظه و درخواست‌های سرور را فوراً کاهش می‌دهد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={applyUltraLightPreset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-500/25 disabled:opacity-50 dark:text-amber-300 cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            حالت فوق‌سبک کلاس‌های شلوغ
          </button>
          <button
            type="button"
            disabled={loading || saving}
            onClick={applyFullPreset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            حالت کامل (همه قابلیت‌ها فعال)
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال دریافت وضعیت قابلیت‌ها...</span>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {FLAG_ITEMS.map((item) => {
            const enabled = flags[item.key];
            return (
              <div
                key={item.key}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                  enabled
                    ? "border-teal-200/80 bg-teal-50/40 dark:border-teal-900/50 dark:bg-teal-950/20"
                    : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    {item.heavy && (
                      <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                        سنگین
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  dir="ltr"
                  aria-checked={enabled}
                  disabled={saving}
                  onClick={() => handleToggle(item.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                    enabled ? "bg-teal-600" : "bg-slate-300 dark:bg-slate-600"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
