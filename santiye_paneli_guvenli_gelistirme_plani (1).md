# Şantiye Paneli -- İnceleme, Eksikler ve Geliştirme Yol Haritası

> Bu doküman, mevcut Şantiye Paneli uygulamasını geliştirmek için kod
> asistanına/terminal üzerinden çalışan geliştirme aracına verilecek bir
> görev tanımıdır.
>
> **Önemli:** Önce mevcut kod tabanını, veritabanını, kullanılan
> teknolojileri ve çalışan özellikleri incele. Mevcut çalışan yapıyı
> bozmadan ilerle. Teknoloji yığınını, dosya adlarını veya veritabanı
> şemasını varsayma. Büyük değişikliklerden önce plan çıkar ve onay
> gerektiren yıkıcı işlemler yapma.

------------------------------------------------------------------------

## 1. Projenin amacı

Mevcut uygulama; inşaat projelerinin, blokların, katların, imalat
kalemlerinin, ilerleme oranlarının ve taşeron sözleşmelerinin takip
edildiği bir **Şantiye ve Proje Yönetim Sistemi** olarak
geliştirilecektir.

Hedef; imalat takibi, saha raporları, metraj, iş programı, taşeron,
hakediş, maliyet, malzeme, kalite kontrol ve raporlama süreçlerini tek
sistemde birleştirmektir.

Uygulama hem ofis/yönetim hem de şantiye personeli tarafından
kullanılabilecek şekilde tasarlanmalıdır. Mobil kullanım da
desteklenmelidir.

## 2. Mevcut uygulamada görülen modüller

Ekran görüntülerinde aşağıdaki bölümler görülmektedir:

-   Genel ilerleme paneli
-   Proje seçimi ve yeni proje oluşturma
-   Blok bazlı ilerleme
-   Blok × Kat matrisi
-   Haftalık karşılaştırma
-   Sözleşmeler ve taşeronlar
-   Yönetici paneli / kullanıcı alanı

Mevcut arayüz sade, sol menülü ve kart tabanlıdır. Bu temel tasarım
korunmalı; yeni modüller aynı tasarım diliyle eklenmelidir.

**Not:** Ekran görüntüleri yalnızca arayüzün bir bölümünü gösterir. Kod,
veritabanı ve arka uç davranışları henüz denetlenmiş değildir. Aşağıdaki
maddelerden önce mevcut özelliklerin gerçekten bulunup bulunmadığı
kontrol edilmelidir.

------------------------------------------------------------------------

## 3. İlk aşama: Mevcut sistemi denetle ve hataları düzelt

Yeni modüllere başlamadan önce mevcut sistemin doğruluğu güvence altına
alınmalıdır.

### 3.1 İlerleme hesaplamalarını merkezileştir

Ekran görüntülerinde farklı yerlerde şu değerler görülmektedir:

-   Genel ilerleme: `%7,2`
-   Blok bazlı değerler: `%2,4`, `%2,7`, `%1,7`, `%1,0`, `%0,8`, `%34,7`
-   Blok × Kat ekranında genel değer: `%0,2`
-   Matris içindeki bir imalat grubunda: `%20,6`

Bu değerlerin farklı kapsam veya projelere ait olması mümkün olsa da
aynı proje/kapsam için tutarsızlık olup olmadığı araştırılmalıdır.

Yapılacaklar:

1.  İlerleme yüzdesinin hangi veri alanlarından hesaplandığını bul.
2.  Proje, blok, kat ve imalat grubu seviyelerinde hesaplama
    kapsamlarını açıkça tanımla.
3.  Tek bir merkezi hesaplama servisi/fonksiyonu oluştur.
4.  Aynı kapsam için tüm ekranlarda aynı hesaplama sonucunu kullan.
5.  İmalat ağırlıkları ile miktar gerçekleşmelerini birbirinden ayır.
6.  Toplam ağırlık sıfır veya boşsa sıfıra bölme yapma; kullanıcıya `—`
    veya `Veri girilmedi` göster.
7.  Yüzdelerin 0--100 aralığında kalmasını doğrula.
8.  Hesaplama mantığını otomatik testlerle güvence altına al.

Önerilen temel miktar hesabı:

`Gerçekleşme (%) = Gerçekleşen miktar / Toplam sözleşme veya hedef miktarı × 100`

Ağırlıklı genel ilerleme için:

`Genel ilerleme (%) = Σ (imalat gerçekleşme oranı × imalat ağırlığı) / Σ (geçerli imalat ağırlıkları)`

Bu formüller mevcut iş modeline göre uyarlanmalıdır. Aynı işin hem blok
hem kat hem proje seviyesinde iki kez sayılmasına izin verilmemelidir.

### 3.2 NaN ve geçersiz veri sorunlarını gider

Matris ekranında `NaN` görüldüğü için aşağıdakileri kontrol et:

-   Sıfıra bölme
-   Boş veya null metraj
-   Tanımlanmamış ağırlık
-   Sayısal olmayan veri
-   İmalat grubu tanımlanmamış kayıt
-   Hatalı yüzde veya negatif miktar

Kullanıcı arayüzünde `NaN`, `Infinity`, `undefined` gibi teknik değerler
gösterilmemelidir.

### 3.3 Proje ve filtre tutarlılığını denetle

Ekran görüntülerinde bir ekranda sözleşme sayısı 0 iken başka bir
ekranda 41 sözleşme ve 29 yapılan / 12 kalan bilgisi görülmektedir.

Bunun farklı proje seçimi, filtre, veri kapsamı veya hesaplama
hatasından kaynaklanıp kaynaklanmadığını bul.

Her modülün aktif proje kimliğiyle doğru filtrelendiğini kontrol et.
Projeler arası veri karışmasına izin verme.

### 3.4 Haftalık karşılaştırmayı gerçek geçmiş veriye bağla

Haftalık ekranda güncel yüzdeler görünürken haftalık karşılaştırma kaydı
olmadığı mesajı yer almaktadır.

Aşağıdakileri geliştir:

-   Haftalık ilerleme snapshot/kayıt mekanizması
-   Kayıt tarihi ve kayıt sahibi
-   Önceki hafta ilerlemesi
-   Güncel hafta ilerlemesi
-   Haftalık fark
-   İstenirse haftalık hedef ve hedef sapması
-   Geçmiş haftaları seçebilme

Örnek tablo:

  Blok         Önceki hafta   Bu hafta   Değişim
  ---------- -------------- ---------- ---------
  1\. Blok              %15        %18   +3 puan
  2\. Blok              %20        %24   +4 puan

Örnek değerlerdir; gerçek uygulamada veritabanındaki snapshot
kayıtlarından hesaplanmalıdır. Geçmiş kayıtlar bugünkü veriden geriye
dönük uydurulmamalıdır.

### 3.5 Matris kullanımını geliştir

Her imalatın yalnızca tamamlandı/tamamlanmadı şeklinde işaretlenmesi
yeterli olmayabilir.

İmalat durumları:

-   Başlamadı
-   Devam ediyor
-   Tamamlandı
-   Kontrol bekliyor
-   Hatalı / düzeltme gerekiyor
-   Onaylandı

Her değişiklikte aşağıdakiler tutulmalıdır:

-   İşlemi yapan kullanıcı
-   İşlem tarihi ve saati
-   Önceki durum
-   Yeni durum
-   Açıklama
-   İlgili blok, kat ve imalat kalemi

Matris ekranına arama, filtreleme, sıralama, sabit başlık/sütun, toplu
işlem ve Excel dışa aktarma eklenmesi değerlendirilmelidir.

------------------------------------------------------------------------

## 4. Eklenecek modüller

Yeni modüller mevcut mimariye uygun ve birbirleriyle ilişkili
geliştirilmelidir. Hepsini tek seferde yazmak yerine aşağıdaki sırayla
ilerle.

### 4.1 Günlük şantiye raporu

Her proje ve gün için rapor oluşturulabilmelidir.

Alanlar:

-   Rapor tarihi
-   Hava durumu, sıcaklık ve yağış (manuel veya güvenilir entegrasyon)
-   Sahadaki personel ve ekip sayısı
-   Gün içinde yapılan işler
-   Kullanılan malzemeler
-   Sahadaki iş makineleri
-   İş güvenliği olayları ve saha sorunları
-   Gecikme ve engeller
-   Alınan kararlar
-   Fotoğraflar ve ek dosyalar
-   Raporu hazırlayan ve onaylayan

Fotoğraflar proje, blok, kat ve imalat kalemiyle
ilişkilendirilebilmelidir. Fotoğrafın yüklenme zamanı ve yükleyen
kullanıcı kaydedilmelidir.

### 4.2 Metraj ve keşif

İmalat kalemleri için miktar bazlı takip oluştur.

Örnek birimler:

-   Beton: m³
-   Demir: kg veya ton
-   Duvar: m²
-   Sıva: m²
-   Şap: m²
-   Kablo: m
-   Kapı: adet

Her kalemde:

-   İmalat kodu ve adı
-   Birim
-   Toplam hedef/sözleşme miktarı
-   Önceki gerçekleşen miktar
-   Bu dönem gerçekleşen miktar
-   Birikimli gerçekleşen miktar
-   Kalan miktar
-   Birim fiyat
-   Tutar
-   Blok ve kat dağılımı
-   Ölçüm açıklaması ve ekleri

Miktarların blok/kat/proje toplamları birbiriyle tutarlı olmalıdır. Aynı
gerçekleşme birden fazla kez sayılmamalıdır.

### 4.3 Taşeron ve sözleşme yönetimi

Mevcut sözleşmeler ve taşeronlar ekranını detaylandır.

Taşeron kartında:

-   Firma adı ve ticari bilgiler
-   Yetkili kişi
-   Telefon ve e-posta
-   Vergi bilgileri (gerekiyorsa ve güvenli biçimde)
-   Sözleşme tarihi
-   İş başlangıç ve bitiş tarihi
-   Sözleşme bedeli
-   Sorumlu olduğu bloklar
-   Sorumlu olduğu imalatlar
-   Sözleşme miktarları ve birim fiyatlar
-   Hakediş geçmişi
-   Ödeme geçmişi
-   Kesintiler
-   Gecikmeler
-   Sözleşme ve ek dosyaları

Uyarılar:

-   Sözleşme bitiş tarihi yaklaşıyor
-   İş programı gecikiyor
-   Hakediş onay bekliyor
-   Sözleşme miktarı veya bedeli aşılıyor
-   Taşeron işi tamamlamadı

### 4.4 Hakediş yönetimi

Hakediş, ilgili taşeron sözleşmesi ve onaylı imalat/metraj kayıtlarıyla
bağlantılı olmalıdır.

Hakediş alanları:

-   Proje
-   Taşeron
-   Sözleşme
-   Hakediş sıra numarası
-   Dönem başlangıç ve bitiş tarihi
-   Blok / kat
-   İmalat kalemi
-   Birim
-   Sözleşme miktarı
-   Önceki hakediş miktarı
-   Bu dönem miktarı
-   Birikimli miktar
-   Birim fiyat
-   Brüt tutar
-   Kesintiler
-   Avans mahsubu
-   Vergi ve diğer yasal kalemler (işletmenin muhasebe gereksinimine
    göre)
-   Net ödenecek tutar
-   Onay durumu
-   Ödeme tarihi ve durumu
-   Hakediş eki / ölçüm tutanağı

İş akışı:

`Taslak → Kontrol bekliyor → Onaylandı → Ödeme bekliyor → Kısmen ödendi / Ödendi`

Onaysız veya ölçüm kaydı bulunmayan imalatlar için hakediş
oluşturulmasına ilişkin kurallar tanımlanmalıdır. Yetkili kullanıcı
istisna yaparsa gerekçe ve işlem geçmişi tutulmalıdır.

Örnek hesap:

`Dönem brüt tutarı = Bu dönem onaylı miktar × sözleşme birim fiyatı`

`Net tutar = Brüt tutar − kesintiler − mahsuplar +/− gerekli düzeltmeler`

Vergi ve kesinti hesapları mevzuat ve şirket uygulamasına göre
yapılandırılmalı; sabit ve doğrulanmamış oranlar kod içine
gömülmemelidir.

### 4.5 İş programı ve Gantt şeması

İş kalemleri için:

-   Planlanan başlangıç tarihi
-   Planlanan bitiş tarihi
-   Gerçek başlangıç tarihi
-   Gerçek bitiş tarihi
-   Süre
-   Sorumlu kişi/taşeron
-   Bağlı olduğu önceki işler
-   Kritik iş bilgisi
-   Planlanan ilerleme
-   Gerçekleşen ilerleme
-   Gecikme günü

Gantt görünümü, iş bağımlılıkları ve kritik işler desteklenmelidir. Bir
iş geciktiğinde bağlı işlere etkisi gösterilmelidir.

### 4.6 Bütçe ve maliyet yönetimi

Aşağıdaki maliyet gruplarını proje bazında takip et:

-   İlk bütçe
-   Güncel bütçe
-   Keşif bedeli
-   Sözleşme bedelleri
-   Taşeron hakedişleri
-   Malzeme giderleri
-   İşçilik giderleri
-   Makine ve ekipman giderleri
-   Genel giderler
-   Ödenen tutarlar
-   Kalan bütçe
-   Tahmini bitiş maliyeti

Planlanan ve gerçekleşen maliyetleri karşılaştır. Bütçe aşımlarını ve
maliyet değişikliklerini açıklama ve onay süreciyle kaydet.

### 4.7 Malzeme ve depo yönetimi

Malzeme kartları:

-   Malzeme kodu ve adı
-   Birim
-   Stok miktarı
-   Minimum stok seviyesi
-   Tedarikçi
-   Birim maliyet
-   Depo/lokasyon

Stok hareketleri:

-   Malzeme girişi
-   Malzeme çıkışı
-   İade
-   Depolar arası transfer
-   Fire / zayiat
-   Sayım düzeltmesi

Her hareket için tarih, miktar, kullanıcı, belge/irsaliye numarası ve
açıklama tutulmalıdır. Malzeme çıkışları proje, blok, kat veya imalatla
ilişkilendirilebilmelidir.

### 4.8 Kalite kontrol ve eksik işler

Kontrol listeleri oluşturulabilmelidir.

Örnek beton dökümü öncesi kontroller:

-   Kalıp kontrolü
-   Donatı kontrolü
-   Beton örtüsü kontrolü
-   Elektrik rezervasyonları
-   Mekanik rezervasyonları
-   Döküm onayı

Her kontrol için:

-   Kontrol maddesi
-   Sonuç
-   Sorumlu
-   Kontrol tarihi
-   Açıklama
-   Fotoğraf / ek
-   Düzeltici faaliyet
-   Tekrar kontrol sonucu
-   Onaylayan

Daire/mahal bazında eksik ve kusurlu işler de takip edilebilmelidir.

### 4.9 Doküman ve fotoğraf yönetimi

Proje dosyaları düzenli klasör veya etiketlerle saklanmalıdır:

-   Mimari projeler
-   Statik projeler
-   Mekanik projeler
-   Elektrik projeleri
-   Sözleşmeler
-   Tutanaklar
-   Hakediş ekleri
-   Günlük saha fotoğrafları
-   Kalite kontrol belgeleri

Dosya sürüm geçmişi, yükleyen kullanıcı, yükleme tarihi ve erişim
yetkisi tutulmalıdır.

### 4.10 Bildirim merkezi

Bildirim örnekleri:

-   İş programı gecikmesi
-   Onay bekleyen imalat
-   Onay bekleyen hakediş
-   Sözleşme bitiş tarihi yaklaşması
-   Minimum stok seviyesinin altına düşme
-   Kalite kontrol uygunsuzluğu
-   Bütçe aşımı
-   Yeni günlük rapor

Bildirimler kullanıcı rolü ve proje üyeliğine göre gösterilmelidir.

------------------------------------------------------------------------

## 5. Ana ekran ve arayüz geliştirmeleri

Mevcut sade tasarım korunmalı. Ekranlar gereksiz bilgiyle
doldurulmamalı.

Ana gösterge panelinde değerlendirilecek KPI'lar:

-   Genel gerçekleşen ilerleme
-   Planlanan ilerleme
-   Plan-gerçekleşen farkı
-   Gecikme gün sayısı
-   Aktif blok/alan sayısı
-   Tamamlanan ve devam eden imalatlar
-   Açık saha sorunları
-   Onay bekleyen hakedişler
-   Güncel bütçe ve kalan bütçe

Grafikler:

-   Blok bazlı ilerleme
-   Haftalık ilerleme trendi
-   İmalat grubu dağılımı
-   Planlanan / gerçekleşen ilerleme
-   Bütçe / gerçekleşen maliyet

Arayüz iyileştirmeleri:

-   Mobil ve tablet uyumluluğu
-   Matris için yatay kaydırma ve sabit başlıklar
-   Arama ve gelişmiş filtreler
-   Toplu işlem
-   Excel ve PDF dışa aktarma
-   Yükleme ve işlem sırasında anlaşılır durum göstergeleri
-   Boş veri ekranlarında açıklayıcı mesaj ve ilgili aksiyon
-   Hata mesajlarında teknik ayrıntı yerine anlaşılır kullanıcı dili

Renkler durum anlamı taşımalı; yalnızca renk ile bilgi verilmemeli.
Erişilebilirlik ve okunabilirlik korunmalıdır.

------------------------------------------------------------------------

## 6. Kullanıcı rolleri ve yetkilendirme

En az aşağıdaki roller değerlendirilmeli:

-   Sistem yöneticisi
-   Proje müdürü
-   Şantiye şefi
-   İnşaat mühendisi
-   Teknik ofis
-   Muhasebe
-   Taşeron

Yetkiler modül ve işlem bazında tanımlanmalıdır:

-   Görüntüleme
-   Oluşturma
-   Düzenleme
-   Silme
-   Onaylama
-   Dışa aktarma

Taşeron kullanıcıları yalnızca yetkili oldukları projeleri,
sözleşmeleri, imalatları ve kendi hakedişlerini görebilmelidir.

Kullanıcıların yetkileri sunucu tarafında da kontrol edilmelidir. Sadece
arayüzde buton gizlemek güvenlik için yeterli değildir.

------------------------------------------------------------------------

## 7. Teknik kalite ve güvenlik

Mevcut teknolojiye göre aşağıdakileri denetle ve uygula:

1.  Projeler arası veri izolasyonu
2.  Sunucu tarafı yetkilendirme
3.  Girdi doğrulama
4.  Veritabanı ilişkileri ve referans bütünlüğü
5.  Hata kayıtları ve izleme
6.  Düzenli yedekleme ve geri yükleme prosedürü
7.  İşlem geçmişi / audit log
8.  Dosya yükleme güvenliği ve dosya türü/boyutu kontrolleri
9.  Hassas ticari ve kişisel verilerin korunması
10. Kritik işlemlerde onay ve geri alma mekanizması
11. Otomatik testler
12. Veritabanı migration ve sürümleme disiplini

Önemli kayıtlar doğrudan ve iz bırakmadan silinmemelidir. Gerekirse
pasife alma veya soft delete yaklaşımı kullanılmalıdır. Finansal ve
hakediş kayıtlarında değişiklik geçmişi korunmalıdır.

------------------------------------------------------------------------

## 8. Önerilen menü yapısı

Mevcut sol menü aşağıdaki şekilde kademeli genişletilebilir:

### Proje Yönetimi

-   Genel Bakış
-   Projeler ve Bloklar
-   Blok × Kat Matrisi
-   İmalat ve İlerleme
-   İş Programı

### Saha Yönetimi

-   Günlük Şantiye Raporu
-   Metraj ve Keşif
-   Malzeme ve Depo
-   Kalite Kontrol
-   Fotoğraf ve Dokümanlar

### Ticari Yönetim

-   Sözleşmeler ve Taşeronlar
-   Hakedişler
-   Bütçe ve Maliyet
-   Ödemeler

### Raporlama ve Yönetim

-   Haftalık Karşılaştırma
-   Performans Raporları
-   Bildirimler
-   Kullanıcı ve Yetkiler
-   Sistem Ayarları

Menü, kullanıcının rolüne göre sadeleştirilebilir.

------------------------------------------------------------------------

## 9. Geliştirme sırası

### Faz 1 -- Mevcut sistemi sağlamlaştır

-   [ ] Kod tabanını ve mimariyi incele
-   [ ] Veritabanı şemasını ve ilişkileri incele
-   [ ] İlerleme hesaplamalarını merkezileştir
-   [ ] NaN ve geçersiz veri sorunlarını gider
-   [ ] Proje filtrelerini ve sayaçları doğrula
-   [ ] Haftalık snapshot sistemini kur
-   [ ] İşlem geçmişini ekle
-   [ ] Temel testleri yaz

### Faz 2 -- Saha ve miktar takibi

-   [ ] Günlük şantiye raporu
-   [ ] Fotoğraf ve doküman ilişkilendirme
-   [ ] Metraj ve keşif
-   [ ] İmalat durum/onay akışı
-   [ ] Mobil saha kullanımını iyileştir

### Faz 3 -- Ticari yönetim

-   [ ] Taşeron detay sayfaları
-   [ ] Sözleşme kalemleri ve miktarları
-   [ ] Hakediş
-   [ ] Ödeme takibi
-   [ ] Bütçe ve maliyet

### Faz 4 -- Planlama ve kalite

-   [ ] Gantt iş programı
-   [ ] İş bağımlılıkları ve gecikme analizi
-   [ ] Kalite kontrol
-   [ ] Eksik işler
-   [ ] Malzeme ve depo

### Faz 5 -- Raporlama ve ürünleştirme

-   [ ] Gelişmiş yönetim dashboard'u
-   [ ] PDF ve Excel raporları
-   [ ] Bildirim merkezi
-   [ ] Rol bazlı kullanıcı deneyimi
-   [ ] Çoklu proje / firma yapısının güvenlik denetimi
-   [ ] Yedekleme ve operasyon kontrolleri

------------------------------------------------------------------------

## 10. Kod asistanı için uygulama talimatı

Aşağıdaki talimatları geliştirme aracına görev olarak ver:

1.  Önce projeyi baştan sona incele. `package.json`, klasör yapısı,
    route'lar, bileşenler, API katmanı, veritabanı şeması ve mevcut
    testleri tespit et.
2.  Mevcut teknoloji yığınını değiştirme. Gereksiz yeni kütüphane
    ekleme.
3.  Önce mevcut özelliklerin hangilerinin gerçekten çalıştığını ve hangi
    verileri kullandığını raporla.
4.  Yukarıdaki Faz 1 maddeleri için somut bir uygulama planı ve
    etkilenecek dosyaların listesini çıkar.
5.  Veri kaybına neden olabilecek migration, tablo silme veya toplu veri
    değiştirme işlemlerini onaysız yapma.
6.  Küçük ve test edilebilir adımlarla ilerle.
7.  Her değişiklikten sonra ilgili testleri, lint ve build kontrollerini
    çalıştır.
8.  Mevcut ekranların görünümünü ve iş akışını gereksiz yere bozma.
9.  Hesaplama mantığını tek yerde tut; aynı iş kuralını farklı
    ekranlarda tekrar tekrar yazma.
10. Sahte/dummy veriyi gerçek veri gibi gösterme. Eksik veri varsa
    açıkça belirt.
11. Yeni modülleri mevcut proje, kullanıcı ve yetkilendirme yapısına
    bağla.
12. Her faz sonunda değişen dosyaları, veritabanı değişikliklerini, test
    sonuçlarını ve bilinen eksikleri özetle.
13. Bir sonraki faza geçmeden önce önceki fazın çalıştığını doğrula.

### İlk görev: Sadece analiz ve Faz 1 planı

İlk çalıştırmada hemen bütün modülleri geliştirmeye başlama.

Önce şu çıktıları üret:

-   Mevcut mimari özeti
-   Kullanılan teknoloji ve kütüphaneler
-   Veritabanı tabloları ve ilişkileri
-   Mevcut modüllerin çalışma durumu
-   İlerleme yüzdesinin mevcut hesaplama yöntemi
-   NaN oluşmasının muhtemel kaynağı ve doğrulanmış nedeni
-   Proje filtrelerinin çalışma biçimi
-   Haftalık karşılaştırma verisinin nasıl tutulduğu
-   Güvenlik ve yetkilendirme açıkları
-   Faz 1 için dosya bazlı uygulama planı
-   Riskler ve test senaryoları

Analiz bittikten sonra Faz 1'i küçük adımlarla uygula. Bilinmeyen
konularda varsayım yapma; önce koddan ve veritabanından doğrula.

------------------------------------------------------------------------

## 11. Tamamlanma kriterleri

Bir özellik tamamlandı sayılmadan önce:

-   Doğru proje ve kullanıcı kapsamında çalışmalı.
-   Boş ve hatalı verilerde çökmemeli.
-   Yetki kontrolleri sunucu tarafında yapılmalı.
-   İşlem geçmişi gereken yerlerde tutulmalı.
-   İlgili otomatik testler geçmeli.
-   Mobil ve masaüstü ekranlarında kullanılabilir olmalı.
-   Hata ve boş durum mesajları anlaşılır olmalı.
-   Mevcut modüllerle veri tutarlılığı korunmalı.
-   Build ve lint kontrolleri başarılı olmalı.

**Öncelik:** Önce mevcut verinin doğruluğunu ve ilerleme hesaplarını
düzelt. Sonra saha/metraj modüllerini, ardından hakediş ve maliyeti
geliştir. Yeni modül eklemek uğruna mevcut çalışan sistemi bozma.

------------------------------------------------------------------------

# 12. Zorunlu güvenlik protokolü -- değişikliklerden önce risk azaltma

> **Gerçekçi güvenlik notu:** Yazılım geliştirmede riski mutlak sıfıra
> indirmek garanti edilemez. Bu protokol; veri kaybı, çalışan sistemi
> bozma, yetkisiz erişim ve geri alınamayan değişiklik olasılığını
> mümkün olduğunca azaltmak için zorunludur. Kod asistanı bu kuralları
> diğer geliştirme talimatlarından öncelikli kabul etmelidir.

## 12.1 İlk oturum: salt okunur inceleme

İlk aşamada hiçbir dosyayı değiştirme, hiçbir paket kurma, migration
çalıştırma, veritabanına yazma veya servis yapılandırmasını değiştirme.

Yalnızca salt okunur inceleme yap ve raporla:

-   Git çalışma ağacı durumu ve mevcut branch
-   Proje klasör yapısı ve teknoloji yığını
-   Uygulamanın nasıl çalıştırıldığı
-   Veritabanı türü, şema ve migration geçmişi
-   Ortam değişkenlerinin adları (değerlerini veya sırları yazdırma)
-   Mevcut test, lint ve build komutları
-   Mevcut yedekleme ve geri yükleme yöntemleri
-   Harici servisler ve entegrasyonlar
-   Üretim, test ve geliştirme ortamlarının ayrımı

Gizli anahtarları, parolaları, erişim tokenlarını veya kişisel verileri
terminal çıktısına ya da rapora kopyalama.

## 12.2 Değişiklik öncesi zorunlu yedek ve geri dönüş planı

Herhangi bir değişiklikten önce:

1.  Kullanıcının mevcut dosyalarını ve Git değişikliklerini kontrol et.
    Kullanıcıya ait değişiklikleri asla ezme, silme veya otomatik stash
    etme.
2.  Temiz ve ayrı bir Git branch oluşturulmasını öner. Branch oluşturmak
    için bile mevcut değişiklikleri koru.
3.  Mevcut kaynak kodun ve veritabanının yedekleme yöntemini belirle.
4.  Veritabanı yedeğinin gerçekten oluştuğunu doğrula; dosya boyutu ve
    mümkünse bütünlük kontrolü yap.
5.  Geri yükleme prosedürünü yazılı olarak hazırla. Yedek alınmış olması
    tek başına yeterli değildir; geri yükleme yöntemi doğrulanmadan
    riskli veritabanı işlemi yapma.
6.  Üretim veritabanına doğrudan bağlanma veya üretim verisi üzerinde
    deneme yapma.
7.  Yedek alınamıyorsa, geri yükleme yöntemi bilinmiyorsa veya ortamın
    üretim olup olmadığı belirsizse değişiklik yapmayı durdur ve
    kullanıcıdan yönlendirme iste.

## 12.3 Açık onay olmadan yapılması yasak işlemler

Aşağıdaki işlemler için önce ne yapılacağını, hangi dosya/veri/ortamın
etkileneceğini, olası sonuçları ve geri dönüş planını açıkla; ardından
kullanıcıdan açık onay al:

-   Veritabanı şeması değiştirmek veya migration çalıştırmak
-   Tablo, kolon, kayıt veya dosya silmek
-   Toplu veri güncellemek veya dönüştürmek
-   Mevcut kayıtların üzerine yazmak
-   Paket/bağımlılık eklemek, kaldırmak veya büyük sürüm yükseltmek
-   Kimlik doğrulama, yetkilendirme veya oturum mekanizmasını
    değiştirmek
-   Ortam değişkeni, sunucu, DNS, hosting veya deployment ayarlarını
    değiştirmek
-   Üretime deploy etmek
-   E-posta, SMS, ödeme veya başka harici servislere gerçek işlem
    göndermek
-   Kullanıcı verilerini dışarı aktarmak veya üçüncü taraf servise
    göndermek

Kullanıcının genel "devam et" ifadesini, bu listede yer alan belirli
riskli işlem için verilmiş açık onay sayma. Onay; işlem, ortam ve
etkiler belirtilerek alınmalıdır.

## 12.4 İzole geliştirme ortamı

-   Mümkünse ayrı bir development/test veritabanı kullan.
-   Üretim verisini test ortamına kopyalama. Gerekirse anonimleştirilmiş
    örnek veri kullan.
-   Test ortamı üretim servislerine e-posta, SMS, ödeme veya bildirim
    göndermemeli.
-   Test verileri gerçek müşterilere veya taşeronlara ulaşmamalı.
-   Üretim kimlik bilgileri yerel geliştirme ortamında kullanılmamalı.
-   Geliştirme ortamı ile üretim ortamı arasında açık ve doğrulanabilir
    ayrım bulunmalı.

## 12.5 Küçük, izlenebilir ve geri alınabilir değişiklikler

-   Tek seferde yalnızca bir küçük iş kalemi uygula.
-   Değişiklikten önce etkilenecek dosyaları ve davranışı listele.
-   İlgisiz dosyalara dokunma ve kapsam dışı refactor yapma.
-   Her küçük değişiklikten sonra diff'i incele.
-   Her aşamada testleri çalıştır.
-   Test başarısızsa yeni işe geçme; önce hatayı açıkla ve düzeltme
    planı sun.
-   Büyük değişiklikleri tek commit altında toplama.
-   Kullanıcı onayı olmadan commit, push veya deploy yapma.
-   Otomatik biçimlendirme veya toplu düzenleme ile ilgisiz dosyaları
    değiştirme.

## 12.6 Veritabanı ve veri bütünlüğü kuralları

-   Şema değişikliklerini mümkün olduğunca geriye uyumlu tasarla.
-   Yıkıcı migration yerine önce yeni alan ekleme, veri geçişi,
    doğrulama ve daha sonra eski alanı kaldırma yaklaşımını değerlendir.
-   Migration öncesi etkilenecek kayıt sayısını ve örnek kayıtları salt
    okunur sorguyla raporla.
-   Büyük veri güncellemelerini transaction içinde yap; transaction
    desteği yoksa güvenli alternatif plan sun.
-   Benzersiz kayıt, foreign key ve gerekli bütünlük kısıtlarını koru.
-   Para ve miktar hesaplarında kayan nokta hatalarını önlemek için
    mevcut teknolojiye uygun kesin hassasiyetli veri tipleri kullan.
-   Tarih, saat, para birimi, birim ve yuvarlama kurallarını açıkça
    tanımla.
-   Eski veriyi otomatik olarak tahmin ederek doldurma.
-   Migration başarısız olursa kısmi değişiklik bırakmadığını doğrula.
-   Silme yerine mümkünse pasife alma/soft delete kullan; finansal ve
    denetim kayıtlarının geçmişini koru.

## 12.7 İlerleme hesapları için özel güvenlik kontrolleri

-   Hesaplamaları gerçek proje verisi üzerinde değiştirmeden önce test
    verisiyle doğrula.
-   Proje, blok, kat ve imalat toplamlarının birbirini tutup tutmadığını
    kontrol et.
-   Aynı imalatın farklı seviyelerde iki kez sayılmasını engelle.
-   Sıfır veya eksik payda, null değer, negatif miktar, hedefi aşan
    gerçekleşme ve eksik ağırlık durumlarını ele al.
-   Hesaplama değişikliğinden önce eski sonuçları salt okunur raporla;
    yeni sonuçları test ortamında karşılaştır.
-   Mevcut raporların sonuçları değişiyorsa farkları kullanıcıya göster
    ve onay almadan üretim verisini yeniden hesaplama.

## 12.8 Güvenlik ve yetkilendirme testleri

-   Yetkiyi yalnızca arayüzde değil API/server katmanında uygula.
-   Bir kullanıcının başka projeye ait kayıtları ID değiştirerek
    okuyamadığını veya değiştiremediğini test et.
-   Taşeronun yalnızca kendi yetkili kayıtlarına erişebildiğini doğrula.
-   Dosya erişiminde de proje ve rol yetkisini uygula.
-   Gizli bilgileri loglara yazma.
-   Hata mesajlarında parola, token, bağlantı dizesi veya hassas veri
    gösterme.
-   Kritik işlemlerde kim, ne zaman, ne yaptı bilgisini kaydet.

## 12.9 Her aşama için zorunlu kontrol listesi

Bir değişikliği tamamlandı saymadan önce:

-   [ ] Öncesi/sonrası diff incelendi.
-   [ ] Kullanıcıya ait mevcut değişiklikler korundu.
-   [ ] İlgili birim ve entegrasyon testleri geçti.
-   [ ] Lint kontrolü geçti.
-   [ ] Build başarılı oldu.
-   [ ] Yetki ve proje izolasyonu test edildi (etkilenen alanlarda).
-   [ ] Veritabanı bütünlüğü doğrulandı (etkilenen alanlarda).
-   [ ] Mobil ve masaüstü görünüm kontrol edildi (arayüz değiştiyse).
-   [ ] Geri dönüş adımları yazıldı.
-   [ ] Değişen dosyalar ve bilinen riskler raporlandı.

Bir kontrol başarısızsa "tamamlandı" deme. Başarısız kontrolü, etkisini
ve çözümünü açıkça bildir.

## 12.10 Durma koşulları

Aşağıdaki durumlardan biri oluşursa işlem yapmayı durdur:

-   Yedek alınamıyor veya geri yükleme yöntemi doğrulanamıyor.
-   Üretim ve test ortamı ayırt edilemiyor.
-   Kullanıcıya ait bekleyen değişiklikler var ve bunların nasıl
    korunacağı belirsiz.
-   Veri modeli veya iş kuralı anlaşılamıyor.
-   İlerleme hesabının doğru iş tanımı net değil.
-   Migration veri kaybına yol açabilir.
-   Testler başarısız veya mevcut test komutları bilinmiyor.
-   Yetkilendirme açığı tespit edildi.
-   İşlem beklenenden fazla dosya veya veri alanını etkiliyor.

Durduğunda tahmin yürütme veya riski gizleyerek devam etme. Bulguları ve
gereken kararı kullanıcıya sun.

------------------------------------------------------------------------

## 13. Kod asistanına verilecek en güvenli başlangıç komutu

Aşağıdaki metni ilk görev olarak kullan:

``` text
santiye_paneli_gelistirme_yol_haritasi.md dosyasının tamamını oku.

GÜVENLİK PROTOKOLÜNÜ tüm diğer talimatlardan öncelikli uygula.

İLK AŞAMADA SADECE SALT OKUNUR ANALİZ YAP:
- Hiçbir dosyayı değiştirme.
- Paket kurma veya kaldırma.
- Migration çalıştırma.
- Veritabanına yazma veya kayıt güncelleme.
- Commit, push veya deploy yapma.
- Üretim ortamına bağlanma.
- Gizli anahtarları veya parolaları ekrana yazdırma.

Önce mevcut mimariyi, teknoloji yığınını, veritabanını,
mevcut Git değişikliklerini, test komutlarını, yedekleme ve
geri yükleme yöntemlerini incele.

Ardından:
1. Mevcut sistemin durumunu raporla.
2. Riskleri önem derecesine göre sırala.
3. Faz 1 için dosya bazlı ve küçük adımlı plan hazırla.
4. Her adımın etkilenecek dosyalarını ve verilerini belirt.
5. Test ve geri dönüş planını yaz.
6. Hangi adımların açık onay gerektirdiğini belirt.

Bu analizden sonra DUR. Ben açıkça onay vermeden hiçbir
dosyada veya veritabanında değişiklik yapma.
```

**Bu güvenlik protokolü, geliştirme talimatlarının ayrılmaz
parçasıdır.** Hız veya otomasyon uğruna yedekleme, doğrulama, onay ve
geri dönüş adımları atlanamaz.
