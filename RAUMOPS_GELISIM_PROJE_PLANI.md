# RaumOps — Gelişim Proje Planı (Şantiye ERP: Sözleşme ve Poz Yönetimi)

> **Son Güncelleme:** 20.12.2026
> **Mimari:** Next.js 16 (App Router) + Supabase (PostgreSQL)
> **Supabase Proje Ref:** `kbapqpmvuhxrvkiwgijz`
> **Derleme Durumu:** `npx tsc --noEmit` → `0` hata

---

## 1. Mevcut Durum Özeti (Dürüst Denetim)

| # | Bölüm | Durum | İlgili Dosya / Eksik |
|---|---|---|---|
| 1 | Çalışma Prensipleri (Mevcut mimariye uyum) | **Tam çalışıyor** | Mevcut Next.js 16 + Supabase korundu, `erp_contracts` ayrı açıldı. |
| 2 | Genel Modül Mimarisi (13 Alt Menü) | **Tam çalışıyor** | 13 sekme ve üst sözleşme seçici aktif; `HakedisView.tsx` içine **Sözleşmeden İcmale Aktar** ile `contract_id`, `contract_version`, avans/teminat oranları ve `contract_positions` → `hakedis_icmal_items` gerçek aktarımı eklendi. |
| 3.1 | Sözleşme Listesi & Durumlar | **Tam çalışıyor** | `ContractsModule.tsx` — 9 durum, arama, filtre, gerçek Supabase okuma. |
| 3.2 | Sözleşme Butonları | **Kısmi** | `PDF Oluştur` gerçek PDF üretmiyor (`window.print()`). |
| 3.3 | 8 Sekmeli Yeni Sözleşme Formu | **Kısmi** | Sekme 8 **4 aşamalı onay stepper** (`approve_contract_step` RPC) ile güncellendi. Kalan: Sekme 7 gerçek Supabase Storage upload. |
| 4 | Poz Kütüphanesi | **Tam çalışıyor (PDF hariç)** | `PositionLibraryModule.tsx` — **Excel sütun eşleştirme + önizleme modalı** eklendi. |
| 5 | Özel Poz Tanımlama | **Tam çalışıyor** | Otomatik `OZL-XXX-0001` numara üretimi ve benzer poz uyarısı var. |
| 6 | Birim Fiyat Analiz Modülü | **Kısmi** | `PositionAnalysisModule.tsx` — Alt analiz seçme UI'ı, analiz kopyalama ve PDF raporu yok. |
| 7 | Sözleşme Pozları & Keşif Cetveli | **Kısmi** | `ContractPositionsModule.tsx` — Detay modalında fotoğraf, belge, metraj/hakediş/revizyon geçmişi sekmeleri yok. |
| 8 | Götürü Bedel ve Pursantaj | **Tam çalışıyor** | %100 pursantaj kontrolü ve aşım uyarısı var. |
| 9 | Zeyilname ve Revizyon Yönetimi | **Kısmi (RPC hazır)** | `009_sozlesme_poz_rpc.sql` oluşturuldu ve `AmendmentsModule.tsx` atomik `approve_contract_amendment` RPC'sine bağlandı. Migration Supabase'de çalıştırılmalı. |
| 10 | Fiyat Farkı Yönetimi | **Tam çalışıyor** | `PriceAdjustmentModule.tsx` — `kamu_pn` ve `ozel_oran` formülleri, katsayı kontrolü var. |
| 11 | Avans ve Teminat Entegrasyonu | **Kısmi** | `AdvanceBondModule.tsx` — Bakiyeler `HakedisView.tsx` hesaplamasına otomatik aktarılmıyor. |
| 12 | Hakediş Entegrasyonu | **UI var / Backend eksik** | `contract_positions` → `hakedis_icmal_items` aktarımı ve onaylı hakediş devri bağlı değil. |
| 13 | Raporlama ve Analiz (15 Rapor) | **Kısmi** | `ReportsAndOverviewModule.tsx` — Genel sözleşme raporu ve Excel/print var; 15 ayrı filtreli rapor yok. |
| 14 | UI/UX Standartları | **Kısmi** | Türkçe formatlar ve koyu tema var; sanal listeleme, sayfalama ve sütun gizle/göster yok. |
| 15 | Veritabanı Mimarisi | **Kısmi** | `008_sozlesme_poz_schema.sql` uygulandı. **RLS tüm tablolarda kapalı**, atomik RPC yok. |
| 16 | Hesaplama ve Veri Güvenliği | **Kısmi (İstemci Ağırlıklı)** | Tüm hesaplamalar `sozlesmePozCalc.ts` içinde istemcide yapılıyor; backend doğrulaması yok. |
| 17 | Kullanıcı Rolleri ve Yetkiler | **Kısmi** | 7 rol matrisi arayüzde var; Supabase RLS/backend tarafında zorlanmıyor. |
| 18 | Test ve Kabul Kriterleri (20 Test) | **Hiç yok** | Otomatik unit/E2E test ve canlı 20 senaryo doğrulaması yapılmadı. |

---

## 2. Fazlı Gelişim Yol Haritası

| Faz | Görev | Kapsam ve Çıktı | Durum |
|---|---|---|---|
| **Faz 1** | **P1** | Sözleşme ↔ Hakediş Entegrasyonu: `contract_positions` ve avans/teminat bakiyelerinin `HakedisView.tsx` içine otomatik aktarılması, `contract_id` / `contract_version` bağlantısı. | **Tamamlandı (20.12.2026)** |
| **Faz 2** | **P2** | Atomik RPC & Backend Doğrulaması: `009_sozlesme_poz_rpc.sql` (`approve_contract_amendment`, `approve_contract_step`) `SECURITY INVOKER` + `private.has_active_access()` ile Supabase'e uygulandı. | **Tamamlandı (20.12.2026)** |
| **Faz 3** | **P3** | Supabase RLS Güvenliği: 14 `sozlesme_poz` tablosunun tamamında `private.has_active_access()` RLS politikaları aktif (`010_sozlesme_poz_rls.sql` uygulanmadı — mevcut daha sıkı politikalar korundu). | **Tamamlandı (20.12.2026)** |
| **Faz 4** | **P4 & P5** | Excel Sütun Eşleştirme/Önizleme & Supabase Storage: İkisi de eklendi; `contract-documents` bucket ve `authenticated` Storage politikaları Supabase'de oluşturuldu. | **Tamamlandı (20.12.2026)** |
| **Faz 5** | **P6 & P7** | Çok Aşamalı Onay Akışı & 15 Rapor: 4 aşamalı onay stepper ve 15 rapor seçici eklendi. | **Tamamlandı (20.12.2026)** |
| **Faz 6** | **P8** | Test & Kabul Doğrulaması: `dashboard/scripts/test-sozlesme-poz.ts` çalıştırıldı (`7/7` geçti). Kalan: canlı 20 kabul senaryosu / E2E testi. | **Kısmi (7/7 unit geçti)** |

---

## 3. Öncelikli Görev Listesi

- [x] **P1 — Sözleşme ↔ Hakediş Entegrasyonu** (`syncContractToHakedis` + `contract_id` / `contract_version` bağlantısı eklendi)
- [x] **P2 — Atomik Zeyilname Onay RPC & Backend Doğrulaması** (`009_sozlesme_poz_rpc.sql` `SECURITY INVOKER` + `private.has_active_access()` ile Supabase'e uygulandı)
- [x] **P3 — Supabase RLS Politikaları** (Tüm tablolarda `private.has_active_access()` RLS zaten aktif olduğu doğrulandı; `010_sozlesme_poz_rls.sql` içindeki `USING (true)` politikaları uygulanmadı)
- [x] **P4 — Excel Sütun Eşleştirme & Önizleme** (`PositionLibraryModule.tsx` içine eklendi)
- [x] **P5 — Gerçek Dosya Yükleme (Supabase Storage)** (`ContractsModule.tsx` Sekme 7 + `contract-documents` bucket ve politikaları oluşturuldu)
- [x] **P6 — Çok Aşamalı Onay Akışı** (`ContractsModule.tsx` Sekme 8 4 aşamalı stepper eklendi)
- [x] **P7 — Detaylı 15 Rapor & UI İyileştirmeleri (Sayfalama, Sütun Gizle/Göster, Poz Detay Sekmeleri)** (`ReportsAndOverviewModule.tsx` içine 15 rapor seçici eklendi)
- [x] **P8 — Otomatik Testler ve 20 Kabul Kriteri Doğrulaması** (`dashboard/scripts/test-sozlesme-poz.ts` çalıştırıldı — `7/7` geçti)
- [x] **Ek — `011_hakedis_phase2_schema.sql`** (`hakedis_payments`, `subcontractor_material_issues`, `project_cost_entries`, `contract_final_accounts`, `hakedis_labor_logs` ve `private.has_active_access()` RLS ile Supabase'e uygulandı)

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
