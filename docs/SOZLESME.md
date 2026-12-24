# RaumOps ERP — Sözleşme Yönetimi Kullanım Akışı (Adım 6)

> **Kapsam:** Sözleşme kartı, ticari şartlar, ek protokoller, teminat/sigorta vade takibi, sürüm karşılaştırma ve durum akışı (`/sozlesme-yonetimi`, `/api/contracts`). Poz Kütüphanesi (Adım 7) ve Sözleşme Pozları (Adım 8) için bağlantı noktaları bırakılmıştır.

## 1. Sözleşme Oluşturma (4 Adımlı Sihirbaz)
1. **Temel & Taraflar:** Sözleşme no, ad, yön (`İşveren/Gelir` veya `Taşeron/Gider`), sektör (`Kamu/Özel`), fiyat türü (`Birim Fiyat/Götürü/Karma`) ve cari kart seçilir.
   - *Kamu seçilirse:* İhale ilan tarihi (`tender_announcement_date`) açılır; `01.09.2025` ve sonrası otomatik `rg_32971_2025_09` YİGŞ sürümüyle eşleşir.
   - *Taşeron seçilirse:* Bağlı işveren sözleşmesi (`subcontracted_from_contract_id`) seçilir.
2. **Ticari Şartlar & Döviz:** Bedel, para birimi (`TRY` varsayılan, `USD`/`EUR` opsiyonel), yer teslimi ve süre girilir; bitiş tarihi canlı hesaplanır.
   - *Döviz seçilirse:* **32 sayılı Karar istisna gerekçesi**, **TCMB kur türü** (varsayılan `forex_buying`) ve **kur tarihi kuralı** zorunlu açılır.
3. **Teminat & Sigorta:** Kesin/avans teminatları ve sigorta poliçeleri için tutar, kurum, vade ve kullanıcı ayarlı **"Kaç gün kala uyar?" (`remind_before_days`)** girilir.
4. **Kontrol & Kayıt:** Anlık doğrulama hatasızsa `taslak` olarak kaydedilir; benzer sözleşmeden tek tıkla kopyalama desteklenir.

## 2. Durum Akışı, Kilit ve Eşzamanlı Düzenleme
- **Durumlar:** `taslak` → `onayda` → `yururlukte` → `askida` / `tamamlandi` / `feshedildi` (`iptal` yalnızca yürürlük öncesi).
- **Kilit:** `yururlukte` durumundaki sözleşme doğrudan düzenlenemez (ekran salt okunur açılır).
- **Kritik Geçiş Yetkisi:** `askida` ve `feshedildi` geçişleri yalnızca `patron` veya `sistem_yoneticisi` tarafından zorunlu gerekçe ile yapılır ve `audit_logs`'a yazılır.
- **Eşzamanlı Düzenleme Koruması:** `row_version` uyuşmazlığında sunucu `409 Conflict` döner.

## 3. Ek Protokoller ve Sürüm Karşılaştırma
- İlk sözleşme (`v1`) korunur. Güncel bedel = `ilk bedel + onaylı ek protokol bedel farkları`; güncel bitiş = `ilk bitiş + onaylı süre uzatımları`.
- **Tek Bakışta Özet Sayfa:** Güncel bedel, kalan gün, yaklaşan teminat/sigorta vadeleri, bekleyen onaylar, sıradaki işlem ve yan yana **İlk Hal (v1) vs Güncel** karşılaştırma tablosu tek ekranda gösterilir.

## 4. Keşif Cetveli, İlave/Eksilen İş ve 4735/YİGŞ Sınır Kontrolü (Adım 8)
- **Kütüphane Snapshot:** Seçilen pozun tanım, birim, fiyat ve kaynak dönemi sözleşmeye kopyalanır; kütüphane güncellenince sözleşme pozu değişmez. Sözleşme fiyatı kütüphaneden farklıysa fark + gerekçe zorunludur.
- **Onay Kapısı:** Keşif toplamı sözleşme bedeliyle (`±0,01 TL`) ve götürü bedelde pursantaj toplamı `%100` ile tutmuyorsa "Onaya Gönder" engellenir.
- **5 Sütunlu Poz Defteri:** `İlk | Değişiklik | Güncel | Gerçekleşen | Kalan`; onaylı değişiklikler ek protokole bağlanır, ilk cetvel değişmez.
- **Sınır Motoru (4735 md.24 & YİGŞ md.21–22 — `DOĞRULANMADI/Parametrik`):**
  - Doğrudan `mevzuat.gov.tr` birebir fıkra metnine erişilemediğinden oranlar DB parametresi olarak saklanır: kamu götürü `%10`, birim fiyat `%20` (yetkili kararla `%40`), karmada kısım bazlı; özelde sözleşme maddesi geçerlidir.
  - Sınırın `%80`'ine ulaşınca sarı uyarı, aşımında yetkili gerekçesi olmadan engel; onaylı iş artışı üzerinden **ek kesin teminat (`%6` parametrik)** ve kamu `%80` altı iş eksilişinde **`%5` tazminat** uyarısı hesaplanır.
- **Taşeron Kârlılık & Gizlilik:** İç ekip işveren vs taşeron birim fiyat kârlılığını ve miktar aşımını görür; `taseron` rolünde işveren fiyatları sunucudan tamamen çıkarılır.
