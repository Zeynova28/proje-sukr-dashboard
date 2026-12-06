# Şantiye Paneli — Malzeme ve Stok Yönetimi
## Sayfa sayfa UI/UX tasarım ve geliştirme şartnamesi

**Amaç:** Bu belge, malzeme ve stok modülünün ekranlarını, yerleşimlerini, alanlarını, tablolarını, butonlarını, durumlarını, veri akışını ve kabul testlerini kod asistanının uygulayabileceği ayrıntıda tanımlar.

> **Zorunlu başlangıç kuralı:** Önce mevcut uygulamayı, menüleri, tasarım sistemini, veritabanını, proje/blok/kat/imalat, tedarikçi, satın alma, depo, maliyet ve yetki yapılarını salt okunur incele. Mevcut tabloları veya ekranları tekrar oluşturma. İlk aşamada kod, migration veya veri değişikliği yapmadan analiz ve sayfa eşleştirme raporu sunup açık onay bekle. Bu belge mevcut sistemin incelenmesinin yerine geçmez.

---

# 0. Genel tasarım standardı

- Mevcut uygulamanın renk, tipografi, boşluk, buton, tablo, modal ve navigasyon dilini koru.
- Masaüstü öncelikli, tablet ve mobil uyumlu tasarla. Depo/saha işlemleri telefonda rahat kullanılmalı.
- Her sayfada breadcrumb, başlık, açıklama, ana aksiyon, filtre alanı ve ana içerik tutarlı yerleşmeli.
- Tablolarda arama, filtre, sıralama, sayfalama, kolon seçimi ve uygun dışa aktarma bulunmalı.
- Formlarda zorunlu alan işareti, doğrulama, taslak kaydetme, kaydedilmemiş değişiklik uyarısı, yükleniyor/hata/başarı durumları olmalı.
- Her buton gerçek bir işlem yapmalı; çalışmayan dekoratif buton bırakılmamalı.
- Onaylı finansal/stok hareketleri silinmemeli. Hata, yetkili kullanıcı tarafından gerekçeli ters kayıtla düzeltilmeli.
- UI'da buton gizlemek yeterli değildir; yetki API/backend katmanında da denetlenmeli.
- Veri yoksa açıklayıcı boş durum ve kullanıcı yetkisine uygun ilk işlem önerisi gösterilmeli.
- Renkli durum etiketleri mevcut tasarım sistemiyle uyumlu olmalı.

## Ana menü

**Malzeme ve Stok Yönetimi**
1. Genel Bakış
2. Malzeme Yönetimi: Malzeme Listesi, Kategoriler, Birimler
3. Depo Yönetimi: Depolar, Depo Lokasyonları, Transferler
4. Stok Yönetimi: Stok Durumu, Stok Hareketleri, Rezervasyonlar, Sayımlar, Parti/Lot
5. Malzeme Talepleri
6. Satın Alma: Satın Alma Talepleri, Teklifler, Siparişler
7. Mal Kabul
8. Saha ve Sarf: Saha Teslimleri, Taşeron Zimmetleri, İmalat Sarfları, İadeler, Fire/Hasar
9. Reçeteler ve İhtiyaç Planlama
10. Raporlar
11. Tanımlar ve Ayarlar: Onay Akışları, Stok Ayarları, Yetkiler

Mevcut menü yapısı varsa bu ağaç ona uyarlanmalı; aynı işlev ikinci kez oluşturulmamalı.

---

# 1. Genel Bakış
**Rota:** `/materials/overview`

**Üst alan:** Başlık “Malzeme ve Stok Yönetimi”, proje seçimi (global seçim varsa onu kullan), tarih aralığı ve depo filtreleri. Ana buton `+ Yeni Malzeme Talebi`; ikincil butonlar `Stok Hareketi` ve `Raporlar`.

**KPI kartları:**
- Aktif malzeme çeşidi
- Fiziksel stok değeri
- Kullanılabilir stok değeri
- Kritik stoktaki malzeme sayısı
- Açık talep sayısı
- Açık sipariş sayısı
- Beklenen teslimat
- Dönem tüketim maliyeti

**Grafikler:** Aylık satın alma, aylık tüketim, kategori bazında stok değeri, planlanan/gerçekleşen tüketim, depo bazında dağılım.

**Listeler:**
- Kritik stoklar: kod, ad, depo, kullanılabilir miktar, minimum stok, eksik miktar, son alış fiyatı.
- Bekleyen işlemler: onay talepleri, geciken siparişler, mal kabul kontrolleri, transfer teslimleri, sayım farkları.
- Son hareketler: tarih, hareket no, malzeme, tür, depo, miktar, kullanıcı, durum.

KPI ve grafiklere tıklama ilgili filtrelenmiş listeyi açmalı. Ortak filtreler bütün bileşenleri tutarlı güncellemeli. Veri yoksa değişim oranı uydurulmamalı.

# 2. Malzeme Listesi
**Rota:** `/materials`

**Üst aksiyonlar:** `+ Yeni Malzeme`, `Excel'e Aktar`, `Kolonları Düzenle`, `Toplu İşlem`.

**KPI:** Aktif malzeme, kritik stok, stoksuz malzeme, pasif malzeme.

**Filtreler:** kod/ad/barkod arama, kategori, alt kategori, depo, stok durumu, tedarikçi, proje, aktif/pasif.

**Tablo sütunları:** kod, malzeme adı, kategori, teknik özellik, birim, fiziksel stok, rezerve, kullanılabilir, yoldaki, ortalama maliyet, stok değeri, stok durumu, aktiflik, işlemler.

Satır tıklaması Malzeme Detay'a gitmeli. Toplu işlemler kategori/varsayılan depo atama, pasife alma ve dışa aktarma ile sınırlı olmalı; stok miktarını doğrudan değiştirmemeli. Toplu işlem öncesi etkilenecek kayıt sayısı ve onay gösterilmeli.

# 3. Yeni/Düzenle Malzeme
**Rota:** `/materials/new`, `/materials/:id/edit`

Formu bölümlere ayır:

**Temel:** benzersiz malzeme kodu, ad, açıklama, ana/alt kategori, malzeme tipi, marka, üretici, model, barkod, QR.

**Teknik:** sınıf, çap/ölçü/kalınlık, kalite, renk, standart, teknik açıklama, teknik föy ve uygunluk belgesi. Kategoriye göre dinamik alanlar sun: demirde çap/kalite, kabloda kesit/damar, seramikte ebat/yüzey gibi.

**Birim:** ana birim, alternatif birim, dönüşüm katsayısı, yön, hassasiyet. Örnek 1 ton = 1.000 kg. Dönüşüm geçmiş hareketleri geriye dönük değiştirmemeli.

**Stok politikası:** minimum/maksimum/kritik seviye, varsayılan depo, depolama koşulu, lot/seri/son kullanma tarihi takibi, kalite kontrol zorunluluğu.

**Satın alma:** varsayılan/alternatif tedarikçi, satın alma birimi, tedarik süresi, minimum sipariş miktarı. Son alış fiyatı hareket geçmişinden hesaplanan salt okunur bilgi olmalı.

**Maliyet:** maliyet kodu/kategorisi, masraf merkezi, bütçe kalemi, stok değerleme yöntemi (sistem politikasına bağlı).

**Belgeler:** teknik doküman, görsel, sertifika, dahili not.

Butonlar: `Taslak Kaydet`, `Kaydet`, `Kaydet ve Yeni`, `Vazgeç`. Kod benzersiz olmalı; miktar/katsayı negatif olamaz. Kullanılmış kartın ana birimi değiştirilecekse kontrollü ve onaylı süreç gerekir. Kullanılmış kart silinmemeli, pasife alınmalı.

# 4. Malzeme Detay
**Rota:** `/materials/:id`

Başlıkta malzeme adı/kodu, kategori yolu, aktiflik ve kritik uyarı; aksiyonlarda `Düzenle`, `Stok Hareketi Oluştur`, `Malzeme Talebi`, `Satın Alma Başlat`, `Diğer`.

Özet kartları: fiziksel, rezerve, kullanılabilir, karantinada, hasarlı, yoldaki, stok değeri, ortalama maliyet.

Sekmeler:

1. **Genel Bakış:** görsel, temel ve teknik bilgiler, birimler, stok politikası, varsayılan tedarikçi, son hareketler, son alış fiyatı, uyarılar, belgeler.
2. **Stok Durumu:** depo/lokasyon, fiziksel, rezerve, kullanılabilir, karantina, hasarlı, son hareket.
3. **Stok Hareketleri:** tarih, hareket no/türü, kaynak/hedef depo, giriş/çıkış, birim, maliyet, belge, kullanıcı, durum.
4. **Satın Alma:** talep, teklif, sipariş, tedarikçi, sipariş/teslim/açık miktar, fiyat, tutar, tarihler, durum.
5. **Talepler:** talep no, talep eden, blok/kat, imalat, talep/karşılanan/açık miktar, ihtiyaç tarihi, durum.
6. **Saha Teslimleri/Zimmet:** teslim fişi, kişi/taşeron, blok/kat, imalat, teslim, tüketim, iade, kalan.
7. **Sarf ve Tüketim:** sarf fişi, tarih, blok/kat/imalat, miktar, fire, birim ve toplam maliyet.
8. **İade/Fire/Hasar:** tür, tarih, miktar, neden, kaynak kayıt, fotoğraf, onay.
9. **Maliyet Analizi:** alış fiyat geçmişi, ortalama maliyet, stok değeri, tüketim maliyeti, blok/imalat kırılımı, fire ve bütçe sapması.
10. **Belgeler:** belge türü, tarih, sürüm, parti/sipariş/teslimat bağlantısı, yükleyen, önizleme.
11. **İşlem Geçmişi:** kullanıcı, tarih, işlem, eski/yeni değer, gerekçe, referans.

Her satır kaynak belgeye gidebilmeli. Onaylı hareketler detaydan silinememeli.

# 5. Kategoriler
**Rota:** `/materials/categories`

Ağaç tablo: ana kategori, alt kategori, kod, malzeme sayısı, durum, sıralama, işlemler. Yeni kategori formu: ad, kod, üst kategori, açıklama, kategoriye özel teknik alan şablonu, aktiflik. Alt kategori ekleme, düzenleme, sıralama ve pasife alma desteklenmeli. Bağlı malzeme varken silme engellenmeli veya pasife alma önerilmeli.

# 6. Birimler ve Dönüşümler
**Rota:** `/materials/units`

Tablo: kod, ad, tür, sembol, ondalık hassasiyet, temel birim, durum. Dönüşüm formu: kaynak birim, hedef birim, katsayı, açıklama, geçerlilik. Boyutları uyumsuz birimler arasında anlamsız dönüşüm engellenmeli. Örnek ton/kg. Değişiklik geçmiş hareketleri sessizce değiştirmemeli.

# 7. Depo Listesi
**Rota:** `/warehouses`

KPI: aktif depo, stok kalemi, stok değeri, kritik stok, bekleyen transfer. Tablo: depo kodu/adı/türü, proje, sorumlu, konum, malzeme çeşidi, stok değeri, durum, işlemler.

Yeni depo formu: kod, ad, tür (ana/saha/blok/karantina/iade), proje, gerekiyorsa blok, adres, sorumlu, kapasite, açıklama, aktiflik.

# 8. Depo Detay
**Rota:** `/warehouses/:id`

Başlık: depo adı/kodu, tür, sorumlu, proje. Aksiyonlar: düzenle, transfer başlat, sayım başlat.

KPI: malzeme çeşidi, stok değeri, kritik kalem, bekleyen giriş/çıkış. Farklı birimleri tek anlamsız miktar toplamında birleştirme.

Sekmeler: Genel Bakış, Depodaki Malzemeler, Stok Hareketleri, Transferler, Lokasyonlar, Sayımlar, Sorumlu/Yetkiler, Belgeler.

Depodaki malzeme tablosu: malzeme, lokasyon, fiziksel, rezerve, kullanılabilir, maliyet, stok değeri, son hareket, durum.

# 9. Depo Lokasyonları
**Rota:** `/warehouses/:id/locations`

Alan/raf/koridor/bölme listesi: kod, ad, üst lokasyon, depo, kapasite, depolama tipi, durum. Lokasyonda stok varken pasife alma öncesi stok başka yere aktarılmalı veya kontrollü çözüm uygulanmalı.

# 10. Stok Durumu
**Rota:** `/stock`

Filtreler: proje, depo, kategori, malzeme, durum, lot. Tablo: malzeme, depo, lokasyon, fiziksel, rezerve, kullanılabilir, kalite kontrol, hasarlı, yoldaki, minimum, stok durumu, değer. İşlemler: detay, transfer, rezervasyon, hareketler, dışa aktar. Bakiye elle düzenlenmemeli; düzeltme sayım veya onaylı düzeltme hareketiyle yapılmalı.

# 11. Stok Hareketleri
**Rota:** `/stock/movements`

Filtreler: tarih, malzeme, depo, tür, belge no, kullanıcı, durum, proje, uygun olduğunda blok/imalat. Tablo: hareket no, tarih, malzeme, tür, kaynak/hedef depo, giriş, çıkış, birim, maliyet, belge, oluşturan, onaylayan, durum.

Hareket türleri: açılış, satın alma girişi, transfer çıkış/giriş, saha teslimi, imalat sarfı, iade, tedarikçiye iade, fire, hasar, sayım farkı, ters kayıt. Detay panelinde kaynak belge, maliyet etkisi, onay geçmişi ve ekler bulunmalı. Onaylı hareket düzenlenemez/silinemez; gerekçeli ters kayıt oluşturulabilir.

# 12. Stok Rezervasyonları
**Rota:** `/stock/reservations`

Tablo: rezervasyon no, malzeme, depo, ayrılan, kullanılan, kalan, bağlı talep, blok/kat/imalat, ihtiyaç tarihi, durum. İşlemler: rezervasyon oluştur, kontrollü miktar değiştir, sarfla kapat, iptal et. Rezervasyon fiziksel stok hareketi değildir; yalnızca kullanılabilir miktarı etkiler.

# 13. Malzeme Talepleri Listesi
**Rota:** `/material-requests`

KPI: taslak, onay bekleyen, onaylı, satın almaya aktarılan, kısmen karşılanan, tamamlanan, reddedilen. Filtreler: talep no, tarih, talep eden, blok, kat, imalat, malzeme, öncelik, durum, ihtiyaç tarihi. Tablo: talep no, tarih, talep eden, blok/kat, imalat, kalem sayısı, miktar, ihtiyaç tarihi, öncelik, onay/karşılama durumu.

# 14. Yeni Malzeme Talebi
**Rota:** `/material-requests/new`

Başlık alanları: talep no (otomatik), proje, talep eden (oturumdan), tarih, ihtiyaç tarihi, blok, kat, imalat, öncelik, açıklama.

Dinamik satırlar: malzeme arama, teknik özellik, birim, istenen miktar, depo, fiziksel/rezerve/kullanılabilir stok, tahsis edilmiş yoldaki miktar, net eksik miktar, satır açıklaması. Satır ekle/sil/kopyala. Fotoğraf, metraj ve teknik dosya ekle.

Butonlar: Taslak Kaydet, Onaya Gönder, Vazgeç. Talep açmak stok düşürmez. Sistem kullanılabilir stoku kontrol eder, karşılanabilecek ve satın alınması gereken miktarı ayırır. Aynı stok başka talebe tahsis edilmişse yeniden kullanılabilir sayılmaz.

# 15. Talep Detay
**Rota:** `/material-requests/:id`

Başlıkta talep no, durum, talep eden, tarihler, onay zinciri. Sekmeler: Genel Bakış, Talep Kalemleri, Stok Karşılama, Satın Alma Bağlantıları, Onay Geçmişi, Belgeler, İşlem Geçmişi. Duruma/yetkiye göre düzenle, onaya gönder, onayla, reddet, kısmi onayla, stoktan karşıla, satın almaya aktar, iptal et. Onay/reddet gerekçesi kaydedilmeli. Kısmi karşılama satır bazında olmalı.

# 16. Satın Alma Talepleri
**Rota:** `/procurement/requests`

Tablo: satın alma talep no, kaynak saha talebi, malzeme, miktar/birim, proje, blok/imalat, tahmini bütçe, ihtiyaç tarihi, talep eden, onay, sorumlu. İşlemler: teklif süreci başlat, uygun talepleri birleştir, sipariş oluştur, iptal et. Birleştirmede kaynak taleplerin izlenebilirliği korunmalı.

# 17. Teklif Karşılaştırma
**Rota:** `/procurement/quotations`

Tedarikçilerin sütun, malzemelerin satır olduğu karşılaştırma matrisi. Her hücre: birim fiyat, para birimi, iskonto, vergi, nakliye, teslim süresi, teknik uygunluk, ödeme koşulu, geçerlilik. Alt toplamlar ayrı gösterilmeli. Değerlendirme: teknik, fiyat, teslimat, tedarikçi geçmişi ve not. En ucuz teklif otomatik kazanan ilan edilmemeli; karar yetkili ve gerekçeli olmalı.

# 18. Satın Alma Siparişleri
**Rota:** `/purchase-orders`

KPI: taslak, onay bekleyen, açık, kısmi teslim, geciken, tamamlanan. Filtreler: sipariş no, tedarikçi, tarih, teslim tarihi, proje, malzeme, durum, sorumlu. Tablo: sipariş no, tarih, tedarikçi, kalem sayısı, tutar/para birimi, beklenen teslimat, teslim oranı, açık miktar, onay ve sipariş durumu.

# 19. Yeni Satın Alma Siparişi
**Rota:** `/purchase-orders/new`

Başlık: sipariş no, tedarikçi, kaynak talep, teklif referansı, proje, teslimat deposu/adresi, sipariş tarihi, beklenen teslim tarihi, para birimi, ödeme/teslim koşulu, açıklama.

Satırlar: malzeme, teknik özellik, miktar, birim, fiyat, iskonto, vergi, nakliye/ek maliyet dağıtımı, satır toplamı, teslim alınan, açık miktar. Alt toplam, iskonto, nakliye, diğer, vergi ve genel toplam göster.

Butonlar: taslak, onaya gönder, yetkiliyse onayla, PDF, vazgeç. Sipariş onayı taahhüt/açık sipariş miktarını günceller; fiziksel stok artırmaz.

# 20. Sipariş Detay
**Rota:** `/purchase-orders/:id`

Başlık: sipariş no, tedarikçi, durum, tarih, beklenen teslim, tutar; aksiyonlar PDF ve mal kabul oluştur. Sekmeler: Genel Bakış, Sipariş Kalemleri, Teslimat Takibi, Mal Kabuller, Faturalar, Ödemeler (mevcut muhasebe entegrasyonu varsa), Belgeler, Onay Geçmişi. Her satırda sipariş, önceki kabul, son kabul, toplam kabul, açık miktar, iade ve teslim durumu bulunmalı. Kısmi ve çoklu teslimat desteklenmeli.

# 21. Mal Kabul Listesi
**Rota:** `/goods-receipts`

Tablo: mal kabul no, irsaliye no/tarihi, tedarikçi, sipariş no, teslim tarihi, depo, kalem sayısı, kabul, red/karantina miktarı, kontrol durumu, stok kayıt durumu. Filtreler: tarih, tedarikçi, depo, sipariş, irsaliye, kontrol ve stok giriş durumu.

# 22. Yeni Mal Kabul
**Rota:** `/goods-receipts/new`

Başlık: otomatik kabul no, sipariş, tedarikçi, irsaliye no/tarihi, teslim tarihi, teslim alan, hedef depo, araç/plaka (gerekiyorsa), açıklama.

Sipariş seçilince açık satırları getir: malzeme, sipariş miktarı, önceki kabul, açık miktar, gelen, kabul, red, karantina, birim, lot, son kullanma tarihi (uygunsa).

Kontrol: miktar, görsel, teknik uygunluk, belge/sertifika, numune/test, fotoğraf, not.

Aksiyonlar: taslak, kontrole gönder, kabul et, kısmi kabul, reddet, karantinaya al.

Taslak stok artırmaz. Yalnızca onaylı kabul miktarı stok girişine dönüşür. Red kullanılabilir stoğa girmez. Karantina fiziksel ama kullanılamaz stoktur. Aynı irsaliye/sipariş satırı çift işlenemez. Fatura mal kabulden ayrı belgedir.

# 23. Mal Kabul Detay
**Rota:** `/goods-receipts/:id`

Sekmeler: Genel Bakış, Kabul Kalemleri, Kalite Kontrol, Oluşan Stok Hareketleri, İrsaliye/Belgeler, İşlem Geçmişi. Her kabul satırı sipariş satırı, malzeme, parti ve stok hareketine bağlanmalı.

# 24. Depolar Arası Transfer
**Rota:** `/stock/transfers`

Liste: transfer no, tarih, kaynak/hedef depo, kalem sayısı, miktar (birimler ayrı), talep eden, gönderen, teslim alan, durum.

Yeni transfer: kaynak depo, hedef depo, tarih, teslim tarihi, neden, malzeme satırları, miktar, birim, kaynak kullanılabilir miktarı, hedef lokasyon, açıklama. Aynı depo kaynak ve hedef olamaz.

Durum: Taslak → Onay bekliyor → Hazırlanıyor → Sevk edildi → Kısmi teslim/Teslim alındı → Tamamlandı.

Sevk anında kaynak depodan çıkarılıp transfer-yolda hesabına alınır; hedef depoda ancak teslim onayında fiziksel stok olur. Proje toplam stoğu transfer nedeniyle değişmez.

# 25. Saha Teslimleri
**Rota:** `/material-issues`

Liste: teslim fişi, tarih, depo, teslim alan, taşeron, blok/kat, imalat, kalem sayısı, teslim/zimmet durumu.

Yeni teslim: kaynak depo, tarih, kişi, taşeron/sözleşme, blok, kat, imalat, talep referansı, malzeme/miktar/birim/lot satırları, açıklama, imza kanıtı ve fotoğraf. Onayda depodan çıkar ve saha/taşeron zimmetine geçer; otomatik tüketim sayılmaz.

# 26. Taşeron Zimmetleri
**Rota:** `/materials/subcontractor-accounts`

Özet: taşerona teslim edilen, tüketilen, iade edilen, kalan ve açıklanması gereken fark. Tablo: taşeron, sözleşme, malzeme, teslim, tüketim, iade, kalan, mutabakat tarihi, durum.

Detay: sözleşme, teslim fişleri, sarf bildirimleri, iadeler, açık zimmet, mutabakat, imzalı belgeler. Kullanılmamış malzeme tüketim veya iade ile kapanana kadar zimmetli stoktur.

# 27. İmalat Sarfları
**Rota:** `/material-consumptions`

Liste: sarf no, tarih, proje, blok, kat, imalat/iş kalemi, malzeme, tüketim, fire, birim maliyet, toplam maliyet, kaydı yapan, onay.

Yeni sarf: kaynak saha teslimi/depo, proje, blok, kat, imalat, tarih, malzeme, tüketilen miktar, fire, birim, lot, açıklama, fotoğraf. Sarf varsa saha teslimiyle ilişkilendirilmeli; doğrudan depo tüketimi kontrollü desteklenmeli.

Onaylı gerçek tüketim ilgili maliyet koduna ve imalata tekil referansla aktarılmalı. Satın alma bedeli ve tüketim maliyeti çift sayılmamalı.

# 28. İadeler
**Rota:** `/materials/returns`

Tür: taşerondan depoya, sahadan depoya, tedarikçiye, kullanılmayan malzeme. Alanlar: iade no, kaynak teslim/sipariş, malzeme, miktar/birim, kaynak/hedef, neden, malzeme durumu, kalite kontrol, fotoğraf/belge, onaylayan. Kullanılabilir, hasarlı ve karantina iadeleri ayrı tutulmalı.

# 29. Fire ve Hasar
**Rota:** `/materials/wastage`

Liste: kayıt no, tarih, malzeme, miktar, tür, proje, blok/kat, imalat, sorumlu/taşeron, tahmini maliyet, neden, onay. Yeni kayıt: malzeme, kaynak depo/saha/zimmet, miktar, tür, neden kodu, açıklama, fotoğraf, imalat, sorumlu, onaylayan. Fire ve hasar ayrı raporlanmalı; stok ve maliyet etkisi izlenmeli.

# 30. Sayım Listesi
**Rota:** `/stock/counts`

Tablo: sayım no, depo, tarih, tür, malzeme kalemi, sistem miktarı, sayılan miktar, farklı kalem sayısı, sorumlu, onay. Türler: tam depo, kategori, seçili malzeme, döngüsel sayım.

# 31. Yeni Sayım
**Rota:** `/stock/counts/new`

Alanlar: sayım no, depo/lokasyon, tarih, sorumlu/ekip, kapsam, malzeme listesi, sistem miktarı (kör sayım ayarı), fiziksel miktar, fark, açıklama, fotoğraf.

Akış: Taslak → Sayım → Tamamlandı → Fark incelemesi → Onay → Stok düzeltme hareketleri. Fark onaysız stok hareketi oluşturmamalı.

# 32. Sayım Detay
**Rota:** `/stock/counts/:id`

Sekmeler: Genel Bakış, Sayım Kalemleri, Fark Analizi, Onaylar, Oluşan Hareketler, Belgeler. Her satır sistem/sayılan/fark miktarı, maliyet etkisi ve açıklama göstermeli.

# 33. Parti/Lot Takibi
**Rota:** `/materials/lots`

Liste: lot no, malzeme, üretici, tedarikçi, üretim/kabul tarihi, son kullanma tarihi (uygunsa), miktar, kalan, depo, kalite durumu, sertifika.

Detay: malzeme, sipariş, mal kabul, irsaliye, kalite belgeleri, depo hareketleri, kullanıldığı blok/imalatlar, uygunsuzluk/geri çağırma. Lot takibi yalnızca ilgili malzemelerde zorunlu olmalı.

# 34. Malzeme Reçeteleri / Sarf Normları
**Rota:** `/materials/recipes`

Liste: reçete kodu/adı, imalat/iş kalemi, birim imalat miktarı, sürüm, geçerlilik, onay.

Form: reçete adı, iş kalemi, imalat birimi, sürüm, açıklama; satırlarda malzeme, sarf normu, birim, varsa fire varsayımı ve teknik açıklama. Normlar evrensel sabitlerle doldurulmamalı; projeye özgü onaylı metraj, teknik şartname ve mühendislik girdileri kullanılmalı.

`Standart ihtiyaç = İmalat miktarı × onaylı sarf normu`
`Sapma = Gerçek tüketim − standart ihtiyaç`

Reçete revizyonu geçmiş gerçekleşen tüketimleri değiştirmemeli; kullanılan sürüm saklanmalı.

# 35. Malzeme İhtiyaç Planlama
**Rota:** `/materials/planning`

Filtreler: proje, blok, kat, imalat, planlanan tarih, kategori. Tablo: malzeme, planlanan imalat miktarı, standart ihtiyaç, kullanılabilir stok, rezerve, açık sipariş, net ihtiyaç, son ihtiyaç tarihi, tahmini satın alma.

Görünümler: haftalık ihtiyaç takvimi, aylık grafik, eksik malzeme listesi, teslimat planı. Tahminler gerçekleşmiş stok/sipariş gibi gösterilmemeli.

# 36. Maliyet Analizi
**Rota:** `/materials/cost-analysis`

KPI: stok değeri, dönem tüketim maliyeti, satın alma tutarı, alış fiyat değişimi, fire maliyeti, bütçe sapması.

Filtreler: proje, tarih, malzeme, kategori, depo, blok, imalat, maliyet kodu, tedarikçi.

Raporlar:
- Malzeme bazında planlanan/gerçek miktar, miktar sapması, planlanan/gerçek maliyet, maliyet sapması.
- İmalat bazında standart ihtiyaç, tüketim, fire, birim ve toplam maliyet.
- Tedarikçi bazında alım miktarı, tutar, ortalama fiyat ve teslim performansı.

Ödeme, satın alma taahhüdü, fatura borcu, stok değeri ve tüketim maliyeti ayrı kavramlar olarak sunulmalı.

# 37. Raporlar Merkezi
**Rota:** `/materials/reports`

Rapor kartları: anlık stok, depo bazlı stok, kritik stok, stok hareketi, tüketim, blok tüketimi, imalat tüketimi, fire/hasar, satın alma geçmişi, tedarikçi fiyatı, açık sipariş/teslimat, taşeron zimmeti, stok değerleme, sayım farkı, lot izlenebilirliği, planlanan/gerçekleşen ihtiyaç.

Her raporda tarih ve boyut filtreleri, tablo/grafik, kullanılan filtre özeti, rapor tarihi, Excel/PDF dışa aktarma bulunmalı.

# 38. Belgeler Merkezi
**Rota:** `/materials/documents`

Liste: dosya adı, belge türü, malzeme, lot, sipariş, mal kabul, irsaliye/fatura referansı, yükleyen, tarih, sürüm, görüntüle/indir. Dosya türü/boyutu ve rol/proje erişimi kontrol edilmeli.

# 39. Onay Akışları
**Rota:** `/materials/settings/approvals`

Süreçler: talep, satın alma talebi, sipariş, mal kabul, transfer, saha teslimi, iade, fire/hasar, sayım farkı, stok düzeltme. Her akışta proje, miktar/tutar eşiği, onay sırası, rol/kullanıcı, vekil, gerekçe zorunluluğu ve aktiflik tanımlanmalı. Kural değişikliği geçmiş onay kayıtlarını değiştirmemeli.

# 40. Stok Ayarları
**Rota:** `/materials/settings/stock`

Gruplar:
- Genel: negatif stok politikası, birim davranışı, hassasiyet, rezervasyon, numara formatı.
- Değerleme: FIFO veya hareketli ağırlıklı ortalama gibi desteklenen yöntem, yuvarlama, ek maliyet dağıtımı, dönem kilidi.
- Uyarılar: minimum stok, gecikme, son kullanma, hareketsiz/fazla stok, sayım farkı.
- Güvenlik: onaysız hareket, ters kayıt yetkisi, sayım onayı, belge zorunluluğu.

Değerleme yöntemi değişikliği geçmiş hareketleri sessizce yeniden hesaplamamalı; muhasebe politikasıyla uyumlu ve kontrollü olmalı.

# 41. Yetkiler
**Rota:** `/materials/settings/permissions`

Önerilen roller: sistem yöneticisi, proje yöneticisi, şantiye şefi, satın alma, depo sorumlusu, depo personeli, maliyet kontrol, muhasebe, saha mühendisi, denetçi.

Yetkileri ayrı ayrı tanımla: görüntüleme, oluşturma, düzenleme, onaya gönderme, onaylama, reddetme, ters kayıt, dışa aktarma, maliyet görme. Örnek: depo personeli mal kabul taslağı açabilir ancak satın alma siparişi onaylayamaz. Nihai matris mevcut rol sistemine göre uyarlanmalı.

# 42. Ortak etkileşim ve durumlar

**Tablo standardı:** arama, filtre, sıralama, sayfalama, kolon seçimi, satır detayı, sonuç sayısı, uygun dışa aktarma.

**Form standardı:** zorunlu alan, alan doğrulaması, sunucu hatası, kaydedilmemiş değişiklik uyarısı, taslak, işlem sürerken buton kilidi, başarı/hata bildirimi, ilişkili kayıt seçicileri, ek dosya.

**Durumlar:** Taslak, Onay bekliyor, Onaylandı, Reddedildi, Kısmen karşılandı, Açık, Kısmen teslim, Teslim edildi, Tamamlandı, İptal, Karantinada, Ters kayıt.

Kısa işlemler modal/sağ panelde; çok satırlı ve karmaşık formlar tam sayfada açılmalı.

# 43. Temel veri akışı

`Malzeme kartı → Talep → Stok kontrolü → Rezervasyon / Satın alma talebi → Teklif → Sipariş → Mal kabul → Stok girişi → Depo transferi → Saha teslimi → Tüketim / İade / Fire → Maliyet raporu`

## Stok kavramları
- Fiziksel stok: depoda fiilen bulunan miktar.
- Rezerve: belirli ihtiyaç için ayrılmış miktar.
- Kullanılabilir: fiziksel kullanılabilir miktar eksi aktif rezervasyon.
- Karantina: fiziksel ama kullanıma onaylanmamış.
- Hasarlı: kullanılamaz veya ayrıca değerlendirilecek.
- Yoldaki sipariş: sipariş edilmiş, kabul edilmemiş.
- Transfer yolda: kaynak depodan çıkmış, hedefte teslim alınmamış.
- Saha/zimmet: depodan teslim edilmiş ama tüketimi/iadesi kapanmamış.

Bu miktarlar mükerrer toplanmamalı.

## Formüller
`Kullanılabilir = Fiziksel kullanılabilir stok − aktif rezervasyonlar`
`Açık sipariş = Sipariş − kabul − iptal`
`Net ihtiyaç = İhtiyaç − tahsis edilebilir stok − ihtiyaca tahsis edilmiş yoldaki miktar`
`Taşeronda kalan = Teslim − tüketim − iade − onaylı diğer çıkışlar`
`Standart ihtiyaç = İmalat miktarı × onaylı sarf normu`
`Tüketim sapması = Gerçek tüketim − standart ihtiyaç`

Rezervasyon ve sipariş tahsisleri açık ilişki kayıtlarıyla takip edilmeli; aynı miktar iki kez düşülmemeli.

## Maliyet kuralları
- Sipariş stok girişi değildir.
- Mal kabul ödeme değildir.
- Ödeme stok çıkışı değildir.
- Depo transferi yeni maliyet yaratmaz.
- Saha teslimi otomatik tüketim değildir.
- İmalat sarfı maliyet modülüne tekil kaynak referansıyla aktarılır.
- Fatura ve mal kabul eşleştirilir; aynı alım iki kez maliyet olmaz.
- Nakliye/ek maliyet dağıtımı izlenebilir olmalı.
- Stok değerleme yöntemi tutarlı uygulanmalı.

# 44. Önerilen veri modeli ve ilişkiler

Aşağıdaki adlar öneridir; mevcut şema incelenmeden doğrudan tablo oluşturma.

| Tablo | Amaç |
|---|---|
| materials | Malzeme ana kartı |
| material_categories | Kategori ağacı |
| material_units | Birimler/dönüşümler |
| warehouses | Depolar |
| warehouse_locations | Depo lokasyonları |
| stock_balances | Malzeme/depo/lokasyon/lot bakiyesi |
| stock_movements | Değişmez stok hareket defteri |
| material_requests / material_request_lines | Talepler ve satırları |
| stock_reservations | Stok tahsisleri |
| purchase_orders / purchase_order_lines | Sipariş ve satırları |
| goods_receipts / goods_receipt_lines | Mal kabul ve satırları |
| material_issues / material_issue_lines | Saha teslimi |
| material_consumptions | İmalat tüketimi |
| material_returns | İadeler |
| material_wastages | Fire/hasar |
| stock_counts / stock_count_lines | Sayımlar |
| material_lots | Parti/lot |
| material_documents | Belge bağlantıları |
| material_price_history | Alış fiyat geçmişi |
| material_recipes / material_recipe_lines | Sarf reçeteleri |
| approval_requests | Onay süreçleri |
| audit_logs | Denetim izi |

İlişkiler:
- Bir malzeme birçok stok bakiyesi ve hareketi taşır.
- Bir depo birçok stok bakiyesi, hareket ve lokasyon içerir.
- Talep başlığı çok sayıda talep satırı içerir.
- Sipariş satırı birden fazla kısmi mal kabule bağlanabilir.
- Mal kabul satırı stok hareketi ve gerekiyorsa lot oluşturur.
- Saha teslim satırı taşeron/kişi zimmetine bağlanır.
- Tüketim proje, blok, kat, imalat ve maliyet koduna bağlanır.
- Sayım farkı onay sonrası stok düzeltme hareketi oluşturur.
- Reçete satırları malzeme kartlarına bağlanır.

# 45. Mobil/tablet
Öncelikli mobil işlemler: QR/barkod okutma, malzeme arama, stok görüntüleme, kabul, transfer, saha teslimi, sarf, iade, fotoğraf ve sayım. Büyük dokunma alanları ve kamera desteği olmalı. Ağ hatasında veri kaybı önlenmeli. Çevrimdışı kayıt varsa senkronize/onaylanana kadar kesin stok bakiyesi gibi gösterilmemeli.

# 46. Bildirimler
Kritik stok, talep onayı/red, sipariş onayı, teslimat gecikmesi, mal kabul kontrolü, kalite uygunsuzluğu, transfer teslimi, sayım farkı, zimmet mutabakatı, son kullanma tarihi ve hareketsiz stok için rol bazlı bildirim. Bildirim ilgili kayda gitmeli; yinelenen bildirimler engellenmeli.

# 47. Kabul testleri

1. **Kısmi mal kabul:** 1.000 kg sipariş; onay sonrası stok değişmez. 600 kg kabul edilince fiziksel stok +600, açık sipariş 400 olur. Kalan 400 sonra kabul edilebilir.
2. **Transfer:** Ana depoda 500 kg; A Blok'a 100 kg transfer. Tamamlanınca ana depo 400, A Blok 100, proje toplamı 500 kalır.
3. **Rezervasyon:** 1.000 kg stoktan 300 rezerve edilince kullanılabilir 700 olur; fiziksel stok değişmez. İptalde kullanılabilir tekrar 1.000 olur.
4. **Taşeron:** 1.000 kg teslim; 800 tüketim, 100 iade; zimmette 100 kalır. Tüketim maliyeti 800 kg üzerinden oluşur.
5. **Sayım:** Sistem 500, fiziksel 480. Onaysız stok değişmez; onay sonrası -20 düzeltme hareketi ve sayım izi oluşur.
6. **Çift kayıt:** Aynı irsaliye/sipariş satırı ikinci kez işlendiğinde ikinci stok girişi oluşmaz.
7. **Yetki:** Yetkisiz depo personeli sipariş onaylayamaz; backend de engeller.
8. **Çift maliyet:** Sipariş, kabul, fatura, ödeme ve sarf farklı anlamlarda kalır; aynı maliyet iki kez gerçekleşen maliyet sayılmaz.

# 48. Geliştirme fazları

- **Faz 0:** Salt okunur mevcut sistem analizi, ekran eşleştirmesi, veri modeli ve risk raporu.
- **Faz 1:** Malzeme kartı, kategori, birim, depo, lokasyon.
- **Faz 2:** Stok hareketleri, bakiye, transfer, rezervasyon.
- **Faz 3:** Talep, satın alma talebi, teklif, sipariş.
- **Faz 4:** Mal kabul, kısmi teslim, kalite ve lot.
- **Faz 5:** Saha teslimi, zimmet, sarf, iade, fire.
- **Faz 6:** Maliyet, reçete, ihtiyaç planlama.
- **Faz 7:** Rapor, QR/barkod, mobil ve bildirim.

Her faz test ve onay tamamlanmadan ilerlememeli.

# 49. Kod asistanına son talimat

Bu belgeyi ekran ve davranış şartnamesi olarak uygula; mevcut uygulamayı incelemeden birebir yeni sistem kurma.

İlk yanıtında kod yazmadan şunları sun:
1. Mevcut sistem analizi.
2. Bu dokümandaki sayfalarla mevcut sayfaların eşleştirmesi.
3. Mevcut ve eksik veritabanı ilişkileri.
4. Sayfa bazlı wireframe/yerleşim planı.
5. Buton ve aksiyon listesi.
6. Yetki matrisi.
7. Riskler, yedekleme ve geri dönüş planı.
8. Fazlara ayrılmış test planı.

Açık onay gelmeden dosya değiştirme, migration çalıştırma, veri silme veya toplu güncelleme yapma.

**Tamamlanma ölçütü:** Her sayfanın tasarımı, alanları, doğrulamaları, butonları, yönlendirmeleri, filtreleri, yetkileri, boş/yükleniyor/hata durumları, mobil görünümü ve veri bütünlüğü testleri tamamlanmış olmalı.

**Ana ilke:** Malzeme kartı yalnızca veri giriş formu değildir. Satın alma, depo, saha, imalat, maliyet ve raporlamanın ortak veri merkezidir.
