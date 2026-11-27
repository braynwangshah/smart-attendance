# Smart Attendance

Portal absensi berbahasa Indonesia dengan alur pegawai yang sederhana dan mengutamakan layar ponsel.

## Cara pegawai menggunakan website

1. Buka URL website. Pegawai tidak perlu membuat akun atau memasukkan email.
2. Masukkan nama yang sama untuk absen masuk dan pulang, lalu pilih jenis absensi.
3. Izinkan lokasi perangkat. Situs memeriksa radius lokasi kerja secara otomatis.
4. Izinkan kamera dan ambil selfie. Situs mencetak waktu dari server di foto dan memperkecil foto sebelum dikirim.
5. Tekan **Kirim kehadiran** satu kali dan tunggu konfirmasi bahwa absensi tersimpan.

Absen pulang hanya tersimpan setelah jam pulang pada shift yang paling dekat dengan jam masuknya. Jika ada beberapa shift aktif, sistem memilih jadwal berdasarkan waktu mulai yang paling dekat. Admin dapat masuk melalui `/masuk`.

## Menjalankan frontend

1. Salin `.env.example` menjadi `.env`.
2. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` dari pengaturan API Supabase. Jangan menaruh service-role/secret key di frontend.
3. Jalankan `npm install`, lalu `npm run dev`.
4. Browser memerlukan HTTPS untuk kamera dan lokasi; `localhost` juga diizinkan saat pengembangan.

## Deploy frontend

- Vercel: impor repository, gunakan framework Vite, build command `npm run build`, dan output `dist`.
- Netlify: impor repository; `netlify.toml` sudah menetapkan build command dan output `dist`.
- Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` pada Environment Variables di Vercel/Netlify, lalu deploy ulang.
- Di Supabase buka **Authentication → URL Configuration**. Isi **Site URL** dengan URL production dan tambahkan URL preview/development yang dipakai ke **Redirect URLs**. Pengaturan ini masih dipakai untuk login admin.

## Supabase

- Terapkan migration `supabase/migrations/20261124135647_public_name_attendance.sql` pada project.
- Terapkan migration terbaru di `supabase/migrations` untuk membuat kategori pekerja Tukang dan Buruh.
- Deploy function `public-attendance` untuk menerima absensi tanpa akun pegawai.
- Deploy `export-attendance` agar CSV menampilkan nama, kategori pekerja, dan waktu lokal sesuai zona lokasi.
- Kelola pilihan jenis pekerja melalui **Pengaturan → Kategori pekerja**. Kategori yang aktif tampil di formulir absensi.
- Menu pengaturan hanya menampilkan lokasi, shift, hari libur, dan perusahaan. Menu daftar karyawan, departemen, dan penugasan tidak dipakai untuk alur absensi terbuka.
- `supabase/seed.sql` hanya berisi contoh lokasi dan shift. Tidak ada nama/email pegawai, akun, atau kredensial contoh. Ubah koordinat, radius, jam shift, dan zona waktu sebelum digunakan.

## Pemeriksaan manual sebelum dipakai

- Buka website di ponsel tanpa login. Pastikan nama, izin lokasi, kamera, cap waktu, dan konfirmasi berhasil berjalan.
- Coba absen di dalam dan di luar radius lokasi.
- Coba absen pulang sebelum dan sesudah jam pulang shift.
- Periksa catatan dan foto dari dashboard admin serta unduh laporan. Excel/CSV berisi hari, tanggal, jam lengkap, dan zona waktu pada lokasi kerja.
- Pastikan bucket `attendance-photos` tetap privat sehingga foto hanya dapat dibuka admin dengan signed URL.

Tanpa akun atau identitas tambahan, nama dan selfie tidak bisa membuktikan identitas pegawai secara kuat. Gunakan nama konsisten dan tinjau foto/lokasi melalui laporan admin bila diperlukan.
