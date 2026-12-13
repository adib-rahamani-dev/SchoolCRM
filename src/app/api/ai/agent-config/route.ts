import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import { DEFAULT_AI_AGENT_CONFIG } from "@/types/platform";

const configUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  apiKey: z.string().optional(),
  agentBaseUrl: z.string().optional(),
  agentApiKey: z.string().optional(),
  agentModel: z.string().optional(),
  systemPrompt: z.string().optional(),
  rateLimitPerMinute: z.number().int().min(5).max(300).optional(),
});

function requireAdmin(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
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
  return NextResponse.json({
    config: db.aiAgentConfig ?? DEFAULT_AI_AGENT_CONFIG,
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
  const body = (await req.json().catch(() => ({}))) as { action?: string };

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

  if (body.action === "test_connection") {
    const db = await readSchoolDb();
    const cfg = db.aiAgentConfig;
    if (!cfg?.agentBaseUrl?.trim()) {
      return NextResponse.json(
        { ok: false, error: "آدرس Endpoint ایجنت خارجی تنظیم نشده است." },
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
        message: res.ok ? "اتصال به ایجنت خارجی با موفقیت برقرار شد." : `خطای HTTP ${res.status}`,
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
