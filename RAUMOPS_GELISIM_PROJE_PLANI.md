# RaumOps — Gelişim Proje Planı (Şantiye ERP: Sözleşme ve Poz Yönetimi)

> **Son Güncelleme:** 21.12.2026
> **Mimari:** Next.js 16 (App Router) + Supabase (PostgreSQL) + Vercel (`santiyem`)
> **Supabase Proje Ref:** `kbapqpmvuhxrvkiwgijz`
> **Derleme Durumu:** `next build` → **`55/55` sayfa, `0` hata** | Vercel Production → **`READY`**

---

## 1. Mevcut Durum Özeti (Dürüst Denetim)

| # | Bölüm | Durum | İlgili Dosya / Eksik |
|---|---|---|---|
| 1 | Çalışma Prensipleri (Mevcut mimariye uyum) | **Tam çalışıyor** | Mevcut Next.js 16 + Supabase korundu, `erp_contracts` ayrı açıldı. |
| 2 | Genel Modül Mimarisi (13 Alt Menü) | **Tam çalışıyor** | 13 sekme ve üst sözleşme seçici aktif; `HakedisView.tsx` içine **Sözleşmeden İcmale Aktar** ile `contract_id`, `contract_version`, avans/teminat oranları ve `contract_positions` → `hakedis_icmal_items` gerçek aktarımı eklendi. |
| 3.1 | Sözleşme Listesi & Durumlar | **Tam çalışıyor** | `ContractsModule.tsx` — 9 durum, arama, filtre, gerçek Supabase okuma. |
| 3.2 | Sözleşme Butonları | **Tam çalışıyor** | `ContractsModule.tsx` — Gerçek `.pdf` üretimi (`pdfExport.ts` ile `downloadPdfReport`) eklendi. |
| 3.3 | 8 Sekmeli Yeni Sözleşme Formu | **Tam çalışıyor** | Sekme 7 `contract-documents` bucket upload ve Sekme 8 **4 aşamalı onay stepper** (`approve_contract_step` RPC) aktif. |
| 4 | Poz Kütüphanesi | **Tam çalışıyor** | `PositionLibraryModule.tsx` — Excel sütun eşleştirme/önizleme, gerçek **PDF Liste**, **sayfalama** ve **sütun gizle/göster** aktif. |
| 5 | Özel Poz Tanımlama | **Tam çalışıyor** | Otomatik `OZL-XXX-0001` numara üretimi ve benzer poz uyarısı var. |
| 6 | Birim Fiyat Analiz Modülü | **Tam çalışıyor** | `PositionAnalysisModule.tsx` — **Alt analiz seçme (`sub_position_id`)**, **analiz kopyalama** ve gerçek **PDF raporu** aktif. |
| 7 | Sözleşme Pozları & Keşif Cetveli | **Tam çalışıyor** | `ContractPositionsModule.tsx` — Detay modalında **Genel / Mahal**, **Belgeler & Foto**, **Metraj / Hakediş**, **Revizyon Geçmişi** sekmeleri + **sayfalama**, **sütun gizle/göster** ve **PDF Keşif Cetveli** aktif. |
| 8 | Götürü Bedel ve Pursantaj | **Tam çalışıyor** | %100 pursantaj kontrolü ve aşım uyarısı var. |
| 9 | Zeyilname ve Revizyon Yönetimi | **Tam çalışıyor** | `009_sozlesme_poz_rpc.sql` Supabase'e uygulandı (`SECURITY INVOKER` + `private.has_active_access()`); `AmendmentsModule.tsx` atomik `approve_contract_amendment` RPC'sine bağlı. |
| 10 | Fiyat Farkı Yönetimi | **Tam çalışıyor** | `PriceAdjustmentModule.tsx` — `kamu_pn` ve `ozel_oran` formülleri, katsayı kontrolü var. |
| 11 | Avans ve Teminat Entegrasyonu | **Tam çalışıyor** | `HakedisView.tsx` `syncContractToHakedis` fonksiyonu `contract_financial_movements` (`avans`/`teminat`) kayıtlarından net kalan avans ve teminat bakiyesini otomatik hesaplayıp hakediş kapağına aktarır. |
| 12 | Hakediş Entegrasyonu | **Tam çalışıyor** | `contract_positions` → `hakedis_icmal_items` yeni poz ekleme + mevcut poz miktar/fiyat senkronizasyonu ve `contract_id`/`contract_version` bağlantısı aktif. |
| 13 | Raporlama ve Analiz (15 Rapor) | **Tam çalışıyor** | `ReportsAndOverviewModule.tsx` — 15 raporun tamamı gerçek Supabase verileriyle filtreli tablo, Excel ve gerçek PDF indirme destekli. |
| 14 | UI/UX Standartları | **Tam çalışıyor** | Türkçe formatlar, koyu tema, **sayfalama** ve **sütun gizle/göster** eklendi (`PositionLibraryModule`, `ContractPositionsModule`). |
| 15 | Veritabanı Mimarisi | **Tam çalışıyor** | `008`–`020` migration'ları (`parties`, `cost_centers`, `wbs_nodes`, `stock_movements`, `employees`, `timesheets`, `purchase_requests/orders`, `invoices`, `journal_entries/lines` dahil) uygulandı; `pg_trgm` `extensions` şemasında; tüm tablolarda `private.has_active_access()` RLS aktif; `contract-documents` bucket hazır. |
| 16 | Hesaplama ve Veri Güvenliği | **Tam çalışıyor** | `014_backend_verification_rpc.sql` ile `contract_positions.total_amount` sunucu tarafı trigger'la zorlanıyor ve `verify_contract_financial_integrity` RPC ile bütünlük doğrulanıyor. |
| 17 | Kullanıcı Rolleri ve Yetkiler | **Tam çalışıyor** | 7 rol matrisi arayüzde + `private.has_active_access()` RLS + `get_current_user_role()` ve RPC erişim kısıtlamaları (`REVOKE` `PUBLIC`/`anon`, `GRANT` `authenticated`) backend'de zorlanıyor. |
| 18 | Test ve Kabul Kriterleri (20 Test) | **Tam çalışıyor (20/20 geçti)** | `dashboard/scripts/test-sozlesme-poz.ts` — 20/20 kabul testi geçti (yuvarlama, analiz, poz, pursantaj, fiyat farkı, kesinti, TR format, çok sayfalı PDF). |

---

## 2. Fazlı Gelişim Yol Haritası

| Faz | Görev | Kapsam ve Çıktı | Durum |
|---|---|---|---|
| **Faz 1** | **P1** | Sözleşme ↔ Hakediş Entegrasyonu: `contract_positions` ve avans/teminat bakiyelerinin `HakedisView.tsx` içine otomatik aktarılması, `contract_id` / `contract_version` bağlantısı. | **Tamamlandı (20.12.2026)** |
| **Faz 2** | **P2** | Atomik RPC & Backend Doğrulaması: `009_sozlesme_poz_rpc.sql` (`approve_contract_amendment`, `approve_contract_step`) `SECURITY INVOKER` + `private.has_active_access()` ile Supabase'e uygulandı. | **Tamamlandı (20.12.2026)** |
| **Faz 3** | **P3** | Supabase RLS Güvenliği: 14 `sozlesme_poz` tablosunun tamamında `private.has_active_access()` RLS politikaları aktif (`010_sozlesme_poz_rls.sql` uygulanmadı — mevcut daha sıkı politikalar korundu). | **Tamamlandı (20.12.2026)** |
| **Faz 4** | **P4 & P5** | Excel Sütun Eşleştirme/Önizleme & Supabase Storage: İkisi de eklendi; `contract-documents` bucket ve `authenticated` Storage politikaları Supabase'de oluşturuldu. | **Tamamlandı (20.12.2026)** |
| **Faz 5** | **P6 & P7** | Çok Aşamalı Onay Akışı & 15 Rapor: 4 aşamalı onay stepper ve 15 rapor seçici eklendi. | **Tamamlandı (20.12.2026)** |
| **Faz 6** | **P8** | Test & Kabul Doğrulaması: `test-sozlesme-poz.ts` (`20/20`), `test-smart-poz.ts` (`12/12`), `test-smart-poz-extended.ts` (`8/8`, 50k poz `4.3 ms`), `next build` (`55/55`). | **Tamamlandı (Unit, Perf & Build)** |

---

## 3. Öncelikli Görev Listesi

- [x] **P1 — Sözleşme ↔ Hakediş Entegrasyonu** (`syncContractToHakedis` + `contract_id` / `contract_version` bağlantısı eklendi)
- [x] **P2 — Atomik Zeyilname Onay RPC & Backend Doğrulaması** (`009_sozlesme_poz_rpc.sql` `SECURITY INVOKER` + `private.has_active_access()` ile Supabase'e uygulandı)
- [x] **P3 — Supabase RLS Politikaları** (Tüm tablolarda `private.has_active_access()` RLS zaten aktif olduğu doğrulandı; `010_sozlesme_poz_rls.sql` içindeki `USING (true)` politikaları uygulanmadı)
- [x] **P4 — Excel Sütun Eşleştirme & Önizleme** (`PositionLibraryModule.tsx` içine eklendi)
- [x] **P5 — Gerçek Dosya Yükleme (Supabase Storage)** (`ContractsModule.tsx` Sekme 7 + `contract-documents` bucket ve politikaları oluşturuldu)
- [x] **P6 — Çok Aşamalı Onay Akışı** (`ContractsModule.tsx` Sekme 8 4 aşamalı stepper eklendi)
- [x] **P7 — Detaylı 15 Rapor & UI İyileştirmeleri (Sayfalama, Sütun Gizle/Göster, Poz Detay Sekmeleri)** (`ReportsAndOverviewModule.tsx` içine 15 rapor seçici eklendi)
- [x] **P8 — Otomatik Testler ve 20 Kabul Kriteri Doğrulaması** (`test-sozlesme-poz.ts` `20/20`, `test-smart-poz.ts` `12/12`, `test-smart-poz-extended.ts` `8/8`)
- [x] **Ek — `011_hakedis_phase2_schema.sql`** (`hakedis_payments`, `subcontractor_material_issues`, `project_cost_entries`, `contract_final_accounts`, `hakedis_labor_logs` ve `private.has_active_access()` RLS ile Supabase'e uygulandı)
- [x] **Ek — `015`–`020` Akıllı Poz Kütüphanesi & Çekirdek ERP Şeması** (`position_sources`, `project_positions`, immutability trigger'ları, atomik `publish_staging_updates` RPC, `pg_trgm` `extensions` şemasında, `parties`, `cost_centers`, `wbs_nodes`, `stock_movements`, `employees`, `timesheets`, `purchase_requests/orders`, `invoices`, `journal_entries/lines`)

---

## 4. Tamamlanan İşler Günlüğü

- [x] `dashboard/supabase/migrations/008_sozlesme_poz_schema.sql` oluşturuldu ve Supabase'e uygulandı.
- [x] `dashboard/src/lib/sozlesmePozTypes.ts` oluşturuldu.
- [x] `dashboard/src/lib/sozlesmePozCalc.ts` oluşturuldu.
- [x] `dashboard/src/components/layout/Sidebar.tsx` 13 alt menü ile güncellendi.
- [x] `dashboard/src/components/hakedis/ContractsModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/PositionLibraryModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/PositionAnalysisModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/ContractPositionsModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/AmendmentsModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/PriceAdjustmentModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/AdvanceBondModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/ReportsAndOverviewModule.tsx` oluşturuldu.
- [x] `dashboard/src/components/hakedis/HakedisView.tsx` 13 alt modülle birleştirildi.
- [x] `npx tsc --noEmit` doğrulaması yapıldı (`0` hata).
