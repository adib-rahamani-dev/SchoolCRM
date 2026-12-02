import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";

const memberActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("provision"),
    name: z.string().min(2).max(80),
    phone: z.string().min(10).max(20),
  }),
  z.object({
    action: z.literal("status"),
    membershipId: z.string().uuid(),
    status: z.enum(["active", "suspended"]),
  }),
]);

export async function GET() {
  const res = await hamyarFetch<{ items?: unknown[] }>("/members");
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error },
      { status: res.status }
    );
  }
  return NextResponse.json({
    ok: true,
    items: res.data?.items || [],
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = memberActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "اطلاعات عضو نامعتبر است." },
        { status: 400 }
      );
    }

    const res = await hamyarFetch<unknown>("/members", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, member: res.data });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در مدیریت اعضای همیار." },
      { status: 500 }
    );
  }
}
