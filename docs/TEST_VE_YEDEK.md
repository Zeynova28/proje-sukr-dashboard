# RaumOps ERP — Test Altyapısı ve Şifreli Yedekleme (Adım 3)

## 1. Tek Komutlu Test Altyapısı
- **Çalıştırıcı:** Node yerleşik `node:test` + `dashboard/scripts/ts-loader.mjs` (sıfır yeni ücretli/harici bağımlılık).
- **Komutlar (proje kökünden):**
  - `npm test` — Tüm birim, entegrasyon, E2E ve mevcut 8 kritik hesap/poz betiğini tek komutla çalıştırır.
  - `npm run test:unit` — Birim testleri, hakediş kabul testleri (`todo` dahil), RBAC/onay/güvenlik kapsama testleri.
  - `npm run test:integration` — Şifreleme/bütünlük ve entegrasyon testleri.
  - `npm run test:e2e` — Sunucu guard / HTTP seviyesi E2E testleri.
  - `npm --prefix dashboard run typecheck` — TypeScript (`tsc --noEmit`).
- **CI (`.github/workflows/ci.yml`):** Her `push` (`master`, `main`, `feat/**`) ve `pull_request` üzerinde `typecheck`, `lint`, `npm test` ve `npm run build` otomatik çalışır.

## 2. İzole Test Veritabanı ve Güvenlik Kilidi
- **Canlı DB (`kbapqpmvuhxrvkiwgijz`):** Test ve geri yükleme betikleri canlı referansı algılarsa **otomatik reddeder** (`EXIT=1`, `GÜVENLİK ENGELİ`).
- **İzole Test DB (`dqvxxvsaormlhmlgmpeu`):** Tüm tohum (`perf_seed_10k_test.sql`), temizleme (`perf_cleanup_test.sql`), migration provası (`023`, `024`) ve geri yükleme doğrulaması bu veritabanında yapılır.

## 3. Şifreli Zamanlanmış Yedekleme ve Geri Yükleme
- **Betikler:** `dashboard/scripts/backup-encrypted.mjs` (`npm run backup`) ve `dashboard/scripts/restore-verify.mjs` (`npm run restore:test`).
- **Şifreleme & Bütünlük:** `AES-256-GCM` (12-bayt rastgele IV + 16-bayt auth tag) + hem düz hem şifreli dosya için `SHA-256` manifest.
- **Zamanlama & Saklama (`.github/workflows/scheduled-backup.yml`):** Her gün `00:00 UTC` (`03:00 TRT`) `pg_dump` + Storage metadata → şifreli yedek → GitHub Encrypted Artifact (**30 gün saklama**, yerel klasörde de `BACKUP_RETENTION_DAYS=30` ile eski yedek otomatik temizlenir).

### Geri Yükleme Adımları (Test Ortamı)
1. Şifreli `.enc` ve `.enc.manifest.json` dosyalarını güvenli konumdan alın.
2. `BACKUP_ENCRYPTION_KEY`, `RESTORE_BACKUP_FILE` ve `TEST_SUPABASE_URL` (yalnızca test DB!) ortam değişkenlerini tanımlayın.
3. `npm run restore:test` çalıştırın; betik `SHA-256` + `AES-256-GCM` auth tag doğrulaması yapıp tablo satır sayılarını doğrular.
4. `pg_dump --format=custom` yedeği için çözülen dosyayı `pg_restore --clean --no-owner -d "$TEST_DB_URL"` ile test DB'ye yükleyin.

### Gerçek Geri Yükleme Testi Sonucu (2026-12-24 — `dqvxxvsaormlhmlgmpeu`)
- **Şifreli yedek üretimi (`aes-256-gcm`):** `10 ms` (`589 B` düz → `617 B` şifreli, `SHA-256` kaydedildi).
- **Şifre çözme + SHA-256 + satır doğrulama:** `8 ms`, `sha256_verified: true`.
- **Doğrulanan kayıt sayıları:** `projects: 2`, `site_settings: 1`, `budget_versions: 1`, `budget_audit_logs: 1` (birebir eşleşti).
- **Canlı DB koruma testi (`kbapqpmvuhxrvkiwgijz`):** `EXIT=1` ile başarıyla engellendi.

## 4. Açık Noktalar ve Riskler
- Yerel Windows geliştirme makinesinde `pg_dump` kurulu değil; tam fiziksel `pg_dump` GitHub Actions Linux runner'ında (`postgresql-client`) çalışır.
- Tarayıcı tabanlı görsel E2E (`@playwright/test`) henüz kurulmadı; mevcut E2E testleri sunucu guard / API düzeyindedir.
- `scheduled-backup.yml` için GitHub Secrets (`BACKUP_DB_URL`, `BACKUP_ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) tanımlanmalıdır.
