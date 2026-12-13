import crypto from "crypto";
import { NextRequest } from "next/server";
import { readSchoolDb } from "@/lib/db";
import { verifySessionToken, type SessionPayload } from "@/lib/security";
import type { AiToolRole } from "@/types/platform";

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export interface AiAgentAuthResult {
  ok: boolean;
  mode: "bearer" | "session";
  session?: SessionPayload;
  actorId?: string;
  actorName?: string;
  actorRole?: AiToolRole;
  keyLabel?: string;
  status?: number;
  error?: string;
}

function safeCompare(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function resolveAiToolRole(role: string | undefined): AiToolRole {
  if (role === "admin" || role === "deputy") return "admin";
  if (role === "teacher") return "teacher";
  if (role === "parent") return "parent";
  return "student";
}

export async function authenticateAiAgentRequest(
  req: NextRequest,
  allowSession = true
): Promise<AiAgentAuthResult> {
  const authHeader = req.headers.get("authorization") || "";
  const db = await readSchoolDb();
  const cfg = db.aiAgentConfig;

  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const expectedEnv = process.env.AI_AGENT_API_KEY?.trim() || "";
    const expectedDb = cfg?.apiKey?.trim() || "";

    let matchedRole: AiToolRole | null = null;
    let matchedActorId = "mcp-admin";
    let matchedLabel = "master-key";

    if (token && (safeCompare(token, expectedEnv) || safeCompare(token, expectedDb))) {
      matchedRole = "admin";
      matchedActorId = "mcp-admin";
      matchedLabel = expectedEnv && safeCompare(token, expectedEnv) ? "env-master" : "db-master";
    } else if (token && Array.isArray(cfg?.scopedKeys)) {
      for (const sk of cfg.scopedKeys) {
        if (sk.key && safeCompare(token, sk.key.trim())) {
          matchedRole = sk.role;
          matchedActorId = sk.actorId?.trim() || `mcp-${sk.role}-${sk.id}`;
          matchedLabel = sk.label || sk.id;
          break;
        }
      }
    }

    if (!matchedRole) {
      return { ok: false, mode: "bearer", status: 401, error: "Invalid AI Agent Bearer API Key" };
    }
    if (cfg && !cfg.enabled) {
      return { ok: false, mode: "bearer", status: 403, error: "AI Agent API is disabled in Admin Settings" };
    }

    const limit = Math.max(5, cfg?.rateLimitPerMinute ?? 30);
    const now = Date.now();
    const bucketKey = crypto.createHash("sha256").update(token).digest("hex").slice(0, 16);
    const bucket = rateBuckets.get(bucketKey);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(bucketKey, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= limit) {
      return { ok: false, mode: "bearer", status: 429, error: "Rate limit exceeded" };
    } else {
      bucket.count += 1;
    }

    return {
      ok: true,
      mode: "bearer",
      actorId: matchedActorId,
      actorName: `AI Connector (${matchedLabel})`,
      actorRole: matchedRole,
      keyLabel: matchedLabel,
    };
  }

  if (allowSession) {
    const cookie =
      req.cookies.get("schoolcrm_session")?.value ||
      req.cookies.get("school_crm_session")?.value;
    const session = cookie ? verifySessionToken(cookie) : null;
    if (session) {
      return {
        ok: true,
        mode: "session",
        session,
        actorId: session.userId,
        actorName: session.name,
        actorRole: resolveAiToolRole(session.role),
      };
    }
  }

  return { ok: false, mode: "bearer", status: 401, error: "Unauthorized" };
}
