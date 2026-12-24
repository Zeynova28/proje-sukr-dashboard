# RaumOps ERP — `nav_tree_v2` 6 Ana Menü, Redirect, Telemetri & Rollback Planı

> **Amaç:** Mevcut `raumops.com` menü etiketlerini **hiçbir veritabanı tablosu, trigger, API ucu veya mevcut URL'yi bozmadan** 6 ana menü + kayıt içi sekme/çekmece ağacına uyarlamak.
> **Feature Flag:** `nav_tree_v2` (`localStorage: raumops_flag_nav_tree_v2` + ortam değişkeni `NEXT_PUBLIC_NAV_TREE_V2`).

---

## 1. Eşleştirme Tablosu (`legacy_key → new_label → route → required_role`)

Kanonik kaynak kod: `dashboard/src/lib/navTreeV2.ts` (`LEGACY_TO_V2_ALIAS_MAP`).

| Ana Menü (6'lı Ağaç) | `legacy_key` | Eski Etiket | Yeni Etiket (`new_label`) | Tür | Route / Bağlam | Yetkili Roller |
| --- | --- | --- | --- | --- | --- | --- |
| **01. Kontrol Kulesi** | `overview` | Şantiye Günlüğü | Günlük Saha Özeti | Ana Alan | `/overview` | Tüm roller |
| **01. Kontrol Kulesi** | `panel` | Yönetim Paneli | Bekleyen Onaylar & SLA | Ana Alan | `/panel` | Tüm roller |
| **01. Kontrol Kulesi** | `weekly` | Haftalık Karşılaştırma | Keşif Aşım Uyarıları | Ana Alan | `/haftalik` | Yönetici, Patron, PM, Hakediş, İzleyici |
| **01. Kontrol Kulesi** | `notifications_audit` | Bildirimler & İşlem Geçmişi | Bildirim & Denetim İzi | **Sağ Çekmece** | `/panel?drawer=audit_notifications` | Tüm roller |
| **02. Sözleşme & Keşif** | `contracts` | Sözleşmeler & Taşeron | Ana & Taşeron Sözleşmeleri | Ana Alan | `/sozlesme-yonetimi` (eski `/sozlesmeler` korunur) | Yönetici, Patron, PM, Hakediş, Muhasebe, Taşeron, İzleyici |
| **02. Sözleşme & Keşif** | `ihale` | İhale ve Sözleşme | Metraj & Poz Keşif Listeleri | Ana Alan | `/zincir` | Yönetici, Patron, PM, Hakediş, Muhasebe, Taşeron, İzleyici |
| **02. Sözleşme & Keşif** | `contract_guarantees` | Teminat, Avans & Stopaj | Teminat, Avans & Stopaj | Ana Alan | `/sozlesme-yonetimi?tab=teminat` | Yönetici, Patron, PM, Hakediş, Muhasebe, İzleyici |
| **02. Sözleşme & Keşif** | `contract_amendments` | Ek Protokoller | Zeyil / Revizyon Geçmişi | **Kayıt İçi Sekme** | `/sozlesme-yonetimi?tab=zeyil` | Sözleşme rolleri |
| **03. Saha & Teknik Ofis** | `matrix` | İmalat Takibi | Günlük İlerleme & İş Programı | Ana Alan | `/matris` | Saha ve teknik roller |
| **03. Saha & Teknik Ofis** | `modeling` | Proje Modelleme | Yapı Ağacı & Proje Modelleme | Ana Alan | `/modelleme` | Saha ve teknik roller |
| **03. Saha & Teknik Ofis** | `yesil_defter` | Yeşil Defter | Yeşil Defter Kayıtları | Ana Alan | `/yesil-defter` | Sözleşme ve hakediş rolleri |
| **03. Saha & Teknik Ofis** | `site_attachments` | Ataçmanlar | Ataçmanlar (Foto, Tutanak, Ölçüm) | **Sağ Çekmece** | `/yesil-defter?drawer=atacman` | Saha ve teknik roller |
| **03. Saha & Teknik Ofis** | `site_waybill_match` | İrsaliye Eşleşmesi | İrsaliye Eşleşmesi | **Kayıt İçi Sekme** | `/yesil-defter?tab=irsaliye` | Saha ve teknik roller |
| **03. Saha & Teknik Ofis** | `site_space_revisions` | Mahal & Revizyon | Mahal & Revizyon Eşleşmeleri | **Kayıt İçi Sekme** | `/modelleme?tab=revizyon` | Saha ve teknik roller |
| **04. Hakediş Yönetimi** | `hakedis` | Hakediş | Dönem Hakedişleri | Ana Alan | `/hakedis-yonetimi` | Sözleşme ve hakediş rolleri |
| **04. Hakediş Yönetimi** | `hakedis_icmal` | Hakediş İcmali | Hakediş İcmali & Aşım Kontrolü | **Kayıt İçi Sekme** | `/hakedis-hesabi?tab=icmal` | Sözleşme ve hakediş rolleri |
| **04. Hakediş Yönetimi** | `hakedis_deductions` | Kesinti & Mahsup | Kesinti & Mahsup Detayları | **Kayıt İçi Sekme** | `/hakedis-hesabi?tab=kesintiler` | Sözleşme ve hakediş rolleri |
| **04. Hakediş Yönetimi** | `hakedis_approval_lock` | Onay & Kilit Geçmişi | Onay & Kilit Geçmişi | **Kayıt İçi Sekme** | `/hakedis-hesabi?tab=gecmis` | Sözleşme ve hakediş rolleri |
| **05. Tedarik & Puantaj** | `procurement` | Satın Alma Talepleri | Satın Alma & Sipariş Talepleri | Ana Alan | `/satin-alma` | Tedarik ve yönetim rolleri |
| **05. Tedarik & Puantaj** | `depo` | Depo ve Stok | İrsaliye & Depo Hareketleri | Ana Alan | `/warehouses` | Tedarik ve yönetim rolleri |
| **05. Tedarik & Puantaj** | `ik-puantaj` | İK ve Puantaj | Saha Puantajı & Ekip Hakedişi | Ana Alan | `/ajans` | Tedarik ve yönetim rolleri |
| **05. Tedarik & Puantaj** | `agency` | Ajans & Ekip | Vardiya, Fazla Mesai & Zimmet | **Kayıt İçi Sekme** | `/ajans?tab=vardiya` | Tedarik ve yönetim rolleri |
| **06. Finans & Raporlama** | `cost` | Bütçe ve Maliyet | Maliyet & Nakit Akışı | Ana Alan | `/maliyet` | Finans ve yönetim rolleri |
| **06. Finans & Raporlama** | `finans` | Finans ve Muhasebe | Fatura Eşleştirme & Cari Mutabakat | Ana Alan | `/kartlar` | Finans ve yönetim rolleri |
| **06. Finans & Raporlama** | `raporlama` | Raporlama Merkezi | Yönetim & Poz Sapma Raporları | Ana Alan | `/haftalik?tab=sapma` | Finans ve yönetim rolleri |

---

## 2. Redirect & Telemetri Planı

### 2.1. Kalıcı 301 Yönlendirmeler (`dashboard/next.config.ts`)
- `/hakedis` → `/hakedis-yonetimi`
- `/metraj` → `/zincir`
- `/atacman` ve `/atasman` → `/yesil-defter?drawer=atacman`
- `/kesintiler` → `/hakedis-hesabi?tab=kesintiler`
- `/puantaj` → `/ajans`
- `/depo` → `/warehouses`
- `/raporlar` → `/haftalik`
- Tüm eski aktif sayfalar (`/sozlesmeler`, `/sozlesme-yonetimi`, `/yesil-defter`, `/hakedis-hesabi`, `/hakedis-yonetimi`, `/zincir`, `/modelleme`, `/matris`, `/overview`, `/panel`, `/maliyet`, `/satin-alma`, `/warehouses`, `/materials`, `/kartlar`, `/ajans`, `/haftalik`) **silinmeden** çalışmaya devam eder; `resolveLegacyRoute` query parametrelerini (`project_id`, `period_id`, `contract_id`) kayıpsız taşır.

### 2.2. Telemetri ve Bulunabilirlik Testi
- `logNavTelemetry()` (PII içermez, son 100 olay `localStorage: raumops_nav_telemetry_v2` içinde tutulur):
  - `findability_search`: Üst Bağlam Çubuğu Global Arama'da `yeşil defter`, `ataçman`, `kesinti` aramalarını ve tıklanan hedefleri ölçer.
  - `legacy_redirect` / `broken_route_404`: Eski yer imi yönlendirmelerini ve olası kırık rota isabetlerini kayıt altına alır.
  - `flag_toggle`: `nav_tree_v2` aç/kapa geçişlerini izler.

---

## 3. Rollback & Kabul Kontrol Listesi

### 3.1. Tek Tıkla Rollback (`nav_tree_v2` Kapatma)
1. **Kullanıcı/Oturum bazlı (0 sn):** Üst Bağlam Çubuğu'ndaki Rol Görünümü rozetine tıklayın veya `setNavTreeV2Enabled(false)` çağırın → sol menü sayfa yenilemeden anında eski `NAV_CATEGORIES` etiketlerine döner.
2. **Global Release Rollback (1 ortam değişkeni):** `NEXT_PUBLIC_NAV_TREE_V2=false` set edilip yeniden dağıtılır; hiçbir DB migration geri alması gerekmez.

### 3.2. Kabul Kriterleri
- [x] Sol ana menü maksimum 6 başlık (`01. Kontrol Kulesi` .. `06. Finans & Raporlama`).
- [x] Ara işler (Ataçman, Kesinti/Mahsup, Onay/Kilit, Bildirim/Denetim İzi, Vardiya/Zimmet) sol ana menüde primary sayfa olarak açılmaz; kayıt içi sekme veya sağ çekmeceye bağlıdır.
- [x] Hiçbir DB tablosu, trigger, kilit kuralı (`DRAFT → SUBMITTED → APPROVED → LOCKED`) veya API şeması değiştirilmedi.
- [x] Eski route'lar ve query parametreleri (`project_id`, `period_id`, `contract_id`) sıfır-404 ile korunur.
- [x] Rol bazlı gizleme hem sol menüde hem Global Arama'da aktiftir (`tests/nav-tree-v2.test.ts` geçti).
