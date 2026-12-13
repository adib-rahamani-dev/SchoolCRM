import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateAiAgentRequest, resolveAiToolRole } from "@/lib/aiAgentAuth";
import { resolvePendingAction, type AiToolContext } from "@/lib/aiToolRegistry";
import { getClientMeta } from "@/lib/rbac";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";

const confirmSchema = z.object({
  actionId: z.string().min(1),
  decision: z.enum(["confirm", "cancel"]),
});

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

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const actorId = auth.actorId || auth.session!.userId;
  const actorName = auth.actorName || auth.session?.name || "کاربر";
  const actorRole = auth.actorRole ?? resolveAiToolRole(auth.session?.role);
  const { ip, userAgent } = getClientMeta(req);

  const ctx: AiToolContext = {
    actorId,
    actorName,
    actorRole,
    ip,
    userAgent,
    via: "ai_agent",
  };

  try {
    const outcome = await resolvePendingAction(
      parsed.data.actionId,
      parsed.data.decision,
      ctx
    );

    const db = await readSchoolDb();
    const history = db.aiChatHistories?.[actorId] ?? [];
    const updatedHistory = history.map((m) =>
      m.pendingAction?.actionId === parsed.data.actionId
        ? {
            ...m,
            pendingAction: {
              ...m.pendingAction,
              status: outcome.status,
            },
            ...(outcome.executedAction
              ? {
                  executedActions: [
                    ...(m.executedActions ?? []),
                    outcome.executedAction,
                  ],
                }
              : {}),
          }
        : m
    );
    db.aiChatHistories = {
      ...(db.aiChatHistories ?? {}),
      [actorId]: updatedHistory,
    };
    await writeSchoolDb(db);

    return NextResponse.json({
      ok: true,
      status: outcome.status,
      message: outcome.message,
      executedAction: outcome.executedAction ?? null,
      messages: updatedHistory,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "خطا در پردازش تایید عملیات",
      },
      { status: 400 }
    );
  }
}
