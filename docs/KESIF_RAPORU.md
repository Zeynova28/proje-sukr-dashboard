# RaumOps ERP — Poz Yönetimi Keşif Raporu

> **Kapsam:** Yalnızca inceleme ve raporlama (kod değişikliği, dosya düzenleme veya migration çalıştırılmadı).
> **Tarih:** 21.12.2026
> **Not:** İstenen `docs/poz-yonetimi.md` dosyası repoda bulunmadı; aynı içeriği taşıyan referans dosya kökte **`raumops_poz_yonetimi_promptu (1).md`** olarak mevcuttur.

---

## 1. Teknoloji Yığını

| Katman | Teknoloji / Sürüm | Dayanak Dosya |
|---|---|---|
| Framework | **Next.js `16.5.0`** (App Router, Turbopack) | `dashboard/package.json` |
| Dil | **TypeScript `^5`** + **React `19.3.1`** | `dashboard/package.json`, `dashboard/tsconfig.json` |
| Stil | **Tailwind CSS `4.3.3`** (`@tailwindcss/turbopack`) | `dashboard/package.json` |
| Animasyon & İkon | `motion ^14.14.0`, `lucide-react ^1.87.0`, `@hugeicons/react ^1.1.10`, `@number-flow/react ^0.6.2` | `dashboard/package.json` |
| Veritabanı & İstemci | **PostgreSQL `17.12`** (Supabase) + **`@supabase/supabase-js ^2.120.0`** | Canlı DB `SELECT version()`, `dashboard/package.json` |
| ORM | **Yok** (doğrudan `@supabase/supabase-js` sorguları ve RPC) | `dashboard/package.json`, `dashboard/src/lib/supabase.ts` |
| Migration Aracı | Elle numaralandırılmış SQL dosyaları (`001`–`020`) + Supabase MCP/CLI | `dashboard/supabase/migrations/` |
| Excel İşleme | **`xlsx ^0.18.5`** | `dashboard/package.json` |
| PDF Üretimi | Sıfır bağımlılıklı yerel PDF 1.4 üreticisi | `dashboard/src/lib/pdfExport.ts` |
| Lint | **ESLint `^10`** (`eslint-config-next 16.5.0`) | `dashboard/package.json` |
| Test Aracı | **Jest/Vitest/Playwright yok.** Node `node:assert/strict` ile çalışan bağımsız betikler | `dashboard/scripts/test-sozlesme-poz.ts`, `dashboard/scripts/test-smart-poz.ts`, `dashboard/scripts/test-smart-poz-extended.ts` |
| Paket Yöneticisi | **npm** (`package-lock.json` hem kökte hem `dashboard/` içinde mevcut) | `package-lock.json`, `dashboard/package-lock.json` |
| Barındırma & Cron | **Vercel** (`dashboard/vercel.json` içinde günlük cron) | `dashboard/vercel.json` |

---

## 2. Kimlik Doğrulama ve İzolasyon

- **Kimlik Doğrulama:** **Supabase Auth** (`supabase.auth.getSession()`, `supabase.auth.getUser()`, `supabase.auth.signOut()`, `supabase.auth.updateUser()`). Dayanak: `dashboard/src/components/auth/PlanGuard.tsx`, `dashboard/src/app/settings/page.tsx`, `dashboard/src/lib/supabase.ts`.
- **İzolasyon Yöntemi:**
  - Veritabanı düzeyinde **Row Level Security (RLS)** etkindir.
  - Politikalar çoğunlukla **`private.has_active_access()`** fonksiyonunu kullanır (`profiles.role = 'admin' OR (plan <> 'free' AND plan_status = 'active')`) ve `anon` rolü kapatılmıştır. Dayanak: `dashboard/supabase/migrations/015_smart_poz_library_schema.sql`, `018_parties_cost_centers_wbs.sql`, `020_erp_stock_hr_purchase_finance.sql`.
  - **Önemli Bulgu (Gerçek Çok Kiracılı Şirket İzolasyonu Yok):** Canlı `public` şemasındaki **79 tablodan yalnızca 1 tanesinde** (`position_sources`) `company_id` sütunu vardır. Diğer 78 tabloda `company_id` yoktur; yalnızca `project_id` bazlı ayrım ve `private.has_active_access()` (plan/aktiflik) kontrolü vardır. Yani farklı iki ücretli müşteri şirketinin birbirinin verisini RLS düzeyinde görememesi şu an **`company_id` ile garanti edilmemektedir**.
  - Ayrı şema (schema-per-tenant) **yoktur**; tüm uygulama tabloları `public` şemasındadır.

---

## 3. Yetki Sistemi ve Abonelik Kapısı

- **Kullanıcı Rolleri (`public.profiles`):**
  - Sistem rolü: `role` (`'admin'` veya kullanıcı).
  - Müşteri rolü: `customer_role` (`'muteahhit'`, `'sef'`, `'isci'` vb.), ayrıca `position` alanı. Dayanak: `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/supabase/migrations/002_user_roles_plans_teams.sql`.
- **Sözleşme/Poz Modül İzin Matrisi (Arayüz):**
  - 7 rol anahtarı (`ADMIN`, `PROJE_MUDURU`, `TEKNIK_OFIS`, `SATIN_ALMA`, `FINANS`, `SANTIYE_SEFI`, `MUHASEBE`) ve `RolePermissions` (`canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove`, `canExport`, `canViewFinancials`, `canOverrideQtyLimit`). Dayanak: `dashboard/src/lib/sozlesmePozTypes.ts`.
- **Kontrolün Yapıldığı Yerler:**
  - **Arayüz:** `PlanGuard.tsx` (`requireAdmin`, `hasPaidAccess`), modül içi `permissions.*` kontrolleri.
  - **Veritabanı / RPC:** `private.has_active_access()`, `public.get_current_user_role()`, RPC'lerde `REVOKE EXECUTE FROM PUBLIC, anon` + `GRANT EXECUTE TO authenticated`. Dayanak: `dashboard/supabase/migrations/009_sozlesme_poz_rpc.sql`, `014_backend_verification_rpc.sql`, `016_smart_poz_hardening_and_erp_links.sql`.
  - **Middleware / Merkezi API RBAC:** Next.js `middleware.ts` veya merkezi rol-izin doğrulama katmanı **doğrulanamadı / bulunamadı**.
- **Abonelik Planı / Özellik Kapısı (Feature Gate):**
  - `hasPaidAccess(profile)` → `dashboard/src/components/auth/PlanGuard.tsx`: `role === 'admin'` veya `plan !== 'free' && plan_status === 'active'`.
  - Modül/alt menü bazlı ayrı bir özellik anahtarı (feature flag) tablosu veya SDK'sı **bulunamadı**.

---

## 4. Altyapı Durumu

| Altyapı | Durum | Dayanak / Not |
|---|---|---|
| Zamanlanmış İş (Cron) | **Var** | `dashboard/vercel.json` (`0 6 * * *`) → `dashboard/src/app/api/poz/sources/cron/route.ts` (`CRON_SECRET` Bearer doğrulamalı) |
| İş Kuyruğu (Queue/Worker) | **Yok** | BullMQ, Vercel Queues vb. bağımlılık `dashboard/package.json` içinde yok |
| Dosya Depolama | **Var (Kısmi)** | Supabase Storage **`contract-documents`** bucket (`public: true`) mevcut; poz kaynak dokümanları için ayrı private bucket yok |
| Denetim Kaydı (Audit Log) | **Var (Modül Bazlı)** | `contract_audit_logs`, `budget_audit_logs`, `position_change_logs` tabloları mevcut; merkezi tek audit tablosu yok |
| Bildirim Sistemi | **Kısmi** | `Header.tsx` içinde statik zil ikonu; `SettingsView.tsx` içinde `localStorage` tabanlı bildirim tercihleri; `position_mappings.has_source_change_alert` DB uyarısı; `/api/mail/send/route.ts` mevcut. Merkezi in-app bildirim tablosu **yok** |
| Arama Eklentileri | **Var (Kısmi)** | `pg_trgm` `extensions` şemasında kurulu (`019_move_pg_trgm_to_extensions.sql`) + GIN trigram indeksleri (`017`). `pgvector` **yok** |
| OCR Motoru | **Yok** | Taranmış (görüntü) PDF OCR için Tesseract / harici API bağımlılığı yok |
| Embedding / AI Sağlayıcı | **Yok** | Semantik arama için OpenAI/Gemini/pgvector anahtarı ve entegrasyonu yok |

---

## 5. Tasarım Sistemi ve Rota Yapısı

- **Tema:** Koyu tema **Zinc paleti** (`bg-zinc-950`, kart `bg-zinc-900`, kenarlık `border-zinc-800`, vurgu `amber-400`/`amber-500` ve kategori renkleri). Açık/koyu tema geçişi `localStorage('theme')` + `document.documentElement.classList`. Dayanak: `dashboard/src/components/layout/AppShell.tsx`, `dashboard/src/components/layout/Sidebar.tsx`.
- **Navigasyon Mimarisi:** Çift raylı **monday.com düzeni**:
  - En sol ikon rayı (`76px`): 7 ana kategori (`Genel`, `Saha`, `Sözleşme`, `Bütçe`, `Tedarik`, `Ekip`, `Raporlar`) + altta büyük **Ayarlar** ikonu (`/settings`).
  - İkincil sol menü (`220px`): Aktif kategori başlığı, **Aktif Proje** seçici ve kategoriye ait alt menüler.
  - Dayanak: `dashboard/src/lib/navCategories.ts`, `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/src/components/layout/Header.tsx`.
- **Bileşenler:** Yerel `dashboard/src/components/ui/` (`button.tsx`, `badge.tsx`, `card.tsx`, `widget.tsx`, `modal.tsx`, `animated-number.tsx`).
- **Rota Yapısı:**
  - Proje sekmeleri: `/[projectCode]/[tab]` (`dashboard/src/app/[projectCode]/[tab]/page.tsx` — hem Türkçe hem İngilizce takma adlar desteklenir: `matris`/`matrix`, `maliyet`/`cost`, `sozlesmeler`/`contracts` vb.).
  - Modül rotaları: `/moduller/[slug]` (`dashboard/src/app/moduller/[slug]/page.tsx`).
  - Ayarlar: `/settings` (`dashboard/src/app/settings/page.tsx`).
  - Admin: `/admin` ve `/admin/[tab]`.
- **Örnek Modül Ekranı:** `dashboard/src/components/dashboard/CostBudgetView.tsx` (üst sekmeler + `PozYonetimiHub.tsx` entegrasyonu) ve `dashboard/src/components/hakedis/HakedisView.tsx`.

---

## 6. Mevcut Şema ve Bölüm 10.10 Tablo Eşlemesi

Canlı Supabase veritabanında (`public` şeması) toplam **79 tablo** mevcuttur. Migration dosyaları: `dashboard/supabase/migrations/001`–`020`.

### Bölüm 10.10 Eşleme Tablosu (Gerçek DB Durumu)

| Kavram | Örnek Ad | RaumOps'taki Gerçek Tablo | Durum | Not |
|---|---|---|---|---|
| Proje | `projects` | `public.projects` | **Var** | `code`, `approved_budget` dahil |
| Standart imalat | `standard_works` | `public.work_items` | **Var** | `position_id` FK eklendi (`016a`) |
| İlerleme / gerçekleşen | `site_progress_lines` | `public.progress_entries` | **Var** | `block_id`, `work_item_id`, `floor_name`, `wbs_node_id` |
| İş kırılımı | `wbs_nodes` | `public.wbs_nodes` | **Var (DB hazır / UI yok)** | `018` ile eklendi |
| Taşeron / sözleşme | `contracts` | `public.erp_contracts`, `contract_positions`, `contracts` (eski) | **Var** | `erp_contracts.party_id` FK var |
| Hakediş | `progress_payments` | `public.hakedis_reports`, `hakedis_icmal_items`, `hakedis_metraj_rows`, `hakedis_payments` | **Var** | `011` ile genişletildi |
| Satın alma | `purchase_requests/orders` | `public.purchase_requests`, `purchase_request_lines`, `purchase_orders`, `purchase_order_lines` | **Var (DB hazır / UI yok)** | `020` ile eklendi |
| Stok | `stock_items/movements` | `public.materials`, `warehouses`, `warehouse_locations`, `stock_movements`, `subcontractor_material_issues` | **Var (Hareket UI yok)** | `materials.resource_id` FK eklendi |
| Çalışan / puantaj | `employees/timesheets` | `public.employees`, `timesheets`, `hakedis_labor_logs` | **Var (Yeni tablo UI yok)** | `020` ile eklendi |
| Cari | `parties` | `public.parties` | **Var (DB hazır / UI yok)** | `018` ile eklendi |
| Fatura / muhasebe | `invoices/journal_entries` | `public.invoices`, `invoice_lines`, `journal_entries`, `journal_lines` | **Var (DB hazır / UI yok)** | `020` ile eklendi |
| Maliyet merkezi | `cost_centers` | `public.cost_centers`, `budget_overhead_allocations` | **Var (Yeni tablo UI yok)** | `018` ile eklendi |
| Poz Kütüphanesi & Kaynak | `position_*`, `source_*` | `position_library`, `position_sources`, `source_connections`, `source_documents`, `source_publication_versions`, `source_import_jobs`, `position_import_staging`, `position_import_errors`, `position_price_versions`, `position_analyses`, `position_analysis_items`, `position_analysis_resources`, `position_resources`, `custom_positions`, `position_mappings`, `position_change_logs`, `position_documents`, `position_usage_history`, `project_positions` | **Var** | `008`, `015`, `016a`, `016b` ile kuruldu |

---

## 7. Bölüm 0.3'ün 6 Sorusunun Dayanaklı Cevapları

1. **"Standart imalat" tablosu/kavramı var mı? Poz ile ilişkisi nedir?**
   - **Var:** `public.work_items` (`id`, `project_id`, `code`, `name`, `category`, `section`, `unit`, `weight`).
   - `016_smart_poz_hardening_and_erp_links.sql` ile nullable `position_id UUID REFERENCES public.position_library(id)` eklendi (önerilen (b) modeli).
2. **"Taşeron takip" modülü mevcut mu? Sözleşme/hakedişle nasıl bağlı?**
   - **Var:** `public.erp_contracts` + `public.contract_positions` + `public.hakedis_reports` / `hakedis_icmal_items` / `hakedis_payments`. Dayanak: `dashboard/supabase/migrations/008_sozlesme_poz_schema.sql`, `011_hakedis_phase2_schema.sql`. (Eski `public.contracts` tablosu geriye dönük uyumluluk için korunuyor.)
3. **İlerleme (progress) verisi hangi tabloda ve kırılımda tutuluyor?**
   - `public.progress_entries` (`project_id`, `block_id`, `work_item_id`, `floor_name`, `completion_rate`, `weight`, ayrıca `018` ile eklenen `wbs_node_id`).
4. **Çok projeli yapı: `project_id` ve şirket izolasyonu nasıl?**
   - Operasyonel tablolar `project_id` taşır. Veritabanında RLS açık ve `private.has_active_access()` etkindir; **ancak gerçek şirket/kiracı (`company_id`) izolasyonu 79 tablodan 78'inde bulunmamaktadır** (yalnızca `position_sources.company_id` var).
5. **Abonelik planı kapısı hangi planda ve özellik anahtarıyla açılıyor?**
   - `PlanGuard.tsx` (`hasPaidAccess`) ve `private.has_active_access()`: `role = 'admin' OR (plan <> 'free' AND plan_status = 'active')`. Modül bazlı ayrı özellik anahtarı **bulunamadı**.
6. **Resmî poz verisi global katalog mu, şirkete özel mi?**
   - Şu an `position_library` tablosunda `company_id` yoktur; `classification` (`'resmi'` / `'ozel'` / `'sirket_ortak'`) ile ayrılır. Yani fiilen **global katalog** yapısı kullanılıyor.

---

## 8. Çakışmalar ve Riskler

1. **Çok Kiracılı `company_id` Eksikliği (Yüksek Risk):** 79 tablonun 78'inde `company_id` yoktur. Birden fazla bağımsız müşteri şirketi aynı Supabase projesinde çalışacaksa RLS politikalarının `company_id` / kullanıcı-şirket üyeliği (`company_members`) bazlı yeniden sıkılaştırılması gerekir.
2. **İki Paralel Poz Analiz Tablosu (Orta Risk):** `position_analysis_resources` (`008`) ve `position_analysis_items` (`015`) birlikte mevcut; ileride tek kaynak (source of truth) seçilmezse veri ayrışması riski oluşur.
3. **Çift Sözleşme Tablosu:** Eski `contracts` ve yeni `erp_contracts` aynı şemada duruyor.
4. **İstemci Ağırlıklı Rol Kontrolü:** `RolePermissions` (7 rol) arayüzde tanımlı; API Route'larda ve RLS'de her rol için ayrı yazma/onay kısıtı henüz zorlanmıyor (yalnızca `private.has_active_access()` var).
5. **Supabase Auth Uyarısı:** `auth_leaked_password_protection` dashboard'da kapalı (manuel ayar).
6. **Depo ve OCR Eksikleri:** Poz kaynak dosyalarının orijinal kopyasını saklamak için `contract-documents` yerine ayrı bir private bucket (`poz-source-documents`) tanımlı değil. Tesseract/harici OCR ve embedding servisi yok.
7. **Kök/Dashboard Çift `package-lock.json`:** `next build` sırasında Turbopack workspace root uyarısı veriyor (`package-lock.json` ve `dashboard/package-lock.json`).

---

## 9. Önerilen Kararlar

| Konu | Önerilen Karar | Gerekçe | Alternatif |
|---|---|---|---|
| Resmî Poz Kataloğu | **Global katalog** (`classification = 'resmi'`, yalnızca sistem yöneticisi yazar) | Kurum kitapları tüm şirketlerde ortaktır; tek güncelleme ve tek SHA-256 doğrulama yeterlidir. | Her şirkete ayrı kopya (yüksek depolama ve bakım maliyeti). |
| Özel Pozlar | **Şirket izoleli** (`company_id` zorunlu) | Ticari teklif ve şirket içi fiyatların diğer müşterilerden gizlenmesi zorunludur. | Proje izoleli (şirket içi yeniden kullanımı kısıtlar). |
| Standart İmalat – Poz İlişkisi | `work_items.position_id` (nullable FK) | Mevcut `progress_entries` yapısını kırmadan poz eşlemesi sağlar (zaten uygulandı). | `work_items`'ı tamamen `position_library` ile değiştirmek (yüksek regresyon riski). |
| WBS Karşılığı | Mevcut `blocks + floor_name + work_items` korunur; yeni modüller `wbs_nodes` kullanır | Geriye dönük uyumluluk + ileriye dönük esnek ağaç yapısı. | Tüm eski ekranları hemen `wbs_nodes`'a taşımak. |
| Analiz Tablosu | `position_analysis_resources` yerine yeni kodda tek tablo (`position_analysis_items`) veya açık birleştirme | Çift tablo ayrışmasını önler. | İki tabloyu birlikte senkronize tutmak (hata riski yüksek). |

---

## 10. Repodan Çıkarılamayan ve Kullanıcıdan Cevap Beklenen Sorular

1. RaumOps tek bir firma için mi, yoksa birbirinden tamamen izole birden fazla müşteri firma (SaaS çok kiracılı) için mi çalışacak?
2. `TEDAŞ` aboneliğiniz/lisansınız mevcut mu? Mevcutsa yetkili dosya formatı (Excel/XML/PDF) nedir?
3. Taranmış (görüntü) PDF OCR için harici bir servis (Google Vision / Azure / Tesseract sunucu) kullanmayı onaylıyor musunuz?
4. Semantik arama (Poz Dedektifi embedding katmanı) için hangi AI sağlayıcısı (OpenAI / Gemini) tercih edilecek, yoksa şimdilik deterministik Türkçe motor yeterli mi?
5. Eski `public.contracts` tablosu salt okunur arşive alınıp tüm yeni geliştirmeler yalnızca `erp_contracts` üzerinden mi yürütülecek?
6. Poz yönetimi hangi abonelik planında açılacak (yalnızca `Pro + Enterprise` mı, yoksa `Free` hariç tüm ücretli planlar mı)?

---

## Faz 1'e Geçmeden Önce İstenen Onaylar

- [ ] Çok kiracılı `company_id` izolasyon modeli ve `company_members` tablosu eklensin mi?
- [ ] `position_library` için "resmî global katalog / özel poz şirket izoleli" modeli onaylandı mı?
- [ ] Çift analiz tablosu (`position_analysis_resources` vs `position_analysis_items`) hangisinde birleştirilsin?
- [ ] Poz kaynak dosyaları için private Supabase Storage bucket (`poz-source-documents`) oluşturulsun mu?
- [ ] Yeni eklenen `018`/`020` tabloları (`parties`, `cost_centers`, `wbs_nodes`, `stock_movements`, `employees`, `timesheets`, `purchase_*`, `invoices`, `journal_*`) için CRUD arayüzleri öncelik sırası nedir?
- [ ] `docs/poz-yonetimi.md` dosyası `raumops_poz_yonetimi_promptu (1).md` dosyasından mı referans alınsın?
