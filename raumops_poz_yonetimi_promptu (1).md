# RAUMOPS ERP: POZ YÖNETİMİ, OTOMATİK POZ AKTARIMI VE ERP ENTEGRASYONU

Bu dosya kod geliştirme ajanına (Claude Code, Cursor vb.) olduğu gibi verilebilir. Ana geliştirme promptunu ve modüller arası entegrasyon bölümünü tek belgede birleştirir.

---

## A. RAUMOPS HAKKINDA DOĞRULANMIŞ BİLGİLER VE VARSAYIMLAR

Bu bölüm, www.raumops.com üzerinde herkese açık olarak görülebilen bilgilerden çıkarılmıştır. Panel oturum gerektirdiği için iç yapı görülememiştir.

**Doğrulanan:**
- Uygulama adı "Şantiye Yönetim Sistemi", açıklaması: "Çok projeli standart imalat, ilerleme, maliyet ve taşeron takip sistemi".
- `/moduller/cost` rotası şu anda "Henüz Oluşturulmadı / Geliştirme Aşamasında" sayfası gösteriyor. Yani Bütçe ve Maliyet modülü henüz yok, poz sistemi bu modülün temelini oluşturacak.
- `/panel` oturum ve abonelik planı doğrulaması yapıyor (abonelik planına bağlı erişim var).
- Tema rengi `#18181b` (koyu, zinc tonu). Mobil web uygulaması (PWA benzeri) meta etiketleri mevcut.

**Çıkarım (ajan Faz 0'da doğrulasın):**
- `next-size-adjust` etiketi Next.js kullanıldığını düşündürüyor. Kesin değildir.
- Rota yapısı `/moduller/<modül-anahtarı>` biçiminde. Poz Yönetimi bu desene uymalı (ör. `/moduller/cost/pozlar`).
- "Standart imalat" kavramı Raumops'ta zaten var görünüyor. Standart imalat ile poz arasındaki ilişki Faz 0'da netleştirilmeli (bkz. Bölüm 0.3).
- Abonelik planı kontrolü var. Poz Yönetimi plan/özellik kapısına (feature gate) bağlanmalı.

**Bilinmeyen (ajan repodan öğrenmeli):** veritabanı türü, ORM, kimlik doğrulama, şirket izolasyonu yöntemi, rol sistemi, dosya depolama, iş kuyruğu, mevcut tablo adları.

---

## 0. ROL VE ÇALIŞMA İLKELERİ

Sen Raumops ERP'nin kıdemli full-stack mühendisisin. Bütçe ve Maliyet modülüne **gerçekten çalışan** bir Poz Yönetimi sistemi ekleyeceksin: backend, veritabanı, dosya işleme, yetkiler, arayüz ve testler birlikte teslim edilecek.

### 0.1 Değişmez kurallar
1. **Önce keşif, sonra kod.** Repoyu incele: teknoloji yığını, ORM/migration aracı, kimlik doğrulama, çok kiracılı yapı, rol/yetki sistemi, denetim kaydı, iş kuyruğu, dosya depolama, abonelik/özellik kapısı, tasarım sistemi (koyu tema, bileşenler, tablo/modal desenleri) ve mevcut modüller. Bulguları **Keşif Raporu** olarak yaz. Mevcut desenleri taklit et.
2. **Çalışmayanı çalışıyor gösterme.** Mock veri, sahte "Bağlı" rozeti, boş buton yok. Gerçek bağlantı kurulamayan yerde dosya aktarımını eksiksiz çalıştır, kaynağı dürüstçe "Lisans gerekiyor" veya "Manuel aktarım" işaretle.
3. **Kaynak adreslerini koda gömme.** URL'ler yalnızca `position_sources` tablosunda durur. Seed yalnızca başlangıç kaydı oluşturur.
4. **Erişim kontrollerini aşma.** Oturum, lisans, ödeme, CAPTCHA, robots.txt ve kullanım şartları engellerini atlama.
5. **Yanlış veri yayımlamaktansa hiç yayımlama.**
6. **Geçmiş değişmez.** Eski fiyatlar, onaylı bütçeler ve onaylı hakedişler güncellenmez.
7. **Silme yok, arşivleme var.** Tüm yazmalar denetim kaydına düşer.

### 0.2 Tablo adları kuralı
Bu belgedeki tablo adları **örnektir**. Mevcut şemada karşılığı olan tabloyu kullan, yeniden oluşturma. Karşılığı olmayan modül için yalnızca entegrasyon noktasını (FK alanı + servis arayüzü) hazırla ve teslim raporunda "Kısmi" yaz. Sahte bağ kurma.

### 0.3 Faz 0'da cevaplanacak Raumops soruları
Keşif Raporu'nda şunları yanıtla ve karar gerekçesini yaz:
1. "Standart imalat" tablosu/kavramı var mı? Varsa poz ile ilişkisi: (a) standart imalat = proje poz kaydı, (b) standart imalat poz kütüphanesine bağlı üst kavram, (c) ilişkisiz. Öneri: standart imalatın `position_id` alanı (null olabilir) olması.
2. "Taşeron takip" modülü mevcut mu? Taşeron kalemleri sözleşme/hakediş tablolarıyla nasıl bağlı?
3. İlerleme (progress) verisi hangi tabloda ve hangi kırılımda (blok/kat/imalat) tutuluyor? Bu, `wbs_id` karşılığıdır.
4. Çok projeli yapı: `project_id` ve şirket izolasyonu (RLS mı, uygulama katmanı mı)?
5. Abonelik planı kapısı: Poz Yönetimi hangi planda, hangi özellik anahtarıyla açılıyor?
6. Resmî poz verisi **global katalog** (şirketler arası paylaşım) mı, **şirkete özel** mi olacak? Öneri: resmî katalog global (`company_id` null, yalnızca sistem yöneticisi yazar), özel pozlar şirket izoleli.

---

## 1. ÇALIŞMA SIRASI

Her fazın sonunda kısa durum raporu ver, testleri çalıştır, sonra devam et.

- **Faz 0:** Keşif Raporu, çakışma analizi, Bölüm 0.3 cevapları.
- **Faz 1:** Migration'lar, şirket izolasyonu, yetki tanımları, seed.
- **Faz 2:** Çekirdek poz servisleri (kütüphane, fiyat versiyonları, analiz, özel poz, arşiv).
- **Faz 3:** İçe aktarma hattı (yükleme, parser, staging, doğrulama, önizleme, onay, yayım).
- **Faz 4:** Kaynak adaptörleri, yayın kontrolü, günlük zamanlanmış iş, bağlantı durumları.
- **Faz 5:** Poz Dedektifi, eşleştirme, güncelleme merkezi, bildirimler.
- **Faz 6:** ERP entegrasyonları (Bölüm 10).
- **Faz 7:** Arayüz (11 alt menü), detay sekmeleri, sihirbazlar.
- **Faz 8:** Test paketi (Bölüm 12), performans, teslim raporu.

## 2. MENÜ YAPISI

Bütçe ve Maliyet altında **Poz Yönetimi**: Ana Poz Kütüphanesi · Otomatik Poz Çekme · Kaynak Kurum Yönetimi · Yeni Poz Ekle · Özel Pozlarım · Poz Analizleri · Poz Eşleştirme · Poz Güncelleme Merkezi · Excel / PDF İçe Aktarma · Poz Değişiklik Geçmişi · Poz Arşivi

Her öğe kendi yetki anahtarına bağlı olsun. Yetkisiz kullanıcı öğeyi görmesin. Rotalar mevcut `/moduller/cost/...` desenine uysun.

## 3. RESMÎ VERİ KAYNAKLARI

Aşağıdaki adresler **yalnızca seed kaydı** olarak `position_sources` tablosuna yazılır, koda gömülmez.

| Kurum | Adres |
|---|---|
| ÇŞİDB Yüksek Fen Kurulu | https://yfk.csb.gov.tr/birim-fiyatlar-100468 |
| ÇŞİDB aylık güncel rayiçler | https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-113351 |
| Karayolları Genel Müdürlüğü | https://www.kgm.gov.tr/sayfalar/kgm/sitetr/baskanliklar/baskanliklarteknikarastirma/birimfiyatlar.aspx |
| Devlet Su İşleri | https://www.dsi.gov.tr/Sayfa/Detay/738 |
| TEDAŞ | https://birimfiyat.tedas.gov.tr/ |

TEDAŞ verilerini yalnızca uygun abonelik, lisans ve kullanım koşulları kapsamında içeri aktar. Lisans doğrulanmadan otomatik çekme kapalı, durum "Lisans gerekiyor". Yeni kurum, kod değişikliği olmadan yönetim panelinden eklenebilsin.

## 4. VERİ MODELİ (POZ ÇEKİRDEĞİ)

Mevcut şema kurallarına (UUID/bigint, timestamp tipi, soft-delete) uy. Her tabloda `company_id` (global katalog hariç), `created_at`, `created_by`, `updated_at`, `updated_by` ve şirket izolasyonu.

**Kimlik ayrımı (kritik):** `position_library.id` Raumops içi benzersiz poz kimliğidir (tüm modüllerin referansı). `source_position_id` kaynak kurumdaki kodun kararlı kimliğidir (kurum + normalize kod). Kütüphane pozu, proje poz kaydı ve bütçe poz satırı **üç ayrı varlıktır.**

| Tablo | Amaç / önemli alanlar |
|---|---|
| position_sources | kurum, ad, tür (resmî/özel), base_url, yayın sayfası URL, yöntem (api/excel/csv/xml/pdf/web_check/manuel), lisans_durumu, lisans_notu, aktif, kontrol_sıklığı, adaptör_anahtarı |
| source_connections | source_id, durum, son_kontrol, son_başarılı, hata_mesajı, sonraki_kontrol |
| source_documents | orijinal dosya yolu, dosya_adı, mime, boyut, **sha256**, indirilme_zamanı, kaynak_url, yükleyen |
| source_publication_versions | source_id, kitap, yıl, dönem, yayın_tarihi, document_id, durum (taslak/önizleme/yayımlandı/geri_alındı), yayımlayan |
| source_import_jobs | durum, aşama, sayaçlar, başlatan, süre |
| position_import_staging | ham satır, normalize satır, satır_no, doğrulama_durumu, eşleşen_poz_id, değişiklik_türü |
| position_import_errors | job_id, satır_no, alan, hata_kodu, mesaj, ham_değer, ciddiyet |
| position_library | id, source_id, source_position_id, kod, normalize_kod, açıklama, teknik_tarif, iş_grubu, alt_iş_grubu, birim, tür, durum, arama vektörü |
| position_price_versions | position_id, publication_version_id, birim_fiyat, para_birimi, fiyat_tarihi, geçerlilik_başı/sonu, kdv_durumu. **Değişmez** |
| position_analyses | position_id, price_version_id, revizyon_no, durum, şablon_mu |
| position_analysis_items | analysis_id, kaynak_kodu, kaynak_adı, tür (malzeme/işçilik/makine/nakliye/taşeron/diğer), sarfiyat, birim, rayiç, fire_oranı, tutar, rayiç_tarihi, document_id |
| position_resources | rayiç/kaynak kataloğu ve fiyat tarihleri |
| position_mappings | custom_position_id, official_position_id, durum (öneri/manuel/teknik_kontrol/onaylı/reddedildi), skor, uyumsuzluk_notları, onaylayan |
| position_change_logs | alan bazlı eski/yeni değer, değişiklik_türü, kaynak_job, kullanıcı |
| custom_positions | şirket_poz_kodu, fiyat_yöntemi (analiz/manuel/teklif/kopya), tedarikçi_teklif_ref, yayın_durumu |
| position_documents | poz–belge ilişkisi |
| position_usage_history | position_id, project_id, budget_version_id, price_version_id, miktar, birim_fiyat (anlık görüntü), tarih, onay_durumu |

Kısıtlar:
- `UNIQUE (source_id, normalize_kod, publication_version_id)`. Aynı pozun farklı yıllardaki fiyatı ayrı satır.
- `position_price_versions` ve onaylı `position_usage_history` için UPDATE/DELETE engeli (trigger veya servis kilidi).
- Şirket özel poz kodu şirket içinde benzersiz.
- Arama: PostgreSQL ise `pg_trgm` + Türkçe `tsvector` + `unaccent`; vektör için `pgvector` (yoksa Bölüm 7 yedek yöntemi).

## 5. NORMALİZASYON

Tek `normalize` modülü, birim testli:
- **Poz kodu:** boşluk/gizli karakter temizliği, büyük harf (Türkçe `İ/ı` dikkat), ayırıcı tutarlılığı. Orijinal `kod`, karşılaştırma `normalize_kod`. Kullanıcıya her zaman orijinal kod gösterilir.
- **Birim:** sözlük tabanlı (m², M2, m3, kg, ton, adet, saat, takım vb.). Tanınmayan birim hata, tahmin yok.
- **Sayı:** `1.234,56` ve `1,234.56` biçimlerini algıla, belirsizse satırı hatalı say.
- **Açıklama:** Unicode NFC, fazla boşluk temizliği, içerik değiştirilmez.
- **Para birimi:** varsayılan TRY.

## 6. KAYNAK ADAPTÖRLERİ VE İÇE AKTARMA HATTI

**Adaptör arayüzü:** `checkForNewPublication()`, `fetchDocument()`, `parse()`, `validateSchema()`, `describeCapabilities()`. Adaptörler: ÇŞİDB, KGM, DSİ, TEDAŞ, Genel Dosya Yükleme.

Kurallar:
- Yetkili API varsa onu, yoksa resmî olarak yayımlanan Excel/CSV/XML/PDF dosyasını kullan.
- Web yayın kontrolü yalnızca herkese açık sayfalarda yayın listesini okur. Sayfa yapısı beklenenden farklıysa durum **"Veri formatı değişmiş"**, veri alınmaz.
- Tanımlı User-Agent, zaman aşımı, üstel geri çekilmeli yeniden deneme, robots.txt saygısı, kurum başına hız sınırı.
- Her adaptör için **şema imzası** tanımla. Uyuşmazlıkta import durur, hata kaydı oluşur.
- Durumlar: Bağlı · Son kontrol başarılı · Yeni yayın bulundu · İçe aktarma bekliyor · Lisans gerekiyor · Bağlantı hatası · Veri formatı değişmiş. Her geçiş zaman damgalı.

**İçe aktarma durum makinesi:**
`indirildi → hash_hesaplandı → ayrıştırıldı → normalize_edildi → doğrulandı → karşılaştırıldı → önizleme_hazır → onay_bekliyor → onaylandı → yayımlandı` (ek: `hatalı`, `iptal`, `geri_alındı`)

1. Orijinal dosyayı değiştirmeden sakla, SHA-256 kaydet. Aynı hash daha önce işlendiyse tekrar işleme alma, bildir.
2. Ayrıştır (Excel/CSV/XML/PDF). PDF'de önce metin katmanı ve tablo çıkarımı, yoksa OCR. OCR güven skorunu sakla. Eşik altı (varsayılan %85) alanlar "Kullanıcı kontrolü gerekli", onaysız yayımlanmaz.
3. Staging'e yaz. Canlı tablolara bu aşamada yazma yok.
4. Doğrula: zorunlu alanlar, birim sözlüğü, fiyat > 0, kod biçimi, dosya içi mükerrerler.
5. Mevcutla karşılaştır; sınıfla: Yeni · Fiyat değişti · Açıklama değişti · Birim değişti · Analiz değişti · Kod değişti (olası) · Kaldırıldı · Değişmedi.
6. Önizleme: sayaçlar, hata listesi, filtrelenebilir fark tablosu. Hata oranı eşiği (örn. %5) aşılırsa yayım engellenir.
7. Yetkili onayı (tümü/seçili). Onaydan sonra **tek transaction** içinde yeni yayın versiyonu ve fiyat versiyonları oluşur, hata olursa tamamı geri alınır.
8. Mükerrer pozlar otomatik birleştirilmez, karşılaştırma ekranında karar istenir.

Excel/CSV: başlık eşanlamlı sözlüğü ("Poz No", "Tanım", "Birim Fiyat", "B.F." vb.), tahmin güveni, manuel eşleme, **eşleme şablonu kaydetme**. İndirilebilir hazır Excel şablonu (poz + analiz sayfası) sağla.

Günlük iş: her aktif kaynak için `checkForNewPublication()`. Yeni yayında 1–6 otomatik, **7'de (onay) durur.** Otomatik yayımlama yoktur. Yetkililere bildirim gider.

## 7. POZ DEDEKTİFİ

1. **Kesin arama:** poz kodu, kurum, yıl, birim filtreleri.
2. **Metin arama:** Türkçe tam metin + trigram + eşanlamlı sözlüğü (`C30/37`, `C 30`, `hazır beton`).
3. **Semantik arama:** embedding tabanlı, sağlayıcı yapılandırılabilir. Sağlayıcı/anahtar yoksa 1–2. katmana düş, arayüz "Semantik arama kapalı" desin, hata vermesin.

Sıralama bileşenleri: açıklama, birim, teknik tarif, malzeme, kalite sınıfı, işçilik kapsamı, nakliye kapsamı. Her sonuçta **bileşen bazlı skor** ve **kapsam uyuşmazlığı uyarıları** ("Nakliye dahil değil", "Birim farklı: m² ≠ m³"). Yapay zekâ önerisi hiçbir zaman otomatik kesin eşleşme sayılmaz, "AI önerisi" etiketi taşır, kullanıcı "Seç" demeden eklenmez.

Kabul sorgusu: `C30 hazır beton dökülmesi` → m³ beton pozları, kalite sınıfı uyumu önde, pompa/nakliye farkı belirtilmiş.

## 8. ÖZEL POZ, ANALİZ, EŞLEŞTİRME

**Özel poz (5 adım):** Poz bilgileri → Teknik tarif → Birim fiyat analizi → Kaynak ve belgeler → Kontrol ve kayıt. Zorunlu: şirket poz kodu, açıklama, iş grubu, birim, teknik tarif, fiyat yöntemi, fiyat tarihi, kaynak bilgisi, KDV durumu. Yöntemler: Detaylı analiz · Manuel fiyat · Tedarikçi teklifi · Mevcut pozdan kopyalama. Taslak otomatik kaydedilir. "Özel" rozeti. Yetkili kullanıcı ortak şirket kütüphanesine yayınlar, geri çekme arşivlemeyle olur.

**Analiz:** tutar = sarfiyat × rayiç × (1 + fire). Genel gider/kâr varsa kurala göre hesaplanır, formül arayüzde görünür. Revizyonlanır (kim/ne zaman/neden). Şablon olarak başka pozda kopyalanabilir, kopya kaynağa bağlı değildir.

**Eşleştirme:** Bir özel poz → birden çok resmî poz. Akış: Otomatik öneri → Manuel seçim → Teknik kontrol → Yetkili onayı. Eşleşen pozun kodu değişmez. Kaynak poz değişirse şirket pozu sahibine bildirim gider. **Özel pozun analizi kendiliğinden değişmez.**

## 9. YETKİ MATRİSİ

Rol adlarını mevcut yapıya uyarla.

| Rol | Görüntüle | Özel poz oluştur | Şirket kütüphanesine yayınla | İçe aktar (staging) | İçe aktarımı onayla | Eşleştirmeyi onayla | Kaynak ayarları | Arşivle/geri yükle |
|---|---|---|---|---|---|---|---|---|
| Okuyucu | ✓ | | | | | | | |
| Teknik personel | ✓ | ✓ | | ✓ | | | | |
| Maliyet/Bütçe uzmanı | ✓ | ✓ | ✓ | ✓ | | ✓ | | ✓ |
| Yetkili/Müdür | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | ✓ |
| Sistem/Şirket yöneticisi | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Yetki kontrolü API ve arayüzde, şirket izolasyonu ayrıca veritabanı düzeyinde uygulanır. Yetkisiz kaynak ayarı değişikliği 403 döner ve denetim kaydına düşer.

---

## 10. ERP ENTEGRASYONU VE MODÜLLER ARASI VERİ İLİŞKİLERİ

### 10.1 Omurga anahtarlar
`company_id`, `project_id`, `position_id` (position_library.id), `price_version_id`, `wbs_id`, `party_id` (cari), `cost_center_id`, `resource_id`

Her operasyonel tabloda `company_id` ve `project_id` zorunlu. Poz bağlı her satırda `position_id` ve `price_version_id` birlikte tutulur.

> Raumops notu: `wbs_id` karşılığı olarak mevcut "ilerleme" ve "standart imalat" kırılımını (blok/kat/imalat) kullan. Yoksa `wbs_nodes` oluşturmadan önce Faz 0'da karar al.

### 10.2 Üç katman kuralı

```
position_library + position_price_versions   (kaynak veri, versiyonlu)
        ↓ anlık görüntü kopyası
project_positions                            (projenin poz kaydı)
        ↓ referans
budget_lines / contract_items / progress_payment_lines / quantity_takeoffs
```

Kopyalanacak alanlar: `position_id`, `price_version_id`, `analysis_revision_id`, kod, açıklama, birim, birim fiyat, para birimi, KDV durumu, kopyalanma zamanı. Kütüphane değişse de bu satırlar **hiçbir koşulda** otomatik güncellenmez.

| Değişen | Etkilenen | Etkilenmeyen |
|---|---|---|
| Kaynak poz fiyatı güncellendi | Kütüphanede yeni `price_version` | Proje poz kaydı, onaylı bütçe, sözleşme, onaylı hakediş |
| Yeni fiyatla bütçe revizyonu | Yeni bütçe versiyonu | Eski bütçe versiyonu |
| Poz arşivlendi | Yeni seçimde görünmez | Eski belgeler |
| Taslak hakediş | Güncel sözleşme fiyatını okur | Onaylı hakediş |

### 10.3 Ana veri akışları

**A) Gelir ve imalat zinciri**
```
Poz Kütüphanesi → Bütçe Satırı → Sözleşme Birim Fiyat Cetveli
→ Teknik Ofis Metraj (wbs + poz) → Şantiye Gerçekleşen İmalat
→ Hakediş Satırı → Fatura/Ödeme (Finans) → Yevmiye (cost_center)
```

**B) Malzeme zinciri**
```
Poz Analizi (malzeme, sarfiyat, fire) → Satın Alma Talebi → Teklif → Sipariş
→ Depo Girişi (stok kartı ↔ resource_id) → Şantiye Tüketimi → Depo Çıkışı
→ Gerçekleşen Malzeme Maliyeti (Finans)
```

**C) İşçilik zinciri**
```
Poz Analizi (işçilik, meslek) → Puantaj (employee + trade + project + wbs)
→ Bordro maliyeti × saat → Gerçekleşen İşçilik (Finans)
```

**D) Taşeron zinciri** (Raumops'un taşeron takibine bağlanır)
```
Sözleşme/Satın Alma (taşeron, birim fiyat) → Taşeron Hakedişi (contract + poz)
→ Fatura/Ödeme ↔ Bütçedeki taşeron bileşeni ile karşılaştırma
```

**E) Geri besleme (tek yol, otomatik değil)**
```
Satın alma teklifi → Özel Poz fiyatı için ÖNERİ
Gerçekleşen maliyet sapması → Raporlama önerisi/bildirimi
```

### 10.4 Modül bazında üretilen/tüketilen veri

| Modül | Ana varlıklar | Bağlandığı anahtarlar | Besleyen | Beslediği |
|---|---|---|---|---|
| Poz Kütüphanesi | poz, fiyat versiyonu, analiz, resource | position_id, price_version_id, resource_id | Dış kaynaklar, Satın Alma (teklif önerisi) | Hepsi |
| Bütçe ve Maliyet | bütçe versiyonu, bütçe satırı, proje poz kaydı | project_id, position_id, wbs_id | Poz, Teknik Ofis | Sözleşme, Hakediş, Satın Alma, Raporlama |
| Sözleşme | sözleşme, birim fiyat cetveli, ek protokol | project_id, party_id, position_id | Bütçe, Satın Alma | Hakediş, Finans |
| Teknik Ofis | metraj kalemi, revizyon | project_id, wbs_id, position_id | Poz, Bütçe | Bütçe, Sözleşme, Şantiye, Hakediş |
| Şantiye ve Saha | günlük rapor, gerçekleşen imalat, tüketim | project_id, wbs_id, position_id | Teknik Ofis, Depo | Hakediş, Puantaj, Stok, Raporlama |
| Hakediş | hakediş, satır, kesintiler | contract_id, position_id, wbs_id, party_id | Sözleşme, Şantiye | Finans, Raporlama |
| Satın Alma | talep, teklif, sipariş | project_id, position_id/resource_id, party_id | Bütçe/analiz, Teknik Ofis | Depo, Finans, Sözleşme, Poz (öneri) |
| Depo ve Stok | stok kartı, hareket, sayım | resource_id, wbs_id, purchase_order_id | Satın Alma, Şantiye | Finans, Raporlama |
| İK ve Puantaj | çalışan, meslek, ekip, puantaj | employee_id, project_id, trade_id, wbs_id | Şantiye | Finans, Raporlama |
| Finans ve Muhasebe | fatura, ödeme, cari, yevmiye | party_id, cost_center_id, project_id | Hakediş, Satın Alma, Depo, Puantaj | Raporlama |
| Raporlama | salt okunur görünümler | tüm anahtarlar | Hepsi | Kullanıcı |

### 10.5 Foreign key haritası

| Tablo | Foreign key'ler | Not |
|---|---|---|
| project_positions | project_id, position_id, price_version_id, analysis_revision_id | Proje düzeyinde poz kaydı |
| budget_versions | project_id, previous_version_id | Yeni fiyatla revizyon yeni versiyon açar |
| budget_lines | budget_version_id, project_position_id, wbs_id | Miktar ve fiyat anlık görüntü |
| contract_items | contract_id, project_position_id, budget_line_id (null) | Sözleşme fiyatı bütçeden ayrı |
| quantity_takeoffs | project_id, wbs_id, project_position_id, revision_no | Planlanan miktar |
| site_progress_lines | daily_report_id, wbs_id, project_position_id, approved_by | Gerçekleşen miktar |
| progress_payment_lines | progress_payment_id, contract_item_id, wbs_id, site_progress_line_id (null) | Önceki/bu dönem/kümülatif |
| purchase_request_lines | project_id, budget_line_id, project_position_id veya resource_id, wbs_id | Analiz bileşeninden doğabilir |
| purchase_order_lines | purchase_request_line_id, party_id, contract_id (null) | Teklif fiyatı özel poza öneri |
| stock_items | resource_id (null) | Malzeme ↔ stok kartı |
| stock_movements | stock_item_id, warehouse_id, purchase_order_line_id, wbs_id, project_position_id, cost_center_id | Çıkışta wbs ve poz zorunlu |
| timesheets | employee_id, project_id, wbs_id, trade_id | wbs yoksa "dağıtılamayan işçilik" |
| analysis_trade_map | analysis_item_id, trade_id | İşçilik bileşeni ↔ meslek |
| invoice_lines | party_id, cost_center_id, progress_payment_id / purchase_order_id / goods_receipt_id | Üçlü eşleştirme |
| journal_lines | cost_center_id, project_id, source_doc_type, source_doc_id | Belge → fiş izlenebilirliği |
| cost_centers | project_id, work_group_id | Proje + iş grubu |
| position_usage_history | position_id, project_id, budget_version_id, price_version_id | Değişmez |

### 10.6 SQL taslağı (PostgreSQL, çekirdek bağlar)

```sql
CREATE TABLE project_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES projects(id),
  position_id uuid NOT NULL REFERENCES position_library(id),
  price_version_id uuid NOT NULL REFERENCES position_price_versions(id),
  analysis_revision_id uuid REFERENCES position_analyses(id),
  code text NOT NULL,
  description text NOT NULL,
  unit text NOT NULL,
  unit_price numeric(18,4) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'TRY',
  vat_status text NOT NULL,
  snapshot_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  UNIQUE (project_id, position_id, price_version_id)
);

CREATE TABLE budget_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  budget_version_id uuid NOT NULL REFERENCES budget_versions(id),
  project_position_id uuid NOT NULL REFERENCES project_positions(id),
  wbs_id uuid REFERENCES wbs_nodes(id),
  quantity numeric(18,4) NOT NULL CHECK (quantity >= 0),
  unit_price numeric(18,4) NOT NULL,
  amount numeric(18,2) GENERATED ALWAYS AS (round(quantity * unit_price, 2)) STORED
);

CREATE TABLE contract_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES contracts(id),
  project_position_id uuid NOT NULL REFERENCES project_positions(id),
  budget_line_id uuid REFERENCES budget_lines(id),
  contract_quantity numeric(18,4) NOT NULL,
  contract_unit_price numeric(18,4) NOT NULL
);

CREATE TABLE progress_payment_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  progress_payment_id uuid NOT NULL REFERENCES progress_payments(id),
  contract_item_id uuid NOT NULL REFERENCES contract_items(id),
  wbs_id uuid REFERENCES wbs_nodes(id),
  previous_quantity numeric(18,4) NOT NULL DEFAULT 0,
  current_quantity numeric(18,4) NOT NULL,
  unit_price numeric(18,4) NOT NULL
);
```

Ek koruma: onaylı `progress_payments`, onaylı `budget_versions` ve `project_positions` için UPDATE/DELETE engeli (trigger veya servis kilidi). Tüm tablolarda şirket izolasyonu.

### 10.7 Veri bütünlüğü kuralları (kod ve testle zorunlu)
1. Hakediş kümülatif miktarı ≤ sözleşme miktarı. Aşım için ek protokol/keşif artışı.
2. Hakediş kümülatif miktarı ≤ şantiyede onaylı gerçekleşen miktar (veya yetkili istisna onayı).
3. Sipariş miktarı bütçe analizinden çıkan ihtiyacı aşarsa uyarı. Engelleme yetkiye bağlı.
4. Depo çıkışında `wbs_id` ve `project_position_id` zorunlu.
5. Puantajda `project_id` zorunlu, `wbs_id` tercihli. Eksikse "dağıtılamayan işçilik" raporlanır.
6. Fatura kalemi hakediş, sipariş veya giriş irsaliyesinden en az birine bağlı.
7. Muhasebe fişi `cost_center_id` ve `project_id` taşır.
8. Bütçe fiyatı ile sözleşme fiyatı ayrı alanlar, fark marj olarak raporlanır.
9. Aktif belgeden referans alınan poz silinemez, yalnızca arşivlenir.

### 10.8 Modül bazlı entegrasyon görevleri
- **Bütçe ve Maliyet:** Poz seçici (Poz Dedektifi), miktar girişi, "yeni fiyatlarla revizyon oluştur", fiyat değişim etki simülasyonu (onaylıyı değiştirmeden).
- **Sözleşme:** Cetvel bütçeden üretilebilir, fiyat ayrı düzenlenir. Ek protokol yeni kalem veya miktar farkı.
- **Teknik Ofis:** Metraj `wbs_id` + `project_position_id`, revizyonlu.
- **Şantiye ve Saha:** Günlük imalat ve tüketim aynı poz ve wbs ile.
- **Hakediş:** Taslak güncel sözleşme fiyatını okur, onayda fiyat ve miktar sabitlenir.
- **Satın Alma:** Analizin malzeme bileşenlerinden talep (bütçe miktarı × sarfiyat × (1+fire)). Teklif fiyatı özel poza **öneri** olarak gider.
- **Depo ve Stok:** `resource_id` ↔ stok kartı, eşlenmemiş malzeme uyarısı.
- **İK ve Puantaj:** İşçilik bileşeni ↔ meslek, puantaj × bordro maliyeti.
- **Finans ve Muhasebe:** Maliyet merkezi ve hesap kodu eşlemesi, belge → fiş izlenebilirliği.
- **Raporlama:** Salt okunur view/materialized view, kaynak tablolara yazmaz.

Karşılığı olmayan modül için sahte bağ kurma, entegrasyon noktasını hazırla ve "Kısmi" raporla.

### 10.9 Raporlama için çapraz ilişkiler

| Rapor | Birleştirdiği veriler |
|---|---|
| Bütçe – Sözleşme – Gerçekleşen | bütçe satırı + sözleşme cetveli + hakediş + finans maliyeti (`position_id`, `wbs_id`) |
| Poz bazlı sapma | analiz sarfiyatı ↔ depo çıkışı + puantaj saati |
| Nakit akış projeksiyonu | ödeme planı + hakediş + sipariş vadesi + fatura |
| Tedarikçi performansı | satın alma + depo girişi + finans ödeme |
| Poz kullanım raporu | `position_usage_history` + proje + bütçe versiyonu |
| Fiyat değişim etki analizi | yeni fiyat versiyonu × açık bütçe miktarları (simülasyon) |
| Maliyet merkezi özeti | yevmiye + puantaj maliyeti + stok çıkış değeri |

### 10.10 Raumops tablo eşleme şablonu (Faz 0'da ajan doldurur)

| Kavram | Örnek ad | Raumops'taki gerçek tablo | Durum (Var/Kısmi/Yok) | Not |
|---|---|---|---|---|
| Proje | projects | | | |
| Standart imalat | standard_works | | | poz ile ilişkisi 0.3 madde 1 |
| İlerleme / gerçekleşen | site_progress_lines | | | |
| İş kırılımı | wbs_nodes | | | |
| Taşeron / sözleşme | contracts | | | taşeron takibi |
| Hakediş | progress_payments | | | |
| Satın alma | purchase_requests/orders | | | |
| Stok | stock_items/movements | | | |
| Çalışan / puantaj | employees/timesheets | | | |
| Cari | parties | | | |
| Fatura / muhasebe | invoices/journal_entries | | | |
| Maliyet merkezi | cost_centers | | | |

"Yok" olan her satır için: entegrasyon noktası (FK + servis arayüzü) hazırla, teslim raporunda "Kısmi".

---

## 11. ARAYÜZ

Raumops'un mevcut koyu tema (tema rengi `#18181b` civarı), bileşen ve tablo desenlerini kullan. Masaüstü öncelikli, mobil web uyumunu bozma.

- **Ana ekran:** toplam, resmî, özel poz sayısı, güncellenmesi gerekenler, yeni yayımlananlar, son veri çekme zamanı, kaynak başına bağlantı durumu kartı (renkli rozet, son kontrol, "Şimdi kontrol et").
- **Poz listesi:** gelişmiş arama, filtreler (kurum, yıl, dönem, birim, iş grubu, tür, durum, fiyat aralığı), çok sütunlu sıralama, sunucu taraflı sayfalama (10.000+ satır), toplu seçim ve işlem, kayıtlı görünümler.
- **Poz detayı:** Genel bilgiler · Analiz · Fiyat geçmişi · Teknik tarif · Belgeler · Projelerde kullanım · (özel pozda) Eşleştirmeler.
- **Güncelleme Merkezi:** poz kodu, eski/yeni açıklama, eski/yeni birim, eski/yeni fiyat, fark ve yüzde, değişiklik türü, kaynak, yıl, işlem durumu. Tümünü veya seçilenleri onayla, satır bazında fark vurgusu.
- **Import ekranı:** sürükle-bırak, sütun eşleme, önizleme, hata/uyarı sekmeleri, OCR düşük güven alanları için yan yana düzeltme.
- Boş, yükleniyor, hata, yetkisiz durumları. Uzun işlemlerde ilerleme göstergesi. Tüm metinler Türkçe, `tr-TR` biçimleri.
- Poz Yönetimi abonelik planı/özellik kapısına bağlı olsun. Plan dışı kullanıcıya yükseltme mesajı gösterilsin.

## 12. TEST VE KABUL ÖLÇÜTLERİ

Test dosyalarını sen üret (sentetik, "TEST" etiketli).

| # | Senaryo | Geçme ölçütü |
|---|---|---|
| 1 | Excel'den 100 poz | 100 satır staging'e, hatasızsa 100 poz yayımlanır |
| 2 | PDF'den poz ve analiz | Metin ve taranmış PDF'de çıkarım, düşük güven işaretlenir |
| 3 | Aynı poz iki kaynaktan | İki ayrı `source_position_id`, otomatik birleşme yok |
| 4 | Yeni poz tespiti | "Yeni" sınıfı |
| 5 | Fiyat değişikliği | Eski/yeni fiyat, fark, yüzde doğru, eski versiyon korunur |
| 6 | Poz kodu değişikliği | "Kod değişti (olası)", otomatik eşleşme yok |
| 7 | Birim değişikliği | Yüksek uyarı seviyesi |
| 8 | Özel poz oluşturma | 5 adım, dört fiyat yöntemi |
| 9 | Özel poz–resmî poz eşleştirme | Çoklu eşleme, onay, bildirim, analiz değişmez |
| 10 | Yeni yıl fiyat kitabı | Yeni versiyon, önceki yıl aynen durur |
| 11 | Onaylı bütçe değişmezliği | Bütçe ve hakediş tutarları birebir aynı, değiştirme girişimi reddedilir |
| 12 | Kaynak bağlantısı kesilmesi | "Bağlantı hatası", hata kaydı, yeniden deneme, veri bozulmaz, dosya aktarımı çalışır |

**Entegrasyon testleri**

| # | Senaryo | Geçme ölçütü |
|---|---|---|
| E1 | Poz bütçeye eklenir | `project_positions` ve `budget_lines` anlık görüntüyle oluşur |
| E2 | Kaynak fiyat güncellenir | Bütçe, sözleşme, onaylı hakediş birebir aynı |
| E3 | Yeni fiyatla bütçe revizyonu | Yeni versiyon, eskisi değişmez |
| E4 | Hakediş sözleşmeyi aşar | Reddedilir veya ek protokol ister |
| E5 | Depo çıkışı wbs'siz | Reddedilir |
| E6 | Arşivlenmiş poz | Yeni seçimde görünmez, eski belgelerde görünür |
| E7 | A şirketi B şirketinin pozunu sorgular | Sonuç gelmez |
| E8 | Onaylı belgeyi güncelleme girişimi | Reddedilir, denetim kaydına düşer |
| E9 | Bütçe–sözleşme–gerçekleşen raporu | Üç kaynak aynı `position_id` ve `wbs_id` ile birleşir |
| E10 | Karşılığı olmayan modül | Entegrasyon noktası hazır, raporda "Kısmi" |

**Ek zorunlu testler:** şema imzası uyuşmazlığı ("Veri formatı değişmiş", import durur); aynı hash ile tekrar yükleme; yetkisiz API çağrıları (403); şirket izolasyonu; transaction geri alma; Türkçe karakter normalizasyonu; abonelik planı dışı erişim reddi; 50.000 poz ile liste/arama performansı (arama < 1 sn).

## 13. TESLİM RAPORU (ZORUNLU)

1. **Yapılanlar:** migration'lar, servisler, endpoint'ler, ekranlar.
2. **Test sonuçları:** 12 senaryo + E1–E10 + ek testler, geçti/kaldı, kalanların nedeni.
3. **Kaynak bazlı gerçek durum:** her kurum için yöntem ve durum (gerçekten otomatik / yalnızca dosya aktarımı / lisans gerekli), eksik lisans veya API gereksinimi.
4. **Entegrasyon durumu:** modül bazında Tam / Kısmi / Yok ve nedeni. Bölüm 10.10 tablosu doldurulmuş hâlde.
5. **Bilinen sınırlamalar ve riskler:** OCR doğruluğu, semantik arama sağlayıcı bağımlılığı, kaynak sayfa değişiklik riski.
6. **Kurulum ve çalıştırma:** ortam değişkenleri, zamanlanmış iş, seed komutları, rollback.
7. **Sonraki adımlar.**

## 14. SON HEDEF

Raumops kullanıcısı hiçbir poz kodunu ezbere bilmeden imalatı açıklamayla arayabilmeli; resmî ve özel pozları bulabilmeli; yeni fiyat kitaplarını kontrollü ve onaylı aktarabilmeli; kendi pozunu oluşturup analizini düzenleyebilmeli ve tüm projelerinde aynı benzersiz poz ID'li kütüphaneyi, geçmişi bozmadan kullanabilmelidir.
