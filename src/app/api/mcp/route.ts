import { NextRequest, NextResponse } from "next/server";
import { authenticateAiAgentRequest, resolveAiToolRole } from "@/lib/aiAgentAuth";
import {
  executeAiTool,
  getMcpToolsForRole,
  type AiToolContext,
} from "@/lib/aiToolRegistry";
import { appendAuditLog, readSchoolDb } from "@/lib/db";
import { recordMuseHeartbeat } from "@/lib/museHeartbeat";
import { getClientMeta } from "@/lib/rbac";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json({
    jsonrpc: "2.0",
    id: id ?? null,
    result,
  });
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  status = 200
) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    },
    { status }
  );
}

export async function GET(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }
  const role = auth.actorRole ?? resolveAiToolRole(auth.session?.role);
  return NextResponse.json({
    name: "schoolcrm-mcp",
    version: "1.0.0",
    protocol: "Streamable HTTP JSON-RPC 2.0",
    role,
    toolCount: getMcpToolsForRole(role).length,
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateAiAgentRequest(req, true);
  if (!auth.ok) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: auth.error || "Unauthorized" },
      },
      { status: auth.status || 401 }
    );
  }

  let body: JsonRpcRequest;
  try {
    body = (await req.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error: invalid JSON", 400);
  }

  if (body.jsonrpc !== "2.0" || !body.method) {
    return rpcError(body.id, -32600, "Invalid Request", 400);
  }

  const actorId = auth.actorId || auth.session?.userId || "mcp-admin";
  const actorName = auth.actorName || auth.session?.name || "MCP Connector";
  const actorRole = auth.actorRole ?? resolveAiToolRole(auth.session?.role);
  const { ip, userAgent } = getClientMeta(req);

  void recordMuseHeartbeat({ method: body.method });

  switch (body.method) {
    case "initialize": {
      return rpcOk(body.id, {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "SchoolCRM-MCP",
          version: "1.0.0",
        },
      });
    }

    case "notifications/initialized": {
      return rpcOk(body.id ?? null, { ok: true });
    }

    case "ping": {
      return rpcOk(body.id, {});
    }

    case "tools/list": {
      const tools = getMcpToolsForRole(actorRole);
      return rpcOk(body.id, { tools });
    }

    case "tools/call": {
      const params = body.params ?? {};
      const toolName = typeof params.name === "string" ? params.name : "";
      const rawArgs =
        params.arguments && typeof params.arguments === "object"
          ? { ...(params.arguments as Record<string, unknown>) }
          : {};

      if (!toolName) {
        return rpcError(body.id, -32602, "Missing tool name");
      }

      const confirmed = rawArgs.confirmed === true;
      delete rawArgs.confirmed;

      const ctx: AiToolContext = {
        actorId,
        actorName,
        actorRole,
        ip,
        userAgent,
        via: "mcp",
      };

      try {
        let replyLatencySec: number | undefined;
        if (toolName === "reply_to_ai_message" && typeof rawArgs.messageId === "string") {
          const db = await readSchoolDb();
          const qItem = (db.aiMessageQueue ?? []).find((m) => m.id === rawArgs.messageId);
          if (qItem?.createdAt) {
            replyLatencySec = Math.max(
              1,
              Math.round((Date.now() - new Date(qItem.createdAt).getTime()) / 1000)
            );
          }
        }

        const outcome = await executeAiTool(toolName, rawArgs, ctx, {
          confirmSensitive: confirmed,
        });

        if (toolName === "reply_to_ai_message" && outcome.status === "executed") {
          void recordMuseHeartbeat({
            method: "tools/call:reply_to_ai_message",
            replyLatencySec,
            forcePersist: true,
          });
        }

        if (outcome.status === "pending_confirmation") {
          await appendAuditLog({
            actorId,
            actor: actorName,
            role: actorRole === "parent" ? "student" : actorRole,
            category: "security",
            action: `MCP_SENSITIVE_BLOCKED_${toolName.toUpperCase()}`,
            ip,
            userAgent,
            severity: "warning",
            details: `ابزار حساس ${toolName} بدون پارامتر confirmed: true فراخوانی شد.`,
            meta: { via: "mcp", tool: toolName },
          });
          return rpcOk(body.id, {
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  requiresConfirmation: true,
                  warning: outcome.pendingAction.impactWarning,
                  instruction:
                    "این عملیات حساس است. برای اجرا مجدداً با پارامتر confirmed: true فراخوانی کنید.",
                }),
              },
            ],
          });
        }

        return rpcOk(body.id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                ok: true,
                title: outcome.result.title,
                summary: outcome.result.summary,
                data: outcome.result.data,
              }),
            },
          ],
        });
      } catch (err) {
        return rpcOk(body.id, {
          isError: true,
          content: [
            {
              type: "text",
              text: err instanceof Error ? err.message : "Tool execution failed",
            },
          ],
        });
      }
    }

    default:
      return rpcError(body.id, -32601, `Method not found: ${body.method}`);
  }
}
