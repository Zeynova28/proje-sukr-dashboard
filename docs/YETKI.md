# RaumOps ERP — Rol, Yetki, İşlem Geçmişi ve Onay Rehberi (Adım 4)

## 1. Temel Güvenlik İlkeleri
- **Varsayılan Red (Default-Deny):** Açıkça izin verilmeyen her işlem sunucu tarafında (`dashboard/src/lib/serverGuard.ts`) `401/403` ile reddedilir.
- **Tek Merkezli Sunucu Kontrolü:** `dashboard/src/app/api/**/route.ts` altındaki tüm API uçları sunucu yetki kontrolünden geçer (otomatik testle doğrulanır: `api-security-coverage.test.ts`).
- **Veri Ayrımı:** Firma (`company_id`), proje (`assigned_project_ids` / `project_members`) ve kayıt (`taseron` için `party_id`) düzeyinde izolasyon uygulanır.
- **Oturum Sonlandırma:** Kullanıcının rolü değiştiğinde veya hesabı pasifleştirildiğinde `session_version` artar ve sunucu mevcut oturumu (`signOut`) anında sonlandırır.
- **Son Yönetici Koruması:** Hem uygulama katmanında (`assertNotLastAdmin`) hem DB trigger'ında (`trg_prevent_last_admin_removal`) son aktif `sistem_yoneticisi` silinemez veya pasifleştirilemez.

## 2. Roller ve Yetki Özeti (9 Rol)
*Kısaltmalar:* **G**=Gör, **E**=Ekle, **D**=Düzenle, **O**=Onayla, **İ**=İptal, **X**=Dışa Aktar, **(K)**=Yalnızca kendi kayıtları.

| Kaynak | Sistem Yön. | Patron | Proje Müd. | Saha Müh. | Hakediş Sor. | Muhasebe | Satın Alma | Taşeron | İzleyici |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Proje & Firma / Cari | G,E,D,O,İ,X | G,O,X | G,E,D,X | G | G,E,D,X | G,E,D,X | G,E,D,X | G(K) | G |
| Sözleşme & Ek Protokol | G,E,D,O,İ,X | G,O,İ,X | G,E,D,O,X | G | G,E,D,X | G,X | G,X | G(K),X(K) | G |
| Poz Kütüphanesi & Analiz | G,E,D,O,İ,X | G,O,X | G,E,D,O,X | G | G,E,D,O,X | G,X | G,X | G(K) | G |
| Metraj & Ataşman | G,E,D,O,İ,X | G,X | G,E,D,O,İ,X | G,E,D,X | G,E,D,X | G,X | – | G(K),E(K),D(K) | G |
| Yeşil Defter | G,E,D,O,İ,X | G,O,X | G,O,İ,X | G | G,E,D,X | G,X | – | G(K) | G |
| Hakediş & Kesin Hesap | G,E,D,O,İ,X | G,O,İ,X | G,O,X | – | G,E,D,X | G,O,İ,X | – | G(K),X(K) | G |
| Fatura, Tahsilat & Kur | G,E,D,O,İ,X | G,O,İ,X | G,X | – | G,X | G,E,D,O,İ,X | G | G(K),X(K) | G |
| Satın Alma & Stok | G,E,D,O,İ,X | G,O,İ,X | G,E,O,X | G,E | G | G,X | G,E,D,O,İ,X | – | G |
| Günlük, Puantaj, İSG/Dosya | G,E,D,O,İ,X | G,X | G,E,D,O,İ,X | G,E,D,X | G,X | G,X | G | G(K),E(K) | G |
| Kullanıcı, Rol & Parametre | G,E,D,O,İ,X | G,X | G(proje) | – | – | G,E,D(param) | – | – | – |
| İşlem Geçmişi (Audit) | G,X | G,X | G(proje) | – | – | G(finans) | – | – | – |

## 3. Eski Kullanıcıların Yeni Rollere Taşınması
- `profiles.role = 'admin'` → `sistem_yoneticisi`
- `customer_role = 'muteahhit'` → `patron`
- `customer_role = 'sef'` → `proje_muduru`
- `customer_role = 'isci'` → `saha_muhendisi`
- Tanımsız / boş → `izleyici` (en az yetki)

## 4. İşlem Geçmişi (Audit Log)
- Her kritik işlem ve **reddedilen erişim denemesi** (`outcome = 'denied'`) `audit_logs` tablosuna yazılır (kim, ne zaman, hangi kayıt, eski/yeni değer, gerekçe).
- `redactSensitiveFields` parola, token ve gizli anahtarları `[REDACTED]` olarak maskeler.
- `trg_immutable_audit_logs` trigger'ı uygulamadan `UPDATE/DELETE` yapılmasını engeller (izole test DB'de doğrulandı).

## 5. Ortak Onay Altyapısı ve "Bekleyen İşlerim"
- **Standart Akış:** `taslak` → `onayda` → `onayli` (kilitli, salt okunur) | `iade` → `onayda` | `iptal`.
- **İki Aşamalı Hakediş Akışı (`hakedis_two_stage`):**
  1. **Teknik Onay (`taslak → teknik_onayda → teknik_onayli`):** Yalnızca `proje_muduru`, `patron` veya `sistem_yoneticisi` onaylar (`technical_approved_by/at` kaydedilir, sıradaki sorumlu otomatik `muhasebe` olur).
  2. **Finansal Tahakkuk (`teknik_onayli → tahakkuk_edildi`):** Yalnızca `muhasebe`, `patron` veya `sistem_yoneticisi` tahakkuk eder (`accrued_by/at` kaydedilir ve kayıt kilitlenir). Teknik onay olmadan tahakkuka geçilemez.
- **Gerekçe:** `iade` ve `iptal` işlemlerinde en az 3 karakterli gerekçe zorunludur.
- **Kendi Kaydını Onaylama:** Varsayılan kapalıdır (`companies.allow_self_approval = false`); şirket yöneticisi isteğe bağlı açabilir.
- **Ekranlar:** `/settings` altında **Yetki & Roller** (matris işaretleme, "Bu kullanıcı neyi görebilir?" önizlemesi, kayıt öncesi değişiklik özeti) ve **Bekleyen İşlerim** (durum, sorumlu, sıradaki işlem, zaman çizgisi ve uygulama içi bildirimler).
