# RaumOps ERP — Poz Kütüphanesi Kullanım Akışı (Adım 7)

## 1. Kapsam
- **Ana Poz Kütüphanesi & Fiyat Versiyonları:** Resmî (`resmi`) ve şirket özel (`ozel`) pozları ayrı sınıflandırır; önceki yıl fiyat versiyonları immutable trigger ile korunur (`position_price_versions`).
- **5 Adımlı Özel Poz Sihirbazı (`yeni-poz`):** Poz bilgileri → Teknik tarif → Birim fiyat analizi (detaylı analiz / manuel / tedarikçi teklifi / mevcut pozdan kopya) → Kaynak & tarih → Kontrol & kayıt (`/api/poz/custom`).
- **Birim Fiyat Analizi & Şablon:** Malzeme, işçilik, makine, nakliye, taşeron ve diğer giderler; fire %, genel gider % ve kâr % ile deterministik hesaplanır; sunucu kayıtta birim fiyatı yeniden hesaplar.
- **Poz Dedektifi (`/api/poz/detective`):** Poz kodu bilmeden açıklamadan arama yapar, benzerlik skoru üretir, **otomatik kesin eşleşme kabul etmez** ve birim/kalite sınıfı/nakliye uyuşmazlıklarını açıkça gösterir.
- **Eşleştirme Uyarısı:** Resmî pozun kodu/fiyatı/açıklaması değişirse özel poza uyarı üretilir; özel pozun kendi analizi asla kendiliğinden değiştirilmez.
- **Excel/CSV Aktarımı:** SHA-256 tekrar kontrolü, manuel sütun eşleme, şablon kaydetme, %5 hata eşiği ve atomik yayım mevcuttur (PDF OCR henüz `"Yakında"`).
