"use client";

import { Suspense, useEffect, useState, use } from "react";
import { Award, Lock, Printer, ShieldCheck } from "lucide-react";

interface SharedData {
  schoolName: string;
  share: { termLabel: string; viewedAt?: string; viewCount: number };
  student: {
    name: string;
    studentCode: string;
    className: string;
    grade: string;
    gpa: number;
    attendanceRate: number;
    disciplineScore: number;
  } | null;
  examResults: {
    examTitle: string;
    subject: string;
    earnedPoints: number;
    totalPoints: number;
  }[];
  manualScores: {
    subjectTitle: string;
    title: string;
    score: number;
    maxScore: number;
    term: string;
  }[];
}

function ParentReportCardShareInner({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [pin, setPin] = useState("");
  const [requiresPin, setRequiresPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SharedData | null>(null);

  async function fetchCard(enteredPin?: string) {
    setError(null);
    const res = await fetch(`/api/report-cards/share/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: enteredPin }),
    });
    const json = await res.json();
    if (res.status === 401 && json.requiresPin) {
      setRequiresPin(true);
      if (enteredPin) setError("کد تایید اشتباه است.");
      return;
    }
    if (!res.ok) {
      setError(json.error || "خطا در دریافت کارنامه");
      return;
    }
    setRequiresPin(false);
    setData(json);
  }

  useEffect(() => {
    void fetchCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (requiresPin) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
          <div className="mb-4 flex items-center gap-2 text-indigo-600">
            <Lock className="h-5 w-5" />
            <h1 className="text-base font-bold text-slate-900">مشاهده کارنامه آنلاین اولیا</h1>
          </div>
          <p className="mb-3 text-xs text-slate-500">
            برای مشاهده کارنامه، کد تایید (PIN) ارسال‌شده توسط مدرسه را وارد کنید:
          </p>
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="کد تایید..."
            className="mb-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          {error && <div className="mb-3 text-xs text-rose-600">{error}</div>}
          <button
            type="button"
            onClick={() => fetchCard(pin)}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
          >
            تایید و مشاهده کارنامه
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-sm text-rose-600">
        {error}
      </div>
    );
  }

  if (!data || !data.student) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-sm text-slate-500">
        در حال بارگذاری کارنامه...
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 p-4 sm:p-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-none print:shadow-none">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{data.schoolName}</h1>
              <p className="text-xs text-slate-500">کارنامه جامع تحصیلی • {data.share.termLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 print:hidden"
          >
            <Printer className="h-4 w-4" />
            چاپ / خروجی PDF
          </button>
        </div>

        <div className="mb-6 grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
          <div>
            <span className="text-slate-500">نام دانش‌آموز: </span>
            <span className="font-bold text-slate-900">{data.student.name}</span>
          </div>
          <div>
            <span className="text-slate-500">کلاس / پایه: </span>
            <span className="font-bold text-slate-900">
              {data.student.className} ({data.student.grade})
            </span>
          </div>
          <div>
            <span className="text-slate-500">معدل کل: </span>
            <span className="font-bold text-indigo-700">{data.student.gpa}</span>
          </div>
          <div>
            <span className="text-slate-500">نرخ حضور: </span>
            <span className="font-bold text-emerald-700">{data.student.attendanceRate}%</span>
          </div>
          <div>
            <span className="text-slate-500">نمره انضباط: </span>
            <span className="font-bold text-slate-900">{data.student.disciplineScore}</span>
          </div>
          <div className="flex items-center gap-1 text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            <span>رسید مشاهده ثبت شد</span>
          </div>
        </div>

        <h2 className="mb-2 text-sm font-bold text-slate-800">نمرات مستمر و کلاسی</h2>
        <div className="mb-6 overflow-x-auto">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="p-2.5">درس</th>
                <th className="p-2.5">عنوان ارزیابی</th>
                <th className="p-2.5">نمره</th>
              </tr>
            </thead>
            <tbody>
              {data.manualScores.map((s, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="p-2.5 font-medium">{s.subjectTitle}</td>
                  <td className="p-2.5 text-slate-600">{s.title}</td>
                  <td className="p-2.5 font-bold">
                    {s.score} از {s.maxScore}
                  </td>
                </tr>
              ))}
              {data.manualScores.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-3 text-center text-slate-400">
                    نمره مستمری ثبت نشده است.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <h2 className="mb-2 text-sm font-bold text-slate-800">نتایج آزمون‌های آنلاین</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="p-2.5">عنوان آزمون</th>
                <th className="p-2.5">درس</th>
                <th className="p-2.5">نمره کسب‌شده</th>
              </tr>
            </thead>
            <tbody>
              {data.examResults.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="p-2.5 font-medium">{r.examTitle}</td>
                  <td className="p-2.5 text-slate-600">{r.subject}</td>
                  <td className="p-2.5 font-bold">
                    {r.earnedPoints} از {r.totalPoints}
                  </td>
                </tr>
              ))}
              {data.examResults.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-3 text-center text-slate-400">
                    آزمونی ثبت نشده است.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ParentReportCardSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-sm text-slate-500">
          در حال بارگذاری کارنامه...
        </div>
      }
    >
      <ParentReportCardShareInner params={params} />
    </Suspense>
  );
}
