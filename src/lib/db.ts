import { neon } from "@neondatabase/serverless";

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("Environment variable DATABASE_URL belum diatur.");
  }
  return neon(url);
}

let initPromise: Promise<void> | null = null;

/**
 * Menjalankan migrasi tabel secara idempoten (aman dipanggil berulang kali).
 * Tidak pernah menghapus tabel atau data yang sudah ada.
 */
export async function ensureDatabaseInitialized(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sql = getSql();

    await sql`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        keyword TEXT NOT NULL,
        price INTEGER NOT NULL DEFAULT 0,
        estimated_delivery TEXT NOT NULL DEFAULT '',
        how_it_works TEXT NOT NULL DEFAULT '',
        cod_notes TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        video_url TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT ''`;
    await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS video_url TEXT NOT NULL DEFAULT ''`;

    await sql`
      CREATE TABLE IF NOT EXISTS chat_sessions (
        id SERIAL PRIMARY KEY,
        customer_phone TEXT UNIQUE NOT NULL,
        customer_name TEXT NOT NULL DEFAULT '',
        active_product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id SERIAL PRIMARY KEY,
        session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        order_code TEXT UNIQUE NOT NULL,
        product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        recipient_phone TEXT NOT NULL,
        shipping_address TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        total_price INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Baru',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS bot_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        owner_whatsapp TEXT NOT NULL DEFAULT '',
        store_name TEXT NOT NULL DEFAULT 'Toko Online',
        cs_persona TEXT NOT NULL DEFAULT 'Ramah, sopan, fast response, gunakan sapaan Kak, jelaskan manfaat produk dengan jelas dan arahkan ke pembayaran COD.',
        gdrive_uploader_url TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`ALTER TABLE bot_settings ADD COLUMN IF NOT EXISTS gdrive_uploader_url TEXT NOT NULL DEFAULT ''`;

    await sql`
      INSERT INTO bot_settings (id, owner_whatsapp, store_name)
      VALUES (1, '', 'Toko Online')
      ON CONFLICT (id) DO NOTHING
    `;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

/**
 * Menghasilkan kode order sekuensial unik format ORD-YYYYMM-XXX
 * dengan memindai nomor urut tertinggi pada bulan berjalan (anti-tabrakan).
 */
export async function generateOrderCode(): Promise<string> {
  const sql = getSql();
  const now = new Date();
  const jakartaDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const ym = jakartaDate.replace("-", "");
  const prefix = `ORD-${ym}-`;

  const rows = await sql`
    SELECT order_code
    FROM orders
    WHERE order_code LIKE ${prefix + "%"}
    ORDER BY order_code DESC
    LIMIT 1
  `;

  let nextSeq = 1;
  if (rows.length > 0 && typeof rows[0].order_code === "string") {
    const parts = rows[0].order_code.split("-");
    const lastNum = parseInt(parts[2] || "0", 10);
    if (!Number.isNaN(lastNum)) {
      nextSeq = lastNum + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(3, "0")}`;
}
