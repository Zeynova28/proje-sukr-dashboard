# RaumOps ERP — Mevcut Durum Envanteri (Adım 1)

## 1. Teknoloji ve Komutlar
- **Çerçeve / Dil:** Next.js `16.5.0`, React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` (`dashboard/package.json:12-33`).
- **Veritabanı / İstemci:** Supabase (`@supabase/supabase-js` `2.120.0`), 25 SQL migration dosyası (`dashboard/supabase/migrations/001`–`022`).
- **Diğer Paketler:** `xlsx` `0.18.5`, `lucide-react`, `@hugeicons/react`, `motion`, `@number-flow/react` (`dashboard/package.json:13-22`).
- **Komutlar:** `npm run dev`, `build`, `start`, `lint`, `import-excel` (`package.json:4-10`, `dashboard/package.json:5-11`).
- **Test Betikleri:** `package.json`'da test komutu yok; 8 adet bağımsız `dashboard/scripts/test-*.ts` betiği mevcut.
- **API Uçları (7 adet):** `/api/admin/users`, `/api/mail/send`, `/api/poz/import/{upload,publish,template}`, `/api/poz/sources/{check,cron}`.
- **Rota / Menü:** 7 ana kategori (`dashboard/src/lib/navCategories.ts:15-94`); `/moduller/[slug]` içinde yalnızca `hakedis` özel ekrana, diğer 11 modül genel `module_records` tablosunu kullanan `ErpModuleView`'a gider (`dashboard/src/app/moduller/[slug]/page.tsx:44-48`).

## 2. Modül Envanteri (24 Başlık)
Durum: `VAR` (ekran+API/DB bağlı), `KISMİ` (katman eksik/sahte veri/boş buton), `YOK` (iz yok), `BELİRSİZ`. Öncelik: `1` (zincir kritik), `2` (operasyonel), `3` (destekleyici).

| Başlık | Durum | Öncelik | Kanıt (dosya:satır) | Eksik (tek cümle) |
| --- | --- | --- | --- | --- |
| Sözleşme | VAR | 1 | `008_sozlesme_poz_schema.sql:94`, `ContractsModule.tsx:183` | `parties` cari kartlarına bağlanmıyor, taraflar serbest metin tutuluyor. |
| Poz Kütüphanesi | VAR | 1 | `015_smart_poz_library_schema.sql:8`, `PozYonetimiHub.tsx:116`, `api/poz/import/publish/route.ts:1` | 11 alt menüden 7'si "Yakında" pasif ve dış kurum otomatik çekimi eksik. |
| Sözleşme Pozları | VAR | 1 | `008_sozlesme_poz_schema.sql:214`, `ContractPositionsModule.tsx:79` | Hakediş icmal satırlarıyla (`hakedis_icmal_items`) doğrudan FK bağı yok. |
| Metraj / Ataşman | KISMİ | 1 | `007_hakedis_schema.sql:49`, `011_hakedis_phase2_schema.sql:47`, `EnhancedMetrajModule.tsx:97` | Ataşman yalnızca `protocol_no` metin alanı; bağımsız ataşman onayı/ekleri ve sözleşme pozundan otomatik icmal aktarımı kopuk. |
| Yeşil Defter | KISMİ | 1 | `HakedisView.tsx:64,1231-1265` | Ayrı DB tablosu/onay kilidi yok; yalnızca `HakedisView` içinde `01-11` metraj sayfalarından anlık hesaplanıyor. |
| Hakediş | VAR | 1 | `007_hakedis_schema.sql:3`, `011_hakedis_phase2_schema.sql:16`, `BidirectionalHakedisModule.tsx:156` | `HakedisView` (icmal/yeşil defter) ile `BidirectionalHakedisModule` (iki yönlü) iki ayrı akış gibi ayrık çalışıyor. |
| Vergi / Kesinti | KISMİ | 1 | `008_sozlesme_poz_schema.sql:184`, `HakedisView.tsx:88-89`, `ContractsModule.tsx:56-61` | KDV (%20), tevkifat (%40), damga (%0,948) ve teminat (%5) oranları koda gömülü; parametrik vergi tablosu yok. |
| Fiyat Farkı | KISMİ | 1 | `008_sozlesme_poz_schema.sql:286`, `PriceAdjustmentModule.tsx:36` | Endeks değerleri manuel giriliyor ve onaylanan fiyat farkı hakediş raporuna otomatik yansımıyor. |
| İlave İş (Zeyilname) | VAR | 1 | `008_sozlesme_poz_schema.sql:263`, `009_sozlesme_poz_rpc.sql:1`, `AmendmentsModule.tsx:43` | Onaylı ilave iş tutarının aktif hakediş icmaline otomatik kalem eklemesi yok. |
| Günlük (Şantiye) | VAR | 2 | `003_site_diaries.sql:3`, `ProjectOverviewDiary.tsx:164` | Hava/ekip/imalat girişi metraj ve puantaj kayıtlarına otomatik aktarılmıyor. |
| Puantaj | KISMİ | 2 | `011_hakedis_phase2_schema.sql:214`, `020_erp_stock_hr_purchase_finance.sql:35-52`, `LaborPuantajModule.tsx:34` | `employees` ve `timesheets` tabloları şemada var ancak UI'da 0 sorgu; `ik-puantaj` menüsü `module_records` kullanıyor. |
| Satın Alma | KISMİ | 2 | `020_erp_stock_hr_purchase_finance.sql:74-125`, `ProcurementView.tsx:1-60` | `purchase_requests`/`purchase_orders` UI'a bağlı değil (0 sorgu); `ProcurementView` Supabase yerine yerel state kullanıyor. |
| Stok / Depo | KISMİ | 2 | `006_materials_phase1.sql:39-68`, `020_erp_stock_hr_purchase_finance.sql:10`, `app/materials/page.tsx:49` | Malzeme/depo kartları var ancak `stock_movements` (0 sorgu) bağlı değil; `/moduller/depo` genel `module_records` kullanıyor. |
| Makine / Yakıt | KISMİ | 2 | `budgetPozTypes.ts:35`, `ErpModuleView.tsx:97` | Makine/ekipman yalnızca maliyet kalemi etiketi; filo, çalışma saati ve yakıt takip tablosu/ekranı yok. |
| Bütçe / Maliyet | VAR | 2 | `012_butce_maliyet_poz_schema.sql:8-171`, `budgetPozApi.ts:78`, `CostBudgetView.tsx:1` | `wbs_nodes` ve `cost_centers` (018) şemada var ancak UI'da 0 sorgu; `butce` menüsü `module_records` kullanıyor. |
| Cari / Nakit | KISMİ | 1 | `011_hakedis_phase2_schema.sql:70`, `020_erp_stock_hr_purchase_finance.sql:141-193`, `InvoicePaymentsModule.tsx:59` | `parties`, `invoices`, `journal_entries` şemada var ancak UI'da 0 sorgu; tahsilat/ödeme yalnızca `hakedis_payments`'ta ve `/moduller/finans` genel `module_records`. |
| İş Programı | KISMİ | 2 | `008_sozlesme_poz_schema.sql:160`, `ContractsModule.tsx:1058`, `ContractPositionsModule.tsx:568` | Yalnızca sözleşme içinde `work_schedule` JSONB alanı var; Gantt, kritik yol, baseline ve ilerleme bağlantısı yok. |
| İSG / Kalite | KISMİ | 3 | `erpModules.ts:225-239`, `ErpModuleView.tsx:97` | Özel tablo/akış (NCR, risk, numune) yok; yalnızca genel `module_records` CRUD ekranı var. |
| Doküman | KISMİ | 2 | `008_sozlesme_poz_schema.sql:201`, `015_smart_poz_library_schema.sql:299`, `ContractsModule.tsx:253` | Sözleşme ve poz dokümanları ayrık; merkezi sürümlemeli proje doküman yönetimi yok. |
| Rol / Yetki | KISMİ | 1 | `002_user_roles_plans_teams.sql:1`, `pozPermissions.ts:1-45`, `sozlesmePozCalc.ts:1` | Poz modülü için 5'li rol matrisi var, ancak diğer modüllerde RLS/API rol denetimi homojen değil (`GRANT ALL TO anon` kalıntıları). |
| İşlem Geçmişi | KISMİ | 1 | `008_sozlesme_poz_schema.sql:325`, `012_butce_maliyet_poz_schema.sql:171`, `021_poz_foundation_constraints_audit.sql:1` | Sözleşme, bütçe ve poz için 3 ayrı audit tablosu var; merkezi inceleme ekranı ve hakediş/ödeme denetim izi eksik. |
| Yedekleme | YOK | 2 | Aranan: `backup`, `yedek`, `pg_dump`, `restore` (yalnızca pazarlama metni: `blockCatalog.ts:118`) | Otomatik yedekleme betiği, geri yükleme prosedürü ve doğrulama mekanizması bulunmuyor. |
| Çevrimdışı | KISMİ | 3 | `dashboard/public/sw.js:1-40`, `PwaRegistrar.tsx:1` | Service Worker yalnızca GET navigasyon önbelleği yapar; çevrimdışı form kuyruğu/senkronizasyon (IndexedDB) yok. |
| Bildirim | KISMİ | 3 | `Header.tsx:78-84`, `ExecutiveHakedisOverview.tsx:709` | Üst bardaki bildirim zili tıklama işleyicisiz boş buton; `notifications` tablosu ve bildirim motoru yok. |

## 3. Ana Zincir Bağlantı Durumu
Hedef zincir: **Sözleşme > Poz > Metraj/Ataşman > Yeşil Defter > Hakediş > Fatura/Cari > Tahsilat**

1. **Sözleşme → Poz:** `BAĞLI` — `contract_positions.contract_id -> erp_contracts.id` ve `position_id -> position_library.id` (`008_sozlesme_poz_schema.sql:216-218`, `ContractPositionsModule.tsx:79,172`).
2. **Poz → Metraj/Ataşman:** `KOPUK` — `hakedis_metraj_rows.contract_position_id` şemada var (`011_hakedis_phase2_schema.sql:55`), ancak `EnhancedMetrajModule.tsx:71-85` bu FK'yı doldurmuyor; `poz_no` metin olarak tutuluyor ve `HakedisView` icmal satırları `sheet_no ('01'-'11')` ile eşleşiyor.
3. **Metraj/Ataşman → Yeşil Defter:** `KISMİ / KOPUK` — `HakedisView.tsx:1231-1265` yalnızca `hakedis_icmal_items` + `sheet_no` üzerinden anlık topluyor; `EnhancedMetrajModule` kayıtlarıyla birleşik, onaylı/kilitli bir Yeşil Defter tablosu yok.
4. **Yeşil Defter → Hakediş:** `KISMİ / KOPUK` — `HakedisView` kendi içinde kapak/icmal hesaplıyor, fakat `BidirectionalHakedisModule.tsx:156` tutarları `hakedis_reports.gross_amount` üzerinden elle/ayrı akışta yönetiyor; tek kaynaklı aktarım yok.
5. **Hakediş → Fatura/Cari:** `KOPUK` — `invoices` ve `parties` tabloları (`018`, `020`) UI'a hiç bağlı değil (0 sorgu); fatura no/tutarı yalnızca `hakedis_reports` üzerinde metin/sayı kolonları olarak duruyor (`011_hakedis_phase2_schema.sql:31-33`, `InvoicePaymentsModule.tsx:52`).
6. **Fatura/Cari → Tahsilat:** `KISMİ / BAĞLI` — `hakedis_payments.hakedis_report_id -> hakedis_reports.id` bağlı (`011_hakedis_phase2_schema.sql:73`, `InvoicePaymentsModule.tsx:99`), ancak gerçek cari hesap (`parties`) ve muhasebe fişi (`journal_entries`) entegrasyonu yok.

## 4. En Kritik 5 Risk
1. **Çift / Kopuk Hakediş ve Metraj Mimarisi:** `HakedisView` (`01-11` metraj sayfaları) ile `EnhancedMetrajModule` / `BidirectionalHakedisModule` / `contract_positions` aynı zinciri tek veri kaynağından beslemiyor; tutarsız bakiye riski yüksek.
2. **Şeması Olup UI'a Bağlanmamış 10 ERP Tablosu:** `parties`, `invoices`, `journal_entries`, `purchase_requests`, `purchase_orders`, `stock_movements`, `employees`, `timesheets`, `cost_centers`, `wbs_nodes` tablolarında 0 UI sorgusu var; ilgili menüler genel `module_records` kullanıyor.
3. **Koda Gömülü Vergi/Kesinti Oranları ve Kurallar:** KDV `%20`, tevkifat `%40`, damga `%0,948`, teminat `%5` değerleri bileşen başlangıçlarında sabit (`HakedisView.tsx:88-89`, `ContractsModule.tsx:56-61`).
4. **Tutarsız Yetki / RLS ve `anon` İzin Kalıntıları:** Eski migration'larda (`007_hakedis_schema.sql:79-82`, `008_sozlesme_poz_schema.sql:353-366`) `GRANT ALL TO anon` bulunuyor; çok kiracılı şirket izolasyonu yalnızca poz tablolarında (`021`) başlatılmış, sözleşme/hakediş tablolarında yok.
5. **Yedekleme ve Otomatik Test Eksikliği:** `package.json`'da çalışan bir test runner/CI komutu ve veritabanı yedekleme/geri yükleme prosedürü bulunmuyor.
