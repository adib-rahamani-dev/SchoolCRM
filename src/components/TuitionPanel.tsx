"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Plus, Printer, XCircle } from "lucide-react";
import type { TuitionPayment, TuitionPlan } from "@/types/platform";

interface Props {
  role: string;
  userId: string;
  userName: string;
}

export default function TuitionPanel({ role, userId, userName }: Props) {
  const isAdmin = role === "admin" || role === "deputy";
  const [plans, setPlans] = useState<TuitionPlan[]>([]);
  const [payments, setPayments] = useState<TuitionPayment[]>([]);
  const [amount, setAmount] = useState(2500000);
  const [trackingCode, setTrackingCode] = useState("");
  const [method, setMethod] = useState<TuitionPayment["method"]>("card_to_card");
  const [note, setNote] = useState("");
  const [planTitle, setPlanTitle] = useState("");
  const [planGrade, setPlanGrade] = useState("دهم");
  const [planAmount, setPlanAmount] = useState(15000000);

  async function load() {
    const res = await fetch("/api/tuition");
    if (res.ok) {
      const d = await res.json();
      setPlans(d.plans ?? []);
      setPayments(d.payments ?? []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleSubmitPayment() {
    if (!amount || !trackingCode.trim()) return;
    await fetch("/api/tuition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_payment",
        studentId: userId,
        studentName: userName,
        amount,
        method,
        trackingCode,
        note,
      }),
    });
    setTrackingCode("");
    setNote("");
    await load();
  }

  async function handleCreatePlan() {
    if (!planTitle.trim()) return;
    await fetch("/api/tuition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_plan",
        title: planTitle,
        grade: planGrade,
        totalAmount: planAmount,
      }),
    });
    setPlanTitle("");
    await load();
  }

  async function handleReview(paymentId: string, decision: "approved" | "rejected") {
    await fetch("/api/tuition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review_payment", paymentId, decision }),
    });
    await load();
  }

  return (
    <div dir="rtl" className="space-y-6">
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            تعریف طرح شهریه جدید
          </h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="عنوان طرح (مثلاً شهریه پایه دهم)"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              value={planGrade}
              onChange={(e) => setPlanGrade(e.target.value)}
              placeholder="پایه تحصیلی"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              value={planAmount}
              onChange={(e) => setPlanAmount(Number(e.target.value) || 0)}
              placeholder="مبلغ کل (تومان)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleCreatePlan}
            className="mt-3 flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            ثبت طرح شهریه
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            ثبت پرداخت شهریه / ارسال فیش واریزی
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value) || 0)}
            placeholder="مبلغ (تومان)"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as TuitionPayment["method"])}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="card_to_card">کارت به کارت</option>
            <option value="bank_transfer">حواله بانکی / شبا</option>
            <option value="gateway_zarinpal">درگاه زرین‌پال</option>
            <option value="gateway_idpay">درگاه آیدی‌پی</option>
          </select>
          <input
            type="text"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="شماره پیگیری / ارجاع"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات (اختیاری)"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={handleSubmitPayment}
          className="mt-3 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          ثبت و ارسال برای تایید مالی
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            دفتر کل پرداخت‌ها و اقساط ({payments.length})
          </h3>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            چاپ رسید
          </button>
        </div>
        {plans.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {plans.map((pl) => (
              <div
                key={pl.id}
                className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs dark:border-indigo-900 dark:bg-indigo-950/40"
              >
                <span className="font-bold">{pl.title}</span> ({pl.grade}) —{" "}
                {pl.totalAmount.toLocaleString("fa-IR")} تومان
              </div>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {payments.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {p.studentName} — {p.amount.toLocaleString("fa-IR")} تومان
                </div>
                <div className="text-[11px] text-slate-500">
                  کد پیگیری: {p.trackingCode} • تاریخ: {p.paidAt}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    p.status === "approved"
                      ? "bg-emerald-100 text-emerald-700"
                      : p.status === "rejected"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {p.status === "approved"
                    ? "تایید شده"
                    : p.status === "rejected"
                      ? "رد شده"
                      : "در انتظار بررسی"}
                </span>
                {isAdmin && p.status === "pending_review" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, "approved")}
                      className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                      title="تایید"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, "rejected")}
                      className="rounded-lg bg-rose-600 p-1.5 text-white hover:bg-rose-700"
                      title="رد"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {payments.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400">
              هنوز پرداختی ثبت نشده است.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
