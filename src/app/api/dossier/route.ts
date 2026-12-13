import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { DATA_DIR, readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
const formatJalali = () => new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });
import type { DossierDocument, DossierNote, StudentDossier } from "@/types/platform";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const studentId = req.nextUrl.searchParams.get("studentId") || session.userId;
  if (session.role === "student" && studentId !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readSchoolDb();
  const dossier: StudentDossier = db.studentDossiers?.[studentId] ?? {
    studentId,
    notes: [],
    documents: [],
    updatedAt: new Date().toISOString(),
  };
  return NextResponse.json({ dossier });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const studentId = String(body.studentId || "");
  if (!studentId) return NextResponse.json({ error: "Missing studentId" }, { status: 400 });

  const db = await readSchoolDb();
  const current: StudentDossier = db.studentDossiers?.[studentId] ?? {
    studentId,
    notes: [],
    documents: [],
    updatedAt: new Date().toISOString(),
  };

  if (body.action === "update_info") {
    current.guardianName = body.guardianName ? String(body.guardianName) : current.guardianName;
    current.guardianRelation = body.guardianRelation
      ? String(body.guardianRelation)
      : current.guardianRelation;
    current.medicalNotes = body.medicalNotes ? String(body.medicalNotes) : current.medicalNotes;
    current.emergencyPhone = body.emergencyPhone
      ? String(body.emergencyPhone)
      : current.emergencyPhone;
    current.previousSchool = body.previousSchool
      ? String(body.previousSchool)
      : current.previousSchool;
  } else if (body.action === "add_note") {
    const note: DossierNote = {
      id: `dn-${Date.now()}`,
      type: (body.type as DossierNote["type"]) || "academic",
      title: String(body.title || "یادداشت پرونده"),
      description: String(body.description || ""),
      authorName: session.name,
      createdAt: formatJalali(),
    };
    current.notes = [note, ...current.notes];
  } else if (body.action === "upload_doc" && body.fileName && body.base64Content) {
    const uploadDir = path.join(DATA_DIR, "uploads", studentId);
    await fs.mkdir(uploadDir, { recursive: true });
    const safeName = String(body.fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
    const targetPath = path.join(uploadDir, `${Date.now()}-${safeName}`);
    const rawBase64 = String(body.base64Content).replace(/^data:[^;]+;base64,/, "");
    const buf = Buffer.from(rawBase64, "base64");
    await fs.writeFile(targetPath, buf);

    const doc: DossierDocument = {
      id: `doc-${Date.now()}`,
      title: String(body.title || safeName),
      category: (body.category as DossierDocument["category"]) || "other",
      fileName: safeName,
      filePath: targetPath,
      sizeKb: Math.max(1, Math.round(buf.length / 1024)),
      uploadedAt: formatJalali(),
    };
    current.documents = [doc, ...current.documents];
  }

  current.updatedAt = new Date().toISOString();
  db.studentDossiers = { ...(db.studentDossiers ?? {}), [studentId]: current };
  await writeSchoolDb(db);
  return NextResponse.json({ ok: true, dossier: current });
}
