# Changelog - DAYATHREE Backend

## 2026-12-30 - Patch 08A: validasi penugasan Rider

Commit: `c91b816` | Frontend pendamping: `6532b52`

### Perbaikan

Sebelumnya, server memilih gerobak aktif saat menerima pesanan. Kalau
penugasan Rider berubah setelah form dibuka, pesanan untuk gerobak lama
bisa tersimpan atas nama gerobak baru.

- Server memeriksa penugasan milik Rider yang login, bukan ID pengguna
  yang dikirim klien. Rider dan gerobak harus aktif. Penugasan harus
  sudah dimulai, belum berakhir, dan belum dicabut.
- Server mensyaratkan tepat satu penugasan aktif. ID penugasan, gerobak,
  dan lokasi stok harus cocok dengan draft Rider.
- Pemeriksaan penugasan dan penyimpanan permintaan dilakukan dalam satu
  transaksi serializable. ID gerobak untuk penyimpanan berasal dari
  hasil pemeriksaan server.

### Perubahan API yang memerlukan pembaruan frontend

`POST /api/v1/inventory/refill-requests` untuk `REFILL` dan `TOMORROW`
sekarang mewajibkan tiga UUID tambahan:

| Field | Isi |
| --- | --- |
| `expectedAssignmentId` | ID penugasan saat draft dibuka |
| `expectedCartId` | ID gerobak pada penugasan tersebut |
| `expectedLocationId` | ID lokasi stok gerobak, bukan teks titik antar |

- HTTP 400: salah satu ID wajib hilang atau format UUID tidak valid.
- HTTP 409 `RIDER_ASSIGNMENT_CHANGED`: penugasan kosong, ganda, berubah,
  atau lokasi stok tidak cocok. Permintaan ditolak sebelum disimpan.
- Gunakan bersama FE `6532b52`. Klien lama tidak mengirim ketiga ID.
  Patch ini tidak menambahkan migrasi skema database.

### Verifikasi dan batasan

- `git diff --check`, TypeScript `--noEmit`, dan build Nest berhasil.
- Validasi DTO pada hasil build menerima payload lengkap untuk kedua
  jenis pesanan dan menolak setiap ID yang hilang atau tidak valid.
- Tujuh skenario dengan database tiruan diuji pada salinan source.
  Hanya penugasan yang cocok mencapai INSERT.
- Backend development berhasil diaktifkan. Health merespons OK dan
  endpoint penugasan tanpa token mengembalikan HTTP 401.
- Belum terverifikasi: perubahan penugasan bersamaan dengan penyimpanan
  pada database nyata dan pengiriman pesanan lengkap dari aplikasi.
