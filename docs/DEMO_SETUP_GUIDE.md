# Panduan Setup & Testing Lokal (Kopi Kuy FE -> Live API)

Catatan: jangan hardcode domain backend ke source code FE (`lib/` atau `web/`). Selalu kirim lewat flag `--dart-define`.

## 1. Cek API Hidup (Opsional)
Harus keluar `401` (artinya backend + auth guard aktif):
```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" https://api.dayathree.my.id/api/v1/inventory/refill-requests
```

## 2. Clone & Jalankan FE Terbaru di Laptop Lokal
```bash
git clone -b integration/dayathree-backend-auth https://github.com/Revaldo-udean/Kopi_kuy.git
cd kopi-kuy-frontend
flutter pub get
flutter run -d chrome --web-hostname=127.0.0.1 --web-port=8085 --dart-define=DAYATHREE_API_BASE_URL=https://api.dayathree.my.id/api/v1
```

Jika repo sudah pernah di-clone:
```bash
git checkout integration/dayathree-backend-auth && git pull
flutter pub get
flutter run -d chrome --web-hostname=127.0.0.1 --web-port=8085 --dart-define=DAYATHREE_API_BASE_URL=https://api.dayathree.my.id/api/v1
```

## 3. Buka 2 Tab & Login
- Rider: `http://127.0.0.1:8085/#/rider`
- Checker: `http://127.0.0.1:8085/#/checker`
- Akun & password test dikirim terpisah lewat chat (jangan taruh di repo).
- Kalau habis restart/pull, tekan `R` (kapital) di terminal Flutter untuk Hot Restart.

## 4. Fitur yang Sudah Terintegrasi & Bisa Dicoba
- **Stok Gudang Live (Beranda Checker):** angka `DEMO-HUB-01` otomatis sync dari PostgreSQL.
- **Input Stok Gudang (Checker -> Input stok):** mode `Stok masuk` (tambah) dan `Koreksi stok` (ganti saldo fisik `onHand`, minimal sebesar `held`). Menu: Americano, Kopi Susu, Aren Latte, Matcha Latte, Ice Chocolate *(cek dulu Ice Chocolate tampil; kalau belum ada di DB, kosongkan inputnya saat tes)*.
- **Refill Stok Hari Ini (Rider <-> Checker):**
  1. Rider: `Permintaan Stok` -> `Refill stock` -> atur qty -> `Geser untuk kirim` -> `Lihat posisi`.
  2. Checker: `Verifikasi` -> `Refill` -> tunggu <=4 detik di `Menunggu` -> klik `Setujui Refill` sekali saja (auto `prepare` + `dispatch`).
  3. Rider: tunggu <=4 detik -> `Geser untuk refill diterima`.
  4. Checker: tab `Diantar` -> ketuk `Ketuk: selesai` (auto `verify` + `settle`, stok masuk `DEMO-CART-01`).
- **Pesan Stok Besok (Rider -> Checker):**
  1. Rider: `Permintaan Stok` -> `Pesan stock besok` -> atur qty -> `Geser untuk kirim`.
  2. Checker: `Verifikasi` -> `Stok besok` -> `Menunggu` -> `Setujui Pesanan` (status `PREPARED`, `quantityHeld` gudang naik).
- **Masih dummy UI (belum wired DB):** kartu Beranda Rider (`Halo, Dayat!`, `PERINGATAN DARI CHECKER!`, `Penjualan Hari ini`, `Penjualan Kemarin`).

## 5. Cek Error & Langkah Kalau Ada Error
Buka **DevTools (F12) -> Console & Network** sambil tes semua fitur di atas.
- **`000` / `502` / `530` / timeout:** API atau tunnel server mati -> kabari Faiz untuk cek `dayathree-backend.service` & `cloudflared-dayathree.service`.
- **`401` / gagal login:** cek ulang email/password dari chat, atau tekan `R` (Hot Restart).
- **`403` Forbidden:** akun belum punya grant lokasi/aksi di DB -> catat endpoint yang kena `403`.
- **`400` / `Balance produk ... tidak ditemukan` saat Simpan Stok:** ada menu belum punya row saldo `AVAILABLE` di `DEMO-HUB-01`, atau koreksi fisik lebih kecil dari `held`. Kosongkan menu itu / isi >= `held`.
- **`409` saat `Ketuk: selesai`:** Rider belum geser `Refill diterima`.
- **`Failed to fetch` / CORS:** pastikan flag URL persis `https://api.dayathree.my.id/api/v1` (tanpa trailing slash).
- **Jangan spam klik `Setujui Refill`:** tunggu popup sukses muncul.
- **Warning `RenderFlex` overflow (`332.0 x 56.0`) di Rider:** non-blocking, abaikan saat demo.
- **Kalau masih mentok:** kirim screenshot **F12 Console + Network (baris merah)** dan info langkah terakhir ke grup/Faiz.
