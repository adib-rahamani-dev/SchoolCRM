import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const origin =
    req.headers.get("x-forwarded-host")
      ? `${req.headers.get("x-forwarded-proto") || "https"}://${req.headers.get("x-forwarded-host")}`
      : req.nextUrl.origin;

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "SchoolCRM AI Agent & MCP Connector API",
      version: "1.0.0",
      description:
        "Role-based SchoolCRM API for Meta Muse Custom Connectors and external AI agents.",
    },
    servers: [{ url: origin, description: "SchoolCRM Production Server" }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "SchoolCRM AI Agent API Key (admin or role-scoped key)",
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      "/api/v1/ai-agent/chat": {
        post: {
          operationId: "aiAgentChat",
          summary: "Send a message to the role-based SchoolCRM AI agent",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["message"],
                  properties: {
                    message: { type: "string" },
                    contextSummary: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Assistant reply, executed actions, or pending sensitive action" },
          },
        },
      },
      "/api/v1/ai-agent/confirm": {
        post: {
          operationId: "confirmSensitiveAction",
          summary: "Confirm or cancel a pending sensitive AI tool action",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["actionId", "decision"],
                  properties: {
                    actionId: { type: "string" },
                    decision: { type: "string", enum: ["confirm", "cancel"] },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Action confirmation or cancellation result" },
          },
        },
      },
      "/api/v1/ai-agent/context": {
        get: {
          operationId: "getStudentContext",
          summary: "Fetch student academic context by studentId",
          parameters: [
            {
              name: "studentId",
              in: "query",
              required: false,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Student context JSON" },
          },
        },
      },
      "/api/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "Streamable HTTP JSON-RPC 2.0 MCP endpoint (initialize, tools/list, tools/call)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["jsonrpc", "method"],
                  properties: {
                    jsonrpc: { type: "string", enum: ["2.0"] },
                    id: { type: ["string", "number", "null"] },
                    method: { type: "string" },
                    params: { type: "object" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "JSON-RPC 2.0 response" },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
