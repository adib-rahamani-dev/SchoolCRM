import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import type { ExamAutosaveState } from "@/types/platform";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const examId = req.nextUrl.searchParams.get("examId");
  if (!examId) return NextResponse.json({ error: "Missing examId" }, { status: 400 });

  const db = await readSchoolDb();
  const key = `${examId}:${session.userId}`;
  return NextResponse.json({ state: db.examAutosaves?.[key] ?? null });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Partial<ExamAutosaveState> | null;
  if (!body?.examId) return NextResponse.json({ error: "Missing examId" }, { status: 400 });

  const db = await readSchoolDb();
  const key = `${body.examId}:${session.userId}`;
  const state: ExamAutosaveState = {
    examId: body.examId,
    studentId: session.userId,
    mcqAnswers: body.mcqAnswers ?? {},
    essayAnswers: body.essayAnswers ?? {},
    trueFalseAnswers: body.trueFalseAnswers ?? {},
    shortAnswers: body.shortAnswers ?? {},
    matchingAnswers: body.matchingAnswers ?? {},
    tabSwitchCount: body.tabSwitchCount ?? 0,
    fullscreenExitCount: body.fullscreenExitCount ?? 0,
    savedAt: new Date().toISOString(),
  };

  db.examAutosaves = { ...(db.examAutosaves ?? {}), [key]: state };
  await writeSchoolDb(db);
  return NextResponse.json({ ok: true, savedAt: state.savedAt });
}
