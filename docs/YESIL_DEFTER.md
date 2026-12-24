# RaumOps ERP — Adım 10: Yeşil Defter (Plan ve Teknik Doküman)

> **Durum:** **Adım 10 (10A + 10B + 10C + 10D) TAMAMLANDI** — Adım 11A (Hakediş Hesabı Planı) için ön koşul (`metraj > yeşil defter` uçtan uca test) geçti; **`ONAY`** bekleniyor.
> **Parçalar:** `10A Plan` [x] → `10B Kayıt Motoru & Testler` [x] → `10C Dinamik Ekranlar` [x] → `10D Dönem Kapatma, Kanıt/Çıktı & Uçtan Uca Test` [x].
> **Dal:** `feat/step-10-yesil-defter` | Canlı veritabanına dokunulmadı (`033` ve `034` yalnızca izole test DB'de doğrulandı).

---

## 1. Ön Koşul ve Mevcut Durum Denetimi
- **Ön Koşul Zinciri (`Proje > Sözleşme > Poz > Mahal > Metraj > Onay`):** Ara Adım 9.5'te gerçek veritabanına bağlandı (`/zincir`, `/sozlesme-yonetimi`, `/api/contracts`, `/api/contracts/positions`, `/api/spaces`, `/api/metraj`). İzole test DB üzerinde uçtan uca kalıcılık doğrulandı (`E2E_CHAIN_9_5_VERIFIED_AND_ROLLED_BACK`, `TSC_EXIT=0 | BUILD_EXIT=0 | TEST_EXIT=0`).
  - *Dürüst Not:* Chrome `DevToolsActivePort` kapalı olduğu için canlı tarayıcı ekran görüntüsü henüz alınmadı (10D'de tarayıcı bağlantısı açıldığında alınacaktır).
- **Mevcut Yeşil Defter Durumu:** Veritabanında henüz `green_book_*` tablosu, servis motoru, API ucu veya ekranı yoktur; yalnızca `docs/VERI_MODELI.md` taslağı ve `hakedis_metraj_rows.green_book_entry_id` referans hazırlığı mevcuttur.
- **Mevzuat Durumu:** Kamu profili için **YİGŞ md. 39 resmî metni: `DOĞRULANMADI`** (KAMU kural profili kullanıcı onayı gelene kadar kilitli kalır; ÖZEL profilde sözleşme kuralları geçerlidir).

---

## 2. Veri Modeli Planı (10B — Migration `033`, Yalnızca Test DB)

| Tablo | Amaç | Temel Alanlar | Kısıtlar & Değişmezler |
| --- | --- | --- | --- |
| `green_book_periods` | Sözleşme ve taraf bazlı dönem başlığı | `id`, `company_id`, `project_id`, `contract_id`, `period_no`, `period_label`, `ledger_direction` (`isveren\|taseron`), `status` (`acik\|kontrolde\|onayli\|hakediste\|kilitli`), `hakedis_report_id`, `locked_at`, `locked_by`, `reopen_reason`, `reopened_by`, `reopened_at` | `UNIQUE(contract_id, period_no, ledger_direction)`; `UNIQUE(hakedis_report_id) WHERE hakedis_report_id IS NOT NULL` (aynı dönem iki hakedişe bağlanamaz) |
| `green_book_movements` | Onaylı metrajdan gelen değişmez hareket defteri (elle miktar girişi YOK) | `id`, `company_id`, `project_id`, `contract_id`, `period_id`, `contract_position_id`, `space_id`, `metraj_row_id`, `atasman_id`, `movement_kind` (`imalat\|ihzarat_gelen\|ihzarat_odenen\|ihzarat_ise_giren\|duzeltme`), `quantity NUMERIC(18,4)`, `pursantaj_pct NUMERIC(8,4)`, `unit`, `effective_date`, `approved_by`, `reason`, `is_reversed`, `created_at` | **Çift Aktarım Kilidi:** `UNIQUE(metraj_row_id) WHERE metraj_row_id IS NOT NULL AND NOT is_reversed`; **Kapalı Dönem Kilidi (Trigger):** `period.status IN ('onayli','hakediste','kilitli')` iken `INSERT/UPDATE/DELETE` reddedilir; düzeltme yalnızca açık döneme `+/-` `duzeltme` hareketiyle yapılır |

- **Birim Bazında Ondalık Yuvarlama:** `adet/set/kontrol` → `0` ondalık (veya `2`), `m²/m³/mt` → `3` ondalık (örn. `75,500`), `kg/ton` → `3` ondalık (birim sözlüğü parametresi, ondalık tip `NUMERIC(18,4)`).
- **Adım 11 (Hakediş) Tek Veri Arayüzü:** Yalnızca `onayli`/`kilitli` dönemden deterministik `getClosedGreenBookSnapshot(periodId)` çıktısı üretir: `poz`, `önceki`, `bu dönem`, `toplam`, `ihzarat (gelen, ödenen, işe giren, kalan)`.

---

## 3. Durum Akışı ve İptal Geri Dönüşü
`acik` → `kontrolde` → `onayli` → `hakediste` → `kilitli`
- **Hakediş İptalinde Geri Dönüş:** Yalnızca yetkili rol (`proje_muduru` / `patron` / `sistem_yoneticisi`), en az 5 karakterli gerekçe (`reopen_reason`) ve zorunlu `audit_logs` kaydıyla `hakediste → onayli` (veya yeni açık döneme düzeltme) yapılır.

---

## 4. Ekran Taslağı (10C — `docs/KURALLAR.md` Uyumlu)
- **Üst Sabit Bağlam:** `Proje` + `Sözleşme` (İşveren/Taşeron rozetli) + `Dönem` seçicisi tüm sekmelerde korunur.
- **5 Sekme:**
  1. **Poz İcmali:** Sütunlar `Poz | Tanım | Birim | Sözleşme | Önceki | Bu Dönem | Toplam | Kalan | % | Uyarı` (sabit başlık, arama, iş grubu filtresi, grup toplamı, klavye, mobil kart görünümü).
  2. **Mahal:** Mahal bazlı onaylı miktar dağılımı.
  3. **İhzarat:** `Gelen | Ödenen | İşe Giren | Kalan` ayrı izleme tablosu.
  4. **Bekleyen Metraj:** Onaylanmış ama henüz Yeşil Defter'e aktarılmamış metraj satırları (tek tıkla döneme aktar; onay gelince sayfa yenilemeden güncellenir).
  5. **Geçmiş:** Tüm dönem hareketleri, `+/-` düzeltmeler ve durum değişiklikleri.
- **Satır Detay Yan Paneli:** Bir poz satırına tıklandığında kaynak metraj satırları → bağlı ataşman → saha fotoğrafları açılır; **"Metraja Git"** butonu URL filtre parametresiyle Metraj'a gider ve aynı filtreyle geri döner.
- **Boş Ekran & Çıktılar:** Boş dönemde *"Onaylı Metrajları Aktar"* veya *"Metraj Girişine Git"* düğmesi; **Excel (.xlsx/.csv)** ve **PDF** çıktısı (10D).

---

## 5. Kabul Ölçütleri (10B–10D)
- **Temel Hesap Örneği:** Sözleşme `500`, Önceki `180`, Bu dönem `75,500` → Toplam `255,500`, Kalan `244,500`, `%51,1`.
- **Değişmezler:** Onaysız metraj aktarılamaz; aynı metraj iki kez aktarılamaz (DB unique + eşzamanlı aktarım testi); kapalı dönem değiştirilemez; açık döneme `+/-` düzeltme çalışır; miktar aşımı uyarısı; yetki ve işveren/taşeron ayrımı; **5.000 hareket satırında icmal < 1 sn**.
