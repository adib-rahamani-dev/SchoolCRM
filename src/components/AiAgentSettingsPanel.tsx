"use client";

import { useEffect, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  KeyRound,
  PlugZap,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { AiAgentConfig, AiToolRole } from "@/types/platform";

const META_MUSE_PRESETS = [
  {
    id: "muse-wonder-1.0",
    label: "Meta Muse Wonder 1.0",
    baseUrl: "https://api.muse.ai/v1",
    model: "muse-wonder-1.0",
  },
  {
    id: "muse-spark-1.3",
    label: "Meta Muse Spark 1.3",
    baseUrl: "https://api.muse.ai/v1",
    model: "muse-spark-1.3",
  },
  {
    id: "muse-ember",
    label: "Meta Muse Ember",
    baseUrl: "https://api.muse.ai/v1",
    model: "muse-ember",
  },
];

export default function AiAgentSettingsPanel() {
  const [config, setConfig] = useState<AiAgentConfig | null>(null);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingMcp, setTestingMcp] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [scopedLabel, setScopedLabel] = useState("");
  const [scopedRole, setScopedRole] = useState<AiToolRole>("teacher");
  const [scopedActorId, setScopedActorId] = useState("");

  function loadConfig() {
    fetch("/api/ai/agent-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) setConfig(d.config);
        if (typeof d?.pendingQueueCount === "number") {
          setPendingQueueCount(d.pendingQueueCount);
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    loadConfig();
  }, []);

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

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
      const data = await res.json().catch(() => ({}));
      if (res.ok) setStatusMsg("تنظیمات ایجنت هوش مصنوعی ذخیره شد.");
      else setStatusMsg(data.error || "خطا در ذخیره تنظیمات.");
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

  async function handleRevokeKey() {
    const res = await fetch("/api/ai/agent-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke_key" }),
    });
    const data = await res.json();
    if (data?.config) {
      setConfig(data.config);
      setStatusMsg("کلید اصلی API باطل (Revoke) شد.");
    }
  }

  async function handleCreateScopedKey() {
    const res = await fetch("/api/ai/agent-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_scoped_key",
        label: scopedLabel || `کلید ${scopedRole}`,
        role: scopedRole,
        actorId: scopedActorId || undefined,
      }),
    });
    const data = await res.json();
    if (data?.config) {
      setConfig(data.config);
      setScopedLabel("");
      setScopedActorId("");
      setStatusMsg("کلید نقش‌محور جدید ساخته شد.");
    }
  }

  async function handleDeleteScopedKey(keyId: string) {
    const res = await fetch("/api/ai/agent-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_scoped_key", keyId }),
    });
    const data = await res.json();
    if (data?.config) {
      setConfig(data.config);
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

  async function handleTestMcp() {
    setTestingMcp(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ai/agent-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_mcp" }),
      });
      const data = await res.json();
      setStatusMsg(data.message || data.error || "تست MCP انجام شد.");
    } finally {
      setTestingMcp(false);
    }
  }

  if (!config) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        در حال بارگذاری تنظیمات ایجنت هوش مصنوعی...
      </div>
    );
  }

  const mcpUrl = "https://crm.redt.pro/api/mcp";
  const openApiUrl = "https://crm.redt.pro/api/v1/ai-agent/openapi.json";
  const museSetupMessage = `Connect to SchoolCRM Remote MCP Server:\n- MCP Endpoint (Streamable HTTP): ${mcpUrl}\n- OpenAPI 3.1 Spec: ${openApiUrl}\n- Auth: Bearer Token (store ONLY in Muse Secure Credentials Store)`;

  const museQueueInstruction = `به عنوان دستیار رسمی SchoolCRM، هر چند دقیقه ابزار MCP زیر را اجرا کن:\n1) ابزار get_pending_ai_messages را صدا بزن تا پیام‌های در انتظار را بگیری.\n2) متناسب با userRole هر کاربر (student / teacher / admin / parent) و با استفاده از ابزارهای مجاز همان نقش، پاسخ دقیق فارسی آماده کن.\n3) پاسخ را با ابزار reply_to_ai_message (شامل messageId و replyText) ثبت کن تا بلافاصله برای کاربر نمایش داده شود.`;

  const curlSample = `curl -X POST "${mcpUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${config.apiKey || "YOUR_AI_AGENT_API_KEY"}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

  return (
    <div dir="rtl" className="space-y-6">
      {/* Mode Switcher + Live Queue Banner */}
      <div className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-sm dark:border-indigo-900/50 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              حالت پردازش دستیار هوشمند (Muse Relay Queue vs External LLM)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              در حالت صف MCP، پیام‌های کاربران بدون نیاز به کلید مدل خارجی مستقیماً توسط Meta Muse پاسخ داده می‌شوند.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800 dark:bg-violet-950 dark:text-violet-200">
              پیام‌های در انتظار پاسخ میوز: {pendingQueueCount}
            </span>
            <button
              type="button"
              onClick={loadConfig}
              title="بروزرسانی شمارنده صف"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => setConfig({ ...config, mode: "muse_queue" })}
            className={`rounded-xl border p-3.5 text-right transition ${
              (config.mode ?? "muse_queue") === "muse_queue"
                ? "border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20 dark:bg-indigo-950/40"
                : "border-slate-200 bg-slate-50/60 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/40"
            }`}
          >
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              کنترل مستقیم توسط میوز (صف MCP — بدون نیاز به کلید مدل)
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              پیام‌ها در صف `aiMessageQueue` قرار می‌گیرند و میوز از طریق `get_pending_ai_messages` و `reply_to_ai_message` پاسخ می‌دهد.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setConfig({ ...config, mode: "external_llm" })}
            className={`rounded-xl border p-3.5 text-right transition ${
              config.mode === "external_llm"
                ? "border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20 dark:bg-indigo-950/40"
                : "border-slate-200 bg-slate-50/60 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/40"
            }`}
          >
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              اتصال مستقیم به API مدل
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              ارسال مستقیم گفتگوها به Endpoint و کلید مدل OpenAI-compatible یا Meta Model API.
            </div>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
          <span className="text-[11px] text-slate-600 dark:text-slate-300">
            دستورالعمل آماده برای Meta Muse جهت پردازش دوره‌ای صف پیام‌ها:
          </span>
          <button
            type="button"
            onClick={() => copyText("muse-queue-inst", museQueueInstruction)}
            className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
          >
            {copiedId === "muse-queue-inst" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            کپی دستورالعمل صف میوز
          </button>
        </div>
      </div>

      {/* Outbound LLM / Meta Model API */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                تنظیمات ایجنت هوش مصنوعی و مدل‌های میوز (Meta Model API)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                اتصال دوطرفه با مدل‌های Meta Muse و سرویس‌های OpenAI-compatible همراه با SSRF Guard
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
            فعال‌سازی API و سرور MCP
          </label>
        </div>

        {/* 1-Click Meta Model Presets */}
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/30">
          <span className="flex items-center gap-1 text-xs font-bold text-indigo-800 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            پریست‌های سریع Meta Muse:
          </span>
          {META_MUSE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                setConfig({
                  ...config,
                  agentBaseUrl: preset.baseUrl,
                  agentModel: preset.model,
                })
              }
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                config.agentModel === preset.model
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-indigo-700 hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-300"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              کلید Bearer API ورودی (Admin Master Key)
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
                تولید / چرخش
              </button>
              {config.apiKey && (
                <button
                  type="button"
                  onClick={handleRevokeKey}
                  title="ابطال کلید"
                  className="flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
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
              placeholder="https://api.muse.ai/v1"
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
              placeholder="muse-wonder-1.0"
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
            تست اتصال مدل خروجی
          </button>
        </div>
      </div>

      {/* Meta Muse Inbound MCP Card */}
      <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-violet-50/80 to-indigo-50/70 p-5 shadow-sm dark:border-violet-800/50 dark:from-violet-950/30 dark:to-indigo-950/30">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                اتصال به ایجنت میوز (Meta Muse)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                پشتیبانی کامل از Remote MCP (JSON-RPC 2.0) و OpenAPI 3.1 Custom Connector
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTestMcp}
            disabled={testingMcp}
            className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            {testingMcp ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
            تست اتصال MCP
          </button>
        </div>

        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          نکته امنیتی: کلید API را فقط در بخش <strong>Secure Credentials Store</strong> ایجنت میوز وارد کنید و هرگز داخل پرامپت متنی قرار ندهید.
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-1 text-[11px] font-bold text-slate-500">آدرس MCP سرور (Streamable HTTP)</div>
            <div className="flex items-center justify-between gap-2">
              <code dir="ltr" className="truncate text-xs font-mono text-indigo-600 dark:text-indigo-400">
                {mcpUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText("mcp", mcpUrl)}
                className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] hover:bg-slate-200 dark:bg-slate-800"
              >
                {copiedId === "mcp" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-1 text-[11px] font-bold text-slate-500">آدرس OpenAPI 3.1 Spec</div>
            <div className="flex items-center justify-between gap-2">
              <code dir="ltr" className="truncate text-xs font-mono text-indigo-600 dark:text-indigo-400">
                {openApiUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText("openapi", openApiUrl)}
                className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] hover:bg-slate-200 dark:bg-slate-800"
              >
                {copiedId === "openapi" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            پیام آماده تنظیم اتصال در Meta Muse:
          </span>
          <button
            type="button"
            onClick={() => copyText("muse-msg", museSetupMessage)}
            className="flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            {copiedId === "muse-msg" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            کپی پیام راهنمای اتصال Muse
          </button>
        </div>

        {/* Role-scoped API Keys */}
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            کلیدهای نقش‌محور (Role-Scoped Keys) برای MCP
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={scopedLabel}
              onChange={(e) => setScopedLabel(e.target.value)}
              placeholder="عنوان کلید (مثلاً Muse دبیر ریاضی)"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={scopedRole}
              onChange={(e) => setScopedRole(e.target.value as AiToolRole)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="admin">مدیر کل (admin)</option>
              <option value="teacher">دبیر (teacher)</option>
              <option value="student">دانش‌آموز (student)</option>
              <option value="parent">اولیا (parent)</option>
            </select>
            <input
              type="text"
              dir="ltr"
              value={scopedActorId}
              onChange={(e) => setScopedActorId(e.target.value)}
              placeholder="actorId (اختیاری)"
              className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={handleCreateScopedKey}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-indigo-600"
            >
              ساخت کلید
            </button>
          </div>
          {(config.scopedKeys ?? []).length > 0 && (
            <div className="space-y-1.5">
              {(config.scopedKeys ?? []).map((sk) => (
                <div
                  key={sk.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{sk.label}</span>
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {sk.role}
                    </span>
                    <code dir="ltr" className="text-[11px] font-mono text-slate-500">
                      {sk.key.slice(0, 18)}...
                    </code>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyText(sk.id, sk.key)}
                      className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedId === sk.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteScopedKey(sk.id)}
                      className="rounded p-1 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick cURL sample */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-900 p-5 text-slate-100">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-indigo-300">
            نمونه فراخوانی MCP Server
          </span>
          <button
            type="button"
            onClick={() => copyText("curl", curlSample)}
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
          >
            {copiedId === "curl" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            کپی cURL
          </button>
        </div>
        <pre dir="ltr" className="overflow-x-auto text-[11px] leading-relaxed text-slate-300">
          {curlSample}
        </pre>
      </div>
    </div>
  );
}
