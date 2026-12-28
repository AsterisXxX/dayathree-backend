# DAYATHREE — Backend MVP Checkpoint & Handover

**Tanggal:** 29 Desember 2026 (WIB)  
**Branch:** `feat/be004-inventory-foundation`  
**Base sebelum commit MVP:** `4c255bb` (handover 28 Des) / `92a8ca1` (BE004 internals + P0 fixes)  
**Lingkup:** penutupan P1 warehouse lock, HTTP API MVP v1 (`/api/v1/inventory/*`), migrasi resmi dev lokal `dayathree`, bootstrap admin opt-in, persiapan `cloudflared` + CORS.

## 1. Perubahan utama pada checkpoint ini

- **P1 Warehouse Lock (`FOR SHARE`):** disamakan di `inventory-grant-provisioning.service.ts` dan `inventory-adjustment-authorization.ts` (sebelumnya baru `inventory-assignment-provisioning.service.ts`). Urutan lock di adjustment auth: `users` → `warehouses` → `inventory_permission_grants` → `warehouse_staff_assignments`.
- **HTTP Layer MVP (`src/inventory/`):** `InventoryModule` didaftarkan ke `AppModule`, dilindungi `SessionGuard` (Bearer token) dan `InventoryAdminGuard` (validasi role `ADMIN` real-time ke DB via `assertInventoryAdministrator`).
  - Master data: `GET/POST /products`, `GET/POST /warehouses`, `GET/POST /pushcarts`, `GET /locations`, `GET/POST /batches`
  - Stok & ledger: `GET/POST /balances` (POST admin-only init 0/0), `GET /movements`, `POST /adjustments`
  - Admin authz: `GET/POST /grants`, `POST /grants/:id/revoke`, `GET/POST /warehouse-assignments`, `POST /warehouse-assignments/:id/revoke`
- **CORS & reverse proxy (`src/main.ts`, `src/app.module.ts`):** `trust proxy` diset `'loopback'`, CORS membaca `CORS_ORIGINS` (comma-separated, default kosong/`false`).
- **Migrasi resmi Prisma:** `prisma/migrations/20261229_add_inventory_foundation/migration.sql` (6 enum, 15 tabel, semua FK `ON DELETE RESTRICT`, zero destructive DDL). Sudah diuji di DB disposable `dayathree_mig_check` dan di-deploy ke DB dev lokal `dayathree` (**20 tabel**, owner `dayathree_app`, zero drift).
- **Bootstrap admin lokal:** `scripts/bootstrap-dev-admin.js` (opt-in dev lokal; menolak `NODE_ENV=production` dan DB selain `127.0.0.1`/`localhost` `/dayathree`; input password via TTY). Script BE003 `provision-roles.js` & `provision-staff.js` tidak diubah.
- **Audit error mapping:** dari 32 kode error di `src/inventory/`, 2 kode sengaja dibiarkan unmapped (HTTP `500`) karena invariant integritas internal: `ACCEPTANCE_MOVEMENT_MISMATCH` dan `INVENTORY_REPLAY_RESULT_INVALID`.

## 2. Bukti pengujian (29 Des 2026)

| Pemeriksaan | Target DB | Hasil |
|---|---|---|
| `npx tsc --noEmit --incremental false` | — | **PASS** |
| `npm run build` (`nest build`) | — | **PASS** |
| `npm test -- --runInBand` | Unit mock | **15/15 suite, 109/109 test PASS** (`2.664 s`) |
| Inventory E2E (3 suite) | `dayathree_be004_test` | **3/3 suite, 19/19 test PASS** (`2.461 s`) |
| BE003 E2E (7 suite) | `dayathree` | **7/7 suite, 12/12 test PASS** (`3.814 s`) |
| `test/prisma.e2e-spec.ts` pascamigrasi | `dayathree` | **1/1 PASS** (`0.724 s`) |
| `test/inventory-http.e2e-spec.ts` | `dayathree_be004_test` | **1/1 suite, 2/2 test PASS** (`1.57 s`, fixture CLEANED) |
| `prisma migrate diff --exit-code` | `dayathree_mig_check` & `dayathree` | **No difference detected** |

## 3. Temuan penting & pekerjaan lanjutan (Phase B / pra-prod)

- **BUG urutan migrasi historis BE003 (wajib beres sebelum fresh deploy staging/prod):** di `prisma/migrations/`, `20261103_add_staff_sessions` secara alfabet jalan sebelum `20261103_init_auth_foundation` (padahal dieksekusi di `dayathree` `04:36` vs `04:08`), sehingga `prisma migrate deploy` di DB kosong gagal `42P01 relation "users" does not exist`. Jangan asal rename pada DB yang sudah punya riwayat `_prisma_migrations`.
- **Integrasi frontend + Cloudflare Tunnel:** set `CORS_ORIGINS` di `.env`, bootstrap akun `ADMIN` dev lokal, hidupkan backend di `127.0.0.1:3100`, dan arahkan `cloudflared` (`2026.12.0`, `~/.cloudflared/cert.pem` tersedia).
- **Phase B:** transfer lifecycle (`prepare → dispatch → receive → verify → settle`), rider custody, orders/QRIS, policy locking role admin & DB-level overlap constraints, CHECK constraints dari `docs/inventory-constraints-draft.sql`, serta QA independen / UAT.
- **VM terpisah:** masih diparkir sampai MVP frontend nyambung.

## 4. Update Live Public Endpoint & Audit Frontend (29 Des 2026)

- **Admin lokal:** akun dev `admin@dayathree.my.id` (role `ADMIN`) berhasil di-bootstrap via `scripts/bootstrap-dev-admin.js --apply` dan lulus smoke test lokal (`health`, `login`, `me`, `products`, `logout`).
- **Cloudflare Tunnel (remotely-managed):** tunnel baru `dayathree-tunnel` (`02efaee3-471b-4ad8-b1f4-348331aabd8f`) berjalan di `ImajiwaLab-01` dengan route `api.dayathree.my.id` → `http://127.0.0.1:3100` (DNS record `Type: Tunnel`, Proxied). Tunnel lama (`2d2b868f-...`) sudah dihapus; `evakuaksi tunnel`, `nexusmed-tunnel`, dan `~/.cloudflared/cert.pem` tidak diubah.
- **Verifikasi publik:** DoH `1.1.1.1` mengembalikan `Status: 0` (`104.21.62.232`, `172.67.139.237`); `curl --resolve api.dayathree.my.id:443:104.21.62.232 https://api.dayathree.my.id/api/v1/health` mengembalikan **`HTTP/2 200`** (`{"data":{"status":"ok","service":"dayathree-backend"}}`).
- **Keputusan UI & audit `Revaldo-udean/Kopi_kuy` (`a0fc20f`):** arsitektur **hybrid** (operasional SOW `ADM-01–13` tetap di APK Flutter Checker/Master Account; back-office CRUD master/`grants`/`warehouse-assignments` & ledger lebar memakai Swagger UI saat MVP atau Web Admin internal terpisah pasca-MVP).
  - Kontrak `ApiClient` & `AuthService` kompatibel penuh; tinggal build dengan `--dart-define=DAYATHREE_API_BASE_URL=https://api.dayathree.my.id/api/v1`.
  - Blocker FE: `auth_coordinator.dart` dan `startup_auth_gate.dart` belum memetakan role `ADMIN` ke `AppRoutes.master` (`MasterShell`).
  - Gap SOW teridentifikasi di `lib/`: substitusi produk (`ADM-11`/`RID-15`), monitoring refund/pembatalan Checker/Master (`ADM-12`), dan konfirmasi sorting/label `FEFO` (`RID-03`).
- **Catatan ops/hardening:** pertimbangkan mematikan header `x-powered-by: Express` pada Phase B, jalankan tunnel via file token/systemd terpisah bila ingin persisten, serta pastikan record `A` apex/`www` `dayathree.my.id` (`103.214.112.181`) dipulihkan jika landing page masih aktif.

## 4. Update Live Public Endpoint & Audit Frontend (29 Des 2026)

- **Admin lokal:** akun dev `admin@dayathree.my.id` (role `ADMIN`) berhasil di-bootstrap via `scripts/bootstrap-dev-admin.js --apply` dan lulus smoke test lokal (`health`, `login`, `me`, `products`, `logout`).
- **Cloudflare Tunnel (remotely-managed):** tunnel baru `dayathree-tunnel` (`02efaee3-471b-4ad8-b1f4-348331aabd8f`) berjalan di `ImajiwaLab-01` dengan route `api.dayathree.my.id` → `http://127.0.0.1:3100` (DNS record `Type: Tunnel`, Proxied). Tunnel lama (`2d2b868f-...`) sudah dihapus; `evakuaksi tunnel`, `nexusmed-tunnel`, dan `~/.cloudflared/cert.pem` tidak diubah.
- **Verifikasi publik:** DoH `1.1.1.1` mengembalikan `Status: 0` (`104.21.62.232`, `172.67.139.237`); `curl --resolve api.dayathree.my.id:443:104.21.62.232 https://api.dayathree.my.id/api/v1/health` mengembalikan **`HTTP/2 200`** (`{"data":{"status":"ok","service":"dayathree-backend"}}`).
- **Keputusan UI & audit `Revaldo-udean/Kopi_kuy` (`a0fc20f`):** arsitektur **hybrid** (operasional SOW `ADM-01–13` tetap di APK Flutter Checker/Master Account; back-office CRUD master/`grants`/`warehouse-assignments` & ledger lebar memakai Swagger UI saat MVP atau Web Admin internal terpisah pasca-MVP).
  - Kontrak `ApiClient` & `AuthService` kompatibel penuh; tinggal build dengan `--dart-define=DAYATHREE_API_BASE_URL=https://api.dayathree.my.id/api/v1`.
  - Blocker FE: `auth_coordinator.dart` dan `startup_auth_gate.dart` belum memetakan role `ADMIN` ke `AppRoutes.master` (`MasterShell`).
  - Gap SOW teridentifikasi di `lib/`: substitusi produk (`ADM-11`/`RID-15`), monitoring refund/pembatalan Checker/Master (`ADM-12`), dan konfirmasi sorting/label `FEFO` (`RID-03`).
- **Catatan ops/hardening:** pertimbangkan mematikan header `x-powered-by: Express` pada Phase B, jalankan tunnel via file token/systemd terpisah bila ingin persisten, serta pastikan record `A` apex/`www` `dayathree.my.id` (`103.214.112.181`) dipulihkan jika landing page masih aktif.

## 5. Runtime Persistence via systemd (29 Des 2026)

- **`dayathree-backend.service`** (`/etc/systemd/system/dayathree-backend.service`): `enabled`, `active (running)` (`dist/src/main.js`, port `3100`, auto-restart).
- **`cloudflared-dayathree.service`** (`/etc/systemd/system/cloudflared-dayathree.service`): `enabled`, `active (running)` (membaca `TUNNEL_TOKEN` dari `~/.cloudflared/dayathree.env` permission `600`, 4 koneksi QUIC `sin07`/`cgk07`/`cgk02`/`sin23`, tanpa menyentuh `evakuaksi tunnel` maupun `nexusmed-tunnel`).
- **Verifikasi live:** `https://api.dayathree.my.id/api/v1/health` mengembalikan `HTTP/2 200` (`{"data":{"status":"ok","service":"dayathree-backend"}}`).
- **Catatan deploy ulang:** setelah perubahan kode & `npm run build`, jalankan `sudo systemctl restart dayathree-backend.service`.
