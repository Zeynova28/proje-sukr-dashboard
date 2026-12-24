# RaumOps ERP — Adım 12: Vergi, Kesinti, Fiyat Farkı & Kur Motoru (Plan)

> **Durum:** Parça **12A (Plan)** ve **12B (Vergi/Tevkifat/Stopaj/Damga/Fiyat Farkı/TCMB Kur Motoru, Migration `040` Test DB, `/api/tax-fx/calculate` & Kabul #3/#4/#5/#6/#7/#10/#14 Testleri)** tamamlandı — **12C (Parametre, Fiyat Farkı, Avans/Teminat & Kur Ekranları)** için **`ONAY`** bekleniyor.
> **Parçalar:** `12A Plan & Kabul Ölçütleri` (aktif) → `12B Hesap Motoru, Migration 037 & Kabul Testleri` → `12C Parametre, Fiyat Farkı, Avans/Teminat & Kur Ekranları` → `12D Hakediş Entegrasyonu (TASLAK→ONAYLI) & Uçtan Uca Test`.
> **Altın Kural (K3):** Kodda **hiçbir vergi veya kesinti oranı sabit/fallback olarak gömülmez**. Tüm oranlar ve eşikler veritabanından geçerlilik tarihine göre okunur; parametre eksikse hesaplama **açık hata verir**.
> **Canlı DB:** Dokunulmaz (tüm migration ve doğrulamalar yalnızca izole test DB `dqvxxvsaormlhmlgmpeu` üzerinde yürütülür).

---

## 1. Kapsam ve 13 Adımlı Kesin Hesap Sırası (`docs/HAKEDIS_KURALLARI.md`)

1. **Bu Dönem İmalat (`I`):** Hakediş Çarşaf/Arka Kapak `E_imalat`
2. **Fiyat Farkı (`FF` / `B`):** Sözleşmede `price_adjustment_enabled = false` ise `0,00`; `true` ise endeks serisi + ağırlık katsayıları (`SUM = 1,0000`) + formül sürümü üzerinden hesaplanır *(Kamu 4734 Fiyat Farkı Esasları resmî metni `DOĞRULANMADI` işaretli; ÖZEL profil sözleşme formülüyle aktif)*.
3. **KDV Hariç Brüt Hakediş (`M_brut = I + FF`)**
4. **KDV (`KDV = ROUND(M_brut × kdv_orani, 2)`):** Geçerlilik tarihli `tax_deduction_parameters` (`param_code = 'kdv'`); eksikse hata.
5. **KDV Dahil Toplam (`M_kdvli = M_brut + KDV`)**
6. **KDV Tevkifatı (`TEV` — 3 Ayrı Senaryo):**
   - `belirlenmis_alici`: `M_kdvli >= kdv_tevkifat_alt_sinir` (DB parametresi, başlangıç tohumu `12.000 TL`) ise `ROUND(KDV × kdv_tevkifat, 2)`.
   - `kdv_mukellefi`: Güncel KDV dahil sözleşme bedeli `>= kdv_tevkifat_sozlesme_esik` (`5.000.000 TL`) VE `M_kdvli >= 12.000 TL` ise tevkifat uygulanır.
   - `taseron` (ana sözleşmeden devir): Ana sözleşme durumundan **otomatik önerilir**; sapma yalnızca gerekçe + yetkili onayıyla kaydedilir.
7. **Fatura Ödenecek Tutar (`F_net = M_kdvli − TEV`)**
8. **Stopaj (`STP`):** Yalnızca yıllara yaygın işlerde (`is_multi_year = true`), matrah `M_brut`, DB parametresi (`stopaj`).
9. **Damga Vergisi (`DMG`):** Kamu hakedişinde (`sector_type = 'kamu'`), matrah `M_brut` (KDV hariç), DB parametresi (`damga`). *(İhale kararı ve sözleşme damga vergileri ayrı `contract_tax_events` olarak tutulur, hakedişe karıştırılmaz.)*
10. **Avans Mahsubu (`AVN`):** Matrah varsayılan `I` (sözleşme istisnasıyla `M_brut`), **`MIN(ROUND(matrah × oran, 2), kalan_avans_bakiyesi)`** — kalan avanstan fazla mahsup engellenir.
11. **Nakit Teminat (`TEM`):** Matrah varsayılan `M_brut` (`I + FF`), sözleşme oranı. İlk hakediş onayından sonra matrah/oran değişikliği yalnızca gerekçeli revizyon + `audit_logs` ile.
12. **Diğer Kesintiler (`DIG`):** Ceza, nefaset, malzeme/işçilik mahsubu.
13. **Net Ödenecek (`NET = F_net − (STP + DMG + AVN + TEM + DIG)`):** Her satırda **"Bu neden?"** (`dayanak`, `sürüm`, `matrah`, `formül`, `parametre onay durumu`) üretilir. Tüm kullanılan parametreler `mali_musavir_onayli` ise Arka Kapak **`TASLAK`** rozeti kalkar; biri bile `mali_musavir_onayi_bekliyor` ise açık uyarı ile `TASLAK` kalır.

---

## 2. Veri Modeli Planı (12B — Migration `037`, Yalnızca İzole Test DB)

| Tablo | İşlem | Temel Alanlar | Kısıtlar & Değişmezler |
| --- | --- | --- | --- |
| `tax_deduction_parameters` | **DEĞİŞTİR** | `+ valid_to`, `+ sector_scope`, `+ buyer_tax_category`, `+ legal_basis`, `+ version_tag`, `+ approved_by`, `+ approved_at` | `CHECK (valid_to IS NULL OR valid_to >= valid_from)`; tarih aralığı çakışma kontrolü; `approval_status IN ('mali_musavir_onayi_bekliyor','onaylandi','arsiv')`; RLS + `anon` kapalı |
| `contract_deductions` | **YENİ** | `company_id`, `contract_id`, `deduction_code`, `base_type` (`I\|I_PLUS_FF\|KDV\|G`), `rate`, `withholding_override_reason`, `withholding_override_approved_by`, `revision_no`, `revision_reason`, `is_active` | İlk onaylı hakedişten sonra `revision_reason` (≥5 karakter) olmadan matrah/oran değiştirilemez (trigger) |
| `contract_advance_movements` | **YENİ** | `company_id`, `contract_id`, `hakedis_id`, `movement_type` (`acilis\|verilen\|mahsup\|iade`), `amount NUMERIC(18,2)`, `movement_date`, `note` | `CHECK (amount > 0)`; silme yasak (append-only); kalan bakiye = `SUM(acilis+verilen) − SUM(mahsup+iade)` |
| `contract_bond_movements` | **YENİ** | `company_id`, `contract_id`, `bond_id`, `hakedis_id`, `movement_type` (`acilis\|tutulan\|mahsup\|iade\|irad`), `amount NUMERIC(18,2)`, `movement_date`, `note` | `CHECK (amount > 0)`; silme yasak; kalan teminat hareketlerden hesaplanır |
| `price_index_series` & `contract_price_diff_configs` & `contract_price_adjustments` | **YENİ** | Endeks kodu (`TUIK_YI_UFE`, `TUIK_INS_MALIYET` vb.), dönem (`YYYY-MM`), değer; sözleşme bazlı `a, b1..b5, c` katsayıları, temel ay, formül sürümü (`ozel_pn_v1` / `kamu_4734_taslak`); hakediş dönem FF kaydı | `CHECK (ROUND(a + b1 + b2 + b3 + b4 + b5 + c, 4) = 1.0000)`; `kamu_4734_taslak` resmî doğrulama olmadan kilitli |
| `exchange_rates` | **YENİ** | `company_id`, `currency` (`USD\|EUR`), `rate_date`, `published_date`, `forex_buying`, `forex_selling`, `effective_buying`, `effective_selling`, `source` (`TCMB_AUTO\|MANUAL`), `manual_reason`, `entered_by` | `UNIQUE(company_id, currency, rate_date, source)`; `MANUAL` ise `length(trim(manual_reason)) >= 5` zorunlu |
| `hakedis_reports` | **DEĞİŞTİR** | `+ fx_rate_used`, `+ fx_rate_date`, `+ fx_published_date`, `+ fx_rate_source`, `+ try_equivalent_amount`, `+ parameter_snapshot_json` | Onaylı hakedişte kur ve `parameter_snapshot_json` kilitli trigger korumasına dahil edilir |

---

## 3. Ayrıntılı Kabul Ölçütleri (12B–12D)
1. **Sıfır Fallback (Kabul #4):** İlgili tarih için `kdv` veya `stopaj` parametresi veritabanında yoksa hesap motoru varsayılan oran uydurmaz, `PARAMETRE_EKSIK` hatası döner. Parametre gelecek tarihli güncellenince geçmiş onaylı hakedişin tutarı ve snapshot'ı 1 kuruş bile değişmez.
2. **KDV Tevkifatı 3 Senaryo (Kabul #5):** Belirlenmiş alıcıda sözleşme bedeline bakmadan `>= 12.000 TL` kuralı; KDV mükellefinde `>= 5.000.000 TL` sözleşme + `>= 12.000 TL` belge kuralı; taşeron sözleşmesinde ana sözleşmeden otomatik öneri ve gerekçesiz/onaysız istisna engeli.
3. **Stopaj & Damga Ayrımı (Kabul #6):** Yıllara yaygın işte `M_brut × stopaj`; kamu hakedişinde `M_brut × damga` (KDV hariç); sözleşme damga vergisinin hakediş kesintisine karışmaması.
4. **Avans & Teminat Hareket Bakiyesi (Kabul #10):** Kalan avans `20.000 TL` iken `%10` mahsup `35.000 TL` hesaplanırsa otomatik `20.000 TL` ile sınırlandırılır; kalan avans `0,00 TL` olur (eksi bakiye yasak).
5. **Fiyat Farkı (Kabul #9):** Ağırlık toplamı `≠ 1,0000` olan konfigürasyon DB `CHECK` ile reddedilir; fiyat farkı kapalı sözleşmede `FF = 0,00`; `Pn` hesabı deterministik ve "Bu neden?" formülüyle raporlanır.
6. **TCMB Kur & Tatil Kuru (Kabul #14):** Hafta sonu/tatil tarihinde son yayımlanan TCMB kuru `published_date` etiketiyle döner; TCMB erişim hatasında uyarı + gerekçeli manuel giriş (`audit_logs`); onaylı hakedişte kur sabit kalır, kur farkı (`guncel_tl − belge_tl`) ayrı raporlanır.
7. **İlk Hakediş Sonrası Matrah Kilidi:** Onaylı hakedişi bulunan sözleşmede avans/teminat matrahı gerekçesiz değiştirilemez.
8. **Mali Müşavir Onayı & `TASLAK` Rozeti:** Tüm parametreler `onaylandi` olduğunda Hakediş Arka Kapak `TASLAK` rozetinden çıkıp kesinleşir; `mali_musavir_onayi_bekliyor` parametre varsa açık uyarı verir.
9. **Güvenlik & Performans:** Tüm yeni tablolarda `company_id` + RLS=true + `anon`=0; tüm yeni API uçları merkezi RBAC korumalı (`muhasebe / patron / sistem_yoneticisi`); 1.000 hakediş/hareket hesabında `< 500 ms`.
