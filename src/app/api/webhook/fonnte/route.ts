import { NextRequest, NextResponse } from "next/server";
import {
  ensureDatabaseInitialized,
  generateOrderCode,
  getSql,
} from "@/lib/db";
import { normalizePhone, sendWhatsAppMessage } from "@/lib/fonnte";
import {
  ChatHistoryItem,
  generateCSReply,
  ProductContext,
} from "@/lib/gemini";

function matchProductByKeyword(
  message: string,
  products: ProductContext[]
): ProductContext | null {
  const lowerMsg = message.toLowerCase();
  for (const product of products) {
    const keywords = product.keyword
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    if (keywords.some((kw) => lowerMsg.includes(kw))) {
      return product;
    }
  }
  return null;
}

async function parseIncomingBody(
  req: NextRequest
): Promise<Record<string, string>> {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await req.json()) as Record<string, unknown>;
    return {
      sender: String(json.sender || json.pengirim || ""),
      message: String(json.message || json.pesan || ""),
      name: String(json.name || json.pushname || ""),
    };
  }

  const form = await req.formData();
  return {
    sender: String(form.get("sender") || form.get("pengirim") || ""),
    message: String(form.get("message") || form.get("pesan") || ""),
    name: String(form.get("name") || form.get("pushname") || ""),
  };
}

export async function GET() {
  return NextResponse.json({
    status: "active",
    message: "Webhook Fonnte WA CS Dropship COD siap menerima pesan.",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await parseIncomingBody(req);
    const rawSender = body.sender.trim();
    const userMessage = body.message.trim();
    const customerName = body.name.trim();

    if (!rawSender || !userMessage || rawSender.includes("@g.us")) {
      return NextResponse.json({ status: "ignored" });
    }

    const customerPhone = normalizePhone(rawSender);
    if (!customerPhone) {
      return NextResponse.json({ status: "ignored" });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const settingsRows = await sql`
      SELECT owner_whatsapp, store_name, cs_persona
      FROM bot_settings
      WHERE id = 1
      LIMIT 1
    `;
    const settings = settingsRows[0] || {
      owner_whatsapp: "",
      store_name: "Toko Online",
      cs_persona:
        "Ramah, sopan, fast response, gunakan sapaan Kak, arahkan ke COD.",
    };

    const productRows = await sql`
      SELECT id, name, keyword, price, estimated_delivery, how_it_works, cod_notes, image_url, video_url
      FROM products
      WHERE is_active = true
      ORDER BY id DESC
    `;
    const activeProducts = productRows as unknown as ProductContext[];

    const matchedProduct = matchProductByKeyword(userMessage, activeProducts);

    const existingSessions = await sql`
      SELECT id, active_product_id
      FROM chat_sessions
      WHERE customer_phone = ${customerPhone}
      LIMIT 1
    `;

    let sessionId: number;
    let activeProductId: number | null = matchedProduct?.id ?? null;

    if (existingSessions.length === 0) {
      const inserted = await sql`
        INSERT INTO chat_sessions (customer_phone, customer_name, active_product_id)
        VALUES (${customerPhone}, ${customerName}, ${activeProductId})
        RETURNING id
      `;
      sessionId = Number(inserted[0].id);
    } else {
      sessionId = Number(existingSessions[0].id);
      if (!activeProductId && existingSessions[0].active_product_id) {
        activeProductId = Number(existingSessions[0].active_product_id);
      }
      await sql`
        UPDATE chat_sessions
        SET
          customer_name = COALESCE(NULLIF(${customerName}, ''), customer_name),
          active_product_id = ${activeProductId},
          updated_at = NOW()
        WHERE id = ${sessionId}
      `;
    }

    const activeProduct =
      activeProducts.find((p) => p.id === activeProductId) || null;

    const historyRows = await sql`
      SELECT role, message
      FROM chat_messages
      WHERE session_id = ${sessionId}
      ORDER BY id DESC
      LIMIT 14
    `;
    const history: ChatHistoryItem[] = historyRows
      .reverse()
      .map((r) => ({
        role: r.role === "model" ? "model" : "user",
        message: String(r.message),
      }));

    await sql`
      INSERT INTO chat_messages (session_id, role, message)
      VALUES (${sessionId}, 'user', ${userMessage})
    `;

    const aiResult = await generateCSReply({
      storeName: String(settings.store_name || "Toko Online"),
      csPersona: String(settings.cs_persona || ""),
      activeProduct,
      allActiveProducts: activeProducts,
      history,
      userMessage,
      customerName,
      onSaveCodOrder: async (payload) => {
        const orderCode = await generateOrderCode();
        const productName = activeProduct?.name || payload.product_name || "Produk";
        const unitPrice = activeProduct?.price || 0;
        const totalPrice = unitPrice * payload.quantity;

        await sql`
          INSERT INTO orders (
            order_code,
            product_id,
            product_name,
            customer_phone,
            recipient_name,
            recipient_phone,
            shipping_address,
            quantity,
            total_price,
            status
          )
          VALUES (
            ${orderCode},
            ${activeProduct?.id ?? null},
            ${productName},
            ${customerPhone},
            ${payload.recipient_name},
            ${payload.recipient_phone},
            ${payload.shipping_address},
            ${payload.quantity},
            ${totalPrice},
            'Baru'
          )
        `;

        const ownerWa = String(settings.owner_whatsapp || "").trim();
        if (ownerWa) {
          const formattedTotal = new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0,
          }).format(totalPrice);

          const ownerNotif = [
            `[ORDER COD BARU - ${orderCode}]`,
            `Produk: ${productName} (${payload.quantity} pcs)`,
            `Total: ${formattedTotal}`,
            `Nama: ${payload.recipient_name}`,
            `No HP: ${payload.recipient_phone}`,
            `Alamat: ${payload.shipping_address}`,
            `WA Pelanggan: ${customerPhone}`,
          ].join("\n");

          await sendWhatsAppMessage(ownerWa, ownerNotif);
        }

        return { orderCode, productName, totalPrice };
      },
    });

    await sql`
      INSERT INTO chat_messages (session_id, role, message)
      VALUES (${sessionId}, 'model', ${aiResult.reply})
    `;

    const sendResult = await sendWhatsAppMessage(customerPhone, aiResult.reply, aiResult.mediaUrl);
    if (!sendResult.ok) {
      console.error("Gagal kirim balasan Fonnte:", sendResult.error);
    }

    return NextResponse.json({ status: "ok" });
  } catch (err) {
    console.error("Webhook Fonnte error:", err);
    return NextResponse.json(
      { status: "error", message: "Internal error" },
      { status: 500 }
    );
  }
}
