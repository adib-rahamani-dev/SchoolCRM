import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog, createRollingBackup, DATA_DIR, DB_FILE, readSchoolDb } from "@/lib/db";
import { requireSession } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const auth = requireSession(req, ["admin"]);
  if (!auth.ok) return auth.response;

  const db = await readSchoolDb();
  const q = req.nextUrl.searchParams.get("q")?.trim().toLowerCase() || "";
  const category = req.nextUrl.searchParams.get("category") || "";

  let logs = db.auditLogs ?? [];
  if (category) logs = logs.filter((l) => l.category === category);
  if (q) {
    logs = logs.filter(
      (l) =>
        l.actor.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q) ||
        (l.ip && l.ip.includes(q))
    );
  }

  let backups: { name: string; sizeKb: number }[] = [];
  try {
    const bDir = path.join(DATA_DIR, "backups");
    const files = (await fs.readdir(bDir)).filter((f) => f.endsWith(".json")).sort().reverse();
    backups = await Promise.all(
      files.map(async (f) => {
        const st = await fs.stat(path.join(bDir, f));
        return { name: f, sizeKb: Math.round(st.size / 1024) };
      })
    );
  } catch {
    backups = [];
  }

  return NextResponse.json({ logs: logs.slice(0, 200), backups });
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req, ["admin"]);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "create_backup") {
    try {
      const raw = await fs.readFile(DB_FILE, "utf8");
      await createRollingBackup(raw);
      await appendAuditLog({
        actorId: auth.session.userId,
        actor: auth.session.name,
        role: auth.session.role,
        category: "admin",
        action: "manual_backup",
        ip: auth.ip,
        userAgent: auth.userAgent,
        details: "ایجاد بکاپ دستی از پایگاه داده school-db.json",
      });
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ error: "خطا در ایجاد بکاپ" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
