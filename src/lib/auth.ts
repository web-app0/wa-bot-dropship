import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "wabot_admin_session";

function getSecret(): string {
  return process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD || "fallback-dev-secret-change-me";
}

function signToken(payload: string): string {
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifyToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  if (sig.length !== expected.length) return false;
  const isValid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!isValid) return false;

  const expiresAt = parseInt(payload, 10);
  return !Number.isNaN(expiresAt) && Date.now() < expiresAt;
}

export async function createAdminSession(): Promise<void> {
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const token = signToken(String(expiresAt));
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export async function clearAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return false;
  return verifyToken(token);
}
