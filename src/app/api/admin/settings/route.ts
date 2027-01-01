import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  const rows = await sql`
    SELECT owner_whatsapp, store_name, cs_persona
    FROM bot_settings
    WHERE id = 1
    LIMIT 1
  `;

  return NextResponse.json({
    settings: rows[0] || {
      owner_whatsapp: "",
      store_name: "Toko Online",
      cs_persona: "",
    },
  });
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDatabaseInitialized();
  const sql = getSql();
  const body = (await req.json()) as Record<string, unknown>;

  const ownerWhatsapp = String(body.owner_whatsapp || "").trim();
  const storeName = String(body.store_name || "Toko Online").trim() || "Toko Online";
  const csPersona = String(body.cs_persona || "").trim();

  const rows = await sql`
    UPDATE bot_settings
    SET
      owner_whatsapp = ${ownerWhatsapp},
      store_name = ${storeName},
      cs_persona = ${csPersona},
      updated_at = NOW()
    WHERE id = 1
    RETURNING owner_whatsapp, store_name, cs_persona
  `;

  return NextResponse.json({ settings: rows[0] });
}
