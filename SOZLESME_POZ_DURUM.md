# Şantiye ERP — Sözleşme ve Poz Yönetimi Modülü Durum ve İlerleme Takibi

> **Son Güncelleme:** 20.12.2026
> **Mimari:** Next.js 16 (App Router) + Supabase (PostgreSQL)
> **Supabase Proje Ref:** `kbapqpmvuhxrvkiwgijz`
> **Son Derleme Kontrolü:** `npx tsc --noEmit` → `0` hata

---

## 1. Bölüm Bazlı Durum Tablosu

| # | Bölüm | Durum | İlgili Dosya / Not |
|---|---|---|---|
| 1 | Çalışma Prensipleri (Mevcut mimariye uyum) | **Tam çalışıyor** | Mevcut Next.js 16 + Supabase yapısı korundu. Eski `contracts` tablosu yerine `erp_contracts` açıldı. |
| 2 | Genel Modül Mimarisi (13 Alt Menü) | **Kısmi** | `Sidebar.tsx`, `HakedisView.tsx` — 13 sekme mevcut ancak `kesif-metraj` ve `hakedis-hesaplama` henüz yeni `contract_positions` tablosuna değil eski `hakedis_*` tablolarına bağlı. |
| 3.1 | Sözleşme Listesi & Durumlar | **Tam çalışıyor** | `ContractsModule.tsx` — 9 durum, arama, filtre, gerçek Supabase okuma. |
| 3.2 | Sözleşme Butonları | **Kısmi** | `PDF Oluştur` özel PDF üretmiyor (`window.print()` çağırıyor). |
| 3.3 | 8 Sekmeli Yeni Sözleşme Formu | **Kısmi** | Sekme 7 (Belgeler) Storage'a gerçek dosya yüklemiyor; Sekme 8 (Onay) çok aşamalı onay adımları yerine tek buton içeriyor. |
| 4 | Poz Kütüphanesi | **Kısmi** | `PositionLibraryModule.tsx` — Excel içe aktarmada sütun eşleştirme/önizleme ve PDF Poz Listesi butonu yok. |
| 5 | Özel Poz Tanımlama | **Tam çalışıyor** | Otomatik `OZL-XXX-0001` numara üretimi ve benzer poz uyarısı çalışıyor. |
| 6 | Birim Fiyat Analiz Modülü | **Kısmi** | `PositionAnalysisModule.tsx` — Alt analiz (`sub_position_id`) seçme UI'ı, analiz kopyalama ve PDF raporu butonu yok. |
| 7 | Sözleşme Pozları & Keşif Cetveli | **Kısmi** | `ContractPositionsModule.tsx` — Detay modalında fotoğraflar, belgeler, metraj/hakediş/revizyon geçmişi sekmeleri yok. |
| 8 | Götürü Bedel ve Pursantaj | **Tam çalışıyor** | %100 pursantaj kontrolü, ilerleme tutarı ve %100 aşım uyarısı çalışıyor. |
| 9 | Zeyilname ve Revizyon Yönetimi | **Kısmi** | `AmendmentsModule.tsx` — Poz bazlı `items` düzenleme ekranı, belge eki yükleme ve SQL transaction (atomik RPC) yok. |
| 10 | Fiyat Farkı Yönetimi | **Tam çalışıyor** | `PriceAdjustmentModule.tsx` — Ağırlık katsayısı toplam kontrolü, `kamu_pn` ve `ozel_oran` formülleri çalışıyor. |
| 11 | Avans ve Teminat Entegrasyonu | **Kısmi** | `AdvanceBondModule.tsx` — Bakiyeler `HakedisView.tsx` hesaplamasına otomatik aktarılmıyor. |
| 12 | Hakediş Entegrasyonu | **UI var / Backend eksik** | `contract_positions` → `hakedis_icmal_items` otomatik aktarım ve onaylı hakediş önceki dönem devri henüz bağlı değil. |
| 13 | Raporlama ve Analiz (15 Rapor) | **Kısmi** | `ReportsAndOverviewModule.tsx` — Yalnızca genel sözleşme karşılaştırma tablosu ve Excel/print var. 15 ayrı rapor görünümü yok. |
| 14 | UI/UX Standartları | **Kısmi** | Türkçe formatlar ve koyu tema var. Sanal listeleme, sütun gizle/göster ve sayfalama yok. |
| 15 | Veritabanı Mimarisi | **Kısmi** | `008_sozlesme_poz_schema.sql` uygulandı. **RLS tüm tablolarda kapalı** ve atomik RPC fonksiyonları yok. |
| 16 | Hesaplama ve Veri Güvenliği | **Kısmi (İstemci Ağırlıklı)** | Tüm hesaplamalar `sozlesmePozCalc.ts` içinde istemcide yapılıyor; backend doğrulaması yok. |
| 17 | Kullanıcı Rolleri ve Yetkiler | **Kısmi** | 7 rol matrisi arayüzde çalışıyor; Supabase RLS/backend tarafında zorlanmıyor. |
| 18 | Test ve Kabul Kriterleri (20 Test) | **Hiç yok** | Otomatik unit/E2E testi ve canlı 20 senaryo doğrulaması yapılmadı. |

---

## 2. Öncelikli Yapılacaklar Listesi

- [ ] **P1 — Sözleşme ↔ Hakediş Entegrasyonu:** `contract_positions` satırlarını ve avans/teminat bakiyelerini `HakedisView.tsx` hesaplama ekranına otomatik aktarma.
- [ ] **P2 — Atomik Zeyilname Onay RPC & Backend Doğrulaması:** Zeyilname onaylama ve sözleşme versiyonlamasını tek PostgreSQL transaction (RPC) içine alma; sunucu tarafı hesaplama doğrulaması ekleme.
- [ ] **P3 — Supabase RLS Politikaları:** Tüm tablolarda `auth.uid()` ve proje bazlı erişim/yetki politikalarını etkinleştirme.
- [ ] **P4 — Excel Sütun Eşleştirme & Önizleme:** `PositionLibraryModule.tsx` içine sütun eşleştirme ve hata kontrollü önizleme adımı ekleme.
- [ ] **P5 — Gerçek Dosya Yükleme (Supabase Storage):** Sözleşme belgeleri (Sekme 7) ve zeyilname ekleri için gerçek dosya yükleme/indirme.
- [ ] **P6 — Çok Aşamalı Onay Akışı:** Sözleşme ve Hakediş için Teknik Kontrol → Proje Müdürü → Finans → Yönetici ayrı onay adımları.
- [ ] **P7 — Detaylı Raporlar & UI İyileştirmeleri:** 15 raporun filtreli görünümleri, poz detay sekmeleri, sayfalama ve sütun gizle/göster.
- [ ] **P8 — Otomatik Testler:** `sozlesmePozCalc.ts` hesaplama testleri ve temel kabul senaryolarının doğrulanması.

---

## 3. Gelecek Planlar ve Uygulama Yol Haritası

| Faz | Kapsam | Çıktı / Hedef | Durum |
|---|---|---|---|
| **Faz 1** | **P1** Sözleşme ↔ Hakediş Entegrasyonu | Seçili sözleşmenin pozları (`contract_positions`) ile avans/teminat bakiyelerinin `HakedisView.tsx` ekranına otomatik aktarılması ve onaylı önceki dönem miktar devri. | Bekliyor |
| **Faz 2** | **P2** Atomik RPC & Backend Doğrulaması | Zeyilname onaylama, sözleşme versiyonlama ve hakediş onaylama işlemlerinin PostgreSQL transaction (RPC) içine alınması; sunucu tarafı hesaplama doğrulaması. | Bekliyor |
| **Faz 3** | **P3** Supabase RLS Güvenliği | Tüm ERP tablolarında proje bazlı ve rol bazlı Row Level Security politikalarının tanımlanıp etkinleştirilmesi. | Bekliyor |
| **Faz 4** | **P4 & P5** Excel Eşleştirme & Storage | Poz kütüphanesine sütun eşleştirmeli/önizlemeli Excel içe aktarma; sözleşme ve zeyilname belgeleri için Supabase Storage gerçek dosya yükleme. | Bekliyor |
| **Faz 5** | **P6 & P7** Çok Aşamalı Onay & Raporlar | Teknik/PM/Finans/Yönetici ayrı onay adımları, 15 filtreli rapor görünümü, poz detay sekmeleri, sayfalama ve sütun gizle/göster. | Bekliyor |
| **Faz 6** | **P8** Test & Doğrulama | `sozlesmePozCalc.ts` otomatik unit testleri ve 20 kabul kriterinin canlı doğrulanması. | Bekliyor |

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
