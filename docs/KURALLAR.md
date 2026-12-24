# RaumOps ERP — Kalıcı Geliştirme Kuralları

> **Zorunlu Okuma:** Her adımın başında `docs/ILERLEME.md` ile birlikte bu dosya okunur ve her adımın bitiş raporunda aşağıdaki kontrol listesi tek tek doğrulanır.

## 1. İnteraktif Veri Girişi Kuralı (Tüm Veri Giriş Panelleri)
Her veri giriş paneli aşağıdaki 9 ilkeyi karşılar; bir özellik o panel için anlamsızsa adım bitiş raporunda gerekçesi açıkça yazılır:

1. **Anlık Doğrulama:** Yazarken doğrular; hatayı ilgili alanın hemen yanında, kullanıcıya çözüm önerisiyle birlikte gösterir.
2. **Anlık Hesap + Sunucu Doğrulaması:** Toplam, miktar ve tutarları istemcide anında hesaplar; kayıt sırasında sunucu/RPC tüm hesapları yeniden hesaplayıp doğrular (istemci tutarına körü körüne güvenmez).
3. **Koşullu Alanlar ve Otomatik Doldurma:** Seçime göre ilgili alanları gösterir, gizler veya otomatik doldurur (örn. poz seçilince birim ve birim fiyat otomatik gelir).
4. **Aramalı Seçim + Satır İçi Yeni Ekle:** İlişkili kart seçimlerinde aramalı combobox/select sunar ve kullanıcı formdan çıkmadan "+ Yeni Ekle" ile hızlı kayıt oluşturabilir.
5. **Satır Listesi Verimliliği:** Çok satırlı girişlerde (metraj, poz, fatura satırı, puantaj vb.) klavyeyle gezinme (Tab/Enter/Ok tuşları), satır ekleme/kopyalama, Excel'den yapıştırma (TSV/tablo) ve geri alma (Undo) desteklenir.
6. **Otomatik Taslak Kaydı:** Taslağı otomatik kaydeder ve görünür bir kayıt durumu göstergesi sunar (`Kaydediliyor…`, `Taslak kaydedildi`, `Kaydedilmedi`).
7. **Çıkış Koruması:** Kaydedilmemiş değişiklik varken sekme/sayfa/modal çıkışında kullanıcıyı uyarır.
8. **Mobil Uyum ve Durum Ekranları:** Telefonda rahat kullanılır; her ekranda `yükleniyor`, `boş`, `hata` ve `yetkisiz` durumları eksiksiz bulunur.
9. **Onaylı / Kilitli Kayıt Koruması:** Onaylanmış, tahakkuk etmiş veya kilitlenmiş kayıtları salt okunur (read-only) modda açar; değiştirme kontrollerini kilitler.

## 2. Ortak Bileşen ve Dönüşüm İlkesi
- Yukarıdaki 9 özellik için ortak UI/hook bileşenleri kurulur (örn. aramalı seçici, anlık alan hata gösterici, otomatik taslak + çıkış koruma hook'u, klavye/Excel-yapıştır satır ızgarası, durum kapıları, salt okunur kilidi) ve her veri giriş panelinde bu ortak bileşenler kullanılır.
- Mevcut paneller tek seferde değil, ait oldukları yol haritası adımı geldiğinde bu standartlara dönüştürülür.

## 3. Sabit Mimari ve Güvenlik Kuralları
- Canlı ortama ve veritabanına onaysız dokunulmaz; veri silinmez (iptal/arşiv kullanılır); sırlar okunmaz/yazılmaz.
- Vergi ve kesinti oranları koda gömülmez (DB parametresi, eksikse hata).
- Her adım bitiminde rapor sunulur ve **`ONAY`** gelmeden sonraki adıma geçilmez.
