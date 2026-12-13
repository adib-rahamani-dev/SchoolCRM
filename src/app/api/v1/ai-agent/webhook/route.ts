import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateAiAgentRequest } from "@/lib/aiAgentAuth";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
const formatJalali = () => new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });

const webhookSchema = z.object({
  targetUserId: z.string().min(1),
  targetName: z.string().optional(),
  type: z.enum(["study_plan", "alert", "recommendation"]).default("recommendation"),
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(5000),
});

export async function POST(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, false);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await readSchoolDb();
  const { targetUserId, targetName, type, title, content } = parsed.data;
  const nowIso = new Date().toISOString();

  // Push into directLetters so it appears in the user's inbox/notifications
  db.directLetters = [
    {
      id: `ai-wh-${Date.now()}`,
      senderId: "ai-agent",
      senderName: "ایجنت هوشمند مدرسه",
      senderRoleTitle: "ایجنت هوشمند",
      recipientId: targetUserId,
      recipientName: targetName || targetUserId,
      title,
      body: `[${type === "study_plan" ? "برنامه مطالعه" : type === "alert" ? "هشدار" : "توصیه هوشمند"}] ${title}\n\n${content}`,
      createdAt: formatJalali(),
    },
    ...(db.directLetters ?? []),
  ];

  // Also append to the user's AI chat history
  const prevChat = db.aiChatHistories?.[targetUserId] ?? [];
  db.aiChatHistories = {
    ...(db.aiChatHistories ?? {}),
    [targetUserId]: [
      ...prevChat,
      {
        id: `msg-${Date.now()}-wh`,
        role: "assistant" as const,
        content: `📌 **${title}**\n${content}`,
        createdAt: nowIso,
        source: "external_agent" as const,
      },
    ].slice(-50),
  };

  await writeSchoolDb(db);
  return NextResponse.json({ ok: true, deliveredTo: targetUserId, type });
}
