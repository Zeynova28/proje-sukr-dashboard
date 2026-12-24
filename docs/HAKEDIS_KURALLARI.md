# RaumOps ERP — Hakediş Hesap Kuralları ve Değişmezler (Adım 2)

> **Kural:** Kodda sabit vergi/kesinti oranı bulunmaz (K3). Tüm oranlar ve eşikler `tax_deduction_parameters` (şirket varsayılanı) ve `contract_deductions` (sözleşme istisnası) tablolarından geçerlilik tarihine göre okunur; eksik parametre varsa hesaplama **hata verir** (fallback yok).

---

## 1. Ondalık Tipler ve Yuvarlama Noktaları
- **Miktarlar** (`computed_qty`, `prev_qty`, `curr_qty`, `cumulative_qty`): `NUMERIC(18,4)` — metraj satırı hesaplandığında `ROUND_HALF_UP(4)` uygulanır.
- **Birim Fiyatlar** (`unit_price`): `NUMERIC(18,4)`.
- **Oranlar / Katsayılar** (`applied_rate`, `pn_coefficient`): `NUMERIC(10,6)`.
- **Parasal Tutarlar** (`prev_amount`, `curr_amount`, `cumulative_amount`, vergiler, kesintiler, net ödenecek): `NUMERIC(18,2)`.
- **Yuvarlama Noktaları (Deterministic):**
  1. Her `hakedis_lines` satırında `cumulative_amount = ROUND(cumulative_qty * unit_price, 2)` ve `curr_amount = cumulative_amount - prev_amount` (kümülatif fark yöntemi, kuruş sapmasını önler).
  2. Her vergi ve kesinti kalemi (`hakedis_deduction_lines`) kendi matrahı üzerinden hesaplanıp `ROUND(..., 2)` ile yuvarlanır.
  3. Net ödenecek tutar yuvarlanmış satırların cebirsel toplamıdır; ek yuvarlama yapılmaz.

---

## 2. Önceki, Bu Dönem, Kümülatif ve Devam Eden İşler (Açılış Kümülatifleri)
- `prev_qty`: Aynı `contract_id` + `contract_position_id` için önceki tahakkuk etmiş hakedişin `cumulative_qty` değeri. **Devam eden işlerde** ilk sistem içi hakedişin (`period_index = prev_hakedis_count + 1`) başlangıç değeri onaylı `contract_position_openings.opening_cumulative_qty` kaydından gelir (sıfırdan başlayan işlerde `0`).
- `curr_qty`: İlgili dönemdeki onaylı ve kilitlenmemiş `hakedis_metraj_rows` satırlarının toplamı (`is_deduction = true` ise eksi).
- `cumulative_qty = prev_qty + curr_qty`.
- `prev_amount`: Önceki tahakkuk etmiş hakediş satırının `cumulative_amount` (veya açılışta `opening_cumulative_amount`) değeri.
- `cumulative_amount = ROUND(cumulative_qty * unit_price, 2)` (götürü bedel sözleşmelerde pursantaj oranı × sözleşme bedeli).
- `curr_amount = cumulative_amount - prev_amount`.
- **Açılış Bakiyeleri (`contract_opening_balances`):** Devam eden işlerde önceki hakediş sayısı, açılış kümülatif tutarı, kalan avans ve kalan teminat bakiyesi onaylanıp `contract_advance_movements` / `contract_bond_movements` tablolarına `acilis` hareketi olarak yazılır; sistemde ilk hakediş tahakkuk ettiğinde açılış kaydı `kilitli` olur ve değiştirilemez.

---

## 3. Başlangıç Parametreleri (Veritabanı Tohum Verisi — Kodda Sabit Değil)
> **UYARI:** Aşağıdaki tüm başlangıç değerleri veritabanında `approval_status = 'mali_musavir_onayi_bekliyor'` durumuyla açılır; mali müşavir onayı olmadan yalnızca test/taslak modda uyarı ile izlenir, onaylandıktan sonra üretimde kullanılır.

| Parametre Kodu | Kapsam / Koşul | Başlangıç Değeri | Durum |
| --- | --- | --- | --- |
| `kdv` | Yapım işi KDV oranı — **geçerlilik tarihli parametre** (sözleşme/istisna ile değişebilir) | `%20` (`0.20`) | Mali müşavir onayı bekliyor |
| `ihale_karar_damga` | İhale kararı damga vergisi (sözleşme olayı; **hakediş kesintisinden ayrıdır**) | `‰5,69` (`0.00569`) | Mali müşavir onayı bekliyor |
| `sozlesme_damga` | Sözleşme damga vergisi (sözleşme olayı; **hakediş kesintisinden ayrıdır**) | `‰9,48` (`0.00948`) | Mali müşavir onayı bekliyor |
| `kdv_tevkifat` | Yapım işleri kısmi tevkifat oranı | `4/10` (`0.40`) | Mali müşavir onayı bekliyor |
| `kdv_tevkifat_alt_sinir` | 2026 yılı kısmi tevkifat belge alt sınırı (KDV dahil) | `12.000,00 TL` | Mali müşavir onayı bekliyor |
| `kdv_tevkifat_sozlesme_esik` | KDV mükellefi alıcıda yapım işi sözleşme bedeli eşiği (KDV dahil) | `5.000.000,00 TL` | Mali müşavir onayı bekliyor |
| `stopaj` | Yıllara yaygın inşaat ve onarım işleri (`is_multi_year = true`) | `%5` (`0.05`) | Mali müşavir onayı bekliyor |
| `damga` | Kamu hakediş ödemeleri (`sector_type = 'kamu'`), KDV hariç tutardan | `‰9,48` (`0.00948`) | Mali müşavir onayı bekliyor |
| `teminat` | Özel/kamu sözleşme nakit teminat kesintisi (sözleşme istisnası baskın) | Sözleşmeden gelir | Mali müşavir onayı bekliyor |

### KDV Tevkifatı Uygulama Kuralları (Ayrı 3 Senaryo)
1. **Belirlenmiş Alıcı (`buyer_tax_category = 'belirlenmis_alici'`):** Sözleşme bedeli eşiğine bakılmaz; fatura/hakediş KDV dahil tutarı `kdv_tevkifat_alt_sinir` (`12.000 TL`) ve üzerindeyse `4/10` tevkifat uygulanır.
2. **KDV Mükellefi Alıcı (`buyer_tax_category = 'kdv_mukellefi'`):** KDV dahil sözleşme bedeli (ek protokollerle güncel) `kdv_tevkifat_sozlesme_esik` (`5.000.000 TL`) ve üzerindeyse VE fatura/hakediş KDV dahil tutarı `12.000 TL` alt sınırını aşıyorsa `4/10` tevkifat uygulanır.
3. **Taşerona Devredilen İş (`subcontracted_from_contract_id IS NOT NULL`):** Taşeron sözleşmesi açılırken tevkifat durumu ana işveren sözleşmesinden **otomatik önerilir**; öneriden sapma (istisna) ancak gerekçe (`withholding_override_reason`) ve yetkili onayı (`withholding_override_approved_by`) ile kaydedilebilir.

### Ek Finansal Kurallar (Döviz, Fiyat Farkı, Hareket Bakiyesi, Ödeme Dağıtımı, Taşeron Bağı)
- **Para Birimi, TCMB Kurları ve 32 Sayılı Karar:**
  - Varsayılan para birimi `TRY`, opsiyonel dövizler `USD` ve `EUR`'dur. Dövizli sözleşmelerde (`currency IN ('USD','EUR')`) **32 sayılı Karar istisna gerekçesi**, **kur türü** (`fx_rate_type`, varsayılan `forex_buying` / döviz alış) ve **kur tarihi kuralı** (`fx_rate_date_rule`) DB kısıtıyla zorunludur.
  - TCMB kurları sunucu tarafında günlük otomatik çekilip `exchange_rates` tablosunda tarih + kaynak (`TCMB_AUTO`) ile saklanır.
  - Resmî tatil ve hafta sonlarında son yayımlanan TCMB kuru kullanılır ve **yayımlandığı tarih (`published_date`) açıkça gösterilir**.
  - TCMB çekim hatasında sistem uyarı üretir; yetkili kullanıcı (`finans_muhasebe` / `sirket_yoneticisi`) gerekçeli manuel kur girişi (`source = 'MANUAL'`, `manual_reason` zorunlu, `audit_logs` kayıtlı) yapabilir.
  - Onaylı/tahakkuk etmiş hakediş ve faturada kullanılan kur ve `try_equivalent_amount` **sabit kalır** (değiştirilemez).
  - Raporlamada **belge tarihli sabit TL tutarı**, **güncel TCMB kuru ile TL değeri** ve **kur farkı (`guncel_tl - belge_tl`)** ayrı sütunlarda raporlanır.
- **Avans ve Teminat Matrah Revizyonu:** Varsayılan matrah avansta `Bu dönem imalat (I)`, nakit teminatta `KDV hariç toplam (I + FF)`'dir (sözleşmeden değiştirilebilir). **İlk hakediş tahakkuk ettikten sonra** matrah veya oran değişikliği yalnızca gerekçeli ek protokol/revizyon ve `audit_logs` kaydıyla yapılabilir.
- **Fiyat Farkı:** `erp_contracts.price_adjustment_enabled = false` ise `FF = 0,00 TL` ve hesaplama adımı atlanır. `true` ise `contract_price_diff_configs` üzerindeki endeks kaynağı, temel ay, uygulama ayı, formül sürümü ve ağırlık katsayıları (`SUM(weights) = 1.0000` zorunlu) üzerinden hesaplanır ve snapshot'ta saklanır.
- **Sözleşme Damga Vergileri:** İhale kararı ve sözleşme damga vergisi `contract_tax_events` tablosunda sözleşme aşamasında izlenir; hakediş ödeme kesintisine (`hakedis_deduction_lines`) otomatik karıştırılmaz.
- **Avans ve Teminat Hareket Bakiyesi:** Kalan avans = `SUM(acilis + verilen) - SUM(mahsup + iade)`; kalan teminat = `SUM(acilis + tutulan) - SUM(mahsup + iade + irad)`. Doğrudan bakiye güncellemesi yapılmaz, her işlem hareket satırıdır.
- **Kısmi Tahsilat, Çoklu Fatura Dağıtımı ve Gecikme:** Bir `hakedis_payments` kaydı `payment_allocations` ile birden fazla faturaya bölünebilir; bir faturaya birden fazla kısmi ödeme bağlanabilir. `SUM(allocated_amount) <= payment.amount` ve fatura başına `SUM(allocated_amount) <= invoice.payable_total` DB/servis kuralıdır. Vade takibi `invoices.due_date` üzerinden yapılır (`odendi` değilse `gecikme_gunu = GREATEST(0, CURRENT_DATE - due_date)`).
- **Taşeron → İşveren Poz Bağı:** Taşeron `contract_positions.parent_employer_position_id` işveren sözleşme pozuna bağlıdır. Bağlı taşeron pozlarının toplam sözleşme veya kümülatif metrajı işveren poz miktarını aşarsa sistem zorunlu **miktar aşımı uyarısı** üretir ve yetkili onayı ister.

---

## 4. Matrahlar ve İşlem Sırası

| Sıra | Kalem | Matrah | Formül / Kural |
| --- | --- | --- | --- |
| 1 | **Bu Dönem İmalat Tutarı (`I`)** | Yeşil defter satırları | `SUM(hakedis_lines.curr_amount)` |
| 2 | **Fiyat Farkı (`FF`)** | Onaylı `contract_price_adjustments` | Kamu: Pn endeks formülü; Özel: sözleşme kuralı (`>= 0` veya eksi) |
| 3 | **KDV Hariç Hakediş Tutarı (`M_brut`)** | `I + FF` | `M_brut = I + FF` |
| 4 | **KDV (`KDV`)** | `M_brut` | `ROUND(M_brut * kdv_rate, 2)` |
| 5 | **KDV Dahil Toplam (`M_kdvli`)** | `M_brut + KDV` | Alt sınır (`12.000 TL`) kontrol matrahı |
| 6 | **KDV Tevkifatı (`TEV`)** | `KDV` (koşul sağlanırsa) | `ROUND(KDV * 0.40, 2)` — fatura ödenecek tutarından düşülür |
| 7 | **Fatura Ödenecek Tutar (`F_net`)** | `M_kdvli - TEV` | Cari hesaba alacak/borç yansıyan fatura toplamı |
| 8 | **Stopaj (`STP`)** | `M_brut` (yalnızca `is_multi_year = true`) | `ROUND(M_brut * stopaj_rate, 2)` |
| 9 | **Damga Vergisi (`DMG`)** | `M_brut` (kamu hakedişi; özelde sözleşmeye bağlı) | `ROUND(M_brut * damga_rate, 2)` |
| 10 | **Avans Mahsubu (`AVN`)** | Sözleşme matrahı (`I` veya `M_brut`) | `MIN(ROUND(matrah * recovery_rate, 2), kalan_avans)` |
| 11 | **Nakit Teminat (`TEM`)** | Sözleşme matrahı (`M_brut` veya `I`) | `ROUND(matrah * teminat_rate, 2)` |
| 12 | **Diğer Kesintiler (`DIG`)** | Ceza, nefaset, malzeme/işçilik mahsubu | Onaylı `hakedis_deduction_lines` toplamı |
| 13 | **Net Ödenecek Tutar (`NET`)** | `F_net - (STP + DMG + AVN + TEM + DIG)` | Negatif çıkarsa ödeme bloke, borç/mahsup kaydı açılır |

---

## 5. Kamu Sözleşmeleri (YİGŞ md. 39–40 & 30.07.2025 / 32971 RG Değişikliği) vs Özel Sözleşmeler
- **30.07.2025 / 32971 Sayılı Resmî Gazete Değişikliği (Yürürlük: `01.09.2025` sonrası ilan edilen ihaleler):**
  - *Kaynak notu:* KİK (`kik.gov.tr`), TBB (`tbb.gov.tr`) ve mevzuat özetlerinden doğrulandı; doğrudan `resmigazete.gov.tr` fıkra metnine tam erişilemediğinden birebir lafız Adım 11 öncesi hukuk/mali müşavir teyidiyle kesinleştirilecektir.
  - **Sürüm Ayrımı:** İhale ilan tarihi (`tender_announcement_date`) `>= 2025-09-01` olan kamu sözleşmelerinde `rg_32971_2025_09`, önceki ihalelerde `pre_2025_09` kural seti uygulanır.
  - **Madde 39 (Geçici Hakedişler):** Yüklenici başvurusu üzerine her ayın **ilk 5 iş günü** içinde düzenlenir (başvuru yoksa idare aynı ay içinde tek taraflı düzenleyebilir: `is_unilateral = true`). İmzalanıp idareye tesliminden itibaren en geç **30 gün** içinde onay, onaydan itibaren **30 gün** içinde tahakkuk, tahakkuktan itibaren sözleşmede aksi yoksa **15 gün** içinde ödeme süreleri ardışık izlenir (`approval_due_at`, `accrual_due_at`, `payment_due_at`).
  - **İhtirazi Kayıt ve İtiraz:** Geçici hakedişe veya imzadan sonra tahakkuka kadar yapılan düzeltmelere itirazlar ihtirazi kayıt ve dilekçe ile en geç kesin hesapların idareye teslim tarihine kadar (`has_reservation`, `reservation_petition_date`, `reservation_text`) kaydedilir.
  - **Madde 40 (Kesin Hesap ve Kesin Hakediş):** Geçici kabul sonrası kesin hesap hazırlanır; idarece incelemede yapılan değişikliklerin tebliğinden itibaren yüklenicinin itiraz süresi **15 gün** (`admin_change_notified_at` → `contractor_objection_deadline`); kesin hesap ve kesin kabul onaylarından sonuncusundan itibaren en çok **30 gün** içinde kesin hakediş düzenlenir (`final_hakedis_due_at`).
- **Özel Sözleşmeler:** Süreler, avans/teminat matrahı, fiyat farkı ve ceza kesintileri tamamen `erp_contracts` ve `contract_deductions` kayıtlarından okunur.

---

## 6. Değişmez Kurallar (Invariants) ve Zorlama Katmanı

| # | Değişmez Kural | Zorlama Katmanı | Mekanizma |
| --- | --- | --- | --- |
| 1 | Onaysız metraj hakedişe girmez | **DB + Servis** | Servis filtresi + DB trigger: `green_book_entries` yalnızca `approval_status = 'onaylandi'` metrajları bağlar. |
| 2 | Aynı metraj iki kez hakedişe alınmaz (`poz + mahal + ölçü satırı`) | **DB** | `UQ(contract_id, contract_position_id, space_id, measurement_line_key)` WHERE `NOT is_cancelled` + tek seferlik yeşil defter kilidi. |
| 3 | Tahakkuk etmiş hakediş değişmez; düzeltme sonraki hakedişte yapılır | **DB** | `hakedis_reports`, `hakedis_lines`, `hakedis_deduction_lines`, `green_book_entries` üzerinde `status IN ('tahakkuk','odendi')` iken `UPDATE/DELETE` reddeden trigger. |
| 4 | Parametre değişikliği geçmişi etkilemez | **DB + Servis** | Tarih aralıklı `tax_deduction_parameters` + hakediş onayında `parameter_snapshot` ve `hakedis_deduction_lines` kopyası saklanır. |
| 5 | Miktar aşımı onay ister | **DB + Servis** | `cumulative_qty > contract_qty * (1 + overrun_limit_pct/100)` ise yeşil defter `overrun_approved_by` veya onaylı `contract_amendments` olmadan kilitlenemez. |
| 6 | Eşzamanlı onay çift kayıt üretmez | **DB** | RPC içinde `SELECT ... FOR UPDATE` satır kilidi + `UQ(contract_id, period_index, hakedis_type)` + `UQ(company_id, idempotency_key)`. |
| 7 | Silme yerine iptal | **DB + Servis** | Ana zincir tablolarında `DELETE` RLS/trigger ile engellenir; yalnızca `is_cancelled = true` + `cancel_reason` + `audit_logs` kaydı. |

---

## 7. Temsili Örnek Hesap
**Senaryo:** Kamu, birim fiyatlı, yıllara yaygın (`is_multi_year = true`), belirlenmiş alıcı, 2. Geçici Hakediş. Önceki kümülatif imalat: `2.000.000,00 TL`; kalan avans: `250.000,00 TL`.

| Adım | Kalem | Hesap | Tutar (TL) |
| --- | --- | --- | ---: |
| 1 | Bu dönem yeşil defter imalatı (`I`) | Kümülatif `3.000.000,00 - 2.000.000,00` | `1.000.000,00` |
| 2 | Onaylı fiyat farkı (`FF`) | `contract_price_adjustments` | `50.000,00` |
| 3 | KDV hariç hakediş (`M_brut`) | `1.000.000,00 + 50.000,00` | `1.050.000,00` |
| 4 | KDV (`%20`) | `1.050.000,00 × 0,20` | `210.000,00` |
| 5 | KDV dahil toplam (`M_kdvli`) | `1.050.000,00 + 210.000,00` (`>= 12.000 TL`) | `1.260.000,00` |
| 6 | KDV tevkifatı (`4/10`) | `210.000,00 × 0,40` | `-84.000,00` |
| 7 | **Fatura ödenecek tutar (`F_net`)** | `1.260.000,00 - 84.000,00` | **`1.176.000,00`** |
| 8 | Stopaj (`%5`, `M_brut`) | `1.050.000,00 × 0,05` | `-52.500,00` |
| 9 | Damga vergisi (`‰9,48`, `M_brut`) | `1.050.000,00 × 0,00948` | `-9.954,00` |
| 10 | Avans mahsubu (`%10`, `I`) | `MIN(1.000.000,00 × 0,10, 250.000,00)` | `-100.000,00` |
| 11 | Nakit teminat (`%5`, `M_brut`) | `1.050.000,00 × 0,05` | `-52.500,00` |
| 12 | Diğer kesinti (malzeme mahsubu) | Onaylı kesinti satırı | `-10.000,00` |
| 13 | **Net Ödenecek Tutar (`NET`)** | `1.176.000,00 - 224.954,00` | **`951.046,00`** |

---

## 8. Kabul Testleri (Verilen / İşlem / Beklenen)
1. **Onaysız metraj engeli:** Verilen: `approval_status = 'taslak'` metraj satırı. İşlem: Yeşil deftere aktar. Beklenen: DB/servis hata döndürür, yeşil defter satırı oluşmaz.
2. **Çift metraj engeli:** Verilen: 1. hakedişte kilitlenmiş metraj satırı. İşlem: 2. hakedişe tekrar ekle. Beklenen: Benzersizlik/kilit hatası, kümülatif miktar değişmez.
3. **Eksik parametre (sıfır fallback):** Verilen: İlgili tarihte geçerli `kdv` veya `damga` parametresi yok. İşlem: Hakediş hesapla. Beklenen: `MISSING_TAX_PARAMETER` hatası, varsayılan oran kullanılmaz.
4. **Tevkifat alt sınırı (2026):** Verilen: Belirlenmiş alıcı, KDV dahil hakediş `11.500,00 TL`. İşlem: Hesapla. Beklenen: KDV tevkifatı `0,00 TL`.
5. **KDV mükellefi alıcı 5M TL eşiği:** Verilen: Özel sözleşme, KDV mükellefi alıcı, KDV dahil sözleşme bedeli `4.800.000,00 TL`, hakediş `500.000,00 TL`. İşlem: Hesapla. Beklenen: Tevkifat `0,00 TL`; bedel ek protokolle `5.200.000,00 TL` olunca `4/10` uygulanır.
6. **Parametre değişikliği geçmişi bozmaz:** Verilen: Tahakkuk etmiş 1. hakediş (`%5` stopaj). İşlem: Yeni tarihli `%7` stopaj parametresi ekle. Beklenen: 1. hakediş tutarı değişmez; yeni tarihli 2. hakediş `%7` kullanır.
7. **Tahakkuk sonrası değişmezlik:** Verilen: `status = 'tahakkuk'` hakediş. İşlem: `UPDATE hakedis_lines` veya `DELETE hakedis_reports`. Beklenen: DB trigger işlemi reddeder.
8. **Miktar aşımı onayı:** Verilen: Sözleşme miktarı `100 m³`, aşım eşiği `%0`, yeni kümülatif `115 m³`. İşlem: Yeşil defteri kilitle. Beklenen: Yetkili aşım onayı veya onaylı ek protokol yoksa reddedilir.
9. **Eşzamanlı onay idempotency:** Verilen: Aynı `hakedis_report_id` için 2 eşzamanlı onay isteği. İşlem: Paralel RPC çağrısı. Beklenen: Yalnızca 1 tahakkuk ve 1 fatura oluşur, ikincisi mevcut sonucu/çakışma kodunu döner.
10. **Avans bakiyesi tavanı:** Verilen: Kalan avans `40.000,00 TL`, oran `%10` (hesaplanan `100.000,00 TL`). İşlem: Hesapla. Beklenen: Avans mahsubu `40.000,00 TL` ile sınırlanır, `contract_advance_movements` mahsup satırı yazılır, kalan avans `0,00 TL` olur.
11. **Çoklu fatura ödeme dağıtımı:** Verilen: `300.000 TL` tahsilat; Fatura A (`200.000 TL`), Fatura B (`150.000 TL`). İşlem: A'ya `200.000`, B'ye `100.000` dağıt. Beklenen: A `odendi`, B `kismi_odendi` (`50.000 TL` açık); toplam dağıtım `300.000`'i aşarsa reddedilir.
12. **Taşeron poz miktar aşımı uyarısı:** Verilen: İşveren pozu `1.000 m²`, bağlı taşeron pozu kümülatif `1.080 m²`. İşlem: Taşeron yeşil defterini kaydet. Beklenen: İşveren pozunu aştığına dair uyarı üretilir ve yetkili onayı olmadan kilitlenmez.
13. **Devam eden iş açılış kümülatifi:** Verilen: Onaylı açılış bakiyesi (`prev_hakedis_count = 3`, Poz X `opening_cumulative_qty = 500 m³`, kalan avans `80.000 TL`). İşlem: Sistemdeki ilk hakedişi (4. Hakediş) aç. Beklenen: `prev_qty = 500`, kalan avans `80.000 TL` olarak başlar; tahakkuk sonrası açılış kaydı kilitlenir.
14. **TCMB tatil kuru, sabit kur ve kur farkı raporu:** Verilen: `USD` sözleşme (`forex_buying`), Pazar günü kesilen hakediş. İşlem: Kuru getir, onayla, ertesi hafta kur artınca rapor al. Beklenen: Cuma tarihli `published_date` gösterilerek kur alınır, onaylı hakedişte kur sabit kalır, raporda güncel TL değeri ve kur farkı ayrı gösterilir; çekim hatasında gerekçesiz manuel kur reddedilir.
