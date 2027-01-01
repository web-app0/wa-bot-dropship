import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WA CS Dropship COD — Dashboard Admin",
  description: "Panel kelola produk, order COD otomatis, dan pengaturan bot WhatsApp AI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
