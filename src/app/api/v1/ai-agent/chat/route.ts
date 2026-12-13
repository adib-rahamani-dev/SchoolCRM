import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateAiAgentRequest, resolveAiToolRole } from "@/lib/aiAgentAuth";
import {
  executeAiTool,
  getOpenAiToolsForRole,
  getRoleSystemPrompt,
  type AiToolContext,
} from "@/lib/aiToolRegistry";
import { getClientMeta, isPrivateOrLoopbackUrl } from "@/lib/rbac";
import { getMuseHealthSnapshot } from "@/lib/museHeartbeat";
import { getMuseScheduleState } from "@/lib/tehranTime";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import type {
  AiChatMessage,
  AiExecutedAction,
  AiPendingAction,
  AiQueuedMessage,
  AiToolRole,
} from "@/types/platform";

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  channel: z.enum(["assistant", "counseling", "study"]).optional(),
  contextSummary: z.string().optional(),
});

interface OpenAiToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface OpenAiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
}

async function runInternalIntentFallback(
  message: string,
  ctx: AiToolContext
): Promise<{ reply: string; executedActions: AiExecutedAction[] }> {
  const lower = message.toLowerCase();
  const executedActions: AiExecutedAction[] = [];

  const tryTool = async (name: string, args: Record<string, unknown> = {}) => {
    const out = await executeAiTool(name, args, ctx);
    if (out.status === "executed") {
      executedActions.push(out.executedAction);
      return out.result;
    }
    return null;
  };

  try {
    if (ctx.actorRole === "student") {
      if (lower.includes("برنامه") || lower.includes("هفتگی") || lower.includes("کلاس")) {
        const res = await tryTool("get_my_schedule");
        if (res) return { reply: `📅 ${res.summary}`, executedActions };
      }
      if (lower.includes("حضور") || lower.includes("غیاب")) {
        const res = await tryTool("get_my_attendance");
        if (res) return { reply: `✅ ${res.summary}`, executedActions };
      }
      if (lower.includes("نمره") || lower.includes("کارنامه") || lower.includes("معدل")) {
        const res = await tryTool("get_my_report_card");
        if (res) return { reply: `📊 ${res.summary}`, executedActions };
      }
      if (lower.includes("شهریه") || lower.includes("مالی") || lower.includes("قسط")) {
        const res = await tryTool("get_my_tuition_status");
        if (res) return { reply: `💳 ${res.summary}`, executedActions };
      }
      if (lower.includes("آزمون") || lower.includes("امتحان")) {
        const res = await tryTool("get_my_exams");
        if (res) return { reply: `📝 ${res.summary}`, executedActions };
      }
      return {
        reply:
          "سلام! من مربی مطالعه شما هستم. می‌توانید وضعیت برنامه هفتگی، حضور و غیاب، کارنامه، شهریه یا آزمون‌های خود را بپرسید یا بخواهید برنامه مطالعاتی و فلش‌کارت بسازم.",
        executedActions,
      };
    }

    if (ctx.actorRole === "teacher") {
      if (lower.includes("کلاس")) {
        const res = await tryTool("get_my_classes");
        if (res) return { reply: `🏫 ${res.summary}`, executedActions };
      }
      if (lower.includes("آزمون") || lower.includes("تحلیل") || lower.includes("نمرات")) {
        const res = await tryTool("get_class_exam_analytics");
        if (res) return { reply: `📊 ${res.summary}`, executedActions };
      }
      return {
        reply:
          "همکار گرامی، دستیار آموزشی آماده است. می‌توانید لیست کلاس‌ها، تحلیل آزمون‌ها، گزارش حضور و غیاب کلاس یا افزودن سوال به بانک سوال را درخواست کنید.",
        executedActions,
      };
    }

    if (ctx.actorRole === "admin") {
      if (lower.includes("زنده") || lower.includes("آنلاین") || lower.includes("همیار")) {
        const res = await tryTool("get_live_classrooms");
        if (res) return { reply: `📡 ${res.summary}`, executedActions };
      }
      if (lower.includes("شهریه") || lower.includes("فیش")) {
        const res = await tryTool("get_tuition_alerts");
        if (res) return { reply: `💳 ${res.summary}`, executedActions };
      }
      if (lower.includes("ریسک") || lower.includes("ضعیف") || lower.includes("پیگیری")) {
        const res = await tryTool("get_at_risk_students");
        if (res) return { reply: `⚠️ ${res.summary}`, executedActions };
      }
      if (lower.includes("آپدیت") || lower.includes("سرور") || lower.includes("گیت")) {
        const res = await tryTool("get_system_update_status");
        if (res) return { reply: `🔄 ${res.summary}`, executedActions };
      }
      if (lower.includes("خلاصه") || lower.includes("آمار") || lower.includes("وضعیت")) {
        const res = await tryTool("get_school_overview");
        if (res) return { reply: `🏫 ${res.summary}`, executedActions };
      }
      return {
        reply:
          "مدیر گرامی، کوپایلت اجرایی آماده است. برای دریافت آمار کل مدرسه، کلاس‌های زنده، دانش‌آموزان نیازمند پیگیری، فیش‌های شهریه یا وضعیت سرور پیام خود را بفرستید.",
        executedActions,
      };
    }
  } catch {
    // Graceful fallback below
  }

  return {
    reply:
      "پیام شما دریافت شد. برای پاسخ‌های هوشمند تحلیلی می‌توانید در تنظیمات ایجنت، کلید مدل میوز (Meta Model API) یا سرویس OpenAI-compatible را متصل کنید.",
    executedActions,
  };
}

export async function GET(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }
  const actorId = auth.actorId || auth.session?.userId || "external-agent";
  const db = await readSchoolDb();
  const cfg = db.aiAgentConfig;
  const effectiveMode =
    cfg?.mode === "external_llm" && cfg?.agentApiKey?.trim() && cfg?.agentBaseUrl?.trim()
      ? "external_llm"
      : "muse_queue";

  const baseMessages = [...(db.aiChatHistories?.[actorId] ?? [])];
  const seenQueueIds = new Set(
    baseMessages
      .map((m) => m.queueMessageId)
      .filter((id): id is string => Boolean(id))
  );
  const seenIds = new Set(baseMessages.map((m) => m.id));

  // Reconcile any answered queue items for actorId so Muse replies are never missing
  const answeredForActor = (db.aiMessageQueue ?? []).filter(
    (q) => q.userId === actorId && q.status === "answered" && q.replyText
  );
  for (const q of answeredForActor) {
    const expectedId = `msg-muse-${q.id}`;
    const alreadyHasSameReply = baseMessages.some(
      (m) =>
        m.role === "assistant" &&
        m.content === q.replyText &&
        Math.abs(
          new Date(m.createdAt).getTime() -
            new Date(q.answeredAt || q.createdAt).getTime()
        ) < 60_000
    );
    if (!seenQueueIds.has(q.id) && !seenIds.has(expectedId) && !alreadyHasSameReply) {
      baseMessages.push({
        id: expectedId,
        role: "assistant",
        content: q.replyText!,
        createdAt: q.answeredAt || q.createdAt,
        source: "external_agent",
        queueMessageId: q.id,
        ...(q.executedActions && q.executedActions.length > 0
          ? { executedActions: q.executedActions }
          : {}),
      });
      seenQueueIds.add(q.id);
      seenIds.add(expectedId);
    }
  }

  baseMessages.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const pendingMessages = (db.aiMessageQueue ?? []).filter(
    (m) => m.userId === actorId && m.status === "pending"
  );
  const museHealth = await getMuseHealthSnapshot();
  const museSchedule = getMuseScheduleState({ lastWakeAt: museHealth.lastWakeAt });

  return NextResponse.json(
    {
      userId: actorId,
      role: auth.actorRole ?? resolveAiToolRole(auth.session?.role),
      mode: effectiveMode,
      messages: baseMessages,
      pendingMessages,
      museSchedule,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Zero-trust role & actor resolution: ALWAYS from verified session or Bearer key
  const actorId = auth.actorId || auth.session!.userId;
  const actorName = auth.actorName || auth.session?.name || "کاربر";
  const actorRole: AiToolRole =
    auth.actorRole ?? resolveAiToolRole(auth.session?.role);
  const { ip, userAgent } = getClientMeta(req);

  const ctx: AiToolContext = {
    actorId,
    actorName,
    actorRole,
    ip,
    userAgent,
    via: "ai_agent",
  };

  const db = await readSchoolDb();
  const cfg = db.aiAgentConfig;
  const existing = db.aiChatHistories?.[actorId] ?? [];

  const userMsg: AiChatMessage = {
    id: `msg-${Date.now()}-u`,
    role: "user",
    content: parsed.data.message,
    createdAt: new Date().toISOString(),
  };

  const effectiveMode =
    cfg?.mode === "external_llm" && cfg?.agentApiKey?.trim() && cfg?.agentBaseUrl?.trim()
      ? "external_llm"
      : "muse_queue";

  if (effectiveMode === "muse_queue") {
    const queuedItem: AiQueuedMessage = {
      id: `mq-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      channel: parsed.data.channel ?? "assistant",
      message: parsed.data.message,
      ...(parsed.data.contextSummary ? { contextSummary: parsed.data.contextSummary } : {}),
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...existing, userMsg].slice(-50);
    db.aiChatHistories = {
      ...(db.aiChatHistories ?? {}),
      [actorId]: nextHistory,
    };
    db.aiMessageQueue = [...(db.aiMessageQueue ?? []), queuedItem].slice(-300);
    await writeSchoolDb(db);

    const pendingMessages = db.aiMessageQueue.filter(
      (m) => m.userId === actorId && m.status === "pending"
    );

    return NextResponse.json({
      ok: true,
      queued: true,
      mode: "muse_queue",
      messageId: queuedItem.id,
      status: "pending",
      notice:
        "پیام شما برای دستیار میوز ارسال شد؛ به محض پاسخ در همین صفحه نمایش داده می‌شود.",
      messages: nextHistory,
      pendingMessages,
    });
  }

  let replyText = "";
  let source: "internal" | "external_agent" = "internal";
  const executedActions: AiExecutedAction[] = [];
  let pendingAction: AiPendingAction | null = null;

  if (cfg?.agentBaseUrl?.trim() && !isPrivateOrLoopbackUrl(cfg.agentBaseUrl.trim())) {
    try {
      const baseUrl = cfg.agentBaseUrl.trim().replace(/\/+$/, "");
      const endpoint = baseUrl.endsWith("/chat/completions")
        ? baseUrl
        : `${baseUrl}/chat/completions`;

      const tools = getOpenAiToolsForRole(actorRole);
      const messagesPayload: OpenAiMessage[] = [
        {
          role: "system",
          content: getRoleSystemPrompt(actorRole, actorName, cfg.systemPrompt),
        },
        ...existing.slice(-8).map((m) => ({
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        })),
        {
          role: "user",
          content: parsed.data.contextSummary
            ? `[Context: ${parsed.data.contextSummary}]\n${parsed.data.message}`
            : parsed.data.message,
        },
      ];

      for (let step = 0; step < 4; step++) {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(cfg.agentApiKey ? { Authorization: `Bearer ${cfg.agentApiKey}` } : {}),
          },
          body: JSON.stringify({
            model: cfg.agentModel || "gpt-4o-mini",
            messages: messagesPayload,
            ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
            temperature: 0.4,
          }),
          signal: AbortSignal.timeout(20_000),
        });

        if (!res.ok) break;

        const data = (await res.json()) as {
          choices?: {
            message?: {
              content?: string | null;
              tool_calls?: OpenAiToolCall[];
            };
          }[];
          reply?: string;
          message?: string;
        };

        const msg = data.choices?.[0]?.message;
        const toolCalls = msg?.tool_calls ?? [];

        if (toolCalls.length === 0) {
          replyText = msg?.content || data.reply || data.message || "";
          if (replyText) source = "external_agent";
          break;
        }

        messagesPayload.push({
          role: "assistant",
          content: msg?.content ?? null,
          tool_calls: toolCalls,
        });

        let stoppedForConfirmation = false;
        for (const tc of toolCalls) {
          let toolArgs: unknown = {};
          try {
            toolArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {
            toolArgs = {};
          }

          try {
            const outcome = await executeAiTool(tc.function.name, toolArgs, ctx);
            if (outcome.status === "pending_confirmation") {
              pendingAction = outcome.pendingAction;
              stoppedForConfirmation = true;
              messagesPayload.push({
                role: "tool",
                tool_call_id: tc.id,
                content: JSON.stringify({
                  status: "pending_confirmation",
                  message: outcome.pendingAction.impactWarning,
                }),
              });
            } else {
              executedActions.push(outcome.executedAction);
              messagesPayload.push({
                role: "tool",
                tool_call_id: tc.id,
                content: JSON.stringify({
                  ok: true,
                  title: outcome.result.title,
                  summary: outcome.result.summary,
                  data: outcome.result.data,
                }),
              });
            }
          } catch (err) {
            messagesPayload.push({
              role: "tool",
              tool_call_id: tc.id,
              content: JSON.stringify({
                ok: false,
                error: err instanceof Error ? err.message : "Tool execution failed",
              }),
            });
          }
        }

        if (stoppedForConfirmation) {
          replyText =
            msg?.content ||
            `برای اجرای عملیات حساس «${pendingAction?.title}»، لطفاً کارت زیر را تأیید کنید.`;
          source = "external_agent";
          break;
        }
      }
    } catch {
      // Fall back gracefully if external agent is unreachable
    }
  }

  if (!replyText) {
    const fallback = await runInternalIntentFallback(parsed.data.message, ctx);
    replyText = fallback.reply;
    if (fallback.executedActions.length > 0) {
      executedActions.push(...fallback.executedActions);
    }
  }

  const assistantMsg: AiChatMessage = {
    id: `msg-${Date.now()}-a`,
    role: "assistant",
    content: replyText,
    createdAt: new Date().toISOString(),
    source,
    ...(executedActions.length > 0 ? { executedActions } : {}),
    ...(pendingAction ? { pendingAction } : {}),
  };

  // Re-read DB in case tools modified it during the loop
  const latestDb = await readSchoolDb();
  const latestHistory = latestDb.aiChatHistories?.[actorId] ?? existing;
  const nextHistory = [...latestHistory, userMsg, assistantMsg].slice(-50);
  latestDb.aiChatHistories = {
    ...(latestDb.aiChatHistories ?? {}),
    [actorId]: nextHistory,
  };
  await writeSchoolDb(latestDb);

  return NextResponse.json({
    ok: true,
    source,
    role: actorRole,
    reply: assistantMsg,
    executedActions,
    pendingAction,
    messages: nextHistory,
  });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }
  const actorId = auth.actorId || auth.session?.userId || "external-agent";
  const db = await readSchoolDb();
  if (db.aiChatHistories?.[actorId]) {
    delete db.aiChatHistories[actorId];
    await writeSchoolDb(db);
  }
  return NextResponse.json({ ok: true });
}
