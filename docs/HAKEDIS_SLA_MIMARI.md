# RaumOps ERP — Hakediş Yönetimi, SLA Kontrol Kulesi & 10 Modüllü Şantiye Mimarisi

> **Amaç:** `raumops.com` içindeki 10 şantiye modülünü, değişmez kanıt zincirini, 6 öğeli ağaç-sekme düzenini, yapılandırılabilir SLA & kesinti parametrelerini ve veritabanı kilit/trigger garantilerini tek belgede ve gerçek kodda birleştirir.
> **Canlı DB:** Dokunulmadı (`033`–`037` izole test DB `dqvxxvsaormlhmlgmpeu` üzerinde doğrulanır).

---

## 0. Mevcut `raumops.com` Tablo Eşleştirme Tablosu (Sıfır Çift Tablo)

| Referans Kavram | Gerçek `raumops.com` Tablosu | Durum & Hizalama |
| --- | --- | --- |
| `projects` | `public.projects` | Mevcut (`company_id` + RLS) |
| `contracts` | `public.erp_contracts` | Mevcut (`allow_qty_overrun`, `contract_direction`, `contract_type`, çift profil `OZEL/KAMU`) |
| `locations` | `public.spaces` + `public.structure_nodes` | Mevcut (sınırsız derinlikli ağaç + döngü engel trigger'ı) |
| `boq_items` | `public.contract_positions` | Mevcut (kütüphane `position_library`'den sabitlenen kopya) |
| `attachments` / `attachment_files` | `public.metraj_atasman` + `public.metraj_atasman_files` | Mevcut (`028`, `034`: GPS + SHA-256 + onay CHECK) |
| `attachment_lines` | `public.hakedis_metraj_rows` | Mevcut (`028`–`029`: mükerrer ölçü satırı kilidi) |
| `green_book_entries` | `public.green_book_periods` + `public.green_book_movements` | Mevcut (`033`, `034`, `037`: `NORMAL/MINHA/REVISION_ADJUST`, ihzarat, çift aktarım kilidi) |
| `progress_payments` / `_lines` / `_deductions` | `public.hakedis_reports` + `public.hakedis_lines` + `public.hakedis_deduction_lines` | Mevcut (`035`, `036`: `locked_snapshot_json`, `fn_get_hakedis_carsaf`) |
| `sla_rules` / `sla_holidays` / `approval_logs` | `public.sla_rules`, `public.sla_holidays`, `public.approval_logs` | Yeni (`037`: yapılandırılabilir SLA eşikleri, tatil takvimi, salt-okunur onay/eskalasyon logu) |
| Kesinti Bakiye Devirleri | `public.contract_advance_movements`, `public.contract_bond_movements`, `public.contract_material_offsets` | Yeni (`037`: avans/teminat bakiye devri + mükerrer irsaliye mahsup engeli) |
| `tax_parameters` | `public.tax_deduction_parameters` | Mevcut (tarihli, `mali_musavir_onayi_bekliyor` / `onaylandi`, sıfır sabit oran) |
| `audit_logs` | `public.audit_logs` | Mevcut (`024`, `034`: değiştirilemez, sır maskeli, `ip_address`) |

---

## 1. Veri & Bağlantı Haritası (10 Şantiye Modülü)

| # | Modül | Ortak Bağlantı Anahtarları | Hakediş Kanıt Zincirindeki Rolü | UI Görünürlük Kuralı (Rol Bazlı) |
| --- | --- | --- | --- | --- |
| 1 | **Bütçe ve Maliyet** | `project_id`, `contract_id`, `contract_position_id` | WBS bütçe vs hakediş gerçekleşme sapması | Patron, Proje Müdürü, Teknik Ofis, Muhasebe (Taşeron: GİZLİ) |
| 2 | **Sözleşme** | `project_id`, `contract_id`, `contract_position_id` | Birim fiyat, keşif miktarı, `allow_qty_overrun`, avans/teminat şartları | Taşeron yalnızca kendi `contract_id`'sini görür; işveren fiyatı GİZLİ |
| 3 | **Şantiye ve Saha** | `project_id`, `space_id`, `atasman_id`, `metraj_row_id` | Günlük imalat, saha fotosu (GPS+SHA-256) ve taslak ataşman/metraj | Saha Şefi/Mühendisi ekler; onaylı/aktarılmış kayıt salt-okunur |
| 4 | **Teknik Ofis** | `project_id`, `contract_id`, `period_id`, `atasman_id`, `green_book_movement_id` | Ataşman & metraj kontrolü, Yeşil Defter aktarımı, keşif aşım analizi | Teknik Ofis/Hakediş Sorumlusu tüm kanıt zincirini görür |
| 5 | **Hakediş** | `project_id`, `contract_id`, `period_id`, `hakedis_id` | Kapalı Yeşil Defter → Çarşaf → İcmal → Kesinti → Arka Kapak → Kilit | İşveren/Taşeron kesin ayrı; kilitli kayıt tüm rollerde salt-okunur |
| 6 | **Satın Alma** | `project_id`, `contract_id`, `dispatch_doc_no` | Taşeron adına alınan malzeme/ekipman mahsup fiyatları | Satın Alma + Muhasebe + Teknik Ofis |
| 7 | **Depo ve Stok** | `project_id`, `contract_id`, `dispatch_doc_no` | Malzeme/irsaliye çıkış kanıtı (`contract_material_offsets`, mükerrer engelli) | Depo/Satın Alma/Hakediş (irsaliye no zorunlu) |
| 8 | **İK ve Puantaj** | `project_id`, `contract_id`, `hakedis_id` | Yevmiye/işçilik mahsubu ve SGK/puantaj uyumu | İK/Proje Müdürü/Muhasebe |
| 9 | **Finans ve Muhasebe** | `project_id`, `contract_id`, `hakedis_id` | Tahakkuk, fatura taslağı, avans/teminat bakiyesi, stopaj ve ödeme | Muhasebe + Patron (Saha Şefi: GİZLİ) |
| 10 | **Raporlama (Kontrol Kulesi)** | `company_id`, `project_id`, `hakedis_id`, `sla_rule_id` | `Beklenen Onaylar & SLA` kuyruğu, eskalasyon, PDF/Excel icmal | Rol kapsamına göre filtrelenmiş kuyruk |

---

## 2. PostgreSQL Şeması & Trigger Garantileri (`033`–`037`)

- **Migration Dosyaları (Yalnızca İzole Test DB):**
  - [033_green_book_step10.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/033_green_book_step10.sql): `green_book_periods`, `green_book_movements`, `uq_green_book_metraj_once`, kapalı dönem kilidi.
  - [034_green_book_evidence_and_hardening_10d.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/034_green_book_evidence_and_hardening_10d.sql): `metraj_atasman_files` (GPS + SHA-256), `erp_contracts.allow_qty_overrun`, `chk_metraj_atasman_approval`.
  - [035_hakedis_hesabi_step11.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/035_hakedis_hesabi_step11.sql): `hakedis_reports`, `hakedis_lines`, `hakedis_deduction_lines`, `trg_guard_hakedis_reports` (durum makinesi, snapshot zorunluluğu, kilitli kayıt mutasyon/silme engeli `restrict_violation`), `trg_guard_hakedis_lines`, `trg_guard_hakedis_deduction_lines`, sözleşme uyumlu `fn_guard_green_book_movements`.
  - [036_hakedis_carsaf_rpc_11d.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/036_hakedis_carsaf_rpc_11d.sql): `fn_get_hakedis_carsaf` (kümülatif fark yuvarlama, ihzarat ayrımı, `is_overrun`, `overrun_qty`).
  - [037_hakedis_sla_deductions_balance.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/037_hakedis_sla_deductions_balance.sql): `sla_rules`, `sla_holidays`, `approval_logs` (`trg_guard_approval_logs` salt-okunur), `contract_advance_movements`, `contract_bond_movements`, `contract_material_offsets` (`uq_material_offset_dispatch_once`), `trg_block_transferred_atasman_revert` (aktarılmış ataşman/metraj geri alım engeli), `trg_guard_hakedis_overrun_lock` (keşif aşımında onay kilidi), `fn_get_sla_control_queue`.

---

## 3. İki Dönemli Taşeron Hakediş Sayısal Doğrulaması (Otomatik Testle Kanıtlı)

**Girdi Parametreleri (tümü DB/sözleşme parametresi, koda gömülü değil):**
- Pozlar: `POZ-01` Sıva (`1.000 m² × 200 TL`), `POZ-02` Boya (`500 m² × 100 TL`).
- Başlangıç Avans Bakiyesi: `15.000,00 TL` · Avans Mahsup Oranı: `%10` · Nakit Teminat: `%5` · Stopaj: `%5` · `allow_qty_overrun = false`.

| Kalem | Dönem 1 (TL) | Dönem 2 (TL) | Açıklama / Bakiye Devri |
| --- | ---: | ---: | --- |
| `POZ-01` Miktar & Tutar | `400 (NORMAL) − 20 (MINHA) = 380 m²` → `76.000,00` | `+300 (NORMAL) − 10 (REVISION_ADJUST) = +290 m²` (Küm `670 m²`) → `+58.000,00` | Küm `134.000,00 TL` (Aşım yok) |
| `POZ-02` Miktar & Tutar | `240 (NORMAL) m²` → `24.000,00` | `+120 (NORMAL) m²` (Küm `360 m²`) → `+12.000,00` | Küm `36.000,00 TL` (Aşım yok) |
| **Brüt Bu Dönem (`E`)** | **`100.000,00`** | **`70.000,00`** | Kümülatif: D1 `100.000,00`, D2 `170.000,00` |
| Avans Mahsubu (`%10`, tavan=kalan) | `−10.000,00` | `−5.000,00` *(min 7.000, kalan 5.000)* | Kalan Avans: D1 `5.000,00` → D2 **`0,00`** |
| Nakit Teminat (`%5`) | `−5.000,00` | `−3.500,00` | Birikmiş Teminat: D1 `5.000,00` → D2 **`8.500,00`** |
| Malzeme / İrsaliye Mahsubu | `−8.000,00` (`IRS-2026-001`) | `−5.000,00` (`IRS-2026-002`) | Mükerrer irsaliye DB unique ile engelli |
| Stopaj (`%5`) | `−5.000,00` | `−3.500,00` | KDV hariç brüt dönem tutarından |
| **Toplam Kesinti** | **`28.000,00`** | **`17.000,00`** | |
| **Net Ödenecek** | **`72.000,00`** | **`53.000,00`** | [hakedis-sla-step12.test.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/tests/hakedis-sla-step12.test.ts) ile doğrulandı |

---

## 4. SLA & Kontrol Kulesi Entegrasyonu

- **SQL Kuyruk Fonksiyonu:** `public.fn_get_sla_control_queue(p_company_id, p_project_id, p_now)`
- **API Sözleşmesi:** [api/sla/queue/route.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/app/api/sla/queue/route.ts)
  - `GET /api/sla/queue?projectId=<uuid>`: `sla_rules` + `sla_holidays` + `approval_logs.entered_at` + `hakedis_reports.status` + `NOW()` üzerinden iş günü / takvim saati hesabıyla `ZAMANINDA`, `RISKTE`, `SLA_ASILDI` listesi ve sayaçları (`counts`) döner.
  - `POST /api/sla/queue`: Yetkili eskalasyon kaydını `approval_logs` (`action_type = 'ESCALATE'`) + `audit_logs`'a yazar.
- **Motor:** [slaControlEngine.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/lib/slaControlEngine.ts) (`computeElapsedHours` hafta sonu ve `sla_holidays` hariç tutmalı).

---

## 5. Frontend Route, Ağaç-Sekme Düzeni & Rol Bazlı Filtre Sözleşmesi

- **Sol Ana Menü (6 Ana Grup):**
  1. `Kontrol Kulesi` (`/panel`, `/overview`, `/weekly`, SLA Kuyruğu)
  2. `Sözleşme & Keşif` (`/sozlesme-yonetimi`, `/zincir`)
  3. `Saha & Teknik Ofis` (`/modelleme`, `/matris`, `/zincir?step=metraj`)
  4. `Hakediş Yönetimi` (`/yesil-defter`, `/hakedis-hesabi`)
  5. `Tedarik & Puantaj` (`/satin-alma`, `/warehouses`, `/materials`)
  6. `Finans & Raporlar` (`/maliyet`, `/moduller/finans`, `/moduller/raporlama`)
- **Dönem Seçiciye Bağlı Route Yapısı:** `/hakedis-hesabi?projectId=<id>&contractId=<id>&hakedisId=<id>&tab=<node>&compare=<prevId>`
- **Hakediş Yönetimi Ağacı ([HakedisWorkspace.tsx](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/components/hakedis/HakedisWorkspace.tsx)):**
  - `1. Dönem Hakedişleri` (üst dönem seçici: `← Önceki / Sonraki →`, durum rozeti, brüt/kesinti/net özet, `+ Üret`)
    - `1.1. Hakediş İcmali & Aşım Kontrolü` (`Çarşaf`, `İcmal`, `İhzarat` + keşif aşım bayrağı + bağlı Yeşil Defter/Ataçman yan çekmecesi)
    - `1.2. Kesinti & Mahsup Detayları` (`Kesintiler`, `Arka Kapak` + avans/teminat/malzeme/stopaj + zorunlu kanıt)
    - `1.3. Onay & Kilit Geçmişi` (`Özet`, `Geçmiş` + salt-okunur audit/SLA kaydı + kilit mührü + PDF/Excel/CSV icmal)
- **Sağ Çekmece (Hızlı Aksiyon) & Rol Filtresi:**
  - `Saha Şefi`: `+ Ataçman` (yalnızca açık/taslak kayıt)
  - `Teknik Ofis / Hakediş Sorumlusu`: `Yeşil Deftere Aktar`, `Onaya Gönder` *(keşif aşımı varsa ve `allow_qty_overrun = false` ise kilitli)*
  - `Proje Müdürü / Patron`: `Eskale Et`, `Onayla & Kilitle`
  - `Muhasebe`: `Faturalandı`, `Ödendi` (saha giriş aksiyonları gizli)

---

## 6. Kabul & Regresyon Test Matrisi

| Test Senaryosu | Katman | Doğrulama Kaynağı |
| --- | --- | --- |
| Kilitli hakediş mutasyonu & silme engeli (`restrict_violation`) | DB Trigger + Birim | `035` Test DB (`8/8`) + `hakedis-step11.test.ts` |
| Yeşil deftere aktarılmış ataşman & metraj geri alım/silme engeli (`restrict_violation`) | DB Trigger | `037` Test DB (`trg_block_transferred_atasman_revert`) |
| Keşif aşımında onay kilidi (`allow_qty_overrun = false` → `check_violation`) | DB Trigger + Motor + UI | `037` Test DB (`trg_guard_hakedis_overrun_lock`) + `hakedis-sla-step12.test.ts` |
| Mükerrer malzeme/irsaliye mahsubu & eksik irsaliye engeli (`23505` / `CHECK`) | DB Unique + Motor | `037` Test DB (`uq_material_offset_dispatch_once`) + `hakedis-sla-step12.test.ts` |
| İki dönemli taşeron `NORMAL/MINHA/REVISION_ADJUST` + bakiye devri | Motor | `hakedis-sla-step12.test.ts` (Kuruşuna kadar `72.000` & `53.000 TL`) |
| SLA sınırları (`ZAMANINDA / RISKTE / SLA_ASILDI`, iş günü + tatil takvimi) | DB RPC + Motor + API | `037` Test DB (`fn_get_sla_control_queue`) + `hakedis-sla-step12.test.ts` |
