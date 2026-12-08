"use client";

import React, { useState } from "react";
import {
  GraduationCap,
  Lock,
  User,
  ShieldCheck,
  Sun,
  Moon,
  ArrowLeft,
} from "lucide-react";
import type { SessionPayload } from "@/lib/security";
import type { MaintenanceModeConfig } from "@/types/crm";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";

interface LoginScreenProps {
  darkMode: boolean;
  maintenanceMode?: MaintenanceModeConfig;
  onToggleDark: () => void;
  onLoginSuccess: (session: SessionPayload) => void;
}

export function LoginScreen({
  darkMode,
  maintenanceMode,
  onToggleDark,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("نام کاربری و رمز عبور (کد ملی) الزامی است.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.session) {
        setError(data.error || "ورود ناموفق بود.");
        return;
      }
      onLoginSuccess(data.session as SessionPayload);
    } catch {
      setError("خطا در برقراری ارتباط با سرور.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] dark:bg-[#0B0F17] text-[#111827] dark:text-[#F3F4F6]">
      <MaintenanceBanner maintenanceMode={maintenanceMode} />
      <div className="flex-1 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-base font-extrabold block">مدرسه‌یار</span>
            <span className="text-xs text-[#6B7280]">
              ورود انحصاری با کد ملی (بدون دسترسی مهمان)
            </span>
          </div>
        </div>

        <button
          onClick={onToggleDark}
          className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] cursor-pointer"
          title={darkMode ? "حالت روز" : "حالت شب"}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8">
        <form
          onSubmit={handleSubmit}
          className="card-clean p-7 sm:p-8 space-y-6 flex flex-col justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-[#0F766E] dark:text-emerald-400 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              ورود فقط با نام کاربری و رمز (کد ملی)
            </div>
            <h1 className="text-2xl font-extrabold">ورود به سامانه</h1>
            <p className="text-xs text-[#6B7280]">
              هر دانش‌آموز پس از ورود، صرفاً به کلاس اختصاصی خود دسترسی دارد.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                نام کاربری (کد ملی)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="0451234561"
                  className="w-full pr-10 pl-4 py-3 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                رمز عبور (کد ملی)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="0451234561"
                  className="w-full pr-10 pl-4 py-3 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-semibold">
                {error}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D56] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <span>{loading ? "در حال بررسی اطلاعات..." : "ورود به پنل"}</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </form>
      </div>

      <div className="text-center text-xs text-[#6B7280]">
        SchoolCRM • دسترسی مهمان غیرفعال است
      </div>
      </div>
    </div>
  );
}
