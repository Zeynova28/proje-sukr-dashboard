# RaumOps ERP — Veri Modeli (Adım 2)

> **Kapsam:** Yalnızca tasarım belgesidir; migration çalıştırılmamıştır. Her tablo mevcut şemaya göre `KORU` (değişmeden kalır), `DEĞİŞTİR` (alan/kısıt/RLS eklenir) veya `YENİ` (yeni tablo) olarak işaretlenmiştir.
> **Kiracı Kuralı (K1):** Ana zincirdeki tüm tablolarda `company_id UUID NOT NULL REFERENCES public.companies(id)` zorunludur ve RLS ile izole edilir. Global resmî poz kayıtları (`position_library.company_id IS NULL`) yalnızca okunabilir katalog istisnasıdır.

---

## 1. Çekirdek Kiracı, Proje, Kullanıcı, Rol ve Cari

| Tablo | Durum | Temel Alanlar ve Tipler | Anahtarlar, İlişkiler ve Benzersizlik | İndeksler |
| --- | --- | --- | --- | --- |
| `companies` | `DEĞİŞTİR` | `id UUID`, `code TEXT`, `name TEXT`, `tax_no TEXT`, `tax_office TEXT`, `default_currency TEXT`, `is_active BOOL`, `created_at TIMESTAMPTZ` | PK(`id`), UQ(`code`), UQ(`tax_no`) WHERE `tax_no <> ''` | `idx_companies_active` |
| `projects` | `DEĞİŞTİR` | Mevcut alanlar + `company_id UUID NOT NULL`, `code TEXT`, `name TEXT`, `status TEXT`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id -> companies`), UQ(`company_id, code`) | `idx_projects_company` |
| `blocks` | `DEĞİŞTİR` | Mevcut alanlar + `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `code TEXT`, `name TEXT`, `sort_order INT` | PK(`id`), FK(`company_id`), FK(`project_id -> projects`), UQ(`project_id, code`) | `idx_blocks_company_proj` |
| `floors` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `block_id UUID NOT NULL`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `sort_order INT` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`block_id -> blocks`), UQ(`block_id, code`) | `idx_floors_block` |
| `spaces` (Mahal) | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `block_id UUID NOT NULL`, `floor_id UUID NOT NULL`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `space_type TEXT`, `area_m2 NUMERIC(12,2)` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`block_id`), FK(`floor_id -> floors`), UQ(`floor_id, code`) | `idx_spaces_hierarchy(project_id, block_id, floor_id)` |
| `profiles` | `DEĞİŞTİR` | Mevcut alanlar + `default_company_id UUID`, `is_active BOOL` | PK(`id -> auth.users`), FK(`default_company_id -> companies`) | `idx_profiles_company` |
| `company_members` | `DEĞİŞTİR` | `id UUID`, `company_id UUID NOT NULL`, `user_id UUID NOT NULL`, `company_role TEXT NOT NULL`, `is_active BOOL`, `created_at TIMESTAMPTZ` | PK(`id`), FK(`company_id -> companies`), FK(`user_id -> auth.users`), UQ(`company_id, user_id`) | `idx_cm_user_company` |
| `project_members` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `user_id UUID NOT NULL`, `project_role TEXT NOT NULL`, `is_active BOOL`, `created_at TIMESTAMPTZ` | PK(`id`), FK(`company_id`), FK(`project_id -> projects`), FK(`user_id -> auth.users`), UQ(`project_id, user_id`) | `idx_pm_company_user` |
| `parties` | `DEĞİŞTİR` | Mevcut alanlar (`018`) + `company_id UUID NOT NULL`, `buyer_tax_category TEXT` (`belirlenmis_alici\|kdv_mukellefi\|diger`), `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id -> companies`), UQ(`company_id, party_code`), UQ(`company_id, tax_no`) WHERE `tax_no <> ''` | `idx_parties_company_type` |

---

## 2. Sözleşme, Ek Protokol ve Poz Kütüphanesi

| Tablo | Durum | Temel Alanlar ve Tipler | Anahtarlar, İlişkiler ve Benzersizlik | İndeksler |
| --- | --- | --- | --- | --- |
| `erp_contracts` | `DEĞİŞTİR` | Mevcut alanlar (`008`,`011`,`018`) + `company_id UUID NOT NULL`, `party_id UUID NOT NULL`, `contract_direction TEXT` (`gelir\|gider`), `sector_type TEXT` (`kamu\|ozel`), `contract_type TEXT` (`birim_fiyat\|goturu\|karma`), `tender_announcement_date DATE` (YİGŞ `2025-09-01` sürüm ayrımı), `yigs_rule_version TEXT` (`pre_2025_09\|rg_32971_2025_09`), `currency TEXT DEFAULT 'TRY'`, `fx_exemption_reason TEXT` (32 sayılı Karar gerekçesi — `currency<>'TRY'` ise zorunlu), `fx_rate_source TEXT DEFAULT 'TCMB'`, `fx_rate_type TEXT DEFAULT 'forex_buying'` (`forex_buying\|forex_selling\|banknote_buying\|banknote_selling`), `fx_rate_date_rule TEXT`, `price_adjustment_enabled BOOL DEFAULT false`, `is_multi_year BOOL DEFAULT false`, `buyer_tax_category TEXT`, `subcontracted_from_contract_id UUID`, `withholding_override_reason TEXT`, `withholding_override_approved_by UUID`, `status TEXT`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id`), FK(`project_id -> projects`), FK(`party_id -> parties`), FK(`subcontracted_from_contract_id -> erp_contracts`), CHECK(`currency = 'TRY' OR (fx_exemption_reason <> '' AND fx_rate_source <> '' AND fx_rate_type <> '' AND fx_rate_date_rule <> '')`), UQ(`company_id, project_id, contract_no`) WHERE `NOT is_cancelled` | `idx_contracts_company_proj`, `idx_contracts_party` |
| `contract_amendments` | `DEĞİŞTİR` | Mevcut alanlar (`008`) + `company_id UUID NOT NULL`, `amendment_type TEXT` (`ilave_is\|eksilis\|yeni_poz\|sure_uzatimi\|fiyat_revizyonu`), `status TEXT`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`), UQ(`contract_id, amendment_no`) | `idx_amendments_company_contract` |
| `new_unit_price_requests` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `amendment_id UUID`, `poz_no TEXT NOT NULL`, `name TEXT NOT NULL`, `unit TEXT NOT NULL`, `proposed_price NUMERIC(18,4)`, `approved_price NUMERIC(18,4)`, `analysis_id UUID`, `status TEXT` (`taslak\|teknik_kontrol\|onaylandi\|reddedildi\|iptal`), `approved_by UUID`, `approved_at TIMESTAMPTZ` | PK(`id`), FK(`company_id`), FK(`contract_id`), FK(`amendment_id -> contract_amendments`), FK(`analysis_id -> position_analyses`) | `idx_nupr_company_contract` |
| `contract_opening_balances` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `opening_date DATE NOT NULL`, `prev_hakedis_count INT NOT NULL DEFAULT 0`, `opening_cumulative_amount NUMERIC(18,2)`, `opening_advance_balance NUMERIC(18,2)`, `opening_bond_balance NUMERIC(18,2)`, `status TEXT` (`taslak\|onaylandi\|kilitli`) | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`), UQ(`contract_id`) | `idx_cob_company_contract` |
| `contract_position_openings` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `opening_id UUID NOT NULL`, `contract_position_id UUID NOT NULL`, `opening_cumulative_qty NUMERIC(18,4) NOT NULL`, `opening_cumulative_amount NUMERIC(18,2) NOT NULL` | PK(`id`), FK(`company_id`), FK(`opening_id -> contract_opening_balances`), FK(`contract_position_id -> contract_positions`), UQ(`opening_id, contract_position_id`) | `idx_cpo_opening` |
| `position_library` | `KORU` | Mevcut alanlar (`008`,`015`,`016`,`021`): `id`, `company_id` (NULL=resmî global), `source_id`, `publication_version_id`, `poz_no`, `normalize_kod`, `name`, `unit`, `unit_price`, `classification`, `status` | PK(`id`), FK(`source_id`), FK(`publication_version_id`), UQ(`source_id, normalize_kod, publication_version_id`) | Mevcut GIN trgm + btree indeksler |
| `source_publication_versions` | `KORU` | Mevcut alanlar (`015`,`021`): `id`, `company_id`, `source_id`, `publication_year`, `publication_period`, `publication_label`, `content_hash`, `status` | PK(`id`), FK(`source_id -> position_sources`) | `idx_spv_source_year` |
| `position_price_versions` | `KORU` | Mevcut alanlar (`008`,`015`,`021`): `id`, `company_id`, `position_id`, `publication_version_id`, `price_year`, `effective_date`, `unit_price NUMERIC(18,4)`, `currency` (immutable trigger) | PK(`id`), FK(`position_id -> position_library`), FK(`publication_version_id`) | `idx_ppv_pos_year(position_id, price_year DESC)` |
| `contract_positions` | `DEĞİŞTİR` | Mevcut alanlar (`008`) + `company_id UUID NOT NULL`, `amendment_id UUID`, `new_unit_price_id UUID`, `parent_employer_position_id UUID` (taşeron→işveren poz bağı), `position_origin TEXT` (`sozlesme\|ilave_is\|eksilis\|yeni_birim_fiyat`), `contract_qty NUMERIC(18,4)`, `unit_price NUMERIC(18,4)`, `total_amount NUMERIC(18,2)`, `overrun_limit_pct NUMERIC(6,2)`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`), FK(`project_id -> projects`), FK(`position_id -> position_library`), FK(`amendment_id -> contract_amendments`), FK(`new_unit_price_id -> new_unit_price_requests`), FK(`parent_employer_position_id -> contract_positions`), UQ(`contract_id, poz_no`) WHERE `NOT is_cancelled` | `idx_cp_company_contract`, `idx_cp_position`, `idx_cp_parent_emp` |

---

## 3. Ataşman, Metraj, Yeşil Defter, Hakediş ve Kesin Hesap

| Tablo | Durum | Temel Alanlar ve Tipler | Anahtarlar, İlişkiler ve Benzersizlik | İndeksler |
| --- | --- | --- | --- | --- |
| `metraj_atasman` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `space_id UUID NOT NULL` (mahal), `atasman_no TEXT NOT NULL`, `record_date DATE NOT NULL`, `title TEXT NOT NULL`, `status TEXT` (`taslak\|kontrol\|onaylandi\|reddedildi\|iptal`), `approved_by UUID`, `approved_at TIMESTAMPTZ`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`contract_id -> erp_contracts`), FK(`space_id -> spaces`), UQ(`contract_id, atasman_no`) | `idx_atasman_company_contract`, `idx_atasman_space` |
| `hakedis_metraj_rows` | `DEĞİŞTİR` | Mevcut alanlar (`007`,`011`) + `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `contract_position_id UUID NOT NULL`, `space_id UUID NOT NULL` (mahal), `atasman_id UUID`, `green_book_entry_id UUID`, `measurement_line_key TEXT NOT NULL` (ölçü satırı anahtarı), `computed_qty NUMERIC(18,4) NOT NULL`, `is_cancelled BOOL DEFAULT false`, `legacy_sheet_no TEXT` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`contract_id -> erp_contracts`), FK(`contract_position_id -> contract_positions`), FK(`space_id -> spaces`), FK(`atasman_id -> metraj_atasman`), FK(`green_book_entry_id -> green_book_entries`), UQ(`contract_id, contract_position_id, space_id, measurement_line_key`) WHERE `NOT is_cancelled` | `idx_metraj_company_cp_status(company_id, contract_position_id, approval_status)`, `idx_metraj_space`, `idx_metraj_gb` |
| `green_book_entries` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `contract_position_id UUID NOT NULL`, `hakedis_report_id UUID`, `period_index INT NOT NULL`, `prev_qty NUMERIC(18,4) NOT NULL`, `curr_qty NUMERIC(18,4) NOT NULL`, `cumulative_qty NUMERIC(18,4) NOT NULL`, `overrun_approved_by UUID`, `status TEXT` (`taslak\|onaylandi\|kilitli\|iptal`), `locked_at TIMESTAMPTZ` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`contract_id`), FK(`contract_position_id`), FK(`hakedis_report_id -> hakedis_reports`), UQ(`contract_id, contract_position_id, period_index`) WHERE `status <> 'iptal'` | `idx_gb_company_contract_period`, `idx_gb_hakedis` |
| `hakedis_reports` | `DEĞİŞTİR` | Mevcut alanlar (`007`,`008`,`011`) + `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `party_id UUID NOT NULL`, `hakedis_type TEXT NOT NULL` (`gecici\|kesin`), `status TEXT NOT NULL`, `application_date DATE`, `is_unilateral BOOL DEFAULT false` (idarece tek taraflı), `signed_at TIMESTAMPTZ`, `submitted_to_admin_at TIMESTAMPTZ`, `approved_at TIMESTAMPTZ`, `accrued_at TIMESTAMPTZ`, `paid_at TIMESTAMPTZ`, `approval_due_at DATE`, `accrual_due_at DATE`, `payment_due_at DATE`, `has_reservation BOOL DEFAULT false` (ihtirazi kayıt), `reservation_petition_date DATE`, `reservation_text TEXT`, `post_sign_correction_notified_at TIMESTAMPTZ`, `currency TEXT DEFAULT 'TRY'`, `exchange_rate_id UUID`, `exchange_rate NUMERIC(14,6)`, `exchange_rate_type TEXT`, `exchange_rate_source TEXT`, `exchange_rate_published_date DATE`, `try_equivalent_amount NUMERIC(18,2)`, `parameter_snapshot JSONB NOT NULL`, `calc_snapshot JSONB NOT NULL`, `idempotency_key TEXT`, `is_cancelled BOOL DEFAULT false`, `cancel_reason TEXT` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`contract_id -> erp_contracts`), FK(`party_id -> parties`), FK(`exchange_rate_id -> exchange_rates`), UQ(`contract_id, period_index, hakedis_type`) WHERE `NOT is_cancelled` (iptaller dışarıda), UQ(`company_id, idempotency_key`) WHERE `idempotency_key IS NOT NULL` | `idx_hr_company_contract_status`, `idx_hr_party`, `idx_hr_due_dates(company_id, status, payment_due_at)` |
| `hakedis_lines` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `hakedis_report_id UUID NOT NULL`, `contract_position_id UUID NOT NULL`, `green_book_entry_id UUID NOT NULL`, `poz_no TEXT NOT NULL`, `unit TEXT NOT NULL`, `unit_price NUMERIC(18,4) NOT NULL`, `prev_qty NUMERIC(18,4)`, `curr_qty NUMERIC(18,4)`, `cumulative_qty NUMERIC(18,4)`, `prev_amount NUMERIC(18,2)`, `curr_amount NUMERIC(18,2)`, `cumulative_amount NUMERIC(18,2)` | PK(`id`), FK(`company_id`), FK(`hakedis_report_id -> hakedis_reports`), FK(`contract_position_id`), FK(`green_book_entry_id`), UQ(`hakedis_report_id, contract_position_id`) | `idx_hl_company_report` |
| `contract_final_accounts` | `DEĞİŞTİR` | Mevcut alanlar (`011`) + `company_id UUID NOT NULL`, `kesin_hakedis_id UUID`, `provisional_acceptance_date DATE`, `final_acceptance_date DATE`, `final_account_delivered_at DATE` (itiraz üst sınırı), `admin_change_notified_at DATE` (15 gün itiraz başlangıcı), `contractor_objection_deadline DATE`, `final_hakedis_due_at DATE` (30 gün), `status TEXT` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`), FK(`kesin_hakedis_id -> hakedis_reports`), UQ(`contract_id`) WHERE `status <> 'iptal'` | `idx_cfa_company_contract` |

---

## 4. Parametre, Kesinti, Fiyat Farkı, Avans, Teminat, Fatura, Tahsilat, Ek ve Denetim

| Tablo | Durum | Temel Alanlar ve Tipler | Anahtarlar, İlişkiler ve Benzersizlik | İndeksler |
| --- | --- | --- | --- | --- |
| `exchange_rates` | `YENİ` | `id UUID`, `rate_date DATE NOT NULL`, `published_date DATE NOT NULL` (tatilde son yayımlanan TCMB tarihi), `currency_code TEXT NOT NULL` (`USD\|EUR`), `source TEXT NOT NULL` (`TCMB_AUTO\|MANUAL`), `forex_buying NUMERIC(14,6)` (varsayılan), `forex_selling NUMERIC(14,6)`, `banknote_buying NUMERIC(14,6)`, `banknote_selling NUMERIC(14,6)`, `is_holiday_fallback BOOL DEFAULT false`, `manual_reason TEXT`, `entered_by UUID`, `fetched_at TIMESTAMPTZ DEFAULT now()` | PK(`id`), UQ(`rate_date, currency_code, source`), CHECK(`source <> 'MANUAL' OR coalesce(manual_reason, '') <> ''`) | `idx_fx_curr_date(currency_code, rate_date DESC)` |
| `tax_deduction_parameters` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `param_code TEXT NOT NULL` (`kdv\|kdv_tevkifat\|kdv_tevkifat_alt_sinir\|kdv_tevkifat_sozlesme_esik\|stopaj\|damga\|teminat`), `sector_type TEXT` (`kamu\|ozel\|tumu`), `buyer_tax_category TEXT` (`belirlenmis_alici\|kdv_mukellefi\|tumu`), `is_subcontract_transfer BOOL`, `value NUMERIC(18,6) NOT NULL`, `value_type TEXT` (`oran\|kesir\|tutar`), `valid_from DATE NOT NULL`, `valid_to DATE`, `approval_status TEXT NOT NULL DEFAULT 'mali_musavir_onayi_bekliyor'`, `notes TEXT` | PK(`id`), FK(`company_id`), UQ(`company_id, param_code, sector_type, buyer_tax_category, coalesce(is_subcontract_transfer,false), valid_from`) | `idx_tdp_lookup(company_id, param_code, valid_from DESC)` |
| `contract_deductions` | `DEĞİŞTİR` | Mevcut alanlar (`008`) + `company_id UUID NOT NULL`, `parameter_id UUID`, `basis_code TEXT NOT NULL`, `calc_order INT NOT NULL`, `valid_from DATE NOT NULL`, `valid_to DATE` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`), FK(`parameter_id -> tax_deduction_parameters`) | `idx_cd_company_contract` |
| `hakedis_deduction_lines` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `hakedis_report_id UUID NOT NULL`, `deduction_code TEXT NOT NULL`, `basis_amount NUMERIC(18,2) NOT NULL`, `applied_rate NUMERIC(10,6) NOT NULL`, `amount NUMERIC(18,2) NOT NULL`, `calc_order INT NOT NULL`, `source_rule TEXT NOT NULL` (`sirket_param\|sozlesme_istisna\|manuel`) | PK(`id`), FK(`company_id`), FK(`hakedis_report_id -> hakedis_reports`) | `idx_hdl_report_order(hakedis_report_id, calc_order)` |
| `contract_tax_events` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `tax_type TEXT NOT NULL` (`ihale_karar_damga\|sozlesme_damga`), `basis_amount NUMERIC(18,2) NOT NULL`, `applied_rate NUMERIC(10,6) NOT NULL`, `amount NUMERIC(18,2) NOT NULL`, `accrual_date DATE NOT NULL`, `paid_date DATE`, `document_ref TEXT` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`) | `idx_cte_company_contract` |
| `contract_price_diff_configs` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `contract_id UUID NOT NULL`, `index_source TEXT NOT NULL`, `base_month DATE NOT NULL`, `formula_version TEXT NOT NULL`, `weights_jsonb JSONB NOT NULL` (ağırlık toplamı = 1), `is_active BOOL DEFAULT true` | PK(`id`), FK(`company_id`), FK(`contract_id -> erp_contracts`) | `idx_cpdc_contract` |
| `contract_price_adjustments` | `DEĞİŞTİR` | Mevcut alanlar (`008`) + `company_id UUID NOT NULL`, `config_id UUID`, `hakedis_report_id UUID`, `application_month DATE NOT NULL`, `base_indices_jsonb JSONB`, `current_indices_jsonb JSONB`, `formula_version TEXT`, `base_amount NUMERIC(18,2)`, `pn_coefficient NUMERIC(12,6)`, `adjustment_amount NUMERIC(18,2)`, `status TEXT` | PK(`id`), FK(`company_id`), FK(`contract_id`), FK(`config_id -> contract_price_diff_configs`), FK(`hakedis_report_id -> hakedis_reports`) | `idx_cpa_company_contract_hr` |
| `contract_advances` / `contract_advance_movements` | `YENİ` | Başlık (`company_id, contract_id, recovery_rate, bond_id, status`) + Hareketler (`advance_id, hakedis_report_id, movement_type ('acilis\|verilen\|mahsup\|iade'), amount NUMERIC(18,2), movement_date`) | PK(`id`), FK(`company_id`), FK(`contract_id`), FK(`advance_id`), FK(`hakedis_report_id`) | `idx_adv_company_contract`, `idx_advm_adv_date` |
| `contract_bonds` / `contract_bond_movements` | `YENİ` | Başlık (`company_id, contract_id, bond_kind ('kesin\|avans\|nakit_kesinti'), instrument_type ('mektup\|nakit'), bank_name, letter_no, expiry_date, status`) + Hareketler (`bond_id, hakedis_report_id, movement_type ('acilis\|tutulan\|mahsup\|iade\|irad'), amount NUMERIC(18,2), movement_date`) | PK(`id`), FK(`company_id`), FK(`contract_id`), FK(`bond_id`), FK(`hakedis_report_id`) | `idx_bonds_company_contract_exp`, `idx_bondm_bond_date` |
| `invoices` / `invoice_lines` | `DEĞİŞTİR` | Mevcut alanlar (`020`) + `company_id UUID NOT NULL`, `contract_id UUID`, `status TEXT` (`taslak\|beklenen\|onaylandi\|kismi_odendi\|odendi\|iptal`), `currency TEXT DEFAULT 'TRY'`, `exchange_rate_id UUID`, `exchange_rate NUMERIC(14,6)`, `exchange_rate_type TEXT`, `exchange_rate_source TEXT`, `exchange_rate_published_date DATE`, `withholding_amount NUMERIC(18,2) DEFAULT 0`, `payable_total NUMERIC(18,2) NOT NULL`, `try_equivalent_amount NUMERIC(18,2)`, `due_date DATE NOT NULL`, `paid_amount NUMERIC(18,2) DEFAULT 0`, `is_cancelled BOOL DEFAULT false` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`party_id -> parties`), FK(`contract_id -> erp_contracts`), FK(`hakedis_report_id -> hakedis_reports`), FK(`exchange_rate_id -> exchange_rates`), UQ(`company_id, invoice_no, invoice_direction`) WHERE `NOT is_cancelled`, UQ(`company_id, hakedis_report_id, invoice_direction`) WHERE `hakedis_report_id IS NOT NULL AND NOT is_cancelled` (idempotent üretim) | `idx_inv_company_hr`, `idx_inv_company_party`, `idx_inv_due_status(company_id, status, due_date)` |
| `hakedis_payments` / `payment_allocations` | `DEĞİŞTİR` / `YENİ` | Ödeme (`company_id, project_id, party_id, direction, amount, payment_date, journal_entry_id, is_cancelled`) + Dağıtım (`company_id, payment_id, invoice_id, allocated_amount NUMERIC(18,2) CHECK (> 0)`) | PK(`id`), FK(`payment_id -> hakedis_payments`), FK(`invoice_id -> invoices`), UQ(`payment_id, invoice_id`) | `idx_hp_company_party`, `idx_pa_invoice` |
| `document_sequences` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID`, `doc_type TEXT NOT NULL` (`sozlesme\|atasman\|hakedis\|fatura`), `prefix TEXT NOT NULL`, `seq_year INT NOT NULL`, `last_seq INT NOT NULL DEFAULT 0`, `format_pattern TEXT` | PK(`id`), FK(`company_id`), UQ(`company_id, coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid), doc_type, seq_year`) | `idx_docseq_lookup` |
| `document_attachments` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `project_id UUID`, `entity_type TEXT NOT NULL`, `entity_id UUID NOT NULL`, `parent_document_id UUID`, `file_name TEXT NOT NULL`, `storage_path TEXT NOT NULL`, `sha256 TEXT`, `version_no INT DEFAULT 1`, `is_current BOOL DEFAULT true`, `superseded_at TIMESTAMPTZ`, `uploaded_by UUID`, `created_at TIMESTAMPTZ` | PK(`id`), FK(`company_id`), FK(`project_id`), FK(`parent_document_id -> document_attachments`) | `idx_doc_entity(company_id, entity_type, entity_id, is_current)` |
| `source_import_jobs` / `position_import_staging` / `position_import_errors` | `DEĞİŞTİR` | Mevcut alanlar (`015`,`022`) + `import_scope TEXT NOT NULL DEFAULT 'poz'` (`poz\|sozlesme_pozu`), `target_contract_id UUID` (Excel'den sözleşme aktarımı için şablon, doğrulama, hata raporu, mükerrer kontrolü) | PK(`id`), FK(`company_id`), FK(`target_contract_id -> erp_contracts`) | `idx_import_scope_contract` |
| `audit_logs` | `YENİ` | `id UUID`, `company_id UUID NOT NULL`, `actor_id UUID`, `actor_role TEXT`, `entity_type TEXT NOT NULL`, `entity_id UUID NOT NULL`, `action TEXT NOT NULL`, `before_data JSONB`, `after_data JSONB`, `reason TEXT`, `created_at TIMESTAMPTZ` (append-only, UPDATE/DELETE trigger engelli) | PK(`id`), FK(`company_id`) | `idx_audit_company_entity(company_id, entity_type, entity_id, created_at DESC)` |

> **Geçiş Sürecinde Korunan Eski Tablolar (`KORU — K2 Geçiş Sonrası Salt Okunur`):** `hakedis_icmal_items`, `hakedis_deductions`, `contract_documents`, `position_documents`, `contract_audit_logs`, `position_change_logs`, `budget_audit_logs`.
> **Operasyonel Modül Bağlantı Anahtarları (Adım 15–18 kapsamı):** `site_diaries`, `timesheets`, `hakedis_labor_logs`, `purchase_requests`, `purchase_orders`, `stock_movements`, gelecekteki `equipment_logs` tabloları ana zincire yalnızca `company_id`, `project_id`, `contract_id`, `contract_position_id`, `party_id`, `cost_center_id`, `wbs_node_id` yabancı anahtarlarıyla bağlanır.

---

## 5. Ana Zincir ER Diyagramı

```mermaid
erDiagram
    companies ||--o{ projects : "owns"
    companies ||--o{ company_members : "has"
    companies ||--o{ parties : "has"
    companies ||--o{ tax_deduction_parameters : "defines"
    projects ||--o{ project_members : "assigns"
    projects ||--o{ blocks : "has"
    blocks ||--o{ floors : "has"
    floors ||--o{ spaces : "has"
    projects ||--o{ erp_contracts : "has"
    parties ||--o{ erp_contracts : "counterparty"
    erp_contracts ||--o{ contract_amendments : "amends"
    erp_contracts ||--o{ new_unit_price_requests : "proposes"
    erp_contracts ||--o| contract_opening_balances : "opens_with"
    erp_contracts ||--o{ contract_tax_events : "incurs"
    erp_contracts ||--o{ contract_positions : "contains"
    contract_positions ||--o{ contract_positions : "subcontract_links"
    position_library ||--o{ contract_positions : "references"
    position_library ||--o{ position_price_versions : "prices"
    spaces ||--o{ metraj_atasman : "locates"
    spaces ||--o{ hakedis_metraj_rows : "locates"
    erp_contracts ||--o{ metraj_atasman : "documents"
    contract_positions ||--o{ hakedis_metraj_rows : "measured_by"
    metraj_atasman ||--o{ hakedis_metraj_rows : "groups"
    contract_positions ||--o{ green_book_entries : "summarized_in"
    green_book_entries ||--o{ hakedis_metraj_rows : "aggregates"
    erp_contracts ||--o{ hakedis_reports : "bills"
    hakedis_reports ||--o{ green_book_entries : "locks"
    hakedis_reports ||--o{ hakedis_lines : "details"
    green_book_entries ||--|| hakedis_lines : "feeds"
    hakedis_reports ||--o{ hakedis_deduction_lines : "deducts"
    erp_contracts ||--o{ contract_price_diff_configs : "configures"
    contract_price_diff_configs ||--o{ contract_price_adjustments : "computes"
    hakedis_reports ||--o{ contract_price_adjustments : "applies"
    erp_contracts ||--o{ contract_advances : "tracks"
    contract_advances ||--o{ contract_advance_movements : "moves"
    erp_contracts ||--o{ contract_bonds : "secures"
    contract_bonds ||--o{ contract_bond_movements : "moves"
    erp_contracts ||--o| contract_final_accounts : "closes"
    hakedis_reports ||--o{ invoices : "invoiced_as"
    parties ||--o{ invoices : "billed_to"
    invoices ||--o{ payment_allocations : "settled_by"
    hakedis_payments ||--o{ payment_allocations : "allocates"
```
