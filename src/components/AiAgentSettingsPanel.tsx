"use client";

import { useEffect, useState } from "react";
import { Bot, Check, Copy, KeyRound, PlugZap, RefreshCw, Save } from "lucide-react";
import type { AiAgentConfig } from "@/types/platform";

export default function AiAgentSettingsPanel() {
  const [config, setConfig] = useState<AiAgentConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/ai/agent-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) setConfig(d.config);
      })
      .catch(() => {});
  }, []);

  async function handleSave() {
    if (!config) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ai/agent-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (res.ok) setStatusMsg("تنظیمات ایجنت هوش مصنوعی ذخیره شد.");
      else setStatusMsg("خطا در ذخیره تنظیمات.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateKey() {
    const res = await fetch("/api/ai/agent-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate_key" }),
    });
    const data = await res.json();
    if (data?.config) {
      setConfig(data.config);
      setStatusMsg("کلید API جدید تولید و ذخیره شد.");
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ai/agent-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_connection" }),
      });
      const data = await res.json();
      setStatusMsg(data.message || data.error || "نتیجه تست دریافت شد.");
    } finally {
      setTesting(false);
    }
  }

  if (!config) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        در حال بارگذاری تنظیمات ایجنت هوش مصنوعی...
      </div>
    );
  }

  const curlSample = `curl -X GET "https://YOUR_DOMAIN/api/v1/ai-agent/context?studentId=st-101" \\
  -H "Authorization: Bearer ${config.apiKey || "YOUR_AI_AGENT_API_KEY"}"`;

  return (
    <div dir="rtl" className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                تنظیمات ایجنت هوش مصنوعی و API خارجی
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                اتصال دوطرفه با ایجنت‌های خارجی (`OpenAI-compatible` یا Webhook اختصاصی)
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-indigo-600"
            />
            فعال‌سازی API ایجنت خارجی
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              کلید Bearer API ورودی (`AI_AGENT_API_KEY`)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={config.apiKey}
                onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                placeholder="sk-schoolcrm-..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={handleGenerateKey}
                className="flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                <KeyRound className="h-3.5 w-3.5" />
                تولید کلید
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              محدودیت نرخ درخواست (در دقیقه)
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={config.rateLimitPerMinute}
              onChange={(e) =>
                setConfig({ ...config, rateLimitPerMinute: Number(e.target.value) || 30 })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              آدرس Endpoint ایجنت خارجی (`agentBaseUrl`)
            </label>
            <input
              type="url"
              dir="ltr"
              value={config.agentBaseUrl}
              onChange={(e) => setConfig({ ...config, agentBaseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              کلید API ایجنت خارجی (`agentApiKey`)
            </label>
            <input
              type="password"
              dir="ltr"
              value={config.agentApiKey}
              onChange={(e) => setConfig({ ...config, agentApiKey: e.target.value })}
              placeholder="sk-..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              نام مدل (`agentModel`)
            </label>
            <input
              type="text"
              dir="ltr"
              value={config.agentModel}
              onChange={(e) => setConfig({ ...config, agentModel: e.target.value })}
              placeholder="gpt-4o-mini"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              پرامپت سیستمی (`systemPrompt`)
            </label>
            <input
              type="text"
              value={config.systemPrompt}
              onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
            {statusMsg}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "در حال ذخیره..." : "ذخیره تنظیمات"}
          </button>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {testing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
            تست اتصال ایجنت خارجی
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-slate-900 p-5 text-slate-100">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-indigo-300">
            مستندات سریع API برای اتصال ایجنت خارجی
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(curlSample);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            کپی cURL
          </button>
        </div>
        <pre dir="ltr" className="overflow-x-auto text-[11px] leading-relaxed text-slate-300">
          {curlSample}
        </pre>
        <div className="mt-3 grid gap-2 text-[11px] text-slate-400 sm:grid-cols-3" dir="ltr">
          <div>POST /api/v1/ai-agent/chat</div>
          <div>GET /api/v1/ai-agent/context?studentId=...</div>
          <div>POST /api/v1/ai-agent/webhook</div>
        </div>
      </div>
    </div>
  );
}
