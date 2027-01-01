import { NextRequest, NextResponse } from "next/server";
import { createAdminSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { password?: string };
    const input = String(body.password || "");
    const expected = process.env.ADMIN_PASSWORD || "";

    if (!expected) {
      return NextResponse.json(
        { error: "ADMIN_PASSWORD belum diatur di Environment Variables." },
        { status: 500 }
      );
    }

    if (input !== expected) {
      return NextResponse.json(
        { error: "Password salah. Silakan coba lagi." },
        { status: 401 }
      );
    }

    await createAdminSession();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
}
