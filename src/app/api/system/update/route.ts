import { NextRequest, NextResponse } from "next/server";
import {
  checkGitHubUpdatesThrottled,
  ensureAutoUpdateScheduler,
  getServerTelemetry,
  getVersionControlOverview,
  performUpdate,
  readUpdaterState,
  runDiagnosticsAndRepair,
  triggerDetachedScheduledUpdate,
  triggerRollbackTask,
  updateUpdaterConfig,
  type UpdaterConfig,
} from "@/lib/autoUpdater";
import { appendAuditLog } from "@/lib/db";
import { hamyarFetch } from "@/lib/hamyar";
import { requireSession } from "@/lib/rbac";

const HAMYAR_ROOT_BASE = (
  process.env.HAMYAR_API_BASE || "https://class.redt.pro/api/v1"
).replace(/\/api\/v1\/?$/, "");

export interface HamyarHealthSnapshot {
  online: boolean;
  uptimeSec: number | null;
  memoryMb: number | null;
  postgresLatencyMs: number | null;
  livekitStatus: string;
  activeRoomsCount: number;
  error?: string;
}

async function fetchHamyarHealthSnapshot(): Promise<HamyarHealthSnapshot> {
  const [healthRes, liveRes] = await Promise.all([
    fetch(`${HAMYAR_ROOT_BASE}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    })
      .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
      .catch(() => ({ ok: false, data: {} })),
    hamyarFetch<{ rooms?: unknown[]; items?: unknown[]; activeRooms?: number }>(
      "/monitoring/live"
    ),
  ]);

  const h = (healthRes.data ?? {}) as Record<string, unknown>;
  const roomsList = liveRes.data?.rooms ?? liveRes.data?.items ?? [];
  const activeRoomsCount =
    typeof liveRes.data?.activeRooms === "number"
      ? liveRes.data.activeRooms
      : Array.isArray(roomsList)
      ? roomsList.length
      : 0;

  return {
    online: Boolean(healthRes.ok || liveRes.ok),
    uptimeSec: typeof h.uptime === "number" ? Math.round(h.uptime) : null,
    memoryMb:
      typeof h.memoryMb === "number"
        ? h.memoryMb
        : typeof (h.memory as Record<string, unknown> | undefined)?.rssMb === "number"
        ? Number((h.memory as Record<string, unknown>).rssMb)
        : null,
    postgresLatencyMs:
      typeof h.dbLatencyMs === "number"
        ? h.dbLatencyMs
        : typeof (h.postgres as Record<string, unknown> | undefined)?.latencyMs === "number"
        ? Number((h.postgres as Record<string, unknown>).latencyMs)
        : null,
    livekitStatus:
      typeof h.livekit === "string"
        ? h.livekit
        : (h.livekit as Record<string, unknown> | undefined)?.ok
        ? "connected"
        : liveRes.ok
        ? "connected"
        : "unknown",
    activeRoomsCount,
    error: !healthRes.ok && !liveRes.ok ? liveRes.error || "عدم دسترسی به همیار" : undefined,
  };
}

export async function GET(request: NextRequest) {
  const auth = requireSession(request, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    ensureAutoUpdateScheduler();
    const fresh = request.nextUrl.searchParams.get("fresh") === "1";
    const [state, hamyarHealth, versionControl] = await Promise.all([
      fresh ? checkGitHubUpdatesThrottled(false) : Promise.resolve(readUpdaterState()),
      fetchHamyarHealthSnapshot(),
      getVersionControlOverview(fresh),
    ]);
    const telemetry = getServerTelemetry();
    return NextResponse.json({
      ok: true,
      state,
      telemetry,
      hamyarHealth,
      versionControl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "خطا در دریافت وضعیت به‌روزرسانی",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = requireSession(request, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    ensureAutoUpdateScheduler();
    const body = (await request.json()) as {
      action?: "check" | "update" | "trigger_task" | "rollback" | "diagnose" | "config";
      force?: boolean;
      autoRepair?: boolean;
      config?: Partial<UpdaterConfig>;
    };

    switch (body.action) {
      case "check": {
        const state = await checkGitHubUpdatesThrottled(Boolean(body.force));
        const telemetry = getServerTelemetry();
        const versionControl = await getVersionControlOverview(true);
        return NextResponse.json({ ok: true, state, telemetry, versionControl });
      }
      case "trigger_task": {
        const task = triggerDetachedScheduledUpdate();
        await appendAuditLog({
          actorId: auth.session.userId,
          actor: auth.session.name,
          role: "admin",
          category: "admin",
          action: "SYSTEM_AUTOUPDATE_TRIGGERED",
          ip: auth.ip,
          userAgent: auth.userAgent,
          severity: "warning",
          details: "اجرای دستی آپدیت فوری سیستم توسط مدیر کل",
        });
        const state = readUpdaterState();
        const telemetry = getServerTelemetry();
        const versionControl = await getVersionControlOverview(false);
        return NextResponse.json({ ok: true, task, state, telemetry, versionControl });
      }
      case "rollback": {
        const rollback = triggerRollbackTask();
        await appendAuditLog({
          actorId: auth.session.userId,
          actor: auth.session.name,
          role: "admin",
          category: "security",
          action: "SYSTEM_ROLLBACK_TRIGGERED",
          ip: auth.ip,
          userAgent: auth.userAgent,
          severity: "critical",
          details: rollback.message,
        });
        const state = readUpdaterState();
        const telemetry = getServerTelemetry();
        const versionControl = await getVersionControlOverview(true);
        return NextResponse.json({
          ok: rollback.started,
          message: rollback.message,
          state,
          telemetry,
          versionControl,
        });
      }
      case "update": {
        const result = await performUpdate();
        const telemetry = getServerTelemetry();
        return NextResponse.json({ ok: true, ...result, telemetry });
      }
      case "diagnose": {
        const diagnostics = await runDiagnosticsAndRepair(body.autoRepair ?? true);
        const state = readUpdaterState();
        const telemetry = getServerTelemetry();
        return NextResponse.json({ ok: true, diagnostics, state, telemetry });
      }
      case "config": {
        const state = updateUpdaterConfig(body.config || {});
        const telemetry = getServerTelemetry();
        return NextResponse.json({ ok: true, state, telemetry });
      }
      default:
        return NextResponse.json(
          { ok: false, error: "عملیات نامعتبر است." },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "خطا در اجرای عملیات به‌روزرسانی",
      },
      { status: 500 }
    );
  }
}
