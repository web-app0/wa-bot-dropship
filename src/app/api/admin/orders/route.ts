import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const status = (searchParams.get("status") || "").trim();
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || 15)));
  const offset = Math.max(0, Number(searchParams.get("offset") || 0));
  const pattern = `%${search}%`;

  const hasSearch = search.length > 0;
  const hasStatus = status.length > 0 && status !== "Semua";

  let items;
  let countRows;

  if (hasSearch && hasStatus) {
    items = await sql`
      SELECT id, order_code, product_name, customer_phone, recipient_name, recipient_phone, shipping_address, quantity, total_price, status, created_at
      FROM orders
      WHERE status = ${status}
        AND (order_code ILIKE ${pattern} OR recipient_name ILIKE ${pattern} OR recipient_phone ILIKE ${pattern} OR product_name ILIKE ${pattern})
      ORDER BY id DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    countRows = await sql`
      SELECT COUNT(*)::int AS total FROM orders
      WHERE status = ${status}
        AND (order_code ILIKE ${pattern} OR recipient_name ILIKE ${pattern} OR recipient_phone ILIKE ${pattern} OR product_name ILIKE ${pattern})
    `;
  } else if (hasSearch) {
    items = await sql`
      SELECT id, order_code, product_name, customer_phone, recipient_name, recipient_phone, shipping_address, quantity, total_price, status, created_at
      FROM orders
      WHERE order_code ILIKE ${pattern} OR recipient_name ILIKE ${pattern} OR recipient_phone ILIKE ${pattern} OR product_name ILIKE ${pattern}
      ORDER BY id DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    countRows = await sql`
      SELECT COUNT(*)::int AS total FROM orders
      WHERE order_code ILIKE ${pattern} OR recipient_name ILIKE ${pattern} OR recipient_phone ILIKE ${pattern} OR product_name ILIKE ${pattern}
    `;
  } else if (hasStatus) {
    items = await sql`
      SELECT id, order_code, product_name, customer_phone, recipient_name, recipient_phone, shipping_address, quantity, total_price, status, created_at
      FROM orders
      WHERE status = ${status}
      ORDER BY id DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    countRows = await sql`
      SELECT COUNT(*)::int AS total FROM orders WHERE status = ${status}
    `;
  } else {
    items = await sql`
      SELECT id, order_code, product_name, customer_phone, recipient_name, recipient_phone, shipping_address, quantity, total_price, status, created_at
      FROM orders
      ORDER BY id DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    countRows = await sql`SELECT COUNT(*)::int AS total FROM orders`;
  }

  return NextResponse.json({
    items,
    total: Number(countRows[0]?.total || 0),
    limit,
    offset,
  });
}
