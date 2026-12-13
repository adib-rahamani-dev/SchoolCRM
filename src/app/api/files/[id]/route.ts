import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog, DATA_DIR } from "@/lib/db";
import { requireSession } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  // Expect <category>__<uuid>
  const match = id.match(/^(tuition|dossier|exam|ticket)__([0-9a-f-]{36})$/);
  if (!match) {
    return NextResponse.json({ error: "Invalid file ID" }, { status: 400 });
  }
  const [, category, uuid] = match;
  const dir = path.join(DATA_DIR, "uploads", category);
  const metaPath = path.join(dir, `${uuid}.meta.json`);

  let meta: { ownerId: string; mime: string; fileName: string };
  try {
    const raw = await fs.readFile(metaPath, "utf8");
    meta = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  // RBAC ownership check: students can only view their own files
  if (auth.session.role === "student" && meta.ownerId !== auth.session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const filePath = path.join(dir, meta.fileName);
  try {
    const buf = await fs.readFile(filePath);
    void appendAuditLog({
      actorId: auth.session.userId,
      actor: auth.session.name,
      role: auth.session.role,
      category: "security",
      action: "file_view",
      targetUserId: meta.ownerId,
      ip: auth.ip,
      userAgent: auth.userAgent,
      details: `مشاهده فایل امن ${id}`,
    });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": meta.mime,
        "Content-Disposition": `inline; filename="${meta.fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
