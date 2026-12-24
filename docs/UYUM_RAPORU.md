# RaumOps ERP — Güncel Geriye Dönük Uyum Raporu (`docs/SPEC.md` Karşılaştırması)

> **Tarih:** 2026-12-24 | **Kapsam:** Mevcut kod tabanındaki tamamlanmış Adım 1–9B, Çift Profil Kural Motoru (`030`), Dinamik Proje Modelleme (`031`) ve Proje Şablonları (`032`) çıktılarının [SPEC.md](./SPEC.md) şartnamesiyle güncel denetimi. Bu görevde kod veya veritabanı değiştirilmemiştir.

---

## 1. Tamamlanan Adımlar × `SPEC.md` Uyumsuzluk Tablosu

| Adım | Etkilenen yer | Uyumsuzluk | Gereken değişiklik | Veri geçişi riski | Öncelik |
| :---: | --- | --- | --- | :---: | :---: |
| **1** | `docs/ENVANTER.md` | Envanter ilk kurulum döneminden kalma; `030`–`032` yeni modülleri (`rule_profiles`, `structure_nodes`, `/sablonlar`) henüz yansıtılmadı. | Salt belge güncellemesi; kritik engel değil. | Yok | Düşük |
| **2** | `docs/VERI_MODELI.md`, `docs/MIMARI.md` | `030` (`rule_profiles`, `rule_profile_versions`) kodlandı ve DB'ye uygulandı; ancak `VERI_MODELI.md` ER diyagramında ve `MIMARI.md` akışında henüz belgelenmedi. | `VERI_MODELI.md` içine `rule_profiles`, `rule_profile_versions` ve `structure_nodes` bağlantılarını işle. | Yok | Düşük |
| **3** | `docs/ci-templates/`, `dashboard/tests/` | Test paketi güçlü (`103 test | 93 pass | 0 fail | 10 todo`), şifreli yedek/geri yükleme doğrulandı; ancak GitHub OAuth `workflow` yetkisi olmadığı için CI dosyaları `.github/workflows/` yerine `docs/ci-templates/` içinde duruyor (**CI canlıda tetiklenmiyor**). | GitHub'da `workflow` yetkili token ile veya web arayüzünden `docs/ci-templates/*.yml` dosyalarını `.github/workflows/` altına kopyala. | Yok | **2 (Orta)** |
| **4** | `rbac.ts`, `serverGuard.ts`, `024` | 9 rol, varsayılan red, tüm `28/28` API ucu korumalı, immutable `audit_logs`, iki aşamalı hakediş onayı, Bekleyen İşlerim tamam. Yalnızca eski `pozPermissions.ts` ayrı duruyor. | `pozPermissions.ts`'yi `rbac.ts` ince adaptörüne indir veya kaldır. | Yok | Düşük |
| **5** | `masterCards.ts`, `025`, `031`, `032` | Firma/cari/proje/mahal, TCMB/enteg., Dinamik Yapı Ağacı (`031`) ve 10 Kategorili Görsel Şablonlar (`032`) çalışıyor. Ancak `floors/spaces` (`025`) ile `structure_nodes` (`031`) iki paralel konum yapısı oluşturuyor. | `structure_nodes.legacy_space_id` köprüsüyle metraj ve mahal seçiminde tek kaynak seçimi netleştir. | Düşük | **2 (Orta)** |
| **6** | `contractsEngine.ts`, `ruleProfileEngine.ts`, `ContractManagementHub.tsx`, `030` | Backend & DB (`030`) hazır (`rule_profiles`, `OZEL-v1.0` + TBK md. 470, `KAMU-v1.0-TASLAK` kilitli, `maliyet_arti_kar`, yürürlükte profil kilidi trigger'ı). Ancak **`ContractManagementHub.tsx` ekranında** profil seçici, `maliyet_arti_kar` alanı, **Kural Kalkanı**, **Bu Neden?** ve **Ne Olur?** panelleri henüz UI'a bağlanmadı. | `ContractManagementHub.tsx` ve `/api/contracts` rotasına `rule_profile_version_id`, `cost_plus_fee_rate` ve Kural Kalkanı / Ne Olur arayüzünü bağla. | Düşük (mevcut sözleşmelere varsayılan `OZEL-v1.0` atanır) | **1 (Kritik)** |
| **7** | `pozImportPipeline.ts`, `PozImportPanel`, `/api/poz/import/*` | 1) PDF tablo çıkarımı pasif ("yakında"). 2) **"Örneklemde %100 doğruluk olmadan yayın yok"** (yayın öncesi örneklem doğrulama kapısı) henüz zorunlu değil. | Yayın öncesi örneklem doğrulama kapısı (`sample_verified_pct === 100`) ekle; PDF çıkarımı için paket/araç onayı al. | Yok | **2 (Orta)** |
| **8** | `contractPositionsEngine.ts`, `ContractPositionsHub.tsx`, `027` | Artış/eksiliş sınırları ve taşeron kârlılık aynası çalışıyor; ancak sınır motoru doğrudan `rule_profile_versions` kaydına ve **"Bu neden?"** / **"Ne olur?"** arayüzüne bağlı değil. | `contractPositionsEngine.ts` sınır hesabını `ruleProfileEngine`'a bağla ve satır bazlı "Bu neden?" rozeti ekle. | Yok | **2 (Orta)** |
| **9** | `028`, `029`, `metrajFormulaEngine.ts`, `EnhancedMetrajModule.tsx` | 9A (Plan) ve 9B (Hesap Motoru, güvenli AST, DAG köprülü metraj, 5.000 satır ~40 ms) tamamlandı. **9C** (Metraj Masası, mahal şablonu/kopyalama, mobil `<1 dk` saha girişi, çevrimdışı IndexedDB çakışma çözücü) ve **9D** (imzalı ataşman, PDF/Excel çıktısı, Yeşil Defter arayüzü) henüz yapılmadı. | 9C ve 9D parçalarını sırayla (`ONAY` ile) tamamla; 3 parçalı metraj hesap kodunu tekilleştir. | Düşük | **1 (Kritik — Aktif Adım)** |

---

## 2. Tekrar Eden veya Kullanılmayan Yapılar (Temizlik ve Konsolidasyon)

| Kategori | Tekrar Eden / Eski Yapı | Hedef / Güncel Karşılık | Önerilen İşlem |
| --- | --- | --- | --- |
| **Metraj Motoru (3 parça)** | `hakedisPhase2Calc.ts` (`calcEnhancedMetrajQty`) + `metrajAtasmanEngine.ts` | `metrajFormulaEngine.ts` (9B) | 9C başında tek `metrajEngine` altında birleştir. |
| **Konum Hiyerarşisi (2 yapı)** | `blocks` / `floors` / `spaces` (`025`) | `structure_nodes` (`031`) | `legacy_block_id` / `legacy_space_id` köprüsüyle metraj ve şablonda tek kaynak seçimi sağla. |
| **Doküman Tekrarı** | `docs/METRAJ_ATASMAN.md` | `docs/METRAJ.md` | `METRAJ_ATASMAN.md` arşivlenip kaldırılabilir. |
| **Hakediş Ekranı** | `hakedis/HakedisView.tsx` | `BidirectionalHakedisModule.tsx` | Adım 11'de toplam karşılaştırması sonrası salt okunur → onaylı kaldırma. |
| **Sözleşme / Poz UI** | `hakedis/ContractsModule.tsx`, `ContractPositionsModule.tsx`, `PositionLibraryModule.tsx` | `ContractManagementHub.tsx`, `ContractPositionsHub.tsx`, `PozYonetimiHub.tsx` | Eski `hakedis/` içi kopyaları yeni Hub'lara yönlendirip temizle. |
| **Yetki Modülü** | `dashboard/src/lib/pozPermissions.ts` | `dashboard/src/lib/rbac.ts` + `serverGuard.ts` | Merkezi `rbac.ts` ile tekilleştir. |
| **Audit Log Tabloları** | `budget_audit_logs`, `contract_audit_logs`, `position_change_logs` | `audit_logs` (`024`) | Yeni yazmalar yalnızca `audit_logs`'a düşsün; eskiler salt okunur arşiv kalsın. |

---

## 3. Önerilen Düzeltme ve İlerleme Sırası (Onay Bekliyor)

1. **Sıra 1 — Sözleşme & Poz UI'a Çift Profil Bağlantısı (Adım 6 & 8 Kapanışı):** `ContractManagementHub.tsx` ve `ContractPositionsHub.tsx` ekranlarına `rule_profile_version_id` (`OZEL` hazır / `KAMU` doğrulama kilitli), `maliyet_arti_kar`, **Kural Kalkanı**, **Bu Neden?** ve **Ne Olur?** panellerini bağla.
2. **Sıra 2 — Adım 9C (Metraj Masası, Mobil `<1 dk` Saha Girişi & Çevrimdışı Çakışma Çözücü):** 3 parçalı metraj motorunu tekilleştir, `KURALLAR.md` 9/9 uyumlu Metraj Masası + mobil saha girişi + IndexedDB çakışma çözücüyü tamamla.
3. **Sıra 3 — Adım 9D (İmzalı Ataşman, Onay, PDF/Excel Çıktısı & Yeşil Defter Arayüzü):** `≤ 4 tık` hakediş→ölçü izlenebilirliği ve tek seferlik yeşil defter aktarımı.
4. **Sıra 4 — Adım 7 Örneklem `%100` Doğruluk Kapısı (+ PDF Çıkarım Onayı) & CI Aktivasyonu:** Poz yayınında örneklem doğrulama kapısı ve `docs/ci-templates/*.yml` aktivasyonu.
5. **Sıra 5 — Adım 10–20:** Her adıma başlamadan önce ayrıntılı kabul ölçütü önererek ilerleme (Adım 10 Yeşil Defter → 11 Hakediş Hesabı → 12 Vergi/Kesinti/Fiyat Farkı → ... → 20 E2E & Yayın).
