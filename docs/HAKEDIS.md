# RaumOps ERP — Adım 11: Hakediş Hesabı (Plan ve Teknik Doküman)

> **Durum:** **Adım 11 (11A + 11B + 11C + 11D) TAMAMLANDI** — Adım 12 (Vergi, Kesinti, Fiyat Farkı) için **`ONAY`** bekleniyor.
> **Parçalar:** `11A Plan & Sözlük` [x] → `11B Hesap Motoru & Testler` [x] → `11C 7 Sekmeli Dinamik Ekranlar` [x] → `11D Excel/PDF Çıktı, 036 RPC & Uçtan Uca Test` [x].
> **Terim Sözlüğü:** [SOZLUK.md](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/docs/SOZLUK.md) (ekran, API, DB ve çıktıda tek adlandırma).
> **Canlı DB:** Dokunulmaz (tüm 11B–11D veritabanı testleri yalnızca izole test DB `dqvxxvsaormlhmlgmpeu` üzerinde yürütülür).

---

## 1. Ön Koşul ve Mevcut Durum Denetimi
- **Ön Koşul (`metraj > yeşil defter` uçtan uca test):** **GEÇTİ** (Adım 10A–10D tamamlandı; `033` + `034` izole test DB üzerinde doğrulandı: `E2E_METRAJ_TO_YESIL_DEFTER_10D_VERIFIED_255_500_AND_ROLLED_BACK`, `TSC_EXIT=0 | TEST_EXIT=0 | BUILD_EXIT=0`, `113 test / 103 pass`).
- **Mevcut Hakediş Şeması (İzole Test DB Denetimi):** Veritabanında yalnızca `hakedis_metraj_rows` ve `tax_deduction_parameters` mevcuttur; henüz `hakedis_reports`, `hakedis_lines` ve `hakedis_deduction_lines` tabloları yoktur (**sıfır çift tablo çakışması**).
- **Mevzuat Durumu:** Kamu profili için **4735 / YİGŞ md. 39–40 ve revize fiyat kesintisi resmî metni: `DOĞRULANMADI`** — bu satırların yerleri açılır, ancak resmî metin doğrulanıp kullanıcı onayı gelmeden KAMU kuralları etkinleştirilmez. ÖZEL profil sözleşme şartlarıyla aktif çalışır.
- **Kesintiler ve Adım 12 Ayrımı:** Kesinti satırları sıralı ve parametreli (`matrah`, `oran`, `dayanak`, `sürüm`) modellenir; vergi/kesinti oran ve sıra motoru Adım 12'de tamamlanana kadar Arka Kapak'ta **net ödenecek tutar açıkça `TASLAK` rozetiyle** gösterilir (koda sabit oran gömülmez).

---

## 2. Uçtan Uca Hesap Zinciri ve Kurallar
`Yeşil Defter (kapalı dönem) > Yapılan İşler Listesi (Çarşaf) > İcmal (İş Grubu) > Arka Kapak > Özet > Fatura/Cari`

1. **Tek Veri Kaynağı Kuralı:**
   - **Miktar** yalnızca kapalı Yeşil Defter'in (`onayli | hakediste | kilitli`) `getClosedGreenBookSnapshot` çıktısından gelir.
   - **Birim Fiyat** yalnızca sözleşmedeki sabitlenmiş `contract_positions.unit_price` alanından gelir.
   - **Elle tutar yazılamaz** (tüm tutarlar sunucuda deterministik hesaplanır).
2. **Sözleşme Tipine Göre Hesap:**
   - **Birim Fiyat:** `cumulative_amount = ROUND_HALF_UP(cumulative_qty × unit_price, 2)`; `current_amount = cumulative_amount − prev_amount` (kümülatif fark yöntemi: dönemler arası kuruş sapmasını sıfırlar).
   - **Götürü:** `cumulative_amount = ROUND_HALF_UP(contract_amount × (pursantaj_cumulative_pct / 100), 2)`; `current_amount = cumulative_amount − prev_amount`.
   - **Maliyet + Kâr:** Doğrulanmış maliyet kalemleri toplamı + `ROUND_HALF_UP(maliyet × cost_plus_fee_rate, 2)`.
   - **Karma:** Her kalem kendi tip kuralına (`birim_fiyat` veya `goturu`) göre hesaplanır ve Çarşaf'ta toplanır.
3. **İhzarat (İki Kez Ödeme Engeli):**
   - İhzarat Çarşaf'tan ayrı sekme/satır olarak izlenir: `gelen`, `ödenen`, `işe_giren`, `kalan`.
   - Malzeme işe girdiğinde (`ihzarat_ise_giren`) imalat tutarına dahil edilirken ihzarattan otomatik düşülür; toplamda asla iki kez ödenmez.
4. **Arka Kapak (A–G) & Negatif Hakediş:**
   - `A` = Sözleşme fiyatlarıyla yapılan iş (+ net ihzarat)
   - `B` = Fiyat farkı (yer açılır; Adım 12'de formül bağlanır)
   - `C = A + B` | `D` = Önceki onaylı `C` | `E = C − D` *(negatif çıkarsa negatif hakediş işaretlenir, ödeme bloke/mahsup uyarısı verilir)*
   - `F` = KDV (parametreden) | `G = E + F` (Tahakkuk)
   - Sıralı kesinti/mahsup satırları (`avans_mahsup`, `nakit_teminat`, `revize_fiyat_kesintisi`, `ceza`, `kdv_tevkifat`, `stopaj`, `damga`, `diger`) + `yeni_birim_fiyat` işaretli poz satırları.
   - `Ödenecek = G − SUM(kesintiler)`.
5. **4 Zorunlu Mutabakat Kapısı (Tutmazsa Onaya Gönderilemez, Fark Gösterilir):**
   - **M1:** `Çarşaf Toplamı (∑ cumulative_amount) == İcmal Toplamı (∑ iş_grubu) == Arka Kapak A`
   - **M2:** `Önceki (D) == Son Onaylı Hakediş Toplamı (prev.amount_c)` (veya açılış kümülatifi)
   - **M3:** `Toplam (C) == Önceki (D) + Bu Dönem (E)` ve her satırda `cumulative == prev + current`
   - **M4:** Her poz satırındaki `cumulative_qty` ve `current_qty` == kapalı Yeşil Defter snapshot miktarı

---

## 3. Veri Modeli Planı (11B — Migration `035`, Yalnızca İzole Test DB)

| Tablo | Durum | Temel Alanlar | Kısıtlar & Değişmezler |
| --- | --- | --- | --- |
| `hakedis_reports` | **YENİ** | `id`, `company_id`, `project_id`, `contract_id`, `green_book_period_id`, `prev_hakedis_id`, `period_no`, `ledger_direction` (`isveren\|taseron`), `contract_type`, `currency`, `status` (`taslak\|kontrolde\|iade\|onayli\|faturalandi\|odendi\|iptal`), `amount_a..g`, `ihzarat_net_amount`, `total_deductions`, `net_payable`, `is_deductions_draft`, `reconciliation_ok`, `reservation_note`, `locked_snapshot_json`, `approved_by`, `approved_at`, `locked_at`, `return_reason`, `cancel_reason` | `UNIQUE(green_book_period_id) WHERE status <> 'iptal'`; `UNIQUE(contract_id, period_no, ledger_direction) WHERE status <> 'iptal'`; `CHECK (status NOT IN ('onayli','faturalandi','odendi') OR (locked_snapshot_json IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL))`; **Trigger:** Onaylı/faturalandı/ödendi hakediş değiştirilemez & silinemez (çift onay engeli dahil); RLS + `anon` kapalı |
| `hakedis_lines` | **YENİ** | `id`, `company_id`, `hakedis_id`, `contract_position_id`, `work_group`, `poz_code`, `description`, `unit`, `line_calc_type` (`birim_fiyat\|goturu\|maliyet_arti_kar`), `is_new_unit_price`, `prev_qty`, `current_qty`, `cumulative_qty GENERATED`, `unit_price`, `prev_amount`, `cumulative_amount GENERATED (ROUND((prev_qty+current_qty)*unit_price, 2))`, `current_amount`, `pursantaj_prev_pct`, `pursantaj_cum_pct` | `UNIQUE(hakedis_id, contract_position_id)`; **Trigger:** Bağlı hakediş onaylı/kilitliyse `INSERT/UPDATE/DELETE` yasak; RLS + `anon` kapalı |
| `hakedis_deduction_lines` | **YENİ** | `id`, `company_id`, `hakedis_id`, `sort_order`, `deduction_code` (`avans_mahsup\|teminat\|revize_fiyat\|ceza\|kdv_tevkifat\|stopaj\|damga\|diger`), `label`, `base_amount`, `rate`, `amount`, `legal_basis`, `param_version`, `is_draft`, `note` | `CHECK (base_amount >= 0 AND amount >= 0)`; **Trigger:** Onaylı hakedişte değişiklik yasak; RLS + `anon` kapalı |

*(Not: Mevcut `green_book_periods.hakedis_report_id` sütunu bu tabloyla çift yönlü bağlanır; mevcut hiçbir tablo çoğaltılmaz.)*

---

## 4. Durum Akışı ve Ekran Taslağı (11C — 7 Sekme, `docs/KURALLAR.md` Uyumlu)
- **Durum Akışı:** `taslak` → `kontrolde` → `iade` (gerekçeli) / `onayli` (snapshot kilidi) → `faturalandi` → `odendi`.
- **Sabit Üst Bağlam:** `Proje` + `Sözleşme` (`İşveren / Taşeron`, `Birim Fiyat / Götürü / Maliyet+Kâr / Karma`) + `Dönem` seçimi tüm 7 sekmede korunur.
- **7 Dinamik Sekme (sayfa yenilemeden birbirine yansır):**
  1. **Çarşaf (Yapılan İşler Listesi):** Poz, tanım, iş grubu, birim, sözleşme, önceki, bu dönem, toplam, birim fiyat, önceki tutar, bu dönem tutar, toplam tutar, yeni birim fiyat/aşım rozetleri.
  2. **İcmal (İş Grubu):** İş grubu bazında `önceki`, `bu dönem`, `toplam`, `%` (alt toplam == Çarşaf == Arka Kapak `A`).
  3. **İhzarat:** `gelen`, `ödenen`, `işe giren`, `kalan` ve net dönem ihzarat etkisi.
  4. **Kesintiler:** Sıralı, parametreli kesinti/mahsup satırları (`matrah | oran | tutar | dayanak | sürüm | TASLAK etiketi`).
  5. **Arka Kapak:** Standart `A → B → C → D → E → F → G → Kesintiler → Ödenecek` tablosu + 4 Mutabakat Kapısı durumu + İhtirazi Kayıt alanı.
  6. **Özet:** KPI kartları, **"Neden Değişti?"** (önceki hakedişle poz ve tutar fark analizi) ve **Uyarılar** (sözleşme aşımı, fiyatsız poz, bekleyen onaylı metraj).
  7. **Geçmiş:** Durum geçişleri, onay snapshot sürümü ve `audit_logs` zaman çizelgesi.
- **İzlenebilirlik (Drill-Down):** Her tutara tıklanınca `Poz › Yeşil Defter › Metraj › Ataşman › Fotoğraf` yan paneli açılır; filtre korunarak ilgili ekrana gidilip dönülebilir.
- **Rol İzolasyonu:** İşveren ve taşeron hakedişleri ayrıdır; taşeron rolü işveren sözleşme fiyatlarını ve hakedişlerini göremez (sunucu + UI engeli).

---

## 5. Kabul Ölçütleri (11B–11D)
- **Temsili Test Hesabı (parametreler test girdisi, koda gömülmez):** Toplam `1.250.000`, Önceki `900.000`, Bu dönem `350.000`; KDV `%20 = 70.000`; Tahakkuk `420.000`; Teminat `%5 = 17.500`; Avans `%10 = 35.000`; Ödenecek `367.500 TL`.
- **Zorunlu Testler:** 4 mutabakat kapısı (sapmada onayı engelleme), yuvarlama (`ROUND_HALF_UP` kümülatif fark), negatif hakediş, ihzarat (iki kez ödenmeme), götürü/maliyet+kâr/karma, yetki & taşeron fiyat gizleme, çift onay engeli, **5.000 satır performans (< 1 sn)** ve **Excel/PDF çıktı ekranla birebir uyum**.
