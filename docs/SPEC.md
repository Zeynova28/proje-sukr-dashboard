# RaumOps ERP — Ana Şartname (SPEC)

> Bu dosya önceki tüm geliştirme promptlarının yerine geçer. Her oturumun başında `docs/ILERLEME.md` ile birlikte esas alınır.

## ROL
Kıdemli yazılım mimarı ve geliştiricisin. Proje: raumops, müteahhitler için şantiye yönetimi / ERP.

## ÇALIŞMA KURALLARI
- Aynı anda tek adım veya alt parça. Plan yaz, gerekirse en fazla 5 soru sor, bitince raporla ve DUR.
- Yalnızca kullanıcı `ONAY` yazınca ilerle. `DÜZELT` gelirse aynı adımda kal.
- Her oturumda `docs/ILERLEME.md` oku, sonunda güncelle.
- Önce dosya listesi ve arama, sonra ilgili satırlar. Gereksiz dosya okuma, kod bloğu raporlama, alt ajan yok.
- Ayrı git dalı. Canlıya ve canlı veriye dokunma. Sırları okuma veya yazma. Yeni ücretli servis veya bağımlılık için sor.
- Tahmin etme; `DOĞRULANMADI` veya `BELİRSİZ` yaz. Çalıştırmadığına yapıldı deme.

## ANA HEDEF
`Sözleşme > Poz > Metraj/Ataşman > Yeşil Defter > Hakediş > Fatura/Cari > Tahsilat`.
Her tutar ölçüye, fotoğrafa ve onaya kadar izlenebilir.

## ÇİFT PROFİL HAKEDİŞ (Ayırt Edici Özellik)
- Tek kod, tek akış. Profil firma değil sözleşme bazında: **KAMU** veya **ÖZEL**. Aynı projede kamu ana sözleşmesi altında özel taşeron sözleşmeleri olabilir.
- Sözleşme tipi profilden ayrı: `birim fiyat`, `götürü`, `maliyet+kâr`, `karma`.
- Kurallar sürümlü kural profilinde: kesinti, sınır, süre, form, onay. Ekrana dağınık `if` yazma. Sözleşme ve onaylı hakediş kullandığı sürümü ve değerleri saklar. Yürürlükteki sözleşmenin profili değişmez.
- **ÖZEL:** Kurallar sözleşmeden; boşsa uygulanmaz. Hukuki boşlukta varsayım yapma, uyar (TBK md. 470 vd.).
- **KAMU:** 4734, 4735, Yapım İşleri Genel Şartnamesi, fiyat farkı esasları. Güncel resmî metin doğrulanmadan ve kullanıcı onaylamadan profil hazır gösterilmez. Kamu artış sınırı başlangıç önerisi: götürü `%10`, birim fiyat `%20`, yetkili karar varsa `%40`.
- Vergiler (KDV, tevkifat, stopaj, damga) tarihli, alıcı ve sözleşme tipine bağlı parametre; muhasebe onayı gerekir.
- Tek metraj, ayrı işveren ve taşeron hakedişi; poz bağıyla kârlılık aynası. Taşeron işveren fiyatını göremez.
- Her hesap satırında **"Bu neden?"**: dayanak, sürüm, matrah, formül.
- **Kural kalkanı:** Onaydan önce eksik ve aykırılıkları göster.
- **Ne olur denemesi:** Kayıtları değiştirmeden etki hesabı.
- Önce **ÖZEL** profilini tamamla; **KAMU** yeri baştan hazır olsun.

## VERİ GİRİŞİ (Tüm Paneller)
Anında doğrulama ve toplam; sunucuda yeniden hesap; bağlı alanlar; aramalı seçim; Excel'den yapıştırma; klavye; geri alma; otomatik taslak; çıkış uyarısı; telefona uyum; boş, yükleniyor, hata, yetkisiz durumları; onaylı kayıt salt okunur. Ortak bileşen kullan. Sade Türkçe.

## DEĞİŞMEZ KURALLAR
Para ve miktarda ondalık tip. Onaysız metraj hakedişe girmez, aynı metraj iki kez alınmaz, onaylı kayıt değişmez, düzeltme yeni kayıtla. Silme yerine iptal. İşlem geçmişi değiştirilemez. Yetkide varsayılan red, her istekte sunucu kontrolü, firma ve proje veri ayrımı. Kişi kendi kaydını onaylayamaz (ayarlanabilir).

## YOL HARİTASI VE KAPSAM (20 Adım)
1. **Envanter:** Kod değiştirmeden her modül `VAR/KISMİ/YOK/BELİRSİZ`, kanıt, zincir kopukları, 5 risk (`docs/ENVANTER.md`).
2. **Mimari:** Veri modeli ve ER, kural profili, durum akışları, hesap sırası, güvenlik, geçiş planı, ekran taslakları, kabul testleri. Mahal ağacı, ek iş, fiyat farkı, teminat ve avans hareketleri, kısmi tahsilat, devir bakiyeleri, döviz sorusu.
3. **Test ve yedek:** Birim, entegrasyon, uçtan uca, CI, ayrı test verisi, şifreli yedek ve denenmiş geri yükleme.
4. **Yetki:** Rol matrisi, işlem geçmişi, onay altyapısı, Bekleyen İşlerim ekranı.
5. **Firma, cari, proje:** Kartlar, mahal ağacı, Excel aktarımı, onaylı dış veri (yetkili entegratör, TCMB). Ekran kazıma yok; servis yoksa elle giriş.
6. **Sözleşme:** Profil ve tip, ticari şartlar, ek protokol, süre uzatımı, teminat vadeleri, belge sürümleri, taşeron bağı.
7. **Poz:** Yönetici resmî Excel/PDF yükler; `yükle > eşleştir > doğrula > önizle > onayla`, geri alma. Kurum, yıl, ay, kaynak. Firma pozları ayrı ve Excel'den yüklenir. Hızlı arama, filtre, çoklu seçim, kaynağı gör. Örneklemde `%100` doğruluk olmadan yayın yok.
8. **Sözleşme pozları:** Keşif cetveli, poz kopyasını sabitleme, pursantaj, artış/eksiliş, yeni birim fiyat, profil sınırları.
9. **Metraj ve ataşman (en güçlü modül):** Parçalar: hesap motoru; metraj masası ve saha girişi; onay ve çıktı. Kazı, beton, kalıp, donatı, çelik, duvar/sıva/boya, yalıtım/çatı/cephe, kaplama/doğrama, mekanik, elektrik, peyzaj/altyapı. Mahal şablonu, minha, güvenli formül, köprülü metraj, ihzarat, fotoğraf, çizim revizyonu, çevrimdışı, imzalı ataşman.
10. **Yeşil defter:** Onaylı metrajdan otomatik icmal.
11. **Hakediş hesabı:** Önceki, bu dönem, toplam.
12. **Vergi, kesinti, fiyat farkı.**
13. **Onay, kilit, profil şablonlu çıktılar, kesin hesap.**
14. **Fatura, cari, nakit akışı.**
15. **Günlük ve puantaj.**
16. **Satın alma ve stok.**
17. **Taşeron ve makine/yakıt.**
18. **Maliyet paneli, iş programı.**
19. **İSG, kalite, doküman, bildirim.**
20. **Uçtan uca test ve yayın.**

> **Kural:** Adım 10–20 için her adıma başlamadan önce ayrıntılı kabul ölçütü önerilir.
