import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditLog, readSchoolDb, writeSchoolDb } from "@/lib/db";
import { requireSession } from "@/lib/rbac";
import { DEFAULT_FEATURE_FLAGS, type FeatureFlags } from "@/types/crm";

const featureFlagsPatchSchema = z.object({
  aiAssistant: z.boolean().optional(),
  aiCounselingAndStudy: z.boolean().optional(),
  hybridExams: z.boolean().optional(),
  tuition: z.boolean().optional(),
  dossier: z.boolean().optional(),
  ticketing: z.boolean().optional(),
  commandPalette: z.boolean().optional(),
  liveMonitoringPolling: z.boolean().optional(),
});

const CACHE_TTL_MS = 15_000;
let cachedFeatures: FeatureFlags | null = null;
let cachedAtMs = 0;

export async function GET() {
  const now = Date.now();
  if (cachedFeatures && now - cachedAtMs < CACHE_TTL_MS) {
    return NextResponse.json(
      { ok: true, featureFlags: cachedFeatures },
      {
        headers: {
          "Cache-Control": "private, max-age=15, stale-while-revalidate=15",
        },
      }
    );
  }

  const db = await readSchoolDb();
  const resolved: FeatureFlags = {
    ...DEFAULT_FEATURE_FLAGS,
    ...(db.featureFlags ?? {}),
  };
  cachedFeatures = resolved;
  cachedAtMs = now;

  return NextResponse.json(
    { ok: true, featureFlags: resolved },
    {
      headers: {
        "Cache-Control": "private, max-age=15, stale-while-revalidate=15",
      },
    }
  );
}

export async function PUT(req: NextRequest) {
  const auth = requireSession(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = featureFlagsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "ساختار تنظیمات قابلیت‌ها نامعتبر است." },
        { status: 400 }
      );
    }

    const db = await readSchoolDb();
    const prevFlags: FeatureFlags = {
      ...DEFAULT_FEATURE_FLAGS,
      ...(db.featureFlags ?? {}),
    };
    const nextFlags: FeatureFlags = {
      ...prevFlags,
      ...parsed.data,
    };

    db.featureFlags = nextFlags;
    await writeSchoolDb(db);

    cachedFeatures = nextFlags;
    cachedAtMs = Date.now();

    const changedKeys = (Object.keys(nextFlags) as (keyof FeatureFlags)[])
      .filter((k) => prevFlags[k] !== nextFlags[k])
      .map((k) => `${k}: ${prevFlags[k]} -> ${nextFlags[k]}`);

    await appendAuditLog({
      actorId: auth.session.userId,
      actor: auth.session.name,
      role: auth.session.role,
      category: "admin",
      action: "بروزرسانی کلیدهای قابلیت‌های سامانه",
      ip: auth.ip,
      userAgent: auth.userAgent,
      severity: "warning",
      details:
        changedKeys.length > 0
          ? `تغییرات: ${changedKeys.join(" | ")}`
          : "تنظیمات قابلیت‌های سایت ذخیره شد.",
      meta: { featureFlags: nextFlags },
    });

    return NextResponse.json({ ok: true, featureFlags: nextFlags });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ذخیره تنظیمات قابلیت‌های سایت." },
      { status: 500 }
    );
  }
}
