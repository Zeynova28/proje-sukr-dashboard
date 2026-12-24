# RaumOps ERP — Ortak Kavram ve Terim Sözlüğü (`docs/SOZLUK.md`)

> **Anlam Bütünlüğü Kuralı:** Aşağıdaki her kavram; **Ekran (UI)**, **API (JSON)**, **Veritabanı (SQL)** ve **Excel/PDF Çıktılarında** aynı anlam, aynı birim ve aynı formülle kullanılır. Eş anlamlı dağınık adlandırma yapılmaz.

---

## 1. Ana Zincir Kavramları

| Resmî Terim (UI / Çıktı) | Teknik Anahtar (API / DB) | Birim | Tanım | Formül / Kural | Tek Veri Kaynağı |
| --- | --- | --- | --- | --- | --- |
| **Sözleşme (Miktarı / Bedeli)** | `contract_qty` / `contract_amount` | Poz birimi / Para birimi | Sözleşmedeki güncel (ilk + onaylı ek protokol) iş miktarı veya tutarı | `ilk + SUM(onayli_ek_protokol)` | `erp_contracts`, `contract_positions` |
| **Önceki** | `prev_qty` / `prev_amount` / `amount_d` | Poz birimi / Para birimi | Bir önceki **onaylı** hakedişin kümülatif (toplam) miktarı veya tutarı (ilk hakedişte açılış kümülatifi veya `0`) | `prev_hakedis.cumulative` | Son onaylı `hakedis_reports` / `hakedis_lines` |
| **Bu Dönem** | `current_qty` / `current_amount` / `amount_e` | Poz birimi / Para birimi | İlgili dönemde gerçekleşen net miktar veya tutar (negatif düzeltmede eksi olabilir) | `toplam − önceki` | Kapalı `green_book_periods` (miktar) · Hesap (tutar) |
| **Toplam (Kümülatif)** | `cumulative_qty` / `cumulative_amount` / `amount_c` | Poz birimi / Para birimi | İşin başlangıcından ilgili dönem sonuna kadar birikimli gerçekleşme | Miktar: `önceki + bu_dönem`; Tutar: `ROUND(toplam_miktar × birim_fiyat, 2)` | `green_book_movements` (miktar) · Hesap (tutar) |
| **Kalan** | `remaining_qty` / `remaining_amount` | Poz birimi / Para birimi | Sözleşmeye göre henüz gerçekleşmemiş miktar veya tutar (aşım halinde negatif) | `sözleşme − toplam` | Hesap (türetilmiş) |
| **Miktar** | `quantity` (`NUMERIC(18,4)`) | Poz birimi (`m³`, `m²`, `mt`, `kg`, `ton`, `adet`) | Onaylı metrajdan kapalı Yeşil Defter'e aktarılmış imalat veya ihzarat ölçüsü | Birim bazlı `ROUND_HALF_UP` (`m²/m³/kg/ton: 3`, `adet/set: 0`) | **Yalnızca kapalı Yeşil Defter** (`green_book_movements`) |
| **Birim Fiyat** | `unit_price` (`NUMERIC(18,4)`) | Para birimi / Poz birimi | Sözleşmede sabitlenen poz birim fiyatı (kütüphane değişince değişmez) | Onaylı sözleşme poz kopyası / onaylı Yeni Birim Fiyat | **Yalnızca Sözleşme** (`contract_positions`) |
| **Tutar** | `amount` (`NUMERIC(18,2)`) | Para birimi (`TRY`, `USD`, `EUR`) | Birim fiyatlıda miktar × birim fiyat; götürüde pursantaj × sözleşme bedeli. **Elle girilemez.** | `ROUND(miktar × birim_fiyat, 2)` | Sunucu hesap motoru (`hakedisEngine`) |
| **Pursantaj** | `pursantaj_pct` (`NUMERIC(8,4)`) | `%` | Götürü bedel sözleşmelerde kalemin toplam bedel içindeki tamamlanma oranı | `0`–`100%` (toplam `%100`) | `contract_positions` + `green_book_movements` |
| **İhzarat** | `ihzarat_gelen`, `ihzarat_odenen`, `ihzarat_ise_giren`, `ihzarat_kalan` | Poz birimi / Para birimi | Şantiyeye teslim edilen ancak henüz imalata girmemiş malzeme; işe girince düşülür, iki kez ödenmez | `kalan = gelen − işe_giren`; net dönem ihzarat = `bu_dönem_ödenecek − işe_giren_mahsup` | `green_book_movements` (`ihzarat_*`) |

---

## 2. Arka Kapak (A–G), Tahakkuk, Kesinti ve Ödenecek

| Kod / Terim | Teknik Anahtar | Birim | Tanım | Formül |
| --- | --- | --- | --- | --- |
| **A — Sözleşme Fiyatlarıyla Yapılan İş** | `amount_a` | Para birimi | Yapılan işler listesi (Çarşaf) kümülatif tutarı + net ihzarat tutarı | `SUM(hakedis_lines.cumulative_amount) + ihzarat_net_cum` |
| **B — Fiyat Farkı** | `amount_b` | Para birimi | Kümülatif onaylı fiyat farkı (Adım 12'de endeks formülü; Adım 11'de satır yeri açık) | `contract_price_adjustments` toplamı |
| **C — Toplam Tutar (Kümülatif)** | `amount_c` | Para birimi | İşin başından beri toplam kümülatif hakediş tutarı | `A + B` |
| **D — Önceki Hakedişler Toplamı** | `amount_d` | Para birimi | Son onaylı hakedişin `C` değeri (ilk hakedişte açılış bakiyesi veya `0,00`) | `prev_hakedis.amount_c` |
| **E — Bu Dönem Hakediş Tutarı** | `amount_e` | Para birimi | Bu döneme ait KDV hariç brüt hakediş tutarı (negatif olabilir) | `C − D` |
| **F — KDV** | `amount_f` | Para birimi | Geçerlilik tarihli parametreden hesaplanan Katma Değer Vergisi | `ROUND(E × kdv_orani, 2)` |
| **G — Tahakkuk Tutarı** | `amount_g` | Para birimi | Bu dönem KDV dahil tahakkuk toplamı | `E + F` |
| **Kesinti (ve Mahsuplar)** | `total_deductions` (`hakedis_deduction_lines`) | Para birimi | Sıralı, parametreli satırlar: KDV tevkifatı, stopaj, damga, avans mahsubu, nakit teminat, revize fiyat kesintisi, ceza, diğer | `SUM(hakedis_deduction_lines.amount)` *(Adım 12'ye kadar net sonuç `TASLAK` etiketli)* |
| **Ödenecek (Net Ödenecek)** | `net_payable` | Para birimi | Tahakkuk tutarından tüm kesinti ve mahsuplar düşüldükten sonra ödenecek net tutar | `G − total_deductions` |
| **İhtirazi Kayıt** | `reservation_note` | Metin | Yüklenicinin hakedişe koyduğu hukuki itiraz/çekince şerhi | İsteğe bağlı; onay/kilit snapshot'ında saklanır |

---

## 3. Hakediş Durumları

| Durum (UI) | Teknik Değer | Anlamı & Kural |
| --- | --- | --- |
| **Taslak** | `taslak` | Kapalı Yeşil Defter döneminden üretilmiş, yeniden hesaplanabilir çalışma kaydı |
| **Kontrolde** | `kontrolde` | 4 mutabakat kapısından geçmiş, teknik/finansal inceleme bekleyen hakediş |
| **İade** | `iade` | Gerekçe yazılarak düzeltme için geri gönderilmiş hakediş |
| **Onaylı** | `onayli` | Miktar, fiyat, parametre ve Arka Kapak `locked_snapshot_json` ile kilitlenmiş; **değiştirilemez** |
| **Faturalandı** | `faturalandi` | Onaylı hakedişten idempotent fatura taslağı/kaydı üretilmiş durum (Adım 14 bağı) |
| **Ödendi** | `odendi` | Tahsilat/ödeme eşleşmesi tamamlanmış kesin kapalı durum (Adım 14 bağı) |
| **İptal** | `iptal` | Silme yerine gerekçeli iptal; onay/tahakkuk öncesi iptalde Yeşil Defter yetkili+gerekçeli geri açılabilir |
