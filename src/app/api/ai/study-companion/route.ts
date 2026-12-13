import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import type { AiStudySession } from "@/types/platform";

const createStudySchema = z.object({
  subject: z.string().min(1).max(100),
  topic: z.string().min(1).max(200),
  sourceNotes: z.string().min(10).max(15000),
});

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await readSchoolDb();
  const sessions = (db.aiStudySessions ?? []).filter((s) => s.userId === session.userId);
  return NextResponse.json({ sessions });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  if (body?.action === "bookmark_weak" && body.sessionId && body.topic) {
    const db = await readSchoolDb();
    db.aiStudySessions = (db.aiStudySessions ?? []).map((s) => {
      if (s.id !== body.sessionId || s.userId !== session.userId) return s;
      const exists = s.bookmarkedWeakTopics.includes(body.topic);
      return {
        ...s,
        bookmarkedWeakTopics: exists
          ? s.bookmarkedWeakTopics.filter((t) => t !== body.topic)
          : [...s.bookmarkedWeakTopics, body.topic],
      };
    });
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  }

  const parsed = createStudySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "لطفاً عنوان درس، مبحث و متن جزوه را وارد کنید." }, { status: 400 });
  }

  const { subject, topic, sourceNotes } = parsed.data;
  const sentences = sourceNotes
    .split(/[.!؟\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);

  const summaryPoints = sentences.slice(0, 5);
  const summary =
    summaryPoints.length > 0
      ? `خلاصه ساختاریافته مبحث «${topic}» (${subject}):\n• ${summaryPoints.join("\n• ")}`
      : `خلاصه مبحث «${topic}»: ${sourceNotes.slice(0, 240)}...`;

  const flashcards = (summaryPoints.length > 0 ? summaryPoints : [sourceNotes.slice(0, 120)]).map(
    (pt, idx) => ({
      id: `fc-${Date.now()}-${idx}`,
      front: `نکته کلیدی ${idx + 1} در مبحث ${topic} چیست؟`,
      back: pt,
      mastered: false,
    })
  );

  const quiz = [
    {
      id: `q-${Date.now()}-1`,
      question: `کدام گزینه درباره مبحث «${topic}» در درس ${subject} صحیح است؟`,
      options: [
        summaryPoints[0] || "مفهوم اصلی بر اساس متن جزوه",
        "هیچ ارتباطی با سرفصل درس ندارد",
        "تنها در مباحث غیرمرتبط کاربرد دارد",
        "نیاز به حذف از برنامه مطالعه دارد",
      ],
      correctIndex: 0,
      explanation: `بر اساس جزوه شما: ${summaryPoints[0] || topic}`,
    },
    {
      id: `q-${Date.now()}-2`,
      question: `هدف اصلی از مطالعه «${topic}» چیست؟`,
      options: [
        "حفظ طوطی‌وار بدون درک",
        "درک مفهومی و کاربرد در حل مسائل",
        "نادیده گرفتن نکات کلیدی",
        "عدم نیاز به تمرین",
      ],
      correctIndex: 1,
      explanation: "درک مفهومی و حل تمرین، کلید تسلط بر این مبحث است.",
    },
  ];

  const studySession: AiStudySession = {
    id: `study-${Date.now()}`,
    userId: session.userId,
    subject,
    topic,
    sourceNotes,
    summary,
    flashcards,
    quiz,
    bookmarkedWeakTopics: [],
    createdAt: new Date().toISOString(),
  };

  const db = await readSchoolDb();
  db.aiStudySessions = [studySession, ...(db.aiStudySessions ?? [])].slice(0, 80);
  await writeSchoolDb(db);

  return NextResponse.json({ ok: true, session: studySession });
}
