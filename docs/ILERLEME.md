# RaumOps ERP — İlerleme Kaydı

## Ana Hedef
Tek zinciri eksiksiz, kiracı izoleli ve tutarlı çalıştırmak: Sözleşme > Poz > Metraj/Ataşman > Yeşil Defter > Hakediş > Fatura/Cari > Tahsilat.

## Yol Haritası (20 Adım + Acil 0-Kapı)
- **ACİL (0-Kapı, Adım 3'ten bağımsız):** [x] Canlı `023` `anon`/RLS düzeltmesi test DB + canlı DB doğrulamasıyla tamamlandı (2026-12-24)
1. [x] Envanter | 2. [x] Mimari ve veri modeli | 3. [x] Test altyapısı ve yedekleme (`TEST_VE_YEDEK.md`) | 4. [x] Rol/yetki, işlem geçmişi ve iş takibi (`YETKI.md`, dal: `feat/step-3-4-test-backup-rbac`)
5. [x] Proje, firma, cari, mahal & dinamik veri (`VERI_KAYNAKLARI.md`, `025`) | 6. [x] Sözleşme yönetimi (`SOZLESME.md`, `026`, `/sozlesme-yonetimi`, dal: `feat/step-6-contracts-management`)
7. [x] Poz kütüphanesi (`POZ_KUTUPHANESI.md`) | 8. [x] Sözleşme pozları ve ilave işler (`SOZLESME_POZLARI.md`, `027`, Kabul #8 & #12 aktif, dal: `feat/step-8-contract-positions-extra-works`)
9. [~] Metraj ve ataşman (`METRAJ.md`, 9A/9B + Ara Adım 9.5 Tek Zincir tamam) | 10. [x] Yeşil defter (`YESIL_DEFTER.md`, 10A–10D + `033`/`034` test DB E2E tamam) | 11. [x] Hakediş hesabı (`HAKEDIS.md`, `SOZLUK.md`, 11A–11D + `035`/`036` test DB E2E tamam)
12. [~] Vergi, kesinti, fiyat farkı & SLA (`VERGI_KESINTI_FF.md`, `HAKEDIS_SLA_MIMARI.md`, 12A+12B tamam: `037`+`038`+`039`+`040` test DB doğrulandı, `taxFxPriceDiffEngine`, `/api/tax-fx/calculate`, Kabul #3/#4/#5/#6/#7/#10/#14 aktif) | 13. [ ] Hakediş onayı ve çıktıları | 14. [ ] Fatura, cari, nakit akışı | 15. [ ] Günlük ve puantaj
16. [ ] Satın alma ve stok | 17. [ ] Taşeron hakedişi ve makine/yakıt | 18. [ ] Maliyet paneli ve iş programı | 19. [ ] İSG, kalite, doküman, bildirim | 20. [ ] Uçtan uca test ve yayın

## Kesinleşmiş Mimari Kararlar
- **K0 (Acil 0-Kapı):** Adım 3'ten bağımsız: tam yedek + izole test DB restore testi + test DB `023` doğrulaması + onayla canlı; onaysız migration yok.
- **K1:** Tüm ana zincirde `company_id` zorunlu + RLS izoleli; TCMB günlük kur (`exchange_rates`, varsayılan döviz alış, tatilde son yayım tarihi, hatada gerekçeli manuel giriş, onayda sabit kur, ayrı kur farkı raporu) + dövizlide 32 sayılı Karar gerekçesi zorunlu.
- **K2:** Tek zincir `contract_positions -> EnhancedMetraj -> green_book_entries -> BidirectionalHakedis -> invoices/parties` (idempotent satış taslağı / beklenen alış); `HakedisView` aşamalı geçiş.
- **K3:** Vergi/kesinti DB'den tarihli + istisnalı (sıfır fallback); taşeron tevkifatı ana sözleşmeden önerilir (istisna gerekçe+onay); ilk hakediş sonrası matrah değişikliği gerekçeli revizyonla; YİGŞ 39–40 (30.07.2025 / 32971 RG, `01.09.2025` yürürlük) veri modeline işlendi.

## Döngü Kuralları
- Her oturum ve adım başında `docs/SPEC.md` + `docs/ILERLEME.md` + `docs/KURALLAR.md` oku; sonunda `docs/ILERLEME.md` güncelle.
- Tek adım/alt parça, bitince raporla ve `ONAY` bekle (`DÜZELT:` gelirse aynı adımda kal). Canlıya/DB'ye dokunma, sır okuma/yazma, oran gömme.

## Yapılanlar
- 2026-12-24: Adım 1–8, **Adım 9A/9B**, **Uyum Sıra 1 (`030` Çift Profil UI/API)**, **Dinamik Proje Modelleme (`031`)**, **Görsel Proje Şablonları (`032`)** ve **Ara Adım 9.5 (Tek Zincir Çalışma Alanı: Proje › Sözleşme › Poz › Mahal › Metraj › Onay — sahte verisiz, gerçek DB bağlantılı `/zincir` ve `/sozlesme-yonetimi`)** tamamlandı ve `origin/master`'a gönderildi.

## Sıradaki Adım
- **Adım 12C (Vergi Parametresi, Fiyat Farkı, Avans/Teminat & TCMB Kur Ekranları + Hakediş `TASLAK→ONAYLI` Entegrasyonu)** — `ONAY` bekleniyor.
