export interface ProductContext {
  id: number;
  name: string;
  keyword: string;
  price: number;
  estimated_delivery: string;
  how_it_works: string;
  cod_notes: string;
}

export interface ChatHistoryItem {
  role: "user" | "model";
  message: string;
}

export interface CodOrderPayload {
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  quantity: number;
  product_name?: string;
}

interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model" | "function";
  parts: GeminiPart[];
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

let cachedWorkingModel: string | null = null;

async function discoverFallbackModel(apiKey: string): Promise<string | null> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };
  const match = data.models?.find(
    (m) =>
      m.name?.includes("gemini") &&
      m.supportedGenerationMethods?.includes("generateContent")
  );
  return match?.name ? match.name.replace(/^models\//, "") : null;
}

async function callGeminiWithFallback(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{
  model: string;
  data: {
    candidates?: Array<{
      content?: { parts?: GeminiPart[] };
    }>;
  };
}> {
  const candidates = Array.from(
    new Set(
      [
        cachedWorkingModel,
        process.env.GEMINI_MODEL?.trim(),
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-2.0-flash-lite",
        "gemini-1.5-flash",
      ].filter((m): m is string => Boolean(m))
    )
  );

  let lastError = "";

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      cachedWorkingModel = model;
      return {
        model,
        data: (await res.json()) as {
          candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
        },
      };
    }

    const errText = await res.text();
    lastError = `Gemini API error ${res.status} (${model}): ${errText}`;
    if (res.status !== 404) {
      throw new Error(lastError);
    }
  }

  const discovered = await discoverFallbackModel(apiKey);
  if (discovered) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(discovered)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      cachedWorkingModel = discovered;
      return {
        model: discovered,
        data: (await res.json()) as {
          candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
        },
      };
    }
    const errText = await res.text();
    lastError = `Gemini API error ${res.status} (${discovered}): ${errText}`;
  }

  throw new Error(lastError || "Tidak ada model Gemini yang tersedia.");
}

/**
 * Memanggil Google Gemini API dengan konteks produk dropship
 * dan dukungan Function Calling otomatis saat pelanggan selesai memberikan data COD.
 */
export async function generateCSReply(params: {
  storeName: string;
  csPersona: string;
  activeProduct: ProductContext | null;
  allActiveProducts: ProductContext[];
  history: ChatHistoryItem[];
  userMessage: string;
  customerName: string;
  onSaveCodOrder: (payload: CodOrderPayload) => Promise<{
    orderCode: string;
    productName: string;
    totalPrice: number;
  }>;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur.");
  }

  const productSection = params.activeProduct
    ? [
        `PRODUK YANG SEDANG DIBAHAS PELANGGAN:`,
        `- Nama Produk: ${params.activeProduct.name}`,
        `- Harga Satuan: ${formatRupiah(params.activeProduct.price)}`,
        `- Estimasi Pengiriman: ${params.activeProduct.estimated_delivery || "2-5 hari kerja"}`,
        `- Cara Kerja & Detail Produk:\n${params.activeProduct.how_it_works}`,
        `- Info COD & Ongkir: ${params.activeProduct.cod_notes || "Bisa COD bayar di tempat saat barang sampai."}`,
      ].join("\n")
    : params.allActiveProducts.length > 0
      ? [
          `PELANGGAN BELUM MENYEBUTKAN PRODUK SPESIFIK. Daftar produk yang tersedia:`,
          ...params.allActiveProducts.map(
            (p) => `- ${p.name} (${formatRupiah(p.price)}): ${p.how_it_works.slice(0, 120)}...`
          ),
          `Tanyakan dengan ramah produk mana yang Kakak minati dari daftar di atas.`,
        ].join("\n")
      : `Belum ada produk aktif di katalog. Minta pelanggan menunggu sebentar karena admin sedang memperbarui katalog.`;

  const systemInstruction = [
    `Kamu adalah Customer Service (CS) resmi untuk "${params.storeName}".`,
    `Gaya bahasa & karakter: ${params.csPersona}`,
    `Nama profil WA pelanggan saat ini: "${params.customerName || "Kak"}" (gunakan sapaan Kak).`,
    ``,
    `ATURAN WAJIB:`,
    `1. Jawab HANYA berdasarkan data produk di bawah ini. Jangan pernah mengarang harga, spesifikasi, atau mengaku sebagai perusahaan lain.`,
    `2. Jawab singkat, jelas, natural seperti chat WhatsApp manusia (gunakan paragraf pendek & poin seperlunya, hindari markdown ** berlebihan).`,
    `3. Fokus membantu menjawab pertanyaan (harga, cara kerja, estimasi waktu sampai, COD) lalu arahkan dengan halus ke pemesanan COD.`,
    `4. Untuk closing COD, kamu WAJIB mengumpulkan 3 data lengkap dari pelanggan:`,
    `   - Nama Lengkap Penerima`,
    `   - Nomor HP / WA Aktif`,
    `   - Alamat Lengkap (Jalan/RT/RW/Desa/Kelurahan, Kecamatan, Kota/Kabupaten, patokan bila ada)`,
    `5. HANYA panggil tool "save_cod_order" jika ketiga data (Nama, Nomor HP, Alamat lengkap) sudah diberikan oleh pelanggan dan jelas produk serta jumlahnya (default quantity = 1 jika tidak disebut).`,
    `6. Jangan memanggil "save_cod_order" jika alamat masih kurang jelas (misal cuma sebut nama kota tanpa jalan/kecamatan). Minta dilengkapi dulu dengan sopan.`,
    ``,
    productSection,
  ].join("\n");

  const contents: GeminiContent[] = [
    ...params.history.map((h) => ({
      role: h.role,
      parts: [{ text: h.message }],
    })),
    {
      role: "user",
      parts: [{ text: params.userMessage }],
    },
  ];

  const tools = params.activeProduct
    ? [
        {
          functionDeclarations: [
            {
              name: "save_cod_order",
              description:
                "Simpan pesanan COD ke database dan kirim notifikasi ke owner setelah pelanggan memberikan Nama Lengkap, No HP, dan Alamat Lengkap.",
              parameters: {
                type: "OBJECT",
                properties: {
                  recipient_name: {
                    type: "STRING",
                    description: "Nama lengkap penerima paket COD",
                  },
                  recipient_phone: {
                    type: "STRING",
                    description: "Nomor HP/WA aktif penerima",
                  },
                  shipping_address: {
                    type: "STRING",
                    description: "Alamat pengiriman lengkap beserta kecamatan dan kota/kabupaten",
                  },
                  quantity: {
                    type: "INTEGER",
                    description: "Jumlah unit produk yang dipesan (minimal 1)",
                  },
                },
                required: ["recipient_name", "recipient_phone", "shipping_address", "quantity"],
              },
            },
          ],
        },
      ]
    : undefined;

  const firstResult = await callGeminiWithFallback(apiKey, {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    tools,
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 700,
    },
  });

  const firstData = firstResult.data;

  const parts = firstData.candidates?.[0]?.content?.parts || [];
  const fnCall = parts.find((p) => p.functionCall)?.functionCall;

  if (fnCall && fnCall.name === "save_cod_order") {
    const args = fnCall.args || {};
    const saved = await params.onSaveCodOrder({
      recipient_name: String(args.recipient_name || "").trim(),
      recipient_phone: String(args.recipient_phone || "").trim(),
      shipping_address: String(args.shipping_address || "").trim(),
      quantity: Math.max(1, Number(args.quantity) || 1),
    });

    const followUpContents: GeminiContent[] = [
      ...contents,
      { role: "model", parts },
      {
        role: "function",
        parts: [
          {
            functionResponse: {
              name: "save_cod_order",
              response: {
                success: true,
                order_code: saved.orderCode,
                product_name: saved.productName,
                total_price: formatRupiah(saved.totalPrice),
              },
            },
          },
        ],
      },
    ];

    try {
      const secondResult = await callGeminiWithFallback(apiKey, {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: followUpContents,
        tools,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 500,
        },
      });
      const finalText = secondResult.data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim();
      if (finalText) return finalText;
    } catch {
      // Gunakan pesan fallback konfirmasi order di bawah jika follow-up gagal
    }

    return `Terima kasih Kak! Pesanan COD untuk ${saved.productName} sudah kami catat dengan kode ${saved.orderCode} (Total ${formatRupiah(saved.totalPrice)}). Tim kami akan segera memproses pengiriman ya Kak.`;
  }

  const replyText = parts
    .map((p) => p.text || "")
    .join("")
    .trim();

  return (
    replyText ||
    "Halo Kak! Ada yang bisa kami bantu terkait produk kami hari ini?"
  );
}
