import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const productId = Number(id);
  if (!productId) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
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
      { error: "Nama produk, kata kunci, dan cara kerja produk wajib diisi." },
      { status: 400 }
    );
  }

  const rows = await sql`
    UPDATE products
    SET
      name = ${name},
      keyword = ${keyword},
      price = ${price},
      estimated_delivery = ${estimatedDelivery},
      how_it_works = ${howItWorks},
      cod_notes = ${codNotes},
      image_url = ${imageUrl},
      video_url = ${videoUrl},
      is_active = ${isActive},
      updated_at = NOW()
    WHERE id = ${productId}
    RETURNING id, name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url, is_active, created_at, updated_at
  `;

  if (rows.length === 0) {
    return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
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
  const productId = Number(id);
  if (!productId) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  await sql`DELETE FROM products WHERE id = ${productId}`;

  return NextResponse.json({ ok: true });
}
