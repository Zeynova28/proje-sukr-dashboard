# RaumOps — Uçtan Uca Kanıt Zinciri Mimarisi, Şema & REST API Sözleşmesi

> **Zincir:** `Import (Staging) → İmalat/Şantiye Günlüğü → Fotoğraf/Tutanak/İrsaliye (Pre-signed + Offline) → Yeşil Defter (OVERRUN_HOLD) → Dönem Hakedişi → Kesinti/Mahsup → Onay/SLA/Kilit → Muhasebe Mutabakatı`
> **Canlı DB:** Dokunulmadı. Tüm oran, tolerans ve SLA saatleri yapılandırılabilir parametredir (sabit sihirli sayı yoktur).

---

## 1. Mevcut `raumops.com` Tablo Hizalama & `039` Şeması

| Modül | Gerçek Tablo Adları (`023`–`039`) | Kilit / Değişmez Trigger |
| --- | --- | --- |
| **A) Import Motoru** | `erp_import_batches`, `erp_import_staging_rows` (`039`) | `uq_erp_import_batch_hash`, `trg_guard_import_closed_period` (onaylı/kilitli döneme import yasak) |
| **B) İmalat Günlüğü** | `site_daily_logs`, `site_daily_labor`, `site_daily_equipment`, `site_daily_materials`, `site_daily_work_items` (`039`) | `trg_guard_site_daily_work_items` (`OVERRUN_HOLD` zeyilsiz aktarılamaz; `TRANSFERRED/LOCKED` değişmez/silinemez) |
| **C) Ataçman & İrsaliye** | `metraj_atasman`, `metraj_atasman_files` (`client_uuid`, `storage_key`, `sha256_hash`, `gps_lat/lng`), `work_item_waybill_links` (`034`, `039`) | `uq_atasman_files_client_uuid` (offline idempotent), `trg_block_transferred_file_delete`, `trg_block_transferred_atasman_revert` |
| **D) Yeşil Defter** | `green_book_periods`, `green_book_movements` (`NORMAL/MINHA/REVISION_ADJUST`) (`033`, `037`) | `uq_green_book_metraj_once`, kapalı dönem & kilitli hakediş yazım engeli |
| **E) Hakediş & SLA** | `hakedis_reports`, `hakedis_lines`, `hakedis_deduction_lines`, `sla_rules`, `sla_holidays`, `approval_logs`, `contract_advance_movements`, `contract_bond_movements`, `contract_material_offsets` (`035`–`037`) | `trg_guard_hakedis_reports`, `trg_guard_hakedis_overrun_lock`, `trg_guard_approval_logs`, `uq_material_offset_dispatch_once` |

---

## 2. REST API Sözleşmesi (Tüm Uçlar `requireServerAuth` RBAC Korumalı)

1. **`POST /api/import/chain`** ([api/import/chain/route.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/app/api/import/chain/route.ts))
   - `action: "dry_run" | "commit"`, `import_scope: "BOQ_IMPORT" | "OPENING_IMPORT" | "ACCOUNTING_STATEMENT"`, `contract_id`, `target_period_no`, `file_sha256`, `rows[]`.
   - Hatalı satırda veya kapalı dönemde `422` döner; geçerli `commit` SHA-256 tekilliği ve `audit_logs (source: "IMPORT")` ile tamamlanır.
2. **`GET / PATCH /api/daily-logs`** ([api/daily-logs/route.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/app/api/daily-logs/route.ts))
   - `GET ?projectId=&logDate=`: Günlük log + işçi/makine/malzeme/imalat satırları + tutarlı özet (`computeDailyLogSummary`).
   - `PATCH { action: "transfer_to_green_book", work_item_id, period_id, revision_ref_id, warn_threshold_pct }`: Ataçman yoksa `409 PENDING`, keşif aşımı varsa ve zeyil yoksa `409 OVERRUN_HOLD`.
3. **`POST /api/attachments/presign`** ([api/attachments/presign/route.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/app/api/attachments/presign/route.ts))
   - `action: "presign"` → `storage_key`, `signed_url`, `token`.
   - `action: "register"` → `client_uuid` idempotent kayıt (`23505` tekrar gönderimde `idempotent_replay: true` döner), `sha256_hash`, `gps_lat/lng`.
   - `action: "link_waybill"` → `dispatch_doc_no`, `delivered_qty`, `used_qty`, `tolerance_pct` → `MATCHED | PARTIAL | DISPUTED` + `is_subcontractor_offset`.
4. **`GET / POST / PATCH /api/green-book`** · **`GET / POST / PATCH /api/hakedis`** · **`GET / POST /api/sla/queue`**
   - Tam `DRAFT → SUBMITTED (kontrolde) → APPROVED (onayli) → LOCKED` + `SLA` kuyruğu (`ZAMANINDA | RISKTE | SLA_ASILDI`) + yetkili eskalasyon.

---

## 3. Frontend 6 Ana Menü, Sağ Kanıt Çekmecesi & Kilitli Buton Tooltip Kuralları

| 6 Ana Menü | Bağlı Rotalar & Bileşenler |
| --- | --- |
| 1. Kontrol Kulesi | `/panel`, `/overview`, `/hakedis-yonetimi` (Beklenen Onaylar & SLA Kuyruğu) |
| 2. Sözleşme & Keşif | `/sozlesme-yonetimi`, `/zincir` |
| 3. Saha & Teknik Ofis | `/modelleme` (3 Adımlı Sihirbaz & Kart Sağlığı), `/matris`, `/zincir?step=metraj` |
| 4. Hakediş Yönetimi | `/yesil-defter`, `/hakedis-yonetimi` (70/30 Panel), `/hakedis-hesabi` (7 Sekme + Sağ Çekmece) |
| 5. Tedarik & Puantaj | `/satin-alma`, `/warehouses`, `/materials` |
| 6. Finans & Raporlama | `/maliyet`, `/moduller/finans`, `/moduller/raporlama` |

- **Kilitli Buton Tooltip Kuralları:**
  - `Düzenle / Sil` (kilitli blok/kat/mahal): *"Onaylı/kilitli hakediş bağlı olduğu için silme/bölme kısıtlıdır."*
  - `Onaya Gönder` (keşif aşımı / mutabakat sapması): *"Mutabakat sapması veya zeyilsiz keşif aşımı giderilmeden onaya gönderilemez."*
  - `Aktar` (`OVERRUN_HOLD`): *"Keşif aşımı tespit edildi; zeyil/revizyon bağlanmadan Yeşil Defter'e aktarılamaz."*

---

## 4. Hata, Offline & Kabul Testleri ([site-chain-e2e-step13.test.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/tests/site-chain-e2e-step13.test.ts))
- **Offline Fotoğraf Kuyruğu:** İnternet kesildiğinde `OfflineAttachmentQueue` kaydı saklar, aynı `client_uuid` ile mükerrer engeller, bağlantı gelince tam 1 kez senkronize eder.
- **Hatalı Excel Import:** Eksik poz, birim uyuşmazlığı, mükerrer satır ve kapalı döneme import denemesi dry-run'da yakalanır, commit `422` ile reddedilir.
- **Keşif Aşımı (`OVERRUN_HOLD`):** Ataçmansız satır `PENDING`, aşım varsa zeyilsiz `OVERRUN_HOLD`, zeyil bağlanınca `TRANSFERRED`.
- **İrsaliye Toleransı & Günlük Tutarlılığı:** Parametrik `tolerancePct` ile `MATCHED / PARTIAL / DISPUTED` ve işçi/makine/malzeme/İSG özet mutabakatı doğrulanır.
