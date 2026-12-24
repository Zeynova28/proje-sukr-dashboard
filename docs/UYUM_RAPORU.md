# RaumOps ERP — Geriye Dönük Uyum Raporu (`docs/SPEC.md` Karşılaştırması)

> **Kapsam:** Tamamlanmış Adım 1–8 ve kısmi Adım 9 (9A/9B) çıktılarının [SPEC.md](./SPEC.md) şartnamesiyle geriye dönük denetimi. Kod veya veritabanı değişikliği yapılmamıştır.

---

## 1. Tamamlanan Adımlar × `SPEC.md` Uyumsuzluk Tablosu

| Adım | Etkilenen yer | Uyumsuzluk | Gereken değişiklik | Veri geçişi riski | Öncelik |
| :---: | --- | --- | --- | :---: | :---: |
| **1** | `docs/ENVANTER.md` | Envanter güncel; yalnızca `SPEC.md`'deki yeni çift profil (`rule_profiles`) ve "Bu neden / Kural kalkanı / Ne olur" bileşenleri henüz envanterde geçmiyor. | Ek belge gerekmez; Adım 2 mimari güncellemesinde kapsanır. | Yok | Düşük |
| **2** | `docs/VERI_MODELI.md`, `docs/MIMARI.md`, `docs/HAKEDIS_KURALLARI.md` | **Sürümlü kural profili (`rule_profiles`, `rule_profile_versions`)** tablosu yok; kurallar `sector_type` ve kod parametreleriyle tutuluyor. **"Bu neden?"**, **"Kural kalkanı"**, **"Ne olur denemesi"** veri/servis sözleşmesi ve **ÖZEL profil TBK md. 470 vd. hukuki boşluk uyarısı** eksik. | `rule_profiles` ve `rule_profile_versions` (`profile_code: OZEL\|KAMU`, `version_no`, `rules_json`, `legal_verified_by`, `is_ready`) şemasını ve sözleşmelerini mimariye ekle; `erp_contracts.rule_profile_version_id` ve `hakedis_reports.rule_profile_snapshot` bağla. | Düşük (yeni tablolar + nullable FK, sonra doldurulur) | **1 (Kritik)** |
| **3** | `dashboard/tests/`, `.github/workflows/`, `backup-encrypted.mjs` | Tam uyumlu (`88 test | 78 pass | 0 fail | 10 todo`, CI, AES-256-GCM yedek ve test geri yüklemesi doğrulandı). | Değişiklik gerekmiyor; yeni kural profili ve 9C/9D testleri eklenecek. | Yok | — |
| **4** | `rbac.ts`, `serverGuard.ts`, `approvalEngine.ts`, `024` | Tam uyumlu (9 rol, varsayılan red, tüm 19 API ucu korumalı, immutable `audit_logs`, iki aşamalı hakediş onayı, Bekleyen İşlerim). | Yalnızca eski `pozPermissions.ts` ile `rbac.ts` birleştirilecek. | Yok | Düşük |
| **5** | `masterCards.ts`, `dataProviders.ts`, `MasterCardsHub.tsx`, `025` | Tam uyumlu (firma/cari/proje/mahal ağacı, VKN/TCKN/IBAN doğrulama, Excel aktarımı, TCMB/enteg. bağlayıcıları, maskeleme). | Değişiklik gerekmiyor. | Yok | — |
| **6** | `contractsEngine.ts`, `026`, `ContractManagementHub.tsx`, `/api/contracts` | 1) **`maliyet_arti_kar` (maliyet+kâr)** sözleşme tipi eksik (`birim_fiyat\|goturu_bedel\|karma` var). 2) Sözleşme `rule_profile_version_id` taşımıyor; yürürlükte profil değişmezliği DB/servis kilidiyle bağlı değil. 3) ÖZEL sözleşmede boş alanlar için **TBK md. 470 vd.** uyarısı ve KAMU profilinde **resmî metin doğrulanmadan hazır gösterilmeme** kilidi yok. | `030` migration ile `rule_profiles`, `rule_profile_versions`, `erp_contracts.rule_profile_version_id` ve `maliyet_arti_kar` tipini ekle; yürürlükte profil değişimini engelle; `ruleShield` (Kural Kalkanı) ve TBK md. 470 uyarı motorunu ekle. | Orta (mevcut `erp_contracts` satırlarına varsayılan `OZEL-v1` / `KAMU-taslak-v1` profili atanacak) | **1 (Kritik)** |
| **7** | `pozImportPipeline.ts`, `PozImportPanel`, `/api/poz/import/*` | 1) **PDF yükleme/çıkarımı** hâlâ "yakında" (pasif). 2) **"Örneklemde %100 doğruluk olmadan yayın yok"** (yayın öncesi rastgele/seçili örneklem doğrulama kapısı) zorunlu değil. | Yayın öncesi örneklem doğrulama kapısı (`sample_verified_pct === 100`) ekle; PDF çıkarım hattı için ayrı alt görev planla (gerçek PDF aracı/bağımlılık onayıyla). | Yok | **2 (Orta)** |
| **8** | `contractPositionsEngine.ts`, `027`, `ContractPositionsHub.tsx` | Artış/eksiliş sınırları ve taşeron kârlılık aynası çalışıyor; ancak sınırlar sürümlü `rule_profile_versions` kaydından okunmuyor, **"Bu neden?"** (dayanak/sürüm/matrah/formül) ve **"Ne olur?"** simülasyon çıktısı üretmiyor. | `contractPositionsEngine.ts` sınır değerlendirmesini `rule_profile_versions`'a bağla; her hesap satırına `explainWhy` ("Bu neden?") ve salt okunur `simulateWhatIf` ("Ne olur?") ekle. | Yok | **2 (Orta)** |
| **9** | `028`, `029`, `metrajFormulaEngine.ts`, `EnhancedMetrajModule.tsx` | 9A (Plan) ve 9B (Hesap Motoru + 5.000 satır `36,44 ms`) tamamlandı; ancak **9C** (Metraj Masası, mahal şablonu/kopyalama, mobil `<1 dk` saha girişi, çevrimdışı IndexedDB + çakışma çözücü) ve **9D** (imzalı ataşman, PDF/Excel çıktısı, Yeşil Defter arayüzü) henüz yapılmadı. | 9C ve 9D parçalarını sırayla (`ONAY` alarak) tamamla; `metrajAtasmanEngine.ts` ve `metrajFormulaEngine.ts` tek motor altında birleştirilsin. | Düşük (`028`/`029` yalnızca test DB'de) | **1 (Kritik — Aktif Adım)** |
| **DB** | `024`–`029` migration'ları | Canlı DB (`kbapqpmvuhxrvkiwgijz`) yalnızca `023`'te; `024`–`029` yalnızca izole test DB (`dqvxxvsaormlhmlgmpeu`) üzerinde doğrulandı. | Kural gereği canlıya dokunulmaz; tüm çekirdek zincir test DB'de tamamlanıp toplu geçiş planı onaylandığında canlıya alınır. | Kontrollü | Bilinçli |

---

## 2. Tekrar Eden veya Kullanılmayan Yapılar (Temizlik ve Konsolidasyon)

| Kategori | Tekrar Eden / Eski Yapı | Hedef / Güncel Karşılık | Önerilen İşlem |
| --- | --- | --- | --- |
| **Metraj Motoru (3 parça)** | `hakedisPhase2Calc.ts` (`calcEnhancedMetrajQty`) + `metrajAtasmanEngine.ts` | `metrajFormulaEngine.ts` (9B) | 9C başında tek `metrajEngine.ts` (veya `metrajFormulaEngine.ts` + onay/mükerrer re-export) altında birleştir; eski `calcEnhancedMetrajQty` çağrılarını taşı. |
| **Doküman Tekrarı** | `docs/METRAJ_ATASMAN.md` (eski 9. adım) | `docs/METRAJ.md` (güncel 9A/9B) | `METRAJ_ATASMAN.md` içeriği `METRAJ.md`'de kapsandığı için kaldır veya arşiv notu koy. |
| **Hakediş Ekranı** | `dashboard/src/components/hakedis/HakedisView.tsx` | `BidirectionalHakedisModule.tsx` | Adım 11'de toplam karşılaştırması sonrası salt okunur yap, kullanıcı onayıyla kaldır (K2 kararı). |
| **Sözleşme / Poz UI** | `hakedis/ContractsModule.tsx`, `hakedis/ContractPositionsModule.tsx`, `hakedis/PositionLibraryModule.tsx` | `ContractManagementHub.tsx`, `ContractPositionsHub.tsx`, `PozYonetimiHub.tsx` | Eski `hakedis/` içi panelleri yeni Hub bileşenlerine yönlendirip çift kodu kaldır. |
| **Yetki Modülü** | `dashboard/src/lib/pozPermissions.ts` | `dashboard/src/lib/rbac.ts` + `serverGuard.ts` | Poz yetkilerini merkezi `rbac.ts` matrisine bağla, `pozPermissions.ts`'yi ince adaptöre indir veya kaldır. |
| **Audit Log Tabloları** | `budget_audit_logs`, `contract_audit_logs`, `position_change_logs` | `audit_logs` (`024`) | Yeni yazmalar yalnızca `audit_logs`'a düşsün; eski tablolar geriye dönük salt okunur arşiv olarak kalsın. |

---

## 3. Önerilen Düzeltme ve İlerleme Sırası (Onay Bekliyor)

1. **Sıra 1 — Çift Profil Kural Motoru Temeli (Adım 2/6/8 Uyum Düzeltmesi — `030`):**
   - `rule_profiles` & `rule_profile_versions` tabloları (ÖZEL profili tam hazır + TBK md. 470 vd. uyarıları; KAMU profili yeri hazır ama "resmî metin doğrulanmadan/onaylanmadan kilitli" işaretli).
   - `erp_contracts`'a `maliyet_arti_kar` tipi + `rule_profile_version_id` (yürürlükte değiştirilemez) ekleme.
   - Ortak **"Bu neden?"** (`explainWhy`), **"Kural Kalkanı"** (`runRuleShield`) ve **"Ne olur?"** (`simulateWhatIf`) çekirdeğini `contractsEngine` + `contractPositionsEngine`'a bağlama.
2. **Sıra 2 — Adım 9C (Metraj Masası + Mobil Saha Girişi + Çevrimdışı Çakışma Çözücü) ve Metraj Motoru Tekilleştirme:**
   - 3 parçalı metraj motorunu tekilleştir, `docs/METRAJ_ATASMAN.md` tekrarını temizle.
   - `KURALLAR.md` 9/9 uyumlu Metraj Masası + `< 1 dk` Mobil Saha Girişi + IndexedDB çevrimdışı kuyruk/çakışma UI.
3. **Sıra 3 — Adım 9D (Ataşman, Onay, PDF/Excel Çıktısı, Yeşil Defter Arayüzü):**
   - İmzalı ataşman, PDF/Excel çıktısı, Yeşil Defter tek-seferlik aktarım arayüzü ve `≤ 4 tık` izlenebilirlik.
4. **Sıra 4 — Adım 7 Örneklem %100 Doğruluk Kapısı (ve PDF Çıkarımı Planı):**
   - Poz yayınında örneklem doğrulama kapısı; PDF çıkarımı için paket/yöntem onayı.
5. **Sıra 5 — Adım 10–20 (Her Adımdan Önce Ayrıntılı Kabul Ölçütü Önererek):**
   - Adım 10 (Yeşil Defter) → 11 (Hakediş Hesabı + `HakedisView` karşılaştırma) → 12 (Vergi/Kesinti/Fiyat Farkı) → ... → 20 (E2E & Yayın).
