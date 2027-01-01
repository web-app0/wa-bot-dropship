/**
 * Normalisasi nomor HP ke format internasional Indonesia (628xxx).
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return "62" + digits.slice(1);
  }
  if (digits.startsWith("8")) {
    return "62" + digits;
  }
  return digits;
}

/**
 * Mengubah link share Google Drive biasa menjadi Direct Download URL
 * agar bisa langsung dikirim oleh Fonnte ke WhatsApp.
 */
export function toDirectMediaUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }

  const openMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (openMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${openMatch[1]}`;
  }

  return trimmed;
}

/**
 * Mengirim pesan WhatsApp (teks dan opsional foto/video) melalui Fonnte API.
 * Catatan: Paket berbayar Fonnte tidak menyertakan watermark "Sent via fonnte.com".
 */
export async function sendWhatsAppMessage(
  target: string,
  message: string,
  mediaUrl?: string
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    return { ok: false, error: "FONNTE_TOKEN belum diatur." };
  }

  const normalized = normalizePhone(target);
  if (!normalized) {
    return { ok: false, error: "Nomor tujuan tidak valid." };
  }

  const formData = new FormData();
  formData.append("target", normalized);
  formData.append("message", message);
  formData.append("countryCode", "62");

  const directMedia = mediaUrl ? toDirectMediaUrl(mediaUrl) : "";
  if (directMedia) {
    formData.append("url", directMedia);
  }

  const res = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: {
      Authorization: token,
    },
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text();
    return { ok: false, error: `Fonnte HTTP ${res.status}: ${text}` };
  }

  const data = (await res.json()) as { status?: boolean; reason?: string };
  if (data.status === false) {
    return { ok: false, error: data.reason || "Gagal kirim pesan via Fonnte" };
  }

  return { ok: true };
}
