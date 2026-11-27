-- Data contoh lokal yang aman tanpa data karyawan.
-- Ganti project_code, project_name, dan address dengan nilai lokasi kerja.
-- Ganti latitude, longitude, radius_meters, dan timezone di baris project.
-- Ganti shift_name, check_in_time, check_out_time, dan toleransi sesuai jadwal.
-- Koordinat contoh menunjuk area pusat Makassar; ganti ke titik lokasi kerja.
-- Seed tidak membuat akun Auth atau kata sandi.

insert into public.projects
  (id, project_code, project_name, address, latitude, longitude, radius_meters, timezone, status)
values
  ('00000000-0000-4000-8000-000000000020', 'PROJECT-CONTOH', 'Lokasi Contoh', 'Alamat contoh — ganti sebelum digunakan', -5.1477, 119.4327, 150, 'Asia/Makassar', 'active')
on conflict (id) do nothing;

insert into public.shifts
  (id, shift_name, check_in_time, check_out_time, late_tolerance_minutes, is_active)
values
  ('00000000-0000-4000-8000-000000000021', 'Shift Contoh', '08:00', '17:00', 10, true)
on conflict (id) do nothing;

-- Tidak ada nama, email, akun, atau penugasan karyawan contoh yang dibuat.
-- Pada alur publik, karyawan memasukkan namanya saat melakukan absensi.
