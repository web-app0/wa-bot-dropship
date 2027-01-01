# Product Requirements Document (PRD): Sistem Bot WhatsApp CS AI Dropshipper FB Ads (COD)

---

## ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

### 1. Nama Projek & Problem Statement
- **Nama Projek:** WA CS Dropship COD (bebas disesuaikan oleh pemilik).
- **Masalah yang Diselesaikan:**
  1. Dropshipper memasang iklan produk fisik di Facebook Ads yang mengarah ke WhatsApp dengan template pesan pembuka berbeda-beda untuk tiap produk.
  2. Produk sering berganti-ganti, sehingga dibutuhkan cara cepat untuk memperbarui data produk (harga, cara kerja, estimasi kirim, aturan COD) tanpa harus ubah kode program.
  3. Membalas chat pelanggan satu per satu hingga closing COD (mengumpulkan Nama, No HP, Alamat) memakan waktu dan berisiko telat balas.
  4. Menghilangkan watermark `Sent via fonnte.com` serta salah-konteks balasan template perusahaan lain seperti pada penggunaan auto-reply bawaan pihak ketiga.

### 2. Peran Pengguna
1. **Owner / Admin Dropshipper:**
   - Mengelola daftar produk (tambah, edit, hapus, aktif/nonaktifkan produk, atur kata kunci template chat dari FB).
   - Memantau daftar order COD yang berhasil di-closing oleh AI.
   - Mengubah status order (Baru, Diproses, Dikirim, Selesai, Batal) dan melihat riwayat percakapan pelanggan.
   - Menerima notifikasi WhatsApp otomatis setiap kali ada pelanggan yang fix closing COD.
2. **Pelanggan (Dari Iklan Facebook):**
   - Menghubungi WhatsApp menggunakan template pesan dari iklan FB.
   - Bertanya detail produk (harga, cara kerja, estimasi waktu kirim, ongkir/COD) dan memberikan data pengiriman untuk closing.

### 3. Arsitektur & Lingkungan Kerja
- **Arsitektur:** Modular Web App (Next.js App Router: Frontend Dashboard + Backend API Webhook dalam satu repositori agar mudah di-deploy ke Vercel).
- **Frontend & Backend Hosting:** **Vercel** (terhubung otomatis ke **GitHub**).
- **Database:** **Neon (PostgreSQL)** via `@neondatabase/serverless`.
- **AI Engine:** **Google Gemini API** (`gemini-2.5-flash` / `@google/genai`) untuk percakapan natural berbahasa Indonesia sekaligus ekstraksi data closing COD otomatis.
- **WhatsApp Gateway:** **Fonnte Paket Berbayar** (bebas watermark `Sent via fonnte.com`, tanpa perlu verifikasi Meta/FB yang rumit). Auto-reply bawaan di dashboard Fonnte wajib dimatikan agar 100% balasan dikendalikan oleh webhook Vercel.

### 4. Alur Kerja Aplikasi (User Flow)
1. **Alur Pelanggan & Bot AI:**
   - Pelanggan klik iklan FB -> masuk ke WA dengan template pesan (contoh: *"Halo Kak, saya mau tanya tentang Alat Pijat Leher"*).
   - Fonnte meneruskan pesan masuk ke Webhook Vercel (`/api/webhook/fonnte`).
   - Backend mengecek sesi chat pelanggan di Neon:
     - Jika ada kata kunci template yang cocok dengan salah satu produk aktif di tabel `products`, bot mengunci sesi pelanggan ke produk tersebut.
     - Jika pelanggan sudah punya sesi aktif sebelumnya, bot melanjutkan konteks produk yang sama.
   - Backend mengirim profil lengkap produk + riwayat chat terakhir pelanggan ke **Google Gemini API**.
   - AI membalas detail produk (harga, cara kerja, estimasi pengiriman) dengan ramah hingga mengarahkan ke COD (meminta Nama, No HP, Alamat lengkap).
   - Saat pelanggan sudah memberikan data lengkap (Nama, No HP, Alamat), AI memanggil fungsi internal untuk:
     1. Menyimpan order baru ke tabel `orders` dengan kode unik `ORD-YYYYMM-XXX`.
     2. Mengirim **Notifikasi WA otomatis ke Nomor Owner**.
     3. Membalas konfirmasi pesanan ke pelanggan.
2. **Alur Owner di Dashboard Web Admin:**
   - Buka URL Vercel -> Login dengan Password Admin.
   - **Tab Ringkasan & Order COD:** Melihat metrik ringkas (Total Produk Aktif, Order Hari Ini, Total Order COD) dalam grid 3 kolom, serta tabel order COD yang bisa dicari, difilter statusnya, dan diubah statusnya.
   - **Tab Kelola Produk:** Tambah/edit/hapus produk fisik (Nama Produk, Kata Kunci Template FB, Harga, Estimasi Kirim, Cara Kerja/Deskripsi Detail, Info COD/Ongkir, Status Aktif).
   - **Tab Pengaturan Bot:** Mengatur Nomor WA Owner (penerima notifikasi closing) dan gaya bahasa / instruksi tambahan CS.

### 5. Desain Basis Data (Neon PostgreSQL)
*Catatan: Menggunakan penamaan tabel dan kolom baku tanpa karakter aneh, tipe data eksplisit, serta migrasi aman (non-destruktif).*

1. **Tabel `products`**
   - `id` (SERIAL PRIMARY KEY)
   - `name` (TEXT NOT NULL) — contoh: `"Alat Pijat Leher Elektrik"`
   - `keyword` (TEXT NOT NULL) — kata kunci pencocokan dari template chat FB, contoh: `"pijat leher"`
   - `price` (INTEGER NOT NULL) — harga dalam Rupiah, contoh: `149000`
   - `estimatedDelivery` (TEXT NOT NULL) — contoh: `"2-4 hari kerja (Jawa), 4-7 hari (Luar Jawa)"`
   - `howItWorks` (TEXT NOT NULL) — penjelasan lengkap cara kerja, manfaat, isi paket, garansi
   - `codNotes` (TEXT) — info ongkir/COD khusus produk ini, contoh: `"Bisa COD bayar di tempat, gratis ongkir Jawa"`
   - `isActive` (BOOLEAN DEFAULT true)
   - `createdAt` (TIMESTAMP DEFAULT NOW())
   - `updatedAt` (TIMESTAMP DEFAULT NOW())

2. **Tabel `chatSessions`**
   - `id` (SERIAL PRIMARY KEY)
   - `customerPhone` (TEXT UNIQUE NOT NULL) — nomor WA pelanggan (format `628xxx`)
   - `customerName` (TEXT) — nama profil WA pelanggan
   - `activeProductId` (INTEGER REFERENCES `products(id)` ON DELETE SET NULL)
   - `updatedAt` (TIMESTAMP DEFAULT NOW())

3. **Tabel `chatMessages`**
   - `id` (SERIAL PRIMARY KEY)
   - `sessionId` (INTEGER REFERENCES `chatSessions(id)` ON DELETE CASCADE)
   - `role` (TEXT NOT NULL) — `'user'` atau `'model'`
   - `message` (TEXT NOT NULL)
   - `createdAt` (TIMESTAMP DEFAULT NOW())

4. **Tabel `orders`**
   - `id` (SERIAL PRIMARY KEY)
   - `orderCode` (TEXT UNIQUE NOT NULL) — format sekuensial `ORD-YYYYMM-XXX`
   - `productId` (INTEGER REFERENCES `products(id)` ON DELETE SET NULL)
   - `productName` (TEXT NOT NULL)
   - `customerPhone` (TEXT NOT NULL)
   - `recipientName` (TEXT NOT NULL)
   - `recipientPhone` (TEXT NOT NULL)
   - `shippingAddress` (TEXT NOT NULL)
   - `quantity` (INTEGER DEFAULT 1)
   - `totalPrice` (INTEGER NOT NULL)
   - `status` (TEXT DEFAULT 'Baru') — `'Baru'`, `'Diproses'`, `'Dikirim'`, `'Selesai'`, `'Batal'`
   - `createdAt` (TIMESTAMP DEFAULT NOW())

5. **Tabel `botSettings`**
   - `id` (INTEGER PRIMARY KEY DEFAULT 1)
   - `ownerWhatsapp` (TEXT) — nomor WA owner untuk notifikasi closing
   - `storeName` (TEXT DEFAULT 'Toko Kami')
   - `csPersona` (TEXT) — instruksi gaya bahasa CS
   - `updatedAt` (TIMESTAMP DEFAULT NOW())

### 6. Aturan Validasi & Logika Khusus
- **Anti-Watermark & Anti-Template Perusahaan:** Webhook membalas murni melalui API `https://api.fonnte.com/send` menggunakan token akun Fonnte berbayar milik pengguna (dan fitur autoreply/AI bawaan Fonnte dinonaktifkan).
- **Deteksi Produk Otomatis:** Pencocokan kata kunci (`keyword`) bersifat *case-insensitive*. Jika pelanggan mengetik pesan yang mengandung kata kunci produk lain, sesi otomatis berpindah ke produk baru tersebut.
- **Penomoran Order Sekuensial Anti-Tabrakan:** Kode `ORD-YYYYMM-XXX` dihitung di backend menggunakan transaksi database (`MAX` nomor urut bulan berjalan + 1), bukan jumlah baris.
- **Search, Filter & Pagination Backend:** Pencarian dan pagination (`limit` & `offset`) pada tabel Produk dan Order dijalankan di PostgreSQL backend.
- **Client-Side Caching & Optimistic UI:** Perpindahan antar tab di Dashboard Admin terasa instan tanpa loading berulang, dengan invalidasi cache otomatis saat tambah/edit/hapus data.
- **Keamanan Kredensial:** Semua kunci rahasia (`DATABASE_URL`, `GEMINI_API_KEY`, `FONNTE_TOKEN`, `ADMIN_PASSWORD`) disimpan di Environment Variables Vercel, tidak pernah di-hardcode di GitHub.

### 7. Rencana Antarmuka (Dark Mode Elegan, Responsif HP & PC, Anti-AI)
- **Halaman Login Admin:** Form password sederhana, modern, dan responsif.
- **Dashboard Admin (Dark Mode Slate/Zinc Elegan):**
  - **Navbar Responsif:** Judul aplikasi + menu navigasi utama (`Order COD`, `Produk`, `Pengaturan`) + tombol hamburger/dropdown untuk layar HP.
  - **Grid Metrik 3 Kolom:** Total Order COD, Order Baru, Produk Aktif (kompak, tidak menumpuk vertikal).
  - **Panel Order COD:** Search bar, filter status, tabel responsif dengan teks terbaca utuh, ubah status instan, dan tombol detail/lihat alamat lengkap.
  - **Panel Kelola Produk:** Search bar, tombol "+ Tambah Produk", daftar produk dengan status Aktif/Nonaktif, edit, dan hapus (dengan modal konfirmasi kustom).
  - **Panel Pengaturan Bot & Status Koneksi:** Input Nomor WA Owner untuk notifikasi closing, nama toko/CS, serta URL Webhook siap salin untuk ditempel ke Fonnte.
- **Ikonografi:** Menggunakan ikon SVG vektor minimalis (tanpa emoticon berlebihan).

### 8. Kriteria Pengujian
1. Tabel database otomatis terbuat dengan aman saat pertama kali diakses (`init-db` idempoten).
2. Owner dapat login ke Dashboard, menambah 1 produk fisik beserta kata kunci template FB.
3. Simulasi/chat masuk ke WA dengan kata kunci produk tersebut dibalas oleh AI secara detail sesuai data produk (tanpa watermark `Sent via fonnte.com` dan tanpa teks perusahaan asing).
4. Ketika pelanggan memberikan Nama, No HP, dan Alamat lengkap untuk COD, order tercatat di Dashboard dengan kode `ORD-YYYYMM-XXX` dan Owner menerima notifikasi WA.
5. Panduan lengkap pemasangan (Neon -> GitHub -> Vercel -> Gemini -> Fonnte) tersedia dan dapat diikuti dari nol hingga berhasil.

---

## ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
- **Status Proyek:** Implementasi Selesai (Siap Deploy ke GitHub + Vercel + Neon).
- **Arsitektur Aktif:** Next.js 15 App Router (TypeScript) + Neon PostgreSQL (`@neondatabase/serverless`) + Google Gemini API (`gemini-2.5-flash` via REST + Function Calling `save_cod_order`) + Fonnte Webhook (`/api/webhook/fonnte`).
- **Skema Database Aktif:** `products`, `chat_sessions`, `chat_messages`, `orders`, `bot_settings` (dibuat otomatis secara idempoten oleh `ensureDatabaseInitialized()`).
- **Log Pembaruan Resmi:**
  - Implementasi penuh backend webhook Fonnte, integrasi Gemini AI dengan deteksi kata kunci template FB & auto-closing COD, notifikasi WA ke Owner, Dashboard Admin Dark Mode Elegan (Order COD, Kelola Produk, Pengaturan Bot), serta panduan pemasangan lengkap di `PANDUAN-PEMASANGAN.md`.
  - Perbaikan auto-fallback & auto-discovery model Gemini di `src/lib/gemini.ts` (prioritas `gemini-3` / `flash` dan filter anti-model `-tts`/`-image`/non-chat).
  - Penambahan dukungan pengiriman Foto & Video produk dari Google Drive (`image_url`, `video_url`) di tabel `products`, Dashboard Admin, konverter link Google Drive di `src/lib/fonnte.ts`, serta tool `send_product_media` di `src/lib/gemini.ts`.
  - Penambahan fitur upload langsung Foto & Video dari Dashboard Admin ke Google Drive via Google Apps Script (`gdrive-uploader.gs` + `gdrive_uploader_url` di `bot_settings`).
