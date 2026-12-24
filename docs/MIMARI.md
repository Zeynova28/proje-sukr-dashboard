# RaumOps ERP — Sistem Mimarisi, Güvenlik ve Geçiş Planı (Adım 2)

> **Atıflar:** Tablo şemaları ve ER için `docs/VERI_MODELI.md`, hesap ve değişmez kurallar için `docs/HAKEDIS_KURALLARI.md`, mevcut `anon`/RLS açıkları için `docs/RLS_ANON_RAPORU.md` esas alınır.

---

## 1. Durum Akışları (State Machines)

### 1.1 Sözleşme, Ek Protokol ve Yeni Birim Fiyat (`erp_contracts`, `contract_amendments`, `new_unit_price_requests`)
- **Sözleşme Durumları:** `taslak` → `onay_bekliyor` → `aktif` → `askida` (opsiyonel) → `gecici_kabul` → `kesin_kabul` → `kapali` | `reddedildi` | `iptal`.
- **Geçiş ve Roller:** Oluşturma/güncelleme: `teknik_ofis`, `maliyet_uzmani`. Onaya gönderme: `teknik_ofis`. Aktifleştirme / red: `yetkili_mudur`, `sirket_yoneticisi`. İptal: yalnızca hiç tahakkuk etmiş hakediş yoksa `sirket_yoneticisi` (silme yok, `is_cancelled = true`).
- **İlave / Eksilen İş ve Yeni Birim Fiyat:** Sözleşmede olmayan poz için `new_unit_price_requests` (`taslak → teknik_kontrol → onaylandi | reddedildi`) açılır; onaylanan yeni birim fiyat ilgili `contract_amendments` ek protokolüne bağlanarak `contract_positions` (`position_origin = 'yeni_birim_fiyat'`) satırı üretir. Eksilen işler negatif revizyon olarak ek protokolle işlenir.

### 1.2 Mahal, Metraj ve Ataşman (`spaces`, `metraj_atasman`, `hakedis_metraj_rows`)
- **Mahal Hiyerarşisi:** `proje > blok > kat > mahal (`spaces`)`. Her ataşman ve metraj satırı `space_id` ile mahale bağlanır; mükerrer kontrol `contract_position_id + space_id + measurement_line_key` üçlüsüyle DB'de zorlanır.
- **Durumlar:** `taslak` → `kontrol_edildi` → `onaylandi` → `yesil_defterde` (kilitli) | `reddedildi` → `taslak` | `iptal`.
- **Geçiş ve Roller:** Giriş: `saha_muhendisi`, `teknik_ofis`. Teknik kontrol: `teknik_ofis`. Onay/red: `proje_muduru`, `yetkili_mudur`. Kilitlenmiş satır değiştirilemez; hata varsa sonraki dönemde negatif düzeltme satırı (`is_deduction = true`) girilir.

### 1.3 Hakediş (`hakedis_reports`)
- **Durumlar:** `taslak` → `kontrol` → `imzalandi` → `onaylandi` → `tahakkuk` → `kismi_odendi` → `odendi` | `reddedildi` → `taslak` | `iptal`.
- **Ayrı Tarihler ve YİGŞ SLA:** `application_date`, `signed_at`, `submitted_to_admin_at`, `approved_at`, `accrued_at`, `paid_at` ile kamu sözleşmelerinde ardışık `approval_due_at` (+30g), `accrual_due_at` (+30g), `payment_due_at` (+15g) ve ihtirazi kayıt (`has_reservation`, `reservation_petition_date`).
- **Geçiş ve Roller:** Hazırlama: `teknik_ofis`, `maliyet_uzmani`. İmza/ihtirazi kayıt: `proje_muduru`. Onay/red: `yetkili_mudur`. Tahakkuk (kilitleme + idempotent fatura üretimi): `finans_muhasebe`, `sirket_yoneticisi`. İptal: yalnızca `tahakkuk` öncesinde; iptal kayıtları `(contract_id, period_index, hakedis_type)` kısmi benzersiz indeksi dışında kalır.

### 1.4 Fatura (`invoices`)
- **Durumlar:** İşveren (`gelir`) hakedişi tahakkuk edince **`satis` / `taslak`**; taşeron (`gider`) hakedişi tahakkuk edince **`alis` / `beklenen`** (beklenen alış faturası) kaydı `UQ(company_id, hakedis_report_id, invoice_direction)` ile **idempotent** otomatik oluşur. Akış: `taslak | beklenen` → `onaylandi` → `kismi_odendi` → `odendi` | `iptal`.
- **Geçiş ve Roller:** Onay ve tahsilat/ödeme dağıtımı (`payment_allocations`): `finans_muhasebe`, `sirket_yoneticisi`. İptal: yalnızca ödeme eşleşmesi yoksa ters kayıt/iptal notuyla (`is_cancelled = true`).

---

## 2. Güvenlik: Rol-Yetki Matrisi, Kiracı Ayrımı ve Denetim

| Yetki Alanı | `okuyucu` | `saha_muhendisi` | `teknik_ofis` | `maliyet_uzmani` | `yetkili_mudur` | `finans_muhasebe` | `sirket_yoneticisi` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Görüntüleme (kendi şirketi/projesi) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sözleşme oluşturma / düzenleme | – | – | ✓ | ✓ | ✓ | – | ✓ |
| Sözleşme / Ek Protokol onay | – | – | – | – | ✓ | – | ✓ |
| Poz kütüphanesi (özel / toplu onay) | – | – | Özel | Özel+Yayın | Tümü | – | Tümü |
| Metraj / Ataşman giriş & kontrol | – | Giriş | Giriş+Kontrol | Kontrol | Onay | – | Onay |
| Yeşil Defter & Hakediş hazırlama | – | – | ✓ | ✓ | ✓ | – | ✓ |
| Hakediş onay & miktar aşımı onayı | – | – | – | – | ✓ | – | ✓ |
| Hakediş tahakkuk, Fatura, Tahsilat | – | – | – | – | – | ✓ | ✓ |
| Vergi/kesinti parametresi & rol yönetimi | – | – | – | – | – | Parametre | Tümü |

- **Firma / Proje Veri Ayrımı (K1):** Her ana zincir tablosunda `company_id` zorunlu; RLS politikası `private.is_company_member(company_id)` ve proje tablolarında ek olarak `project_members` (veya şirket yöneticisi) denetimi yapar. `anon` erişimi yalnızca `site_settings` okuma için sınırlıdır (`docs/RLS_ANON_RAPORU.md`).
- **İşlem Geçmişi:** Tüm kritik yazmalar ve durum geçişleri append-only `audit_logs` tablosuna (`actor_id`, `actor_role`, `before_data`, `after_data`, `reason`) trigger ile yazılır; `UPDATE/DELETE` yasaktır.

---

## 3. Sıralı Migration ve Geçiş Planı
Her migration öncesi `docs/RLS_ANON_RAPORU.md` Bölüm 3'teki **6 adımlı yedekleme + izole test DB geri yükleme testi** zorunludur; her dosya için `.down.sql` geri alma betiği ve doğrulama sorgusu bulunur. Test verisi canlı veritabanına asla yüklenmez; ayrı test DB'de ve `TEST-` etiketiyle izole edilir.

1. **ACİL İŞ (Adım 3'ten Bağımsız 0-Kapı — `023_security_revoke_anon_and_rls.sql`):** Canlı DB tam yedek + izole test DB geri yükleme testi → Test DB'de `023` + `.down.sql` doğrulaması → Kullanıcı onayıyla canlıya uygulama (tüm iş tablolarından `anon` kaldır, RLS aç, `allow_all`/`auth_all` kapat).
2. **Faz A (`024_company_isolation_and_params.sql`):** `projects`, `parties`, `erp_contracts`, `contract_positions`, `hakedis_*`, `invoices` tablolarına `company_id` (önce nullable → varsayılan şirket backfill → `NOT NULL`), `project_members` ve `tax_deduction_parameters` (başlangıç kayıtları `mali_musavir_onayi_bekliyor`).
3. **Faz B (`025_atasman_greenbook_hakedis_lines.sql`):** `metraj_atasman`, `green_book_entries`, `hakedis_lines`, `hakedis_deduction_lines`, `contract_advances`, `contract_bonds`, `document_attachments`, `audit_logs` + değişmezlik ve aşım trigger'ları.
4. **Faz C (`026_chain_backfill_and_reconcile.sql`):** Eski `HakedisView` verilerini yeni zincire eşleyip taşıyan idempotent geçiş ve toplam karşılaştırma RPC'si.

### `HakedisView` Aşamalı Geçiş Tablosu (K2)
| Eski Yapı (`HakedisView`) | Yeni Tek Zincir Karşılığı | Geçiş Aşaması |
| --- | --- | --- |
| `hakedis_icmal_items` (`sheet_no 01-11`) | `contract_positions` | 1) Eşleme tablosu çıkar → 2) Poz/sözleşme satırına taşı |
| `hakedis_metraj_rows` (`sheet_no`) | `hakedis_metraj_rows` (`contract_position_id`, `atasman_id`) | 2) `contract_position_id` doldur (`legacy_sheet_no` sakla) |
| Anlık Yeşil Defter sekmesi | `green_book_entries` (kilitli tablo) | 3) Dönem toplamlarını eski ve yeni akışta kuruşuna kadar karşılaştır |
| `hakedis_deductions` + sabit oranlar | `hakedis_deduction_lines` + `tax_deduction_parameters` | 4) Eşitlik doğrulanınca `HakedisView` salt okunur → 5) Kullanıcı onayıyla kaldır |

### Belge Numaralandırma, Ek Dosya Sürümleme ve Excel Aktarımı
- **Atomik Numaralandırma (`document_sequences`):** Sözleşme (`SZL-2026-001`), ataşman (`ATS-2026-001`), hakediş (`HAK-01`) ve fatura numaraları `UPDATE ... RETURNING last_seq` ile kilitli üretilir; eşzamanlı çakışma ve boşluk engellenir.
- **Ek Dosya Sürümleme (`document_attachments`):** Aynı belgenin yeni sürümü yüklendiğinde eski kayıt silinmez (`is_current = false`, `superseded_at` set), yeni kayıt `parent_document_id` + `version_no + 1` ve `sha256` ile saklanır.
- **Excel'den Poz ve Sözleşme Aktarımı:** Mevcut poz import hattı (`source_import_jobs`, `position_import_staging`, `position_import_errors`, `position_import_templates`) `import_scope = 'poz' | 'sozlesme_pozu'` ile iki akışı da destekler: şablon indirme → sütun eşleme → satır doğrulama → indirilebilir hata raporu → dosya içi/DB mükerrer kontrolü → tek transaction yayım.

### Operasyonel Modül Bağlantı Anahtarları (Adım 15–18)
- `site_diaries` (Günlük): `company_id`, `project_id` → ileride metraj/puantaj referansı.
- `timesheets` / `hakedis_labor_logs` (Puantaj): `company_id`, `project_id`, `party_id`, `contract_id`, `contract_position_id`, `wbs_node_id`.
- `purchase_requests` / `purchase_orders` (Satın Alma): `company_id`, `project_id`, `party_id`, `contract_id`, `cost_center_id`.
- `stock_movements` (Stok): `company_id`, `project_id`, `party_id`, `contract_position_id`, `cost_center_id`, `wbs_node_id`.
- `equipment_logs` (Makine/Yakıt — Adım 17): `company_id`, `project_id`, `party_id`, `contract_id`, `cost_center_id`.

---

## 4. `ENVANTER.md` Eksiklerinin Adım 3–20 Eşlemesi

| Adım | Kapanacak `ENVANTER.md` Eksikleri |
| --- | --- |
| **Adım 3** | Test altyapısı (`package.json` test runner + CI), yedekleme/geri yükleme betikleri, `023` `anon`/RLS kapatma. |
| **Adım 4** | Homojen 7'li rol-yetki matrisi, `company_id` + proje RLS, merkezi değişmez `audit_logs` ekranı. |
| **Adım 5** | Firma (`companies`), proje (`projects`) ve cari (`parties`) kartlarının UI/DB tam bağlantısı. |
| **Adım 6** | Sözleşmelerin `parties` cari kartlarına ve `company_id`'ye bağlanması, durum akışı. |
| **Adım 7** | Poz kütüphanesi kalan alt menüler, fiyat versiyonları ve şablon/aktarım tamamlama. |
| **Adım 8** | Sözleşme pozları (`contract_positions`) ile onaylı ilave iş/zeyilnamelerin otomatik senkronu. |
| **Adım 9** | Bağımsız ataşman (`metraj_atasman`), `EnhancedMetraj` → `contract_position_id` zorunlu bağı ve çift giriş kilidi. |
| **Adım 10** | Kilitlenebilir `green_book_entries` (Yeşil Defter) ve miktar aşımı onay mekanizması. |
| **Adım 11** | Tek zincirli `BidirectionalHakedis` + `hakedis_lines` hesabı ve `HakedisView` toplam karşılaştırması. |
| **Adım 12** | `tax_deduction_parameters` (sıfır fallback), `exchange_rates` günlük TCMB cron + gerekçeli manuel yedek, `hakedis_deduction_lines`, fiyat farkı/avans/teminat otomatik yansıması. |
| **Adım 13** | Hakediş imza/onay/tahakkuk/ödeme tarihleri, eşzamanlı onay kilidi, kesin hesap ve resmî PDF/Excel çıktıları. |
| **Adım 14** | `invoices` + `hakedis_payments` + `payment_allocations` + `parties` + `journal_entries` tam cari/nakit akışı, güncel TL değeri ve kur farkı raporu. |
| **Adım 15** | Şantiye günlüğü (`site_diaries`) ve İK/puantaj (`employees`, `timesheets`) gerçek UI bağlantısı. |
| **Adım 16** | Satın alma (`purchase_requests/orders`) Supabase geçişi ve stok hareketleri (`stock_movements`) UI bağlantısı. |
| **Adım 17** | Taşeron hakedişi, malzeme/işçilik mahsubu ve yeni makine/yakıt (`equipment_logs`) modülü. |
| **Adım 18** | Maliyet paneli (`wbs_nodes`, `cost_centers` UI bağlantısı) ve gerçek iş programı (Gantt/baseline). |
| **Adım 19** | İSG/Kalite (NCR/numune), merkezi `document_attachments`, gerçek `notifications` motoru ve çevrimdışı form kuyruğu. |
| **Adım 20** | Uçtan uca (E2E) zincir testi, performans doğrulaması, `HakedisView` onaylı kaldırma ve canlı yayın. |

---

## 5. Kesinleşmiş Adım 2 Kararları (2026-12-24)
1. **Para birimi ve TCMB kurları:** `TRY` varsayılan + dövizli sözleşme destekli. TCMB kurları sunucu tarafında günlük otomatik çekilip `exchange_rates` tablosunda tarih + kaynakla saklanır (varsayılan `forex_buying`, sözleşmede kur türü ve tarih kuralı seçilir; tatilde son yayımlanan kur tarihiyle gösterilir; çekim hatasında uyarı + gerekçeli manuel giriş; onaylı belgede kur sabit; güncel TL ve kur farkı ayrı raporlanır). Dövizli sözleşmede **32 sayılı Karar istisna gerekçesi** zorunlu.
2. **Acil İş (0-Kapı):** Adım 3'ten bağımsız ilk acil iş: canlı yedek + izole test DB geri yükleme testi + test DB'de `023` doğrulaması + kullanıcı onayıyla canlı geçiş.
3. **Taşeron KDV tevkifatı:** Ana sözleşmeden otomatik önerilir; istisna ancak gerekçe + yetkili onayı ile girilir.
4. **Avans/teminat matrahı:** Varsayılan avans `I`, nakit teminat `I + FF`; ilk hakediş tahakkukundan sonra değişiklik yalnızca gerekçeli revizyonla.
5. **Dönem benzersizliği:** `(contract_id, period_index, hakedis_type)` benzersiz; iptal kayıtları kısmi indeks (`WHERE NOT is_cancelled`) dışında.
6. **Otomatik fatura (idempotent):** İşveren tahakkukunda satış taslağı (`satis/taslak`), taşeron tahakkukunda beklenen alış faturası (`alis/beklenen`).
7. **YİGŞ md. 39–40 (30.07.2025 / 32971 RG):** `01.09.2025` yürürlük ayrımı, 5 iş günü/30+30+15 gün süreleri, ihtirazi kayıt ve 15/30 gün kesin hesap alanları veri modeline eklendi (doğrudan `resmigazete.gov.tr` fıkra lafzı Adım 11 öncesi hukuk/mali müşavir teyidiyle kesinleştirilecek).
