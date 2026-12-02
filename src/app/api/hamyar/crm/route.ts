import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";

const createContactSchema = z.object({
  action: z.literal("create"),
  contact: z.object({
    name: z.string().min(2).max(100),
    phone: z.string().min(7).max(20).optional(),
    stage: z.string().max(40).optional(),
    notes: z.string().max(1000).optional(),
  }),
});

export async function GET() {
  const res = await hamyarFetch<{
    contacts?: unknown[];
    total?: number;
    overdue?: number;
  }>("/crm");

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error },
      { status: res.status }
    );
  }

  return NextResponse.json({
    ok: true,
    contacts: res.data?.contacts || [],
    total: res.data?.total ?? 0,
    overdue: res.data?.overdue ?? 0,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createContactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات مخاطب CRM نامعتبر است." },
        { status: 400 }
      );
    }

    const res = await hamyarFetch<unknown>("/crm", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, data: res.data });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ثبت مخاطب CRM همیار." },
      { status: 500 }
    );
  }
}
