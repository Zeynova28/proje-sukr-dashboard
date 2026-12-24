# RaumOps — Saha Proje Modelleme & Hakediş Yönetimi Paneli (Bütünleşik Çıktı)

> **Durum:** Gerçek Next.js 16 + TypeScript + PostgreSQL (`033`–`038`) uygulaması olarak inşa edildi; canlı veritabanına dokunulmadı.

---

## 1. Görsel Panel & Modelleme Akışı (Gerçek Tıklanabilir Rotalar)

### A) Saha → Proje Modelleme (`/modelleme`)
- **Bileşen:** [ProjectModelingLanding.tsx](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/components/modeling/ProjectModelingLanding.tsx) + [api/modeling/projects/route.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/app/api/modeling/projects/route.ts)
- **İlk Açılış:** Arama/filtreleme üst barı, sağda **`+ Yeni Proje Ekle`**, proje kartları (`Kod`, `Blok/Kat/Mahal`, **Eksik Tanım Sayısı**, **Son Revizyon `Rev. 0`**, **🔒 Kilitli Kırılım rozeti**, `Modellemeyi Aç`, `Düzenle`) ve kesikli çerçeveli `+ Yeni Proje Ekle` kartı.
- **3 Adımlı Sihirbaz ([projectModelingWizard.ts](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/lib/projectModelingWizard.ts)):**
  - *Adım 1:* `project_code` (`^[A-Z0-9-]{3,15}$`, benzersiz), `project_name` (`3–100`), `project_type`, il/ilçe, `end_date > start_date`, opsiyonel `source_project_id` (yalnızca iskelet kopyalanır, metraj/hakediş taşınmaz).
  - *Adım 2:* Benzersiz bloklar, bodrum (`0–10`), normal (`1–100`), çatı toggle, kat başına bölüm (`1–50`), `default_unit_system` (`m² | m³ | mtül | adet`), opsiyonel `.csv/.xlsx` (`≤ 5 MB`).
  - *Adım 3:* Sözleşme bağlantısı (yoksa "Sözleşme eşleşmedi" uyarısı), SLA çalışma takvimi/vardiya, otomatik blok/kat/mahal özeti ve `PROJECT_CREATED` audit log kaydı.

### B) Hakediş Yönetimi Paneli (`/hakedis-yonetimi` ve 7 Sekmeli Çalışma Alanı `/hakedis-hesabi`)
- **Bileşen:** [HakedisManagementDashboard.tsx](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/components/hakedis/HakedisManagementDashboard.tsx) + [HakedisWorkspace.tsx](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/src/components/hakedis/HakedisWorkspace.tsx)
- **Üst 5 KPI Şeridi:** Toplam Sözleşme Bedeli, Kümülatif Gerçekleşen Hakediş, Bu Dönem Ödenecek Net Tutar, Bekleyen Onay / SLA Uyarısı, Keşif Aşım Riski.
- **70 / 30 Ana Yerleşim:**
  - *Sol (%70):* Kümülatif Hakediş İcmal Grafiği + Hakediş Listesi ve Kanıt Zinciri Tablosu.
  - *Sağ (%30):* Beklenen Onaylar & SLA Kuyruğu (`/api/sla/queue`) + Kesinti Dağılımı (Avans, Teminat, Malzeme/İrsaliye, Stopaj).
- **Kayıt İçi 4 Sekme:** `1. İcmal ve Kesintiler`, `2. Yeşil Defter ve Pozlar` (keşif aşım bayrakları), `3. Ataçman ve Saha Kanıtları`, `4. Onay Akışı ve Denetim İzi (audit_logs)`.

---

## 2. PostgreSQL Şeması & Kilit Trigger'ları (`033`–`038`)
- [038_project_revisions_and_structure_locks.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/038_project_revisions_and_structure_locks.sql) (+ `.down.sql`):
  - `project_revisions` (`Rev. 0 → Rev. 1` sürüm ağacı ve fark JSON, RLS + `anon` kapalı).
  - `trg_block_locked_space_delete` & `trg_block_locked_floor_delete`: `onayli | faturalandi | odendi` hakedişe bağlı blok/kat/mahalin silinmesini veya bölünmesini `restrict_violation` ile engeller; yeniden adlandırmaya izin verir (sabit kimlik).
  - Önceki migration'larla birlikte tam zincir kilitleri: `033` (çift aktarım & kapalı dönem kilidi), `034` (GPS+SHA-256 kanıt), `035` (`LOCKED` hakediş mutasyon/silme engeli), `037` (aktarılmış ataşman geri alım engeli, keşif aşımı onay kilidi, `sla_rules` & `approval_logs`).

---

## 3. `NORMAL` / `MINHA` / `REVISION_ADJUST` Kümülatif İcmal ve Keşif Aşım Sorgusu
- `public.fn_get_hakedis_icmal_by_entry_type(p_contract_id, p_period_no, p_ledger_direction)` ([038_project_revisions_and_structure_locks.sql](file:///c:/Users/zeyte/OneDrive/Masaüstü/Yeni%20klasör%20(3)/proje_sukr/dashboard/supabase/migrations/038_project_revisions_and_structure_locks.sql#L105-L194)):
  - `normal_qty`, `minha_qty`, `revision_adjust_qty` sütunlarını ayrı hesaplar; `curr_period_amount = total_cum_amount - prev_cum_amount` kümülatif fark yuvarlamasıyla kuruş sapmasını sıfırlar; `is_overrun` ve `overrun_qty = GREATEST(total_cum_qty - contract_qty, 0)` döner.

---

## 4. Tıklanabilir Test Kontrol Listesi
1. `/modelleme` sayfasını açın; proje kartlarındaki **Eksik Tanım**, **`Rev. 0`** ve **🔒 Kilitli** rozetlerini görün.
2. **`+ Yeni Proje Ekle`** ile 3 adımlı sihirbazı açıp geçersiz kod/tarih/dosya doğrulamalarını test edin, geçerli bir proje oluşturup `Modellemeyi Aç` ile yapı ağacına girin.
3. Sol menü **`Sözleşme & Hakediş`** altından **`1. Tek Zincir`**, **`2. Yeşil Defter`**, **`3. Hakediş Yönetimi Paneli`** (`/hakedis-yonetimi`) ve **`4. Hakediş Hesabı`** (`/hakedis-hesabi`) ekranları arasında geçiş yapın.
4. `/hakedis-yonetimi` ekranında 5 KPI şeridini, %70/%30 yerleşimi, sağdaki **Beklenen Onaylar & SLA Kuyruğu**'nu ve alttaki 4 kayıt içi sekmeyi doğrulayın.
