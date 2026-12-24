# RaumOps ERP — Dış Veri Kaynakları ve Sağlayıcı Bağlayıcıları (Adım 5)

> **Güvenlik İlkesi:** Tüm dış veri anahtarları yalnızca sunucu ortam değişkenlerinde (`process.env`) tutulur. CAPTCHA aşma veya ekran kazıma yapılmaz. Gelen veri her zaman **önizleme** olarak gösterilir; kullanıcı onaylamadan mevcut kaydın üzerine yazılmaz.

| Sağlayıcı Kodu | Kapsam | Maliyet | Şartlar & Limit | Ortam Değişkeni | Mevcut Durum |
| --- | --- | --- | --- | --- | --- |
| `tcmb_evds` | TCMB EVDS 3 (`evds3.tcmb.gov.tr`) — Kur & TÜİK/Yİ-ÜFE endeks | Ücretsiz | Ücretsiz üyelik; anahtar `key` HTTP başlığında gönderilir. 6 saat TTL önbellek, 200/gün yerel kota. | `TCMB_EVDS_API_KEY` | Anahtar yoksa **Bağlı değil (Test Önizleme)** |
| `gib_efatura` | Özel Entegratör VKN/TCKN e-Fatura mükellefiyet & unvan | Entegratör sözleşmesine bağlı | Yetkili entegratör REST API, 24 saat önbellek, 500/gün yerel kota. | `EFATURA_API_URL`, `EFATURA_API_KEY` | Anahtar yoksa **Bağlı değil (Test Önizleme)** |
| `taxpayer_detail` | Yetkili ticari mükellef detay servisi (vergi dairesi/durum) | Ticari ücretli API | Sözleşme gerekir; KVKK gereği asgari alan çekilir. 24 saat önbellek, 200/gün kota. | `TAXPAYER_API_URL`, `TAXPAYER_API_KEY` | Anahtar yoksa **Bağlı değil (Test Önizleme)** |
| `tr_provinces` | Türkiye İl / İlçe listesi | Ücretsiz | Yerel sürümlemeli veri seti; sıfır limit, çevrimdışı çalışır. | Gerekmez | **Bağlı (Yerel)** |
| `osm_nominatim` | OpenStreetMap Nominatim (Adres → Koordinat) | Ücretsiz | 1 istek/sn, özel `User-Agent`, ODbL atıf, 7 gün önbellek; toplu sorgu yasak. | `OSM_NOMINATIM_ENABLED=true` | Varsayılan **Bağlı değil (Test Önizleme)**; elle koordinat her zaman açık |

## Ortak Bağlayıcı Korumaları (`dashboard/src/lib/dataProviders.ts`)
- **Zaman Aşımı & Yeniden Deneme:** `6000 ms` timeout, en fazla `1` yeniden deneme (`5xx` / ağ hatasında).
- **Önbellek & Kota:** Sağlayıcı bazlı TTL önbellek ve günlük kota sayacı (`kota_doldu` durumunda elle girişe düşer).
- **Hassas Alan Maskeleme:** TCKN ve IBAN varsayılan maskeli gösterilir; açma yalnızca `sistem_yoneticisi`, `patron`, `muhasebe` rollerine açıktır ve `audit_logs`'a kaydedilir.
