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
import type { UserRole } from "@/lib/security";

interface LoginScreenProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onLoginSuccess: (user: { role: UserRole; name: string }) => void;
}

const DEMO_ACCOUNTS: {
  role: UserRole;
  label: string;
  name: string;
  username: string;
  desc: string;
}[] = [
  {
    role: "admin",
    label: "مدیر کل",
    name: "دکتر سهراب مرادی",
    username: "admin",
    desc: "دسترسی کامل به مجموعه، همیار، مانیتورینگ و امنیت",
  },
  {
    role: "deputy",
    label: "معاون آموزشی",
    name: "مهندس فرهاد کریمی",
    username: "deputy",
    desc: "مدیریت کلاس‌ها، حضور و غیاب، برنامه و کارنامه",
  },
  {
    role: "teacher",
    label: "دبیر",
    name: "استاد مریم شریفی",
    username: "teacher",
    desc: "برگزاری کلاس آنلاین، آزمون و ثبت حضور و غیاب",
  },
  {
    role: "student",
    label: "دانش‌آموز",
    name: "امیرحسین رضایی",
    username: "40310101",
    desc: "پنل ساده ورود به کلاس آنلاین و آزمون",
  },
];

export function LoginScreen({
  darkMode,
  onToggleDark,
  onLoginSuccess,
}: LoginScreenProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>("admin");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("••••••••");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectAccount = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setSelectedRole(acc.role);
    setUsername(acc.username);
    setPassword("••••••••");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("لطفاً نام کاربری و رمز عبور را وارد کنید.");
      return;
    }

    setLoading(true);
    setError(null);

    const matched =
      DEMO_ACCOUNTS.find((a) => a.role === selectedRole) || DEMO_ACCOUNTS[0];

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: matched.role,
          name: matched.name,
          username: username.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ورود ناموفق بود.");
        return;
      }
      onLoginSuccess({ role: matched.role, name: matched.name });
    } catch {
      setError("خطا در برقراری ارتباط با سرور.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-8 bg-[#F4F5F7] dark:bg-[#0B0F17] text-[#111827] dark:text-[#F3F4F6]">
      {/* Top Bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-base font-extrabold block">مدرسه‌یار</span>
            <span className="text-xs text-[#6B7280]">
              سامانه کنترل و مدیریت آموزشی
            </span>
          </div>
        </div>

        <button
          onClick={onToggleDark}
          className="p-2.5 rounded-xl bg-white border border-[#E8EAEF] text-[#111827] cursor-pointer"
          title={darkMode ? "حالت روز" : "حالت شب"}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Center Login Card */}
      <div className="max-w-4xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-5 gap-6 items-stretch">
        {/* Login Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 card-clean p-7 sm:p-8 space-y-6 flex flex-col justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-[#0F766E] dark:text-emerald-400 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              ورود امن با توکن امضاشده
            </div>
            <h1 className="text-2xl font-extrabold">ورود به حساب کاربری</h1>
            <p className="text-xs text-[#6B7280]">
              پس از ورود، محیط سامانه دقیقاً بر اساس نقش شما نمایش داده می‌شود.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                نام کاربری / کد دانش‌آموزی
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 text-sm bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                رمز عبور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
            <span>{loading ? "در حال احراز هویت..." : "ورود به پنل"}</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </form>

        {/* Role Selector Cards */}
        <div className="lg:col-span-2 card-clean p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold">انتخاب سریع نقش (تست)</h2>
            <p className="text-xs text-[#6B7280] mt-1">
              هر نقش پنل و دسترسی کاملاً مجزا دارد:
            </p>
          </div>

          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const active = selectedRole === acc.role;
              return (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => selectAccount(acc)}
                  className={`w-full p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                    active
                      ? "border-[#0F766E] bg-[#0F766E]/10"
                      : "border-[#E8EAEF] bg-[#F8F9FB] hover:border-[#0F766E]/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{acc.label}</span>
                    <span className="text-[11px] font-mono text-[#6B7280]">
                      {acc.username}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-1 leading-relaxed">
                    {acc.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-[#6B7280]">
        SchoolCRM • محافظت‌شده با WAF، Rate Limiter و توکن HMAC-SHA256
      </div>
    </div>
  );
}
