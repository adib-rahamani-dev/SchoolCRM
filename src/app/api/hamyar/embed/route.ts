import { NextResponse } from "next/server";
import { z } from "zod";
import { hamyarFetch } from "@/lib/hamyar";

const embedRequestSchema = z.object({
  roomId: z.string().min(1).max(80),
  participantName: z.string().min(1).max(80),
  externalUserId: z.string().min(1).max(80),
  role: z.enum(["attendee", "host"]).default("attendee"),
  ttlSeconds: z.number().int().min(60).max(1800).default(900),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = embedRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "درخواست لینک ورود به کلاس نامعتبر است." },
        { status: 400 }
      );
    }

    const originHeader = request.headers.get("origin");
    const hostHeader = request.headers.get("host");
    const derivedOrigin =
      originHeader ||
      (hostHeader ? `http://${hostHeader}` : "http://localhost:3000");

    const { roomId, ...rest } = parsed.data;
    const res = await hamyarFetch<{ embedUrl?: string; url?: string }>(
      `/rooms/${encodeURIComponent(roomId)}/embed`,
      {
        method: "POST",
        body: JSON.stringify({
          ...rest,
          allowedOrigins: [derivedOrigin],
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, embed: res.data });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در دریافت لینک ایمبد همیار." },
      { status: 500 }
    );
  }
}
