import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

const ALLOWED_STATUSES = ["Baru", "Diproses", "Dikirim", "Selesai", "Batal"];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const orderId = Number(id);
  if (!orderId) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  const body = (await req.json()) as { status?: string };
  const status = String(body.status || "").trim();
  if (!ALLOWED_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Status tidak valid" }, { status: 400 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  const rows = await sql`
    UPDATE orders
    SET status = ${status}
    WHERE id = ${orderId}
    RETURNING id, order_code, product_name, customer_phone, recipient_name, recipient_phone, shipping_address, quantity, total_price, status, created_at
  `;

  if (rows.length === 0) {
    return NextResponse.json({ error: "Order tidak ditemukan" }, { status: 404 });
  }

  return NextResponse.json({ item: rows[0] });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const orderId = Number(id);
  if (!orderId) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  await sql`DELETE FROM orders WHERE id = ${orderId}`;

  return NextResponse.json({ ok: true });
}
