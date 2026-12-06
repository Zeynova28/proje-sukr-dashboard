# Hakediş İnteraktif Giriş ve Veri Tanımlama Dokümanı

**Kaynak dosya:** `Hakediş+Taslak_R01_ss.xlsx`  
**Amaç:** Kaynak Excel'deki hakediş bölümünde bulunan bütün sayfa, alan ve veri girişlerini kapsayan interaktif giriş ekranının kapsamını tanımlamak.

> Bu doküman, yüklenen Excel dosyasındaki sayfa adları, görünen başlıklar ve hücre/formül yapısı esas alınarak hazırlanmıştır. Kaynak dosyada bulunan örnek firma, proje, tarih, imalat ve tutar değerleri kullanıcıya ait gerçek proje bilgisi kabul edilmemelidir.

---

## 1. Kaynak Excel'in sayfa yapısı

Dosyada toplam **16 çalışma sayfası** bulunmaktadır:

1. `Kapak`
2. `İcmal-Hakediş Raporu`
3. `Yeşil Defter`
4. `Diğer Kesintiler`
5. `Ödeme Takip Tablosu`
6. `01`
7. `02`
8. `03`
9. `04`
10. `05`
11. `06`
12. `07`
13. `08`
14. `09`
15. `10`
16. `11`

İnteraktif giriş sistemi bu 16 sayfanın tamamındaki kullanıcı tarafından girilen bilgileri kapsamalıdır. Formül hücreleri mümkün olduğunca kullanıcı girişinden ayrı tutulmalı; hesaplanan alanlar otomatik üretilmelidir.

---

## 2. Kapak – Yüklenici Hakediş Raporu

### 2.1. Proje ve sözleşme bilgileri

| Alan | Açıklama |
|---|---|
| Hakediş rapor numarası | Kapaktaki rapor numarası |
| İşveren | İşverenin adı/unvanı |
| Yüklenici | Yüklenicinin adı/unvanı |
| Şantiye | Şantiye/proje lokasyonu |
| İşin adı | Sözleşmedeki işin adı |
| İş başlangıç | İşe başlama tarihi |
| İş bitiş | İş bitiş tarihi |
| Sözleşme bedeli | Sözleşme tutarı |
| Sözleşme ilerleme durumu | Kaynak dosyada formülle hesaplanan oran |
| Hakedişi hazırlayan | Hakedişi hazırlayan kişi |
| Düzenlenme tarihi | Hakedişin düzenlenme tarihi |
| Sözleşme no | Sözleşme numarası |
| İmalat dönemi | İlgili hakedişin dönemi |

### 2.2. Hakediş tutar özeti

- Toplam hakediş tutarı
- Bir önceki hakediş tutarı
- Bu hakediş tutarı
- Bu hakediş KDV tutarı
- Tevkifat
- Bu hakediş genel toplamı (KDV dahil)

### 2.3. Avans kesintisi

- Verilen avans miktarı
- Bu hakedişe kadar kesilen avans
- Bu hakedişten kesilen avans oranı/tutarı
- Toplam kesilen avans
- Kalan avans

### 2.4. Teminat kesintisi

- Bu hakedişe kadar kesilen teminat
- Bu hakedişten kesilen teminat oranı/tutarı
- Toplam kesilen teminat tutarı

### 2.5. Barter kesintisi

- Verilen barter miktarı
- Bu hakedişe kadar kesilen barter
- Bu hakedişten kesilen barter oranı/tutarı
- Toplam kesilen barter
- Kalan barter

### 2.6. Stopaj kesintisi

- Bu hakedişe kadar kesilen stopaj
- Bu hakedişten kesilen stopaj oranı/tutarı
- Toplam kesilen stopaj tutarı

### 2.7. Diğer kesintiler ve ödeme

- Bu hakedişe kadar kesilen diğer kesinti tutarı
- Bu hakedişten kesilen diğer kesinti tutarı
- Toplam kesilen diğer kesinti tutarı
- Toplam kesintiler
- Bu hakediş kesintileri tutarı
- Bu hakediş ödenecek tutar (KDV dahil)
- Nakit ödeme oranı ve tutarı
- Çek ödeme oranı ve tutarı
- Çek vadesi

### 2.8. Onay ve imza alanları

- Teknik ofis mühendisi/mimarı
- Teknik ofis müdürü
- Şantiye şefi
- Proje müdürü
- Her yetkili için onay tarihi
- Yüklenici adı/unvanı, imza yetkilisi ve imza tarihi
- İşveren adı/unvanı, imza yetkilisi ve imza tarihi
- Kapakta yer alan hakedişin sözleşme haklarından feragat anlamına gelmediğine ilişkin açıklama metni

---

## 3. İcmal – Hakediş Raporu

### 3.1. Üst bilgiler

- İşveren bilgisi
- Proje/şantiye bilgisi
- İşin adı
- Düzenlenme tarihi

### 3.2. İcmal tablosu sütunları

| Sütun | Alan |
|---|---|
| A | Sıra no |
| B | Sözleşme / YBF |
| C | İmalatın cinsi |
| E | Keşif miktarı |
| F | Birim (BR) |
| G | Birim fiyat |
| H | Önceki hakediş miktarı |
| I | Bu hakediş miktarı |
| J | Toplam miktar |
| K | Önceki hakediş tutarı |
| L | Bu hakediş tutarı |
| M | Toplam tutar |
| O | Kaynak dosyada formüllü ilerleme/oran alanı |
| Q | Sözleşme tutarı |

Kaynak sayfada ayrıca aşağıdaki bölüm başlıkları vardır:

- Genel toplam
- Sözleşme işleri
- Sözleşme dışı işler
- Sözleşme dışı tutanaklar
- Genel toplam satırı

Tabloda 1–32 sıra numaralı imalat satırları için alanlar bulunur. Bazı satırlar bölüm başlığı veya boş/formüllü satır olarak kullanılmıştır. Giriş ekranında bölüm ayrımı korunmalıdır.

### 3.3. Hesaplama bağlantıları

- Önceki hakediş miktarı, yeşil defterdeki önceki miktarla ilişkilidir.
- Bu hakediş miktarı, yeşil defterdeki bu hakediş miktarıyla ilişkilidir.
- Toplam miktar, yeşil defter toplam miktarıyla ilişkilidir.
- Önceki, bu ve toplam tutarlar birim fiyat ve miktarlardan hesaplanır.
- Sözleşme tutarı keşif miktarı × birim fiyat ilişkisiyle hesaplanır.

---

## 4. Yeşil Defter

### 4.1. Tablo sütunları

| Sütun | Alan |
|---|---|
| A | Sıra no |
| B | İmalatın cinsi |
| D | Birim (BR) |
| E | Önceki hakediş miktarı |
| F | Bu hakediş miktarı |
| G | Toplam miktar |

### 4.2. Bölümler ve kapasite

- Genel toplam
- Sözleşme işleri
- Sözleşme dışı işler
- Sözleşme dışı tutanaklar
- Kaynak sayfada 1–11 sıra numaralı imalat bağlantıları yer alır.
- Ayrıca aşağı doğru devam eden boş satırlar bulunur; interaktif yapıda imalat listesi genişletilebilir olmalıdır.

### 4.3. Hesaplama bağlantıları

- İmalatın cinsi ve birimi icmal sayfasındaki ilgili satırlarla bağlantılıdır.
- Önceki hakediş miktarı, bu hakediş miktarı ve toplam miktar metraj cetvellerinden beslenir.
- Toplam miktar, ilgili metraj sayfasındaki hakediş dönemleri toplamıyla ilişkilidir.

---

## 5. Diğer Kesintiler

Kaynak Excel'de kesinti tablosu 16 kesinti satırı ve bir toplam satırından oluşur.

### 5.1. Kesinti tablosu sütunları

| Sütun | Alan |
|---|---|
| B | Kesinti grubu / başlığı |
| C | Kesinti açıklaması |
| D | Genel toplam |
| E | Önceki hakediş |
| F | Bu hakediş |
| G–V | Dönemsel kesinti tutarları |

Kaynak dosyada G–V sütunlarında Eylül 2024–Aralık 2025 dönemlerini gösteren tarih başlıkları vardır. İnteraktif sistemde dönem tarihleri proje/hakediş takvimine göre düzenlenebilir olmalıdır.

### 5.2. Kaynak dosyada bulunan kesinti kalemleri

**Ortak Alan**
1. Ortak Alan Kesintisi (Çöp Kesintisi)

**Ceza Kesintileri**
2. İş Güvenliği Ceza Kesintisi
3. Teknik Personel Bulundurmama Kesintisi
4. Ara Termin Gecikme Cezası
5. Nefaset Kesintisi

**İmalata Yönelik Kesintiler**
6. İşçilik (Tadilat Genel) Kesintisi
7. İş Makinası Çalışma Kesintisi
8. İmalata Zarar Verme Kesintisi

**Sözleşme ve Diğer Kesintiler**
9. Şantiye Temizlik Atık Kesintisi
10. OSGB Hizmet Kesintisi (İş Güvenliği Kesintisi)
11. OSGB Hizmet Kesintisi (C Sınıfı Kesintisi)
12. Sağlık Tarama Kesintisi
13. Eğitim Kesintisi
14. OSGB Periyodik Bakım Kesintisi

**Yapılan Ödeme Kesintisi**
15. SGK Prim Kesintisi
16. Şantiyeden Verilen Avans Kesintisi

### 5.3. Otomatik hesaplamalar

- Her kesinti kaleminin dönemsel tutarlarının toplamı genel toplamı oluşturur.
- Önceki hakediş ve bu hakediş tutarları ayrı izlenir.
- Bu hakediş kesintisi, genel toplam ile önceki hakediş tutarı arasındaki fark olarak hesaplanır.
- Her dönem sütunu için toplam kesinti satırı bulunur.

---

## 6. Ödeme Takip Tablosu

### 6.1. Tablo sütunları

| Sütun | Alan |
|---|---|
| B | Hakediş no |
| C | Hakediş tarihi |
| D | Hakediş tutarı |
| E | KDV |
| F | Toplam hakediş |
| G | Avans kesintisi |
| H | Teminat kesintisi |
| I | Barter kesintisi |
| J | Stopaj kesintisi |
| K | Diğer kesintiler |
| L | Kesintiler toplamı |
| M | Net ödeme tutarı |

### 6.2. Dönem kapasitesi

- Hakediş 1–15 satırları
- Genel toplam satırı

### 6.3. Otomatik hesaplamalar

- KDV tutarı
- KDV dahil toplam hakediş
- Kesintiler toplamı
- Net ödeme tutarı
- Tüm dönemlerin genel toplamı

**Kaynak dosya notu:** Ödeme Takip Tablosu'nda KDV formülü yüzde 18 sabit değerle yazılmıştır. Kapak sayfasında ise KDV ve tevkifat oranları ayrı hücrelerden hesaplanmaktadır. İnteraktif tasarımda bu oranlar tek bir kaynaktan yönetilebilir hale getirilmeli; kaynak dosyadaki mevcut sabit değerler sessizce güncel mevzuat oranı olarak kabul edilmemelidir. Kullanılacak oran proje/sözleşme ve ilgili işlem için kullanıcı tarafından doğrulanmalıdır.

---

## 7. Metraj Cetvelleri – 01 ile 11

Kaynak Excel'de 11 ayrı metraj cetveli bulunmaktadır. Her cetvelde ortak olarak:

- Proje
- İşin adı
- İşin cinsi
- Sayfa no
- Birim
- Hakediş numarası
- Bölüm toplamı
- Bir önceki sayfadan devreden toplam
- Toplam miktar
- Hak.01–Hak.15 dönem sütunları

bulunur.

Her cetvelde hakediş dönemleri ayrı izlenir. İlgili satırın ölçü/miktar sonucu, seçilen hakediş numarasına göre dönem toplamına aktarılır.

### 7.1. Geometrik metraj cetvelleri

Kaynak sayfalar: `01`, `02`, `03`, `04`, `06`, `07`, `08`, `09`, `10`

Bu sayfalardaki temel giriş alanları:

| Alan | Açıklama |
|---|---|
| Sıra no | Metraj satır numarası |
| Hakediş no | Hak.01–Hak.15 |
| Açıklama | Mahal/imalat/ölçüm açıklaması |
| Adet | Adet çarpanı |
| Benzer | Tekrarlanan benzer ölçü sayısı |
| Genişlik | Genişlik ölçüsü |
| Boy | Boy/uzunluk ölçüsü |
| Yükseklik | Yükseklik ölçüsü |
| Birim | Hesaplanan miktarın birimi |
| Toplam | Ölçü çarpanlarının çarpımı |

Kaynak dosyada miktar hesabı `ADET × BENZER × GENİŞLİK × BOY × YÜKSEKLİK` çarpımıyla formüle edilmiştir. Kullanılmayan ölçü alanları 1 veya uygun değerle ele alınmalıdır; boş değerlerin formül sonucunu nasıl etkilediği uygulamada kontrol edilmelidir.

### 7.2. Tarih ve tutanak esaslı metraj cetvelleri

Kaynak sayfalar: `05` ve `11`

Bu sayfalardaki temel giriş alanları:

- Sıra no
- Hakediş no
- Tarih
- Tutanak no
- Açıklama
- Birim
- Toplam miktar/tutar

Kaynak sayfa `11` örneklerinde miktar/tutar alanında açıklama içeren çarpım formülleri (ör. adet × birim bedel) kullanılmıştır. İnteraktif tasarımda açıklama metni ile sayısal hesap girdileri birbirinden ayrılmalı; hesaplanan sonuç otomatik gösterilmelidir.

### 7.3. Metraj cetvellerinde satır kapasitesi

Kaynak sayfalarda 8–57 satırları arasında 50 metraj satırı için sıra numarası bulunmaktadır. İnteraktif form bu kapasiteyi en az 50 satır olarak sağlamalı; daha fazla kayıt gerekirse yeni satır eklenebilmelidir.

---

## 8. İnteraktif giriş ekranının işleyişi

İnteraktif sistem aşağıdaki bölümlere ayrılmalıdır:

1. **Proje ve sözleşme tanımı:** Kapak sayfasındaki tüm proje ve sözleşme bilgileri.
2. **Hakediş dönemi tanımı:** Hakediş no, dönem başlangıç/bitiş tarihi ve düzenlenme tarihi.
3. **İcmal imalat tanımları:** Sözleşme/YBF kodu, imalat cinsi, keşif miktarı, birim ve birim fiyat.
4. **Yeşil defter miktarları:** Önceki, bu hakediş ve toplam miktarlar.
5. **Metraj girişleri:** 01–11 cetvellerinin tamamı; ilgili cetvelin kendi alan yapısıyla.
6. **Kesinti girişleri:** Kaynak dosyadaki 16 kesinti kalemi ve dönemsel tutarlar.
7. **Ödeme takip girişleri:** 15 hakediş dönemi için tutar, KDV ve kesinti alanları.
8. **Kapak ödeme/mahsup bilgileri:** Avans, teminat, barter, stopaj, diğer kesintiler, nakit ve çek dağılımı.
9. **Onay ve imza bilgileri:** Şantiye onayları, işveren/yüklenici bilgileri ve tarihler.

### 8.1. Kullanıcı girişi ve otomatik hesap ayrımı

**Kullanıcının gireceği alanlar:**
- Proje/sözleşme tanımları
- İmalat kodu, cinsi, keşif miktarı, birim ve birim fiyat
- Hakediş dönemi ve numarası
- Metraj ölçüleri, açıklamalar, tarihler ve tutanak numaraları
- Kesinti tutarları
- Avans, teminat, barter ve stopaj bilgileri/oranları
- KDV/tevkifat oranı (işlem için teyit edilmiş değer)
- Ödeme dağılımı ve çek vadesi
- Onay ve imza yetkilileri

**Sistemin hesaplayacağı alanlar:**
- Metraj miktarları
- Önceki/şimdiki/toplam miktarlar
- Önceki/şimdiki/toplam imalat tutarları
- Sözleşme tutarları ve genel toplamlar
- Dönemsel ve toplam kesintiler
- KDV ve tevkifat tutarları
- Avans/teminat/barter/stopaj mahsupları ve kalan bakiyeler
- Kesintiler toplamı
- Net ödenecek tutar
- Nakit ve çek tutarları
- Hakediş ilerleme oranları

---

## 9. Kaynak dosyadaki örnek veriler ve doğrulanması gereken hususlar

Kaynak dosyada örnek proje/firma isimleri, örnek imalat açıklamaları, örnek tarihler, tutarlar ve ölçüler bulunmaktadır. Bunlar yeni projeye otomatik olarak gerçek veri gibi aktarılmamalıdır.

Kaynak dosyada ayrıca:
- Kapak sayfasında örnek KDV oranı `%20` ve tevkifat oranı `%40` hücre değerleri bulunmaktadır.
- Ödeme Takip Tablosu'nda KDV hesabı `%18` sabit katsayıyla formüle edilmiştir.
- Kapak sayfasında örnek ödeme dağılımı `%50 nakit / %50 çek (90 günlük)` şeklindedir.
- Örnek avans, teminat ve barter tutarları girilmiştir.
- Diğer Kesintiler sayfasında Eylül 2024–Aralık 2025 dönem başlıkları bulunmaktadır.
- Bazı formüller sayfalar arası hücre referanslarıyla çalışmaktadır.

Bunlar kaynak şablonun mevcut durumunu gösterir; yeni projede kullanılacak oran, tarih, ödeme şartı veya sözleşme kuralı olarak varsayılmamalıdır. Yeni giriş ekranında kullanıcı tarafından doğrulanmalı ve tek bir tutarlı veri kaynağından yönetilmelidir.

---

## 10. Tamlık kontrol listesi

İnteraktif sistem tamamlandığında aşağıdaki maddelerin tümü karşılanmalıdır:

- [ ] Kapak sayfasındaki tüm proje/sözleşme alanları
- [ ] Kapak sayfasındaki hakediş tutar özeti
- [ ] Avans, teminat, barter ve stopaj alanları
- [ ] Diğer kesintilerin kapakla bağlantısı
- [ ] KDV ve tevkifat alanları
- [ ] Nakit/çek ödeme ve vade bilgileri
- [ ] Şantiye, yüklenici ve işveren onay/imza alanları
- [ ] İcmal tablosundaki tüm sütunlar ve bölüm başlıkları
- [ ] Yeşil Defter'deki tüm sütunlar ve imalat bağlantıları
- [ ] Diğer Kesintiler'deki 16 kesinti kalemi
- [ ] Diğer Kesintiler'deki dönemsel G–V sütunları ve toplam satırı
- [ ] Ödeme Takip Tablosu'ndaki tüm sütunlar ve 15 hakediş dönemi
- [ ] Metraj cetveli 01
- [ ] Metraj cetveli 02
- [ ] Metraj cetveli 03
- [ ] Metraj cetveli 04
- [ ] Metraj cetveli 05
- [ ] Metraj cetveli 06
- [ ] Metraj cetveli 07
- [ ] Metraj cetveli 08
- [ ] Metraj cetveli 09
- [ ] Metraj cetveli 10
- [ ] Metraj cetveli 11
- [ ] Metraj cetvellerindeki Hak.01–Hak.15 dönem ayrımı
- [ ] Metraj satırlarında en az 50 kayıt kapasitesi
- [ ] Önceki/şimdiki/toplam miktar bağlantıları
- [ ] İcmal–Yeşil Defter–Metraj bağlantıları
- [ ] Kesinti–Kapak–Ödeme Takip bağlantıları
- [ ] Formül hücrelerinin kullanıcı girişiyle yanlışlıkla bozulmasının önlenmesi

---

## 11. Nihai kabul ölçütü

İnteraktif hakediş giriş ekranı, kaynak Excel'deki **16 çalışma sayfasının tamamında bulunan kullanıcı giriş alanlarını** kapsamalıdır. Yalnızca proje bilgilerini toplayan kısa bir form yeterli değildir.

Kullanıcı bütün proje, imalat, metraj, kesinti, ödeme ve onay verilerini girebilmeli; hesaplanabilir alanlar otomatik hesaplanmalı; sonuçlar kaynak Excel'deki ilgili sayfa ve bölümlere aktarılabilecek şekilde düzenlenmelidir.

**Not:** Bu Markdown dosyası kapsam ve alan tanımıdır. Tek başına Excel formüllerini çalıştıran bir uygulama veya Excel dosyasına veri aktaran bir yazılım değildir.
