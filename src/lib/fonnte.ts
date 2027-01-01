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
 * Mengirim pesan WhatsApp melalui Fonnte API.
 * Catatan: Paket berbayar Fonnte tidak menyertakan watermark "Sent via fonnte.com".
 */
export async function sendWhatsAppMessage(
  target: string,
  message: string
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
