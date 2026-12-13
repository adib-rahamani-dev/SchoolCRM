import crypto from "crypto";
import { NextRequest } from "next/server";
import { readSchoolDb } from "@/lib/db";
import { verifySessionToken, type SessionPayload } from "@/lib/security";

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export interface AiAgentAuthResult {
  ok: boolean;
  mode: "bearer" | "session";
  session?: SessionPayload;
  status?: number;
  error?: string;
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

    const safeCompare = (a: string, b: string) => {
      if (!a || !b) return false;
      const bufA = Buffer.from(a, "utf8");
      const bufB = Buffer.from(b, "utf8");
      if (bufA.length !== bufB.length) return false;
      return crypto.timingSafeEqual(bufA, bufB);
    };

    if (!token || (!safeCompare(token, expectedEnv) && !safeCompare(token, expectedDb))) {
      return { ok: false, mode: "bearer", status: 401, error: "Invalid AI Agent Bearer API Key" };
    }
    if (cfg && !cfg.enabled) {
      return { ok: false, mode: "bearer", status: 403, error: "AI Agent API is disabled in Admin Settings" };
    }

    const limit = Math.max(5, cfg?.rateLimitPerMinute ?? 30);
    const now = Date.now();
    const bucket = rateBuckets.get(token);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(token, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= limit) {
      return { ok: false, mode: "bearer", status: 429, error: "Rate limit exceeded" };
    } else {
      bucket.count += 1;
    }

    return { ok: true, mode: "bearer" };
  }

  if (allowSession) {
    const cookie = req.cookies.get("school_crm_session")?.value;
    const session = cookie ? verifySessionToken(cookie) : null;
    if (session) {
      return { ok: true, mode: "session", session };
    }
  }

  return { ok: false, mode: "bearer", status: 401, error: "Unauthorized" };
}
