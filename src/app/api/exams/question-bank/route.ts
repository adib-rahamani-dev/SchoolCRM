import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import type { QuestionBankItem } from "@/types/platform";

const createQuestionSchema = z.object({
  subject: z.string().min(1),
  chapter: z.string().default("عمومی"),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  type: z.enum(["mcq", "essay", "upload", "true_false", "short_answer", "matching"]),
  prompt: z.string().min(3),
  points: z.number().min(0.5).max(100).default(2),
  options: z.array(z.string()).optional(),
  correctIndex: z.number().optional(),
  correctBoolean: z.boolean().optional(),
  acceptedAnswers: z.array(z.string()).optional(),
  matchingPairs: z.array(z.object({ left: z.string(), right: z.string() })).optional(),
  explanation: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const subject = req.nextUrl.searchParams.get("subject");
  const difficulty = req.nextUrl.searchParams.get("difficulty");

  const db = await readSchoolDb();
  let items = db.questionBank ?? [];
  if (subject) items = items.filter((q) => q.subject === subject);
  if (difficulty) items = items.filter((q) => q.difficulty === difficulty);

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "اطلاعات سوال نامعتبر است" }, { status: 400 });
  }

  const item: QuestionBankItem = {
    id: `qb-${Date.now()}`,
    ...parsed.data,
    createdById: session.userId,
    createdByName: session.name,
    createdAt: new Date().toISOString(),
  };

  const db = await readSchoolDb();
  db.questionBank = [item, ...(db.questionBank ?? [])];
  await writeSchoolDb(db);

  return NextResponse.json({ ok: true, item });
}

export async function DELETE(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session || session.role === "student") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = await readSchoolDb();
  db.questionBank = (db.questionBank ?? []).filter((q) => q.id !== id);
  await writeSchoolDb(db);
  return NextResponse.json({ ok: true });
}
