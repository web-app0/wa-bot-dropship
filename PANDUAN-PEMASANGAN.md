# Panduan Pemasangan Lengkap (Dari Nol Sampai Berhasil)

Ikuti 6 langkah berurutan di bawah ini untuk menjalankan Bot WhatsApp CS AI Anda menggunakan **Neon + GitHub + Vercel + Gemini AI + Fonnte**.

---

## Langkah 1: Buat Database Gratis di Neon
1. Buka [https://neon.tech](https://neon.tech) lalu daftar/login (bisa pakai akun GitHub atau Google).
2. Klik **Create Project**:
   - **Project Name:** `wa-bot-dropship`
   - **Region:** pilih **Singapore (ap-southeast-1)** agar paling cepat dari Indonesia.
3. Setelah project terbuat, di halaman utama klik **Connect** -> salin **Connection String** (pilih opsi *Pooled connection*).
   Contoh bentuknya:
   `postgresql://neondb_owner:xxxx@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
4. Simpan dulu link tersebut di catatan (ini untuk `DATABASE_URL`).
   *Catatan: Anda TIDAK perlu membuat tabel manual. Tabel akan dibuat otomatis saat web pertama kali dibuka.*

---

## Langkah 2: Ambil Gemini API Key (Gratis)
1. Buka [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) dan login dengan akun Google Anda.
2. Klik **Create API key** -> pilih project baru -> salin kodenya (berawalan `AIzaSy...`).
3. Simpan kode ini (untuk `GEMINI_API_KEY`).

---

## Langkah 3: Upload Kode ke GitHub
1. Buka [https://github.com](https://github.com) -> login -> klik tombol **+** di kanan atas -> **New repository**.
2. Beri nama misalnya `wa-cs-dropship-cod` -> pilih **Private** (agar aman) -> klik **Create repository**.
3. Buka terminal/PowerShell di folder proyek ini (`d:\PROYEK ROIS\GIFHUB+VERCEL+NEON\WA BOT FB`), lalu jalankan perintah berikut satu per satu (ganti URL dengan URL repo GitHub Anda):
   ```powershell
   git init
   git add .
   git commit -m "Initial commit WA CS Dropship COD"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/wa-cs-dropship-cod.git
   git push -u origin main
   ```

---

## Langkah 4: Deploy ke Vercel & Isi Environment Variables
1. Buka [https://vercel.com](https://vercel.com) -> login menggunakan akun **GitHub**.
2. Klik **Add New...** -> **Project** -> pilih repository `wa-cs-dropship-cod` -> klik **Import**.
3. Sebelum klik Deploy, buka bagian **Environment Variables**, lalu tambahkan **5 variabel** ini satu per satu:
   - `DATABASE_URL` = *(Tempel Connection String dari Neon Langkah 1)*
   - `GEMINI_API_KEY` = *(Tempel API Key dari Google AI Studio Langkah 2)*
   - `FONNTE_TOKEN` = *(Token Device dari Dashboard Fonnte Anda -> menu Device -> kolom Token)*
   - `ADMIN_PASSWORD` = *(Buat password bebas untuk masuk ke Dashboard Web Admin Anda, misal `RoisDropship2027!`)*
   - `AUTH_SECRET` = *(Isi teks acak panjang minimal 32 karakter, misal `kunci_rahasia_wa_bot_dropship_2027_xyz`)*
4. Klik **Deploy** dan tunggu sekitar 1–2 menit sampai muncul tulisan **Congratulations!** dan Anda mendapatkan link web Vercel (contoh: `https://wa-cs-dropship-cod.vercel.app`).

---

## Langkah 5: Setting Fonnte (Hilangkan Watermark & Template Bawaan)
Bagian ini **paling penting** agar tidak muncul tulisan `Sent via fonnte.com` dan tidak dibalas template perusahaan lain seperti di screenshot Anda:

1. **Matikan Autoreply Bawaan Fonnte:**
   - Login ke [https://md.fonnte.com](https://md.fonnte.com).
   - Buka menu **Autoreply** (atau AI/Bot bawaan di Fonnte) -> pastikan **semua rule autoreply bawaan dihapus atau dinonaktifkan** agar tidak bentrok dengan bot kita.
2. **Pasang Webhook URL Vercel Anda:**
   - Masuk ke menu **Device** -> klik **Edit** pada nomor WA yang sudah terhubung (scan QR).
   - Pada kolom **Webhook URL**, isi dengan alamat web Vercel Anda ditambah `/api/webhook/fonnte`:
     Contoh: `https://wa-cs-dropship-cod.vercel.app/api/webhook/fonnte`
   - Klik **Update / Save**.
   - *Tips cek cepat:* Coba buka URL webhook tersebut di browser HP/laptop. Jika muncul tulisan `{"status":"active","message":"Webhook Fonnte WA CS Dropship COD siap menerima pesan."}`, berarti webhook sudah aktif!
3. **Hilangkan Watermark `Sent via fonnte.com`:**
   - Watermark `Sent via fonnte.com` muncul otomatis jika akun Device di Fonnte masih berstatus **Free / Trial**.
   - Untuk menghilangkannya 100%, aktifkan paket berbayar Fonnte (misal paket **Regular / Super**). Setelah paket berbayar aktif pada device tersebut, semua balasan AI dari webhook otomatis bersih tanpa embel-embel `Sent via fonnte.com`.

---

## Langkah 6: Isi Produk & Tes Chat WhatsApp
1. Buka link web Vercel Anda di browser HP atau laptop: `https://wa-cs-dropship-cod.vercel.app`
2. Masukkan `ADMIN_PASSWORD` yang Anda buat di Langkah 4.
3. Masuk ke tab **Pengaturan**:
   - Isi **Nama Toko** Anda.
   - Isi **Nomor WA Owner** (contoh: `081234567890`) agar Anda otomatis dapat laporan WA tiap ada pelanggan deal COD.
   - Klik **Simpan Pengaturan**.
4. Masuk ke tab **Produk** -> klik **+ Tambah Produk**:
   - **Nama Produk:** misal `Sabuk Terapi Pinggang HNP`
   - **Kata Kunci Template FB:** misal `hnp, sabuk terapi, pinggang`
     *(Pastikan template pesan dari iklan Facebook Anda mengandung salah satu kata ini, misal: "Halo Kak, saya mau tanya tentang Sabuk Terapi HNP")*
   - **Harga, Estimasi Waktu Sampai, Cara Kerja & Detail Produk, Info COD:** isi selengkap mungkin karena AI akan menjawab pelanggan berdasarkan data ini.
5. **Tes Langsung:**
   - Kirim chat WA dari nomor lain ke nomor WA bot Anda menggunakan kalimat template FB (misal: *"Halo Kak, saya mau tanya tentang hnp"*).
   - Bot AI akan langsung membalas detail produk tersebut, lalu menuntun pelanggan sampai memberikan **Nama, No HP, dan Alamat lengkap COD**.
   - Begitu data lengkap dikirim pelanggan, cek tab **Order COD** di Dashboard — pesanan otomatis masuk dengan kode `ORD-YYYYMM-001` dan WA Owner Anda langsung menerima notifikasi!
