import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
const formatJalali = () => new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });
import type { TuitionPayment, TuitionPlan } from "@/types/platform";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await readSchoolDb();
  const plans = db.tuitionPlans ?? [];
  let payments = db.tuitionPayments ?? [];
  if (session.role === "student") {
    payments = payments.filter((p) => p.studentId === session.userId);
  }
  return NextResponse.json({ plans, payments });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await readSchoolDb();

  if (body.action === "create_plan") {
    if (session.role !== "admin" && session.role !== "deputy") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const plan: TuitionPlan = {
      id: `tp-${Date.now()}`,
      title: String(body.title || "طرح شهریه سالانه"),
      grade: String(body.grade || "دهم"),
      classId: body.classId ? String(body.classId) : undefined,
      totalAmount: Number(body.totalAmount || 0),
      discountPercent: Number(body.discountPercent || 0),
      installments: Array.isArray(body.installments) ? body.installments : [],
      createdAt: new Date().toISOString(),
    };
    db.tuitionPlans = [plan, ...(db.tuitionPlans ?? [])];
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, plan });
  }

  if (body.action === "submit_payment") {
    const payment: TuitionPayment = {
      id: `pay-${Date.now()}`,
      studentId: session.role === "student" ? session.userId : String(body.studentId || session.userId),
      studentName: String(body.studentName || session.name),
      classCode: String(body.classCode || session.classCode || "101"),
      planId: body.planId ? String(body.planId) : undefined,
      amount: Number(body.amount || 0),
      method: (body.method as TuitionPayment["method"]) || "card_to_card",
      trackingCode: String(body.trackingCode || `TRK-${Date.now().toString().slice(-6)}`),
      receiptDataUrl: body.receiptDataUrl ? String(body.receiptDataUrl) : undefined,
      note: body.note ? String(body.note) : undefined,
      status: "pending_review",
      paidAt: formatJalali(),
    };
    db.tuitionPayments = [payment, ...(db.tuitionPayments ?? [])];
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, payment });
  }

  if (body.action === "review_payment") {
    if (session.role !== "admin" && session.role !== "deputy") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const paymentId = String(body.paymentId || "");
    const decision = body.decision === "approved" ? "approved" : "rejected";
    db.tuitionPayments = (db.tuitionPayments ?? []).map((p) =>
      p.id === paymentId
        ? {
            ...p,
            status: decision,
            reviewNote: body.reviewNote ? String(body.reviewNote) : undefined,
            reviewedBy: session.name,
            reviewedAt: formatJalali(),
          }
        : p
    );
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
