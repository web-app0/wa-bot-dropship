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
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || 12)));
  const offset = Math.max(0, Number(searchParams.get("offset") || 0));

  const pattern = `%${search}%`;

  const items = search
    ? await sql`
        SELECT id, name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url, is_active, created_at, updated_at
        FROM products
        WHERE name ILIKE ${pattern} OR keyword ILIKE ${pattern}
        ORDER BY id DESC
        LIMIT ${limit} OFFSET ${offset}
      `
    : await sql`
        SELECT id, name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url, is_active, created_at, updated_at
        FROM products
        ORDER BY id DESC
        LIMIT ${limit} OFFSET ${offset}
      `;

  const countRows = search
    ? await sql`
        SELECT COUNT(*)::int AS total
        FROM products
        WHERE name ILIKE ${pattern} OR keyword ILIKE ${pattern}
      `
    : await sql`SELECT COUNT(*)::int AS total FROM products`;

  return NextResponse.json({
    items,
    total: Number(countRows[0]?.total || 0),
    limit,
    offset,
  });
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  const body = (await req.json()) as Record<string, unknown>;

  const name = String(body.name || "").trim();
  const keyword = String(body.keyword || "").trim();
  const price = Math.max(0, Number(body.price) || 0);
  const estimatedDelivery = String(body.estimated_delivery || "").trim();
  const howItWorks = String(body.how_it_works || "").trim();
  const codNotes = String(body.cod_notes || "").trim();
  const imageUrl = String(body.image_url || "").trim();
  const videoUrl = String(body.video_url || "").trim();
  const isActive = body.is_active !== false;

  if (!name || !keyword || !howItWorks) {
    return NextResponse.json(
      { error: "Nama produk, kata kunci template FB, dan cara kerja produk wajib diisi." },
      { status: 400 }
    );
  }

  const rows = await sql`
    INSERT INTO products (name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url, is_active)
    VALUES (${name}, ${keyword}, ${price}, ${estimatedDelivery}, ${howItWorks}, ${codNotes}, ${imageUrl}, ${videoUrl}, ${isActive})
    RETURNING id, name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url, is_active, created_at, updated_at
  `;

  return NextResponse.json({ item: rows[0] }, { status: 201 });
}
