import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();

  const [productStats] = await sql`
    SELECT
      COUNT(*)::int AS total_products,
      COUNT(*) FILTER (WHERE is_active = true)::int AS active_products
    FROM products
  `;

  const [orderStats] = await sql`
    SELECT
      COUNT(*)::int AS total_orders,
      COUNT(*) FILTER (WHERE status = 'Baru')::int AS new_orders,
      COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date)::int AS today_orders
    FROM orders
  `;

  return NextResponse.json({
    totalProducts: Number(productStats?.total_products || 0),
    activeProducts: Number(productStats?.active_products || 0),
    totalOrders: Number(orderStats?.total_orders || 0),
    newOrders: Number(orderStats?.new_orders || 0),
    todayOrders: Number(orderStats?.today_orders || 0),
  });
}
