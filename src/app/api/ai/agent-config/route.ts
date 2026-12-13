import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { getMcpToolsForRole } from "@/lib/aiToolRegistry";
import { isPrivateOrLoopbackUrl } from "@/lib/rbac";
import { verifySessionToken } from "@/lib/security";
import { DEFAULT_AI_AGENT_CONFIG, type AiToolRole } from "@/types/platform";

const configUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(["muse_queue", "external_llm"]).optional(),
  apiKey: z.string().optional(),
  agentBaseUrl: z.string().optional(),
  agentApiKey: z.string().optional(),
  agentModel: z.string().optional(),
  systemPrompt: z.string().optional(),
  rateLimitPerMinute: z.number().int().min(5).max(300).optional(),
});

function requireAdmin(req: NextRequest) {
  const cookie =
    req.cookies.get("schoolcrm_session")?.value ||
    req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || (session.role !== "admin" && session.role !== "deputy")) {
    return null;
  }
  return session;
}

export async function GET(req: NextRequest) {
  const session = requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const db = await readSchoolDb();
  const pendingQueueCount = (db.aiMessageQueue ?? []).filter(
    (m) => m.status === "pending"
  ).length;
  return NextResponse.json({
    config: db.aiAgentConfig ?? DEFAULT_AI_AGENT_CONFIG,
    pendingQueueCount,
    envApiKeyConfigured: Boolean(process.env.AI_AGENT_API_KEY),
  });
}

export async function PUT(req: NextRequest) {
  const session = requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = configUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
  }

  if (
    parsed.data.agentBaseUrl?.trim() &&
    isPrivateOrLoopbackUrl(parsed.data.agentBaseUrl.trim())
  ) {
    return NextResponse.json(
      { error: "آدرس Endpoint نباید به IP داخلی یا localhost اشاره کند (SSRF Guard)." },
      { status: 400 }
    );
  }

  const db = await readSchoolDb();
  const current = db.aiAgentConfig ?? { ...DEFAULT_AI_AGENT_CONFIG };
  db.aiAgentConfig = {
    ...current,
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  await writeSchoolDb(db);
  return NextResponse.json({ ok: true, config: db.aiAgentConfig });
}

export async function POST(req: NextRequest) {
  const session = requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    label?: string;
    role?: AiToolRole;
    actorId?: string;
    keyId?: string;
  };

  if (body.action === "generate_key") {
    const newKey = `sk-schoolcrm-${crypto.randomBytes(20).toString("hex")}`;
    const db = await readSchoolDb();
    db.aiAgentConfig = {
      ...(db.aiAgentConfig ?? DEFAULT_AI_AGENT_CONFIG),
      apiKey: newKey,
      updatedAt: new Date().toISOString(),
    };
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, apiKey: newKey, config: db.aiAgentConfig });
  }

  if (body.action === "revoke_key") {
    const db = await readSchoolDb();
    db.aiAgentConfig = {
      ...(db.aiAgentConfig ?? DEFAULT_AI_AGENT_CONFIG),
      apiKey: "",
      updatedAt: new Date().toISOString(),
    };
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, config: db.aiAgentConfig });
  }

  if (body.action === "create_scoped_key") {
    const role: AiToolRole =
      body.role === "teacher" || body.role === "student" || body.role === "parent"
        ? body.role
        : "admin";
    const newKey = `sk-schoolcrm-${role}-${crypto.randomBytes(16).toString("hex")}`;
    const db = await readSchoolDb();
    const cfg = db.aiAgentConfig ?? { ...DEFAULT_AI_AGENT_CONFIG };
    const entry = {
      id: `skey-${Date.now()}`,
      label: (body.label || `کلید ${role}`).slice(0, 60),
      key: newKey,
      role,
      actorId: body.actorId?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    cfg.scopedKeys = [entry, ...(cfg.scopedKeys ?? [])].slice(0, 20);
    cfg.updatedAt = new Date().toISOString();
    db.aiAgentConfig = cfg;
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, config: cfg });
  }

  if (body.action === "delete_scoped_key" && body.keyId) {
    const db = await readSchoolDb();
    const cfg = db.aiAgentConfig ?? { ...DEFAULT_AI_AGENT_CONFIG };
    cfg.scopedKeys = (cfg.scopedKeys ?? []).filter((k) => k.id !== body.keyId);
    cfg.updatedAt = new Date().toISOString();
    db.aiAgentConfig = cfg;
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, config: cfg });
  }

  if (body.action === "test_mcp") {
    const db = await readSchoolDb();
    const cfg = db.aiAgentConfig ?? DEFAULT_AI_AGENT_CONFIG;
    const adminTools = getMcpToolsForRole("admin");
    const teacherTools = getMcpToolsForRole("teacher");
    const studentTools = getMcpToolsForRole("student");
    return NextResponse.json({
      ok: true,
      enabled: cfg.enabled,
      hasKey: Boolean(cfg.apiKey || process.env.AI_AGENT_API_KEY),
      message: `سرور MCP فعال است (${adminTools.length} ابزار مدیر، ${teacherTools.length} ابزار دبیر، ${studentTools.length} ابزار دانش‌آموز آماده فراخوانی).`,
    });
  }

  if (body.action === "test_connection") {
    const db = await readSchoolDb();
    const cfg = db.aiAgentConfig;
    if (!cfg?.agentBaseUrl?.trim()) {
      return NextResponse.json(
        { ok: false, error: "آدرس Endpoint ایجنت خارجی تنظیم نشده است." },
        { status: 400 }
      );
    }
    if (isPrivateOrLoopbackUrl(cfg.agentBaseUrl.trim())) {
      return NextResponse.json(
        { ok: false, error: "آدرس Endpoint توسط SSRF Guard مسدود شد." },
        { status: 400 }
      );
    }
    try {
      const baseUrl = cfg.agentBaseUrl.trim().replace(/\/+$/, "");
      const endpoint = baseUrl.endsWith("/chat/completions")
        ? baseUrl
        : `${baseUrl}/chat/completions`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.agentApiKey ? { Authorization: `Bearer ${cfg.agentApiKey}` } : {}),
        },
        body: JSON.stringify({
          model: cfg.agentModel || "gpt-4o-mini",
          messages: [{ role: "user", content: "سلام، تست اتصال SchoolCRM" }],
          max_tokens: 32,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      return NextResponse.json({
        ok: res.ok,
        status: res.status,
        message: res.ok
          ? "اتصال به ایجنت خارجی با موفقیت برقرار شد."
          : `خطای HTTP ${res.status}`,
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        error: err instanceof Error ? err.message : "خطا در برقراری ارتباط",
      });
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
