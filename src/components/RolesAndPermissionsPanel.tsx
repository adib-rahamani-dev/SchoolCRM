"use client";

import React, { useEffect, useState } from "react";
import {
  Shield,
  Check,
  RotateCcw,
  Loader2,
  Wrench,
  Clock,
  Save,
} from "lucide-react";
import {
  DEFAULT_GRANULAR_PERMISSIONS,
  PERMISSION_METADATA,
  type PermissionKey,
  type RolePermissionsConfig,
  type UserRole,
} from "@/lib/security";
import type { MaintenanceModeConfig } from "@/types/crm";

interface RolesAndPermissionsPanelProps {
  rolePermissions: RolePermissionsConfig;
  maintenanceMode: MaintenanceModeConfig;
  onSavePermissions: (next: RolePermissionsConfig) => Promise<boolean>;
  onSaveMaintenance: (payload: {
    enabled: boolean;
    message: string;
    endsAt?: string | null;
    durationMinutes?: number;
  }) => Promise<boolean>;
}

const ROLE_COLUMNS: { role: UserRole; label: string; hint: string }[] = [
  { role: "admin", label: "مدیر کل", hint: "دسترسی کامل" },
  { role: "deputy", label: "معاون آموزشی", hint: "مدیریت اجرایی" },
  { role: "teacher", label: "دبیر", hint: "آموزش و کلاس" },
  { role: "student", label: "دانش‌آموز", hint: "فراگیر" },
];

export function RolesAndPermissionsPanel({
  rolePermissions,
  maintenanceMode,
  onSavePermissions,
  onSaveMaintenance,
}: RolesAndPermissionsPanelProps) {
  const [draft, setDraft] = useState<RolePermissionsConfig>(rolePermissions);
  const [savingPerms, setSavingPerms] = useState(false);

  // Maintenance mode form state
  const [maintEnabled, setMaintEnabled] = useState(maintenanceMode.enabled);
  const [maintMessage, setMaintMessage] = useState(maintenanceMode.message);
  const [timerMode, setTimerMode] = useState<"duration" | "datetime">(
    "duration"
  );
  const [durationMinutes, setDurationMinutes] = useState(
    String(maintenanceMode.durationMinutes ?? 15)
  );
  const [endsAtInput, setEndsAtInput] = useState("");
  const [savingMaint, setSavingMaint] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDraft(rolePermissions);
    }, 0);
    return () => clearTimeout(timer);
  }, [rolePermissions]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMaintEnabled(maintenanceMode.enabled);
      setMaintMessage(maintenanceMode.message);
      if (maintenanceMode.durationMinutes) {
        setDurationMinutes(String(maintenanceMode.durationMinutes));
      }
      if (maintenanceMode.endsAt) {
        const d = new Date(maintenanceMode.endsAt);
        if (!Number.isNaN(d.getTime())) {
          const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
          setEndsAtInput(local);
        }
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [maintenanceMode]);

  const togglePermission = (role: UserRole, key: PermissionKey) => {
    setDraft((prev) => {
      const current = prev[role] || [];
      const exists = current.includes(key);
      const nextList = exists
        ? current.filter((p) => p !== key)
        : [...current, key];
      return {
        ...prev,
        [role]: nextList,
      };
    });
  };

  const handleSavePerms = async () => {
    if (savingPerms) return;
    setSavingPerms(true);
    try {
      await onSavePermissions(draft);
    } finally {
      setSavingPerms(false);
    }
  };

  const handleResetDefaults = async () => {
    if (savingPerms) return;
    setDraft(DEFAULT_GRANULAR_PERMISSIONS);
    setSavingPerms(true);
    try {
      await onSavePermissions(DEFAULT_GRANULAR_PERMISSIONS);
    } finally {
      setSavingPerms(false);
    }
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMaint) return;
    setSavingMaint(true);
    try {
      const mins = Math.max(0, Number(durationMinutes) || 0);
      await onSaveMaintenance({
        enabled: maintEnabled,
        message:
          maintMessage.trim() ||
          "سامانه در حال بروزرسانی است. لطفاً شکیبا باشید.",
        ...(timerMode === "datetime" && endsAtInput
          ? { endsAt: new Date(endsAtInput).toISOString() }
          : { durationMinutes: mins, endsAt: null }),
      });
    } finally {
      setSavingMaint(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* RBAC Matrix Card */}
      <div className="card-clean p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAEF] pb-4">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#0F766E]" />
              مدیریت نقش‌ها و دسترسی‌ها (RBAC)
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              تنظیم دسترسی‌های دقیق هر نقش در رابط کاربری و مسیرهای سرور (از جمله ساخت کلاس و ثبت نمره دستی برای دبیران).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={savingPerms}
              className="px-3.5 py-2 rounded-xl border border-[#E8EAEF] hover:bg-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بازنشانی پیش‌فرض
            </button>
            <button
              type="button"
              onClick={handleSavePerms}
              disabled={savingPerms}
              className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {savingPerms ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              ذخیره دسترسی‌ها
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E8EAEF] text-[#6B7280]">
                <th className="text-right py-3 px-3 font-bold min-w-[220px]">
                  مجوز / قابلیت
                </th>
                {ROLE_COLUMNS.map((col) => (
                  <th
                    key={col.role}
                    className="text-center py-3 px-3 font-bold min-w-[105px]"
                  >
                    <div>{col.label}</div>
                    <div className="text-[10px] font-normal text-[#9CA3AF]">
                      {col.hint}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAEF]">
              {PERMISSION_METADATA.map((perm) => (
                <tr key={perm.key} className="hover:bg-[#F8F9FB]/80">
                  <td className="py-3.5 px-3">
                    <div className="font-bold text-[#111827]">
                      {perm.label}
                    </div>
                    <div className="text-[11px] text-[#6B7280] mt-0.5">
                      {perm.description}
                    </div>
                    <div className="text-[10px] font-mono text-[#9CA3AF] mt-0.5">
                      {perm.key}
                    </div>
                  </td>
                  {ROLE_COLUMNS.map((col) => {
                    const enabled = (draft[col.role] || []).includes(perm.key);
                    return (
                      <td key={col.role} className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => togglePermission(col.role, perm.key)}
                          aria-pressed={enabled}
                          className={`w-10 h-6 rounded-full transition-colors inline-flex items-center px-0.5 cursor-pointer ${
                            enabled
                              ? "bg-[#0F766E] justify-end"
                              : "bg-[#D1D5DB] justify-start"
                          }`}
                          title={`${perm.label} برای ${col.label}: ${
                            enabled ? "فعال" : "غیرفعال"
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center">
                            {enabled && (
                              <Check className="w-3 h-3 text-[#0F766E]" />
                            )}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Update / Maintenance Mode Control Panel */}
      <form onSubmit={handleSaveMaintenance} className="card-clean p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EAEF] pb-4">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2">
              <Wrench className="w-5 h-5 text-amber-600" />
              حالت آپدیت / بروزرسانی سراسری
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              با فعال‌سازی این بخش، یک نوار اطلاع‌رسانی زنده همراه با شمارش معکوس در بالای تمام صفحات سامانه نمایش داده می‌شود.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMaintEnabled((v) => !v)}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              maintEnabled
                ? "bg-amber-500 text-white"
                : "bg-[#F4F5F7] text-[#6B7280] hover:bg-[#E5E7EB]"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                maintEnabled ? "bg-white animate-pulse" : "bg-[#9CA3AF]"
              }`}
            />
            {maintEnabled ? "حالت بروزرسانی فعال است" : "حالت بروزرسانی غیرفعال"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="md:col-span-2">
            <label className="block font-bold mb-1.5">
              متن اطلاعیه بروزرسانی (فارسی)
            </label>
            <input
              type="text"
              required
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              placeholder="مثال: سامانه در حال بروزرسانی نسخه جدید است، لطفاً چند دقیقه شکیبا باشید."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
            />
          </div>

          <div>
            <label className="block font-bold mb-1.5">نوع زمان‌بندی شمارش معکوس</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTimerMode("duration")}
                className={`flex-1 py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                  timerMode === "duration"
                    ? "bg-[#0F766E]/10 border-[#0F766E] text-[#0F766E]"
                    : "bg-[#F8F9FB] border-[#E8EAEF] text-[#6B7280]"
                }`}
              >
                مدت زمان (دقیقه)
              </button>
              <button
                type="button"
                onClick={() => setTimerMode("datetime")}
                className={`flex-1 py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                  timerMode === "datetime"
                    ? "bg-[#0F766E]/10 border-[#0F766E] text-[#0F766E]"
                    : "bg-[#F8F9FB] border-[#E8EAEF] text-[#6B7280]"
                }`}
              >
                تاریخ و ساعت پایان
              </button>
            </div>
          </div>

          <div>
            {timerMode === "duration" ? (
              <>
                <label className="block font-bold mb-1.5 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                  مدت زمان باقی‌مانده (دقیقه)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10080}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </>
            ) : (
              <>
                <label className="block font-bold mb-1.5 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                  زمان دقیق پایان بروزرسانی
                </label>
                <input
                  type="datetime-local"
                  value={endsAtInput}
                  onChange={(e) => setEndsAtInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF] font-mono"
                />
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingMaint}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {savingMaint ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            اعمال و ذخیره وضعیت بروزرسانی
          </button>
        </div>
      </form>
    </div>
  );
}
