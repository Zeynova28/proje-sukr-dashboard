# RaumOps ERP — `anon` Yetki, RLS Denetimi ve Yedekleme Planı (Adım 1 Ek)

> **Not:** Bu rapor salt okuma olarak `dashboard/supabase/migrations/001..022` dosyalarından çıkarılmıştır. Canlı veritabanına dokunulmamış, hiçbir migration çalıştırılmamıştır. Migration dışında oluşturulan çekirdek tablolar (`projects`, `blocks`, `work_items`, `progress_entries` vb.) için durum `BELİRSİZ` işaretlenmiştir.

## 1. Tablo Tablo `anon` Yetki ve RLS Durumu

### A. Kritik Risk — `GRANT ALL TO anon` ve RLS Yok (20 Tablo)
| Tablo | Migration | `anon` Yetkisi | RLS | Politika | Önerilen İşlem |
| --- | --- | --- | --- | --- | --- |
| `profiles` | `001:12` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç, yalnızca kendi/şirket/admin erişimi |
| `module_records` | `002:22` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç (`has_active_access` + `company_id`) |
| `project_tasks` | `004:54` | `SELECT/INS/UPD/DEL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `support_tickets` | `004:55` | `SELECT/INS/UPD/DEL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `floor_plans` | `004:56` | `SELECT/INS/UPD/DEL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `material_categories` | `006:102` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `material_units` | `006:103` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `material_unit_conversions` | `006:104` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `warehouses` | `006:105` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `warehouse_locations` | `006:106` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `materials` | `006:107` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç |
| `hakedis_reports` | `007:79` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `hakedis_icmal_items` | `007:80` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `hakedis_metraj_rows` | `007:81` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `hakedis_deductions` | `007:82` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `hakedis_payments` | `011:233` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `subcontractor_material_issues` | `011:234` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `project_cost_entries` | `011:235` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `contract_final_accounts` | `011:236` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |
| `hakedis_labor_logs` | `011:237` | `GRANT ALL` | YOK | YOK | `REVOKE ALL FROM anon`, RLS + `company_id` izolasyonu |

### B. Kritik Risk — `GRANT ALL TO anon` + RLS Açık Ama `allow_all USING (true)` Rol Kısıtsız (7 Tablo)
| Tablo | Migration | `anon` Yetkisi | RLS | Politika | Önerilen İşlem |
| --- | --- | --- | --- | --- | --- |
| `budget_versions` | `012:188,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | `REVOKE ALL FROM anon`, `allow_all` kaldır, `authenticated` + `has_active_access` |
| `budget_positions` | `012:189,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı |
| `budget_position_analysis` | `012:190,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı |
| `budget_cost_entries` | `012:191,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı |
| `budget_revisions` | `012:192,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı |
| `budget_overhead_allocations` | `012:193,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı |
| `budget_audit_logs` | `012:194,211-212` | `GRANT ALL` | AÇIK | `allow_all` (`PUBLIC`/`anon` dahil) | Aynı + `UPDATE/DELETE` yasağı |

### C. Yüksek Risk — `GRANT ALL TO anon` Kalıntısı + RLS `TO authenticated USING (true)` (14 Tablo)
| Tablo | Migration | `anon` Yetkisi | RLS | Politika | Önerilen İşlem |
| --- | --- | --- | --- | --- | --- |
| `position_library` | `008:353`, `010:7`, `021:128` | `GRANT ALL` | AÇIK | `021` kiracı bazlı | `REVOKE ALL FROM anon`, eski `auth_all` varsa düşür |
| `position_price_versions`, `position_analyses`, `position_analysis_resources` | `008:354-356`, `010:8-10` | `GRANT ALL` | AÇIK | `TO authenticated USING (true)` | `REVOKE ALL FROM anon`, `has_active_access` + `company_id` |
| `erp_contracts`, `contract_versions`, `contract_deductions`, `contract_documents`, `contract_positions`, `contract_pursantaj_items`, `contract_amendments`, `contract_price_adjustments`, `contract_financial_movements`, `contract_audit_logs` | `008:357-366`, `010:11-20` | `GRANT ALL` | AÇIK | `TO authenticated USING (true)` | `REVOKE ALL FROM anon`, `has_active_access` + `company_id` (audit için yalnızca `SELECT/INSERT`) |

### D. Orta Risk / Eksik RLS — `GRANT` Yok Ama RLS Kapalı (2 Tablo)
| Tablo | Migration | `anon` Yetkisi | RLS | Politika | Önerilen İşlem |
| --- | --- | --- | --- | --- | --- |
| `site_diaries` | `003:3` | Belirtilmemiş | YOK | YOK | `REVOKE ALL FROM anon`, RLS aç (`has_active_access`) |
| `site_settings` | `005:2` | Belirtilmemiş | YOK | YOK | RLS aç; kamusal tema/logo için gerekirse yalnızca `SELECT` izni, yazma yalnızca `admin` |

### E. Temel Koruma Mevcut — `REVOKE ALL FROM anon` + RLS Açık (32 Tablo)
- `015` (14 tablo): `position_sources` (`021` ile admin yazma), `source_connections`, `source_publication_versions`, `source_import_jobs`, `source_documents`, `position_resources`, `position_analysis_items`, `custom_positions`, `position_mappings`, `position_import_staging`, `position_import_errors`, `position_change_logs`, `position_documents`, `position_usage_history`.
- `016` (1 tablo): `project_positions`.
- `018` (3 tablo): `parties`, `cost_centers`, `wbs_nodes`.
- `020` (11 tablo): `stock_movements`, `employees`, `timesheets`, `purchase_requests`, `purchase_request_lines`, `purchase_orders`, `purchase_order_lines`, `invoices`, `invoice_lines`, `journal_entries`, `journal_lines`.
- `021` (2 tablo): `companies`, `company_members`.
- `022` (1 tablo): `position_import_templates`.
- **Not:** Bu 32 tabloda `anon` kapalı ve RLS açık; ancak `company_id` bazlı kiracı izolasyonu Adım 2 veri modelinde tüm ana zincir tablolarına yayılacaktır.

### F. `BELİRSİZ` — `001..022` Dışında Oluşturulmuş Tablolar
- `projects`, `blocks`, `work_items`, `progress_entries` (ve varsa diğer başlangıç tabloları): Migration dosyalarında `CREATE TABLE` bulunmadığından `anon`/RLS durumu koddan doğrulanamadı (`BELİRSİZ`). Düzeltme öncesi canlı katalogdan (`pg_tables`, `information_schema.role_table_grants`) salt okuma kontrolü yapılmalıdır.

---

## 2. Önerilen Düzeltme Migration'ı (Taslak — ÇALIŞTIRILMADI)
- **Dosya adı önerisi:** `dashboard/supabase/migrations/023_security_revoke_anon_and_rls.sql` (ve geri alma dosyası `023_security_revoke_anon_and_rls.down.sql`).
- **Kapsam:**
  1. Bölüm A, B, C ve D'deki tüm 43 tablo (ve canlı kontrol sonrası `BELİRSİZ` çekirdek tablolar) için `REVOKE ALL ON TABLE public.<t> FROM anon` uygular.
  2. Kamusal açılış/tema ekranının ihtiyaç duyduğu `site_settings` (ve varsa kamusal CMS tablosu) için yalnızca `GRANT SELECT TO anon` + `SELECT` politikası bırakılır; `INSERT/UPDATE/DELETE` kesinlikle `admin` rolüyle sınırlandırılır.
  3. Bölüm A ve D'deki RLS kapalı 22 tabloda `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` açılır ve `private.apply_active_rls()` ile `TO authenticated USING ((SELECT private.has_active_access()))` politikaları tanımlanır (`profiles` için kendi kaydı + admin politikası korunur).
  4. Bölüm B'deki `allow_all_*` (7 tablo) ve Bölüm C'deki `auth_all_*` (14 tablo) politikaları düşürülüp `TO authenticated` + `has_active_access()` politikalarıyla değiştirilir (`position_library` için `021` kiracı politikaları korunur).
  5. Doğrulama sorgusu: Migration sonunda `information_schema.role_table_grants` üzerinde `grantee = 'anon'` için yalnızca izinli kamusal okuma tablolarının kaldığı ve `pg_tables.rowsecurity = false` tablo kalmadığı kontrol edilir.

---

## 3. Veritabanı Değişikliğinden Önce Yedek Alma ve Geri Yükleme Testi Planı
Hiçbir şema/RLS migration'ı canlı veritabanına uygulanmadan önce şu 6 adım sırayla tamamlanmalıdır:
1. **Tam Mantıksal Yedek (Schema + Data + Roles):** Supabase Dashboard veya `pg_dump --format=custom --no-owner` ile `public` (ve `storage` metadata) tam yedeği alınır; dosya tarih damgası (`raumops_pre_023_YYYYMMDD_HHMM.dump`) ve `SHA-256` özeti kaydedilir.
2. **Mevcut Durum Anlık Görüntüsü:** Canlı DB'den salt okuma olarak tablo satır sayıları, mevcut `pg_policies` listesi ve `role_table_grants` çıktısı kaydedilir (karşılaştırma referansı).
3. **İzole Test Veritabanına Geri Yükleme:** Alınan `.dump` dosyası canlı dışındaki izole test veritabanına (`pg_restore` ile) geri yüklenir.
4. **Geri Yükleme Doğrulaması:** Test DB'de kritik tabloların satır sayıları, FK/kısıtlar, trigger'lar ve örnek kayıt toplamları canlı referansla birebir karşılaştırılır.
5. **Migration 023 Prova ve Smoke Testi (Test DB'de):** Önerilen `023` migration'ı önce test DB'de uygulanır; `anon` anahtarıyla tüm iş tablolarından `SELECT/INSERT` reddedildiği, `authenticated` aktif kullanıcıyla ekranların (giriş, sözleşme, poz, hakediş, bütçe) sorunsuz çalıştığı ve `.down.sql` geri almasının hatasız döndüğü doğrulanır.
6. **Canlı Geçiş Kapısı:** Yalnızca 1–5 adımları yeşil geçtikten ve kullanıcı açık **`ONAY`** verdikten sonra `023` canlıya uygulanır; geçiş sonrası canlıda aynı doğrulama sorguları tekrarlanır.

---

## 4. Canlı Katalog Doğrulaması ve İzole Test DB (`023`) Kanıtı (2026-12-24)
- **Canlı DB (`kbapqpmvuhxrvkiwgijz`) salt okuma denetimi (hiçbir yazma yapılmadı):**
  - Toplam tablo: **82** (`82/82` `RLS = true`).
  - `anon` yetkisi açık tablo: **45** (`DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE`).
  - **Aktif kritik açık:** 7 `budget_*` tablosunda hem `GRANT ALL TO anon` hem de `allow_all_* [public:ALL]` politikası canlıda aktif.
  - Canlı katalog anlık görüntüsü kaydedildi (`SHA-256: CB85FFC61AE0E0C368A33DBD288AE581FAFCB9229152178821193D07381F079F`, 27.743 bayt). Canlıda yalnızca 13 tabloda toplam ~195 satır veri mevcut.
- **İzole Test DB (`dqvxxvsaormlhmlgmpeu`) `023` doğrulama sonuçları:**
  - Migration dosyaları: `dashboard/supabase/migrations/023_security_revoke_anon_and_rls.sql` ve `.down.sql`.
  - Katalog kontrolleri (3/3 PASS): `rls_disabled_tables = 0`, `anon_granted_tables = site_settings:SELECT`, `allow_all_policies_remaining = 0`.
  - Rol ve geri alma testleri (7/7 PASS): `anon` ile `budget_versions` ve `projects` okuma reddedildi (`42501`), `site_settings` `SELECT` izinli / `INSERT` reddedildi (`42501`), `authenticated` ile `budget_versions` okuma başarılı, `budget_audit_logs` `DELETE` engellendi (`0` satır), `023 DOWN` geri alma ve tekrar `023 UP` idempotency testi geçti.
  - **Canlı Geçiş Sonucu (2026-12-24 — `ONAY` sonrası uygulandı):** `023_security_revoke_anon_and_rls` canlı DB'ye (`kbapqpmvuhxrvkiwgijz`) uygulandı (`success: true`). Canlı doğrulama: **5/5 katalog kontrolü PASS** (`total_public_tables = 82`, `rls_disabled_tables = 0`, `anon_granted_tables = site_settings:SELECT`, `allow_all_policies_remaining = 0`, `budget_audit_logs_policies = INSERT,SELECT`) ve **canlı `anon` davranış testleri PASS** (`budget_versions`, `projects`, `erp_contracts`, `hakedis_reports`, `profiles` → `42501 permission denied`; `site_settings` `SELECT` izinli).
