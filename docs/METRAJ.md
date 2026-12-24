# RaumOps ERP — Adım 9: Metraj ve Ataşman (Plan ve Teknik Doküman)

> **Durum:** Parça **9A (Plan)** ve **9B (Hesap Motoru & Testler)** tamamlandı — **9C (Metraj Masası & Mobil Saha Girişi)** için **`ONAY`** bekleniyor.
> **Parçalar:** `9A Plan` (tamam) → `9B Hesap Motoru & Testler` (tamam) → `9C Metraj Masası & Mobil Saha Girişi` (sırada) → `9D Ataşman, Onay, PDF/Excel & Yeşil Defter Arayüzü`.
> **Kapsam Dışı (Sonra):** PDF üzerinde ölçüm, DWG/IFC aktarımı.

---

## 1. Amaç ve Uçtan Uca İzlenebilirlik (≤ 4 Tık)
Her hakediş miktarı tek zincir üzerinden geriye izlenir:
1. **Hakediş Satırı** (`hakedis_lines`) → *Tık 1*
2. **Yeşil Defter Dönem Özeti** (`green_book_entries`) → *Tık 2*
3. **Ataşman / Mahal Bazlı Metraj Grubu** (`metraj_atasman`) → *Tık 3*
4. **Ölçü Satırı + Fotoğraf + Çizim Revizyonu + Onay Kaydı** (`hakedis_metraj_rows`) → *Tık 4*

Kesin hesap (`contract_final_accounts`), geçici hakedişle aynı `hakedis_metraj_rows.id`, `atasman_id` ve `green_book_entry_id` anahtarlarını kullanır (`is_final_account_verified`, `supersedes_row_id`).

---

## 2. Veri Modeli Farkı (Mevcut `028` / `VERI_MODELI.md` → Hedef `029`)

| Tablo | Durum | Mevcut Durum | 9B'de Eklenecek Farklar |
| --- | :---: | --- | --- |
| `hakedis_metraj_rows` | `DEĞİŞTİR` | `company_id`, `contract_id`, `contract_position_id`, `space_id`, `atasman_id`, `measurement_line_key`, `computed_qty`, `is_deduction`, `is_cancelled`, `UQ(contract, poz, space, line_key)` | `row_kind` (`olcu\|minha\|ara_toplam\|bolum\|aciklama`), `entry_kind` (`imalat\|ihzarat`), `discipline_code`, `formula_expr` (güvenli AST, `eval` yok), `unit_weight NUMERIC(14,6)`, `unit_weight_table_id`, `waste_rate NUMERIC(6,4)` (poz/sözleşmeden, uydurma yok), `drawing_id`, `drawing_revision`, `photo_attachment_ids JSONB`, `supersedes_row_id UUID` (onaylı düzeltme zinciri), `client_sync_id TEXT` (çevrimdışı idempotency), `row_version INT`, `approval_status` (`taslak\|kontrol\|onaylandi\|iade\|hakediste\|iptal`) |
| `metraj_atasman` | `DEĞİŞTİR` | Başlık, `space_id`, `atasman_no`, `status` | `atasman_kind` (`imalat\|ihzarat\|kesin_hesap`), `drawing_id`, `drawing_revision`, `photo_urls JSONB`, `submitted_at`, `checked_by`, `checked_at`, `return_reason`, `locked_in_hakedis_id` |
| `metraj_links` (Köprülü Metraj) | `YENİ` | Yok | `id`, `company_id`, `source_row_id`, `target_row_id`, `multiplier NUMERIC(14,6)` (örn. kalıp alanından beton/sıva türetme), `formula_override`, `is_active`, `UNIQUE(source_row_id, target_row_id)`, `CHECK(source_row_id <> target_row_id)` + DAG döngü kontrolü. Kaynak değişince yalnızca `taslak` hedefler güncellenir; `onaylandi`/`hakediste` hedefler **değişmez**, revizyon uyarısı üretir. |
| `metraj_discipline_templates` | `YENİ` | Yok | 12 disiplin şablonu (`kazi_dolgu`, `beton`, `kalip`, `donati`, `celik_profil`, `duvar_siva_boya`, `yalitim_cati_cephe`, `kaplama_dograma`, `mekanik`, `elektrik`, `ozel_isler`, `peyzaj_altyapi`); düzenlenebilir kolon şeması, varsayılan formül, düşüm/fire kural referansı, ön koşul disiplin (`prerequisite_discipline`) ve mahal tipi eşlemesi. |
| `space_type_templates` | `YENİ` | Yok | Mahal tipine göre (örn. `islak_hacim`, `salon`, `koridor`, `cephe`) standart poz/ölçüm şablonu; kat/mahal/yüzey kopyalama için şablon deposu. |
| `unit_weight_tables` | `YENİ` | Yok | Donatı (Ø8–Ø32 TS 708), çelik profil (IPE/HEA/HEB/UPN/NPİ — TS EN 10365), sac/boru birim ağırlık parametreleri; her satırda `standard_source` ve `valid_from` zorunlu (koda gömülü sabit yok). |
| `project_drawings` | `YENİ` | Yok | `drawing_no`, `title`, `discipline_code`, `current_revision`, `revised_at`, `file_attachment_id`. Revizyon artınca eski revizyona bağlı metraj satırlarında `drawing_revision_outdated` uyarısı açılır. |

---

## 3. Hesap Motoru Tasarımı (9B)
- **Güvenli Formül Ayrıştırıcı:** Recursive-descent / Shunting-Yard AST ayrıştırıcı (`eval` / `Function` **YASAK**). Desteklenenler: `+ - * / ( )`, değişkenler (`benzer`, `adet`, `boy`, `en`, `yukseklik`, `birim_agirlik`, `cap`, `pi`), güvenli fonksiyonlar (`min`, `max`, `abs`, `round`, `sqrt`). Ondalık hassasiyet: ara hesapta tam ölçekli integer/Decimal aritmetik (`1e-6`), satır çıktısı `4` ondalık (`roundQty`), tutar `2` ondalık (`roundMoney`).
- **Satır Tipleri:** `olcu` (+), `minha` (-), `ara_toplam` (son bölüm/ara toplamdan bu yana toplam), `bolum` (başlık/gruplama), `aciklama` (0 miktar, teknik not).
- **Köprülü Metraj (DAG):** Graf topolojik sıralaması + DFS döngü engeli. Kaynak değiştiğinde `taslak` hedefler otomatik yeniden hesaplanır; `onaylandi` veya `hakediste` hedefler dokunulmaz, kullanıcıya "Kaynak değişti — yeni düzeltme kaydı açın" uyarısı düşer.
- **Düşüm ve Fire Kuralı:** Boşluk düşümü (örn. pencere/kapı < X m² düşülmez) veya fire oranı yalnızca ilgili poz tarifinden veya sözleşme kuralından okunur; tanımlı değilse `0` (varsayım/uydurma yok).
- **İhzarat Ayrımı:** `entry_kind = 'ihzarat'` satırları imalat toplamına karışmaz; ayrı ihzarat sütunu/sekmesinde izlenir.

---

## 4. Ekran Taslakları (9C & 9D — `docs/KURALLAR.md` 9/9 Uyumlu)

### A) Metraj Masası (9C — Masaüstü, Excel Benzeri)
- **Sol Ağaç:** `Proje > Blok > Kat > Mahal > Poz` (filtre + tamamlanma rozeti + "Kat/Mahal/Yüzey Kopyala" + "Mahal Tipi Şablonu Uygula").
- **Üst Şerit:** Disiplin sekmesi, `İmalat | İhzarat` filtresi, canlı toplam (Sözleşme Miktarı | Önceki | Bu Dönem | Kalan | Aşım Uyarısı), `Çizim Revizyon Uyarıları` rozeti, `Excel'den Yapıştır (TSV)`, `Geri Al (Undo)`, `Taslak Kaydedildi` göstergesi.
- **Ana Izgara:** Klavye navigasyonu (`Tab/Enter/Oklar`), satır tipi (`Ölçü / Minha / Ara Toplam / Bölüm / Açıklama`), `Benzer | Boy | En | Yükseklik | Birim Ağırlık | Formül | Miktar (canlı) | Çizim & Rev | Foto | Durum`.
  - Köprülü satırda zincir ikonu + kaynak önizlemesi.
  - Onaylı/hakedişte satır kilitli (salt okunur) + "Düzeltme Kaydı Aç" aksiyonu.
  - Mükerrer (`poz + mahal + ölçü satırı`) ve sözleşme aşımı satır yanında çözüm önerisiyle anlık uyarı.

### B) Telefonda Saha Girişi (9C — Hedef `< 1 dk`)
- Tek el kullanımına uygun 3 adımlı hızlı akış: **1) Mahal + Poz seç** (son kullanılanlar üstte) → **2) Disiplin şablonu ölçüleri + Minha/Fotoğraf çek** (kamera doğrudan açılır) → **3) Kaydet / Çevrimdışı Kuyruğa Al**.
- **Çevrimdışı Taslak & Çakışma Yönetimi:** `IndexedDB` taslak kuyruğu + `client_sync_id`. Bağlantı gelince sunucu `row_version` kontrol eder; çakışma varsa sessizce ezmez, yan yana fark ekranı ("Benim saha kaydım" vs "Sunucudaki güncel kayıt") açar.

### C) Ataşman, Onay, Çıktı ve Yeşil Defter Arayüzü (9D)
- **Ataşman Paketleyici:** Seçili onaylı/kontrol metraj satırlarını mahal + fotoğraf + çizim revizyonuyla ataşmana bağlar.
- **Onay Akışı:** `Taslak > Kontrol (Saha Müh./Hakediş Sor.) > Onay/İade (Proje Müd., gerekçe zorunlu) > Hakedişte`.
- **Çıktılar:** Resmî şablonlu **Excel (.xlsx)** ve **PDF** metraj cetveli + fotoğraflı ataşman çıktısı.
- **Yeşil Defter Arayüzü:** Yalnızca onaylı ve henüz aktarılmamış metrajları tek seferde yeşil deftere aktarır (`green_book_entry_id` kilidi); hakediş satırından ölçü satırına ≤ 4 tıkla iniş sağlar.

---

## 5. Parça Planı ve Kabul Kriterleri

| Parça | Kapsam | Kabul / Ölçüm Hedefi |
| :---: | --- | --- |
| **9A** | Plan, veri modeli farkı, ekran taslakları, ≤5 soru + gerçek örnek talebi | **Tamamlandı** |
| **9B** | `029` migration (test DB), güvenli formül motoru (`eval` yok), köprülü metraj DAG, TS 708/TS EN 10365 birim ağırlık parametreleri, 12 disiplin (ilk 3 detaylı: Beton, Kalıp, Donatı), testler | **Tamamlandı:** Elle hesaplı 3 mühendislik örneğinde %100 uyum; **5.000 satırda toplam ~40 ms** (`< 1 sn`); `TEST_DB_029_PASSED` (izole test DB). *Not: Kullanıcının gerçek şantiye metraj/ataşman örneği henüz paylaşılmadığı için gerçek dosya uyumu henüz ölçülmedi.* |
| **9C** | Metraj Masası (klavye, TSV yapıştırma, toplu düzenleme, undo, mahal kopyalama, çizim revizyon uyarısı) + Mobil Saha Girişi + Çevrimdışı IndexedDB çakışma çözücü | Telefonda ölçü kaydı **< 1 dk** (kronometreli/E2E ölçüm); **çevrimdışı kayıt kaybı yok** |
| **9D** | Ataşman paketleme, 4 aşamalı onay, PDF/Excel çıktısı, Yeşil Defter aktarım arayüzü | Hakedişten ölçü satırına **≤ 4 tık**; mükerrer aktarım `0` |
