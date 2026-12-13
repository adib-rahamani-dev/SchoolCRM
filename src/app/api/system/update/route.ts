import { NextRequest, NextResponse } from "next/server";
import {
  checkGitHubUpdates,
  ensureAutoUpdateScheduler,
  performUpdate,
  readUpdaterState,
  runDiagnosticsAndRepair,
  updateUpdaterConfig,
  type UpdaterConfig,
} from "@/lib/autoUpdater";

export async function GET(request: NextRequest) {
  try {
    ensureAutoUpdateScheduler();
    const fresh = request.nextUrl.searchParams.get("fresh") === "1";
    const state = fresh ? await checkGitHubUpdates() : readUpdaterState();
    return NextResponse.json({ ok: true, state });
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
  try {
    ensureAutoUpdateScheduler();
    const body = (await request.json()) as {
      action?: "check" | "update" | "diagnose" | "config";
      autoRepair?: boolean;
      config?: Partial<UpdaterConfig>;
    };

    switch (body.action) {
      case "check": {
        const state = await checkGitHubUpdates();
        return NextResponse.json({ ok: true, state });
      }
      case "update": {
        const result = await performUpdate();
        return NextResponse.json({ ok: true, ...result });
      }
      case "diagnose": {
        const diagnostics = await runDiagnosticsAndRepair(body.autoRepair ?? true);
        const state = readUpdaterState();
        return NextResponse.json({ ok: true, diagnostics, state });
      }
      case "config": {
        const state = updateUpdaterConfig(body.config || {});
        return NextResponse.json({ ok: true, state });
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
