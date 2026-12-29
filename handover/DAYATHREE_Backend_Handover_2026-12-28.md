# DAYATHREE — Backend Engineering & Server Recovery Handover

**Tanggal handover:** 28 Desember 2026 (WIB) — diperbarui pascapush pada 29 Desember 2026 (WIB)  
**Lingkup:** backend Kopi Kuy/DAYATHREE, fondasi inventory & authorization (internal), Git/QA, dan hasil recovery WSL.  
**Sifat:** catatan status dan log handover (pengganti pencatatan Notion); **bukan** perintah release atau persetujuan migration.  
**Repo remote:** https://github.com/AsterisXxX/dayathree-backend  
**Branch aktif:** `feat/be004-inventory-foundation` (tracking `origin/feat/be004-inventory-foundation`)  
**Commit HEAD:** `92a8ca1971eba333689c4807c5f647d63f051423` (`92a8ca1`) — `feat(be004): add inventory foundation internals and pre-commit fixes`  
**Base commit:** `4670e24810fd8b678ef3ee21736d7cd4dde2ca5f` (`4670e24`) — `feat(be003): add secure staff account provisioning` (4 Nov 2026)  
**Diff stat commit `92a8ca1`:** `27 files changed, 8847 insertions(+)`  
**Link buat PR:** https://github.com/AsterisXxX/dayathree-backend/pull/new/feat/be004-inventory-foundation

> **Aturan interpretasi:** angka regresi 9 Des (E2E **31/31**, unit **101/101**) adalah baseline historis pra-patch. Bukti terbaru pascapatch tanggal 28 Des adalah unit **109/109** dan E2E inventory **19/19**; 7 suite E2E non-inventory belum dijalankan ulang pascapatch.

## 1. Executive status

| Area | Status terkini | Bukti / batasan |
|---|---|---|
| WSL dev host (`ImajiwaLab-01`) | **ONLINE & AMAN** | Ubuntu 24.04.5 LTS (Kernel `6.18.58.1-microsoft-standard-WSL2`), boot `2026-12-21 23:49:12`, root `/` 1007G (946G tersedia, 2% terpakai). Error `getty@tty1` / `pam_lastlog.so` umum di WSL. |
| VM terpisah pascapindahan | **BELUM DICEK (diparkir)** | Konfirmasi pengguna ada VM lain di luar `ImajiwaLab-01`; pemeriksaan ditunda selama fokus ke DAYATHREE. |
| Docker & PostgreSQL lokal | **HEALTHY** | `dayathree-postgres-1` sehat di `127.0.0.1:5433->5432/tcp`; volume `dayathree_postgres_data` utuh. Container Fabric/CA di host yang sama statusnya `Exited` (di luar lingkup DAYATHREE). |
| Pemisahan database | **TERVERIFIKASI** | `dayathree` (`.env` default): 5 tabel BE003, 2 migrasi (`20261103_init_auth_foundation`, `20261103_add_staff_sessions`). `dayathree_be004_test`: 19 tabel (tanpa `_prisma_migrations`). |
| Arsip patch lama | **TIDAK DITEMUKAN DI DISK** | `be004-review-fixes.patch`, `be004-apply-and-verify.sh`, `be004-review.tar.gz` tidak ada di `~` maupun `/mnt/c/Users` (di luar `AppData`). Perbaikan P0 diterapkan langsung dari audit source lokal. |
| Pre-commit fixes P0 & sync SQL candidate | **SELESAI & DI-COMMIT** | Termasuk di commit `92a8ca1`; detail di Bagian 3. |
| Git commit & push | **SELESAI** | Branch `feat/be004-inventory-foundation` sudah ter-push ke `origin` (`92a8ca1971eba333689c4807c5f647d63f051423`). Secret scan bersih; `.env` tidak ter-track. |
| QA independen / staging / prod release | **BELUM ADA APPROVAL** | Internal services only; belum ada endpoint HTTP/admin publik maupun migration resmi Prisma. |

### Pembedaan kode pekerjaan (referensi historis Notion)

- **`feat/be004-inventory-foundation`** = nama *Git branch* dan kode internal source.
- **Notion BE004** = *Product Catalog & Settings* (berbeda).
- **Notion BE005** = *Inventory Ledger & Reservations* (backlog paling dekat; status tetap **In Progress**).
- Referensi Notion (tidak di-update otomatis karena kuota habis):
  - Session 004: https://app.notion.com/p/4316a2b0c930812c8000d4e508c9ddfc
  - Work item BE005: https://app.notion.com/p/40c6a2b0c93081a9a2a0c932b3076dac

## 2. Bukti pengujian pascapatch (28 Des 2026)

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Prisma schema | `npx prisma validate` | **PASS** (Prisma `6.19.3`; tahan notif update ke `8.0.1`) |
| TypeScript | `npx tsc --noEmit --incremental false` | **PASS** |
| Build | `npm run build` | **PASS** (`nest build`) |
| Unit tests | `npm test -- --runInBand` | **15/15 suite, 109/109 test PASS** (`2.896 s`) |
| Inventory E2E (`dayathree_be004_test`) | `npx jest --config ./test/jest-e2e.json --runInBand --detectOpenHandles test/inventory-grant-provisioning.e2e-spec.ts test/inventory-assignment-provisioning.e2e-spec.ts test/inventory-transaction.e2e-spec.ts` | **3/3 suite, 19/19 test PASS** (`2.744 s`) |
| Cleanup fixture E2E | Log terminal | `BE004_TEST_FIXTURE=CLEANED`, `ASSIGNMENT_TEST_FIXTURE=CLEANED`, `ADMIN_TEST_FIXTURE=CLEANED` |
| Secret scan | `grep` credential + `git ls-files .env` | Bersih (hanya `randomUUID()` fixture `@example.invalid`); `.env` tidak ter-track |

**Batasan yang belum diuji ulang:** 7 suite E2E non-inventory (`app`, `auth-http-lifecycle`, `auth-http`, `auth-login`, `prisma`, `rbac-http`, `session`) belum dijalankan pascapatch. Catatan: `test/prisma.e2e-spec.ts` meng-assert koneksi ke DB `dayathree`.

## 3. Pre-commit fixes P0 yang sudah masuk commit `92a8ca1`

1. **UUID type check & case normalization:** `src/inventory/inventory-grant-provisioning.service.ts` dan `src/inventory/inventory-assignment-provisioning.service.ts` memvalidasi `typeof === 'string'` dan menormalisasi UUID (`issuerUserId`, `subjectUserId`, `locationId`/`warehouseId`) ke lowercase sebelum cek self-provisioning.
2. **Batas `reason`, casing `actorUserId`, & overflow `eventKey`:** `src/inventory/inventory-transaction.service.ts` membatasi `reason` maks. 100 karakter (`stock_movements.reason` `@db.VarChar(100)`), menormalisasi `actorUserId` ke lowercase untuk konsistensi SHA-256 `requestHash`, dan menolak `operationKey` saat `${operationKey}:movement:0` melebihi 150 karakter (`event_key` `@db.VarChar(150)`).
3. **Contract identity guard:** `src/inventory/inventory-contract.ts` memvalidasi `operationKey` dan `scopeKey` sebagai string non-kosong maks. 150 karakter (dilengkapi uji batas di `src/inventory/inventory-contract.spec.ts`).
4. **Sinkronisasi SQL candidate:** `docs/be004-inventory-migration-candidate.sql` dilengkapi enum `InventoryPermissionAction`, tabel `inventory_permission_grants`, `rider_pushcart_assignments`, `warehouse_staff_assignments` beserta index/FK dari `prisma/schema.prisma`, serta blok terpisah draft CHECK constraints dari `docs/inventory-authorization-constraints-draft.sql` (status tetap **candidate / NOT APPROVED**, bukan migrasi resmi Prisma).
5. **Status dokumen:** `docs/be004-administrative-authority-design.md`, `docs/inventory-authorization-v1.md`, dan `docs/be004-revocation-locking-protocol.md` diperbarui dari `PROPOSED — NOT IMPLEMENTED` menjadi `PARTIALLY IMPLEMENTED`.
6. **Unit regression tests:** ditambahkan `src/inventory/inventory-transaction.service.spec.ts` (4 test batas `reason`, `operationKey`, dan replay casing `actorUserId`), serta test UUID mixed-case self-provisioning di `inventory-grant-provisioning.service.spec.ts` dan `inventory-assignment-provisioning.service.spec.ts`.

## 4. Open items / P1 (belum selesai)

- [ ] **Lock `warehouses` saat deactivation:** saat ini baru `inventory-assignment-provisioning.service.ts` yang mengunci row `warehouses` (`FOR SHARE`); `inventory-grant-provisioning.service.ts` dan `inventory-adjustment-authorization.ts` belum.
- [ ] **Policy admin & role:** locking perubahan role admin, bootstrap siapa yang boleh menjadi `ADMIN`, serta eligibility role subject (warehouse staff vs rider).
- [ ] **Overlap constraints DB-level:** tentukan apakah pakai PostgreSQL exclusion constraint dibanding service-level guard saja.
- [ ] **Migration resmi Prisma:** reconcile & uji `docs/be004-inventory-migration-candidate.sql` di disposable DB lalu buat entry resmi di `prisma/migrations/` setelah review. **Dilarang** `prisma migrate deploy` ke produksi tanpa izin.
- [ ] **Regresi E2E penuh:** jalankan ulang 7 suite E2E BE003 (termasuk `test/prisma.e2e-spec.ts` terhadap DB dev lokal `dayathree`) jika butuh bukti E2E menyeluruh.
- [ ] **API & workflow lanjutan:** endpoint HTTP publik/admin inventory, transfer lifecycle (`prepare → dispatch → receive → verify → settle`), rider custody, integrasi FE/Flutter, serta QA independen / UAT.
- [ ] **VM terpisah:** lakukan read-only preflight host, network, storage, Docker/service saat siap dicek.

## 5. Aturan aman lanjutan

- Jangan jalankan `prisma migrate deploy`, reset DB/volume, `docker compose down -v`, seed, atau push langsung ke `main` tanpa review.
- Jangan upgrade major Prisma (`6.19.3 -> 8.0.1`) di tengah stabilisasi BE004/BE005.
- Sebelum membuat PR atau melanjutkan kerja di sesi baru, baca file ini lalu verifikasi `git status -sb` dan `git log -2 --oneline`.
