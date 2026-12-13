import { NextRequest, NextResponse } from "next/server";
import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
const formatJalali = () => new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });
import type { SupportTicket, TicketCategory, TicketPriority, TicketStatus } from "@/types/platform";

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await readSchoolDb();
  let tickets = db.tickets ?? [];
  if (session.role === "student" || session.role === "teacher") {
    tickets = tickets.filter((t) => t.createdById === session.userId);
  }
  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("school_crm_session")?.value;
  const session = cookie ? verifySessionToken(cookie) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await readSchoolDb();

  if (body.action === "create") {
    const now = formatJalali();
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      ticketNumber: `T-${Math.floor(10000 + Math.random() * 90000)}`,
      title: String(body.title || "درخواست پشتیبانی"),
      category: (body.category as TicketCategory) || "education",
      priority: (body.priority as TicketPriority) || "normal",
      status: "open",
      createdById: session.userId,
      createdByName: session.name,
      createdByRole: session.role,
      assignedDepartment: (body.category as TicketCategory) || "education",
      replies: [
        {
          id: `rep-${Date.now()}`,
          authorId: session.userId,
          authorName: session.name,
          authorRole: session.role,
          message: String(body.message || ""),
          createdAt: now,
        },
      ],
      unreadByStaff: true,
      unreadByUser: false,
      createdAt: now,
      updatedAt: now,
    };
    db.tickets = [ticket, ...(db.tickets ?? [])];
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true, ticket });
  }

  if (body.action === "reply") {
    const ticketId = String(body.ticketId || "");
    const isStaff = session.role === "admin" || session.role === "deputy";
    const now = formatJalali();
    db.tickets = (db.tickets ?? []).map((t) => {
      if (t.id !== ticketId) return t;
      if (!isStaff && t.createdById !== session.userId) return t;
      return {
        ...t,
        status: isStaff ? "answered" : "open",
        unreadByStaff: !isStaff,
        unreadByUser: isStaff,
        updatedAt: now,
        replies: [
          ...t.replies,
          {
            id: `rep-${Date.now()}`,
            authorId: session.userId,
            authorName: session.name,
            authorRole: session.role,
            message: String(body.message || ""),
            isInternalNote: isStaff && Boolean(body.isInternalNote),
            createdAt: now,
          },
        ],
      };
    });
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update_status") {
    if (session.role !== "admin" && session.role !== "deputy") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const ticketId = String(body.ticketId || "");
    const status = (body.status as TicketStatus) || "closed";
    db.tickets = (db.tickets ?? []).map((t) =>
      t.id === ticketId ? { ...t, status, updatedAt: formatJalali() } : t
    );
    await writeSchoolDb(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
