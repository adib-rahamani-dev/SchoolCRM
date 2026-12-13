import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateAiAgentRequest } from "@/lib/aiAgentAuth";
import { isPrivateOrLoopbackUrl } from "@/lib/rbac";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import type { AiChatMessage } from "@/types/platform";

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  userId: z.string().optional(),
  studentId: z.string().optional(),
  contextSummary: z.string().optional(),
});

function buildSmartFallbackReply(message: string, role?: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("برنامه") || lower.includes("مطالعه") || lower.includes("مشاوره")) {
    return "برای تنظیم برنامه مطالعاتی دقیق، پیشنهاد می‌کنم ابتدا دروس با ضریب بالاتر و نمرات پایین‌تر را در بازه‌های ۴۵ دقیقه‌ای (پومودورو) در ابتدای روز قرار دهید. می‌توانید از بخش «مشاوره هوشمند» برنامه هفتگی خودکار دریافت کنید.";
  }
  if (lower.includes("آزمون") || lower.includes("امتحان") || lower.includes("سوال")) {
    return "در بخش «آزمون آنلاین پیشرفته» می‌توانید آزمون‌های تستی و تشریحی را با مرور زمان‌بندی‌شده تمرین کنید و پس از پایان، تحلیل سوال‌به‌سوال و تراز خود را ببینید.";
  }
  if (lower.includes("شهریه") || lower.includes("پرداخت") || lower.includes("تیکت")) {
    return "وضعیت اقساط و ثبت فیش واریزی در بخش «مدیریت شهریه» قابل انجام است. همچنین برای پیگیری فوری می‌توانید از بخش «تیکت پشتیبانی» پیام ارسال کنید.";
  }
  const prefix = role === "teacher" ? "همکار گرامی، " : role === "admin" ? "مدیر گرامی، " : "";
  return `${prefix}پیام شما دریافت شد. در حال حاضر ایجنت خارجی متصل نیست، اما دستیار داخلی مدرسه آماده پاسخگویی به سوالات درسی، برنامه‌ریزی مطالعه و راهنمایی بخش‌های سامانه است.`;
}

export async function GET(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }
  const userId =
    auth.mode === "session"
      ? auth.session!.userId
      : req.nextUrl.searchParams.get("userId") || "external-agent";

  const db = await readSchoolDb();
  const messages = db.aiChatHistories?.[userId] ?? [];
  return NextResponse.json({ userId, messages });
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

  const db = await readSchoolDb();
  const cfg = db.aiAgentConfig;
  const targetUserId =
    auth.mode === "session"
      ? auth.session!.userId
      : parsed.data.userId || "external-agent";

  const existing = db.aiChatHistories?.[targetUserId] ?? [];
  const userMsg: AiChatMessage = {
    id: `msg-${Date.now()}-u`,
    role: "user",
    content: parsed.data.message,
    createdAt: new Date().toISOString(),
  };

  let replyText = "";
  let source: "internal" | "external_agent" = "internal";

  if (cfg?.agentBaseUrl?.trim() && !isPrivateOrLoopbackUrl(cfg.agentBaseUrl.trim())) {
    try {
      const baseUrl = cfg.agentBaseUrl.trim().replace(/\/+$/, "");
      const endpoint = baseUrl.endsWith("/chat/completions")
        ? baseUrl
        : `${baseUrl}/chat/completions`;

      const messagesPayload = [
        { role: "system", content: cfg.systemPrompt || "You are a helpful school AI assistant." },
        ...existing.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        {
          role: "user",
          content: parsed.data.contextSummary
            ? `[Context: ${parsed.data.contextSummary}]\n${parsed.data.message}`
            : parsed.data.message,
        },
      ];

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.agentApiKey ? { Authorization: `Bearer ${cfg.agentApiKey}` } : {}),
        },
        body: JSON.stringify({
          model: cfg.agentModel || "gpt-4o-mini",
          messages: messagesPayload,
          temperature: 0.5,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
          reply?: string;
          message?: string;
        };
        replyText =
          data.choices?.[0]?.message?.content ||
          data.reply ||
          data.message ||
          "";
        if (replyText) source = "external_agent";
      }
    } catch {
      // Fall back gracefully if external agent is unreachable
    }
  }

  if (!replyText) {
    replyText = buildSmartFallbackReply(parsed.data.message, auth.session?.role);
  }

  const assistantMsg: AiChatMessage = {
    id: `msg-${Date.now()}-a`,
    role: "assistant",
    content: replyText,
    createdAt: new Date().toISOString(),
    source,
  };

  const nextHistory = [...existing, userMsg, assistantMsg].slice(-50);
  db.aiChatHistories = {
    ...(db.aiChatHistories ?? {}),
    [targetUserId]: nextHistory,
  };
  await writeSchoolDb(db);

  return NextResponse.json({
    ok: true,
    source,
    reply: assistantMsg,
    messages: nextHistory,
  });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }
  const userId =
    auth.mode === "session"
      ? auth.session!.userId
      : req.nextUrl.searchParams.get("userId") || "external-agent";
  const db = await readSchoolDb();
  if (db.aiChatHistories?.[userId]) {
    delete db.aiChatHistories[userId];
    await writeSchoolDb(db);
  }
  return NextResponse.json({ ok: true });
}
