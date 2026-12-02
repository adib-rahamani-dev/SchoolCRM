import { NextResponse } from "next/server";
import { hamyarFetch } from "@/lib/hamyar";

export async function GET() {
  const res = await hamyarFetch<unknown>("/members");
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error },
      { status: res.status }
    );
  }
  return NextResponse.json({ ok: true, members: res.data });
}
