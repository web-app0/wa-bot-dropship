export interface ProductContext {
  id: number;
  name: string;
  keyword: string;
  price: number;
  estimated_delivery: string;
  how_it_works: string;
  cod_notes: string;
  image_url: string;
  video_url: string;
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

const NON_CHAT_MODEL_PATTERNS = [
  "-tts",
  "-image",
  "-audio",
  "embedding",
  "robotics",
  "computer-use",
  "-live",
  "veo",
  "imagen",
  "aqa",
];

async function discoverFallbackModels(apiKey: string): Promise<string[]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const validNames = (data.models || [])
    .filter((m) => {
      const name = (m.name || "").toLowerCase();
      return (
        name.includes("gemini") &&
        m.supportedGenerationMethods?.includes("generateContent") &&
        !NON_CHAT_MODEL_PATTERNS.some((bad) => name.includes(bad))
      );
    })
    .map((m) => (m.name || "").replace(/^models\//, ""))
    .filter(Boolean);

  // Prioritaskan model gemini-3 dan flash
  return validNames.sort((a, b) => {
    const score = (n: string) =>
      (n.includes("gemini-3") ? 4 : 0) + (n.includes("flash") ? 2 : 0);
    return score(b) - score(a);
  });
}

async function tryGeminiModel(
  apiKey: string,
  model: string,
  payload: Record<string, unknown>
): Promise<{ ok: true; data: { candidates?: Array<{ content?: { parts?: GeminiPart[] } }> } } | { ok: false; status: number; errText: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    return {
      ok: true,
      data: (await res.json()) as {
        candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
      },
    };
  }

  return { ok: false, status: res.status, errText: await res.text() };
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
        "gemini-3-flash-preview",
        "gemini-3-flash",
        "gemini-3.0-flash",
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-2.0-flash-lite",
        "gemini-1.5-flash",
      ].filter((m): m is string => Boolean(m))
    )
  );

  let lastError = "";

  for (const model of candidates) {
    const attempt = await tryGeminiModel(apiKey, model, payload);
    if (attempt.ok) {
      cachedWorkingModel = model;
      return { model, data: attempt.data };
    }
    lastError = `Gemini API error ${attempt.status} (${model}): ${attempt.errText}`;
    if (attempt.status !== 404 && attempt.status !== 400) {
      throw new Error(lastError);
    }
  }

  const discoveredList = await discoverFallbackModels(apiKey);
  for (const model of discoveredList) {
    if (candidates.includes(model)) continue;
    const attempt = await tryGeminiModel(apiKey, model, payload);
    if (attempt.ok) {
      cachedWorkingModel = model;
      return { model, data: attempt.data };
    }
    lastError = `Gemini API error ${attempt.status} (${model}): ${attempt.errText}`;
  }

  throw new Error(lastError || "Tidak ada model Gemini chat yang tersedia.");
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
}): Promise<{ reply: string; mediaUrl?: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur.");
  }

  const hasPhoto = Boolean(params.activeProduct?.image_url?.trim());
  const hasVideo = Boolean(params.activeProduct?.video_url?.trim());

  const productSection = params.activeProduct
    ? [
        `PRODUK YANG SEDANG DIBAHAS PELANGGAN:`,
        `- Nama Produk: ${params.activeProduct.name}`,
        `- Harga Satuan: ${formatRupiah(params.activeProduct.price)}`,
        `- Estimasi Pengiriman: ${params.activeProduct.estimated_delivery || "2-5 hari kerja"}`,
        `- Cara Kerja & Detail Produk:\n${params.activeProduct.how_it_works}`,
        `- Info COD & Ongkir: ${params.activeProduct.cod_notes || "Bisa COD bayar di tempat saat barang sampai."}`,
        `- Foto Produk Tersedia: ${hasPhoto ? "YA (bisa dikirim dengan tool send_product_media)" : "Tidak"}`,
        `- Video Produk Tersedia: ${hasVideo ? "YA (bisa dikirim dengan tool send_product_media)" : "Tidak"}`,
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

  const functionDeclarations: Array<Record<string, unknown>> = [];

  if (params.activeProduct) {
    functionDeclarations.push({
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
    });

    if (hasPhoto || hasVideo) {
      functionDeclarations.push({
        name: "send_product_media",
        description:
          "Kirim foto atau video asli produk ke WhatsApp pelanggan ketika pelanggan meminta lihat foto, gambar, bentuk produk, atau video demo/cara pakai.",
        parameters: {
          type: "OBJECT",
          properties: {
            media_type: {
              type: "STRING",
              description: "Pilih 'photo' untuk foto atau 'video' untuk video produk",
            },
          },
          required: ["media_type"],
        },
      });
    }
  }

  const tools = functionDeclarations.length > 0 ? [{ functionDeclarations }] : undefined;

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

  if (fnCall && fnCall.name === "send_product_media" && params.activeProduct) {
    const requestedType = String(fnCall.args?.media_type || "photo").toLowerCase();
    const chosenUrl =
      requestedType === "video" && hasVideo
        ? params.activeProduct.video_url.trim()
        : hasPhoto
          ? params.activeProduct.image_url.trim()
          : params.activeProduct.video_url.trim();

    const followUpContents: GeminiContent[] = [
      ...contents,
      { role: "model", parts },
      {
        role: "function",
        parts: [
          {
            functionResponse: {
              name: "send_product_media",
              response: {
                success: Boolean(chosenUrl),
                media_type: requestedType,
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
          maxOutputTokens: 350,
        },
      });
      const caption = secondResult.data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim();
      return {
        reply: caption || `Ini dia Kak ${requestedType === "video" ? "video" : "foto"} produk ${params.activeProduct.name}-nya.`,
        mediaUrl: chosenUrl || undefined,
      };
    } catch {
      return {
        reply: `Ini dia Kak ${requestedType === "video" ? "video" : "foto"} produk ${params.activeProduct.name}-nya.`,
        mediaUrl: chosenUrl || undefined,
      };
    }
  }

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
      if (finalText) return { reply: finalText };
    } catch {
      // Gunakan pesan fallback konfirmasi order di bawah jika follow-up gagal
    }

    return {
      reply: `Terima kasih Kak! Pesanan COD untuk ${saved.productName} sudah kami catat dengan kode ${saved.orderCode} (Total ${formatRupiah(saved.totalPrice)}). Tim kami akan segera memproses pengiriman ya Kak.`,
    };
  }

  const replyText = parts
    .map((p) => p.text || "")
    .join("")
    .trim();

  return {
    reply:
      replyText ||
      "Halo Kak! Ada yang bisa kami bantu terkait produk kami hari ini?",
  };
}
