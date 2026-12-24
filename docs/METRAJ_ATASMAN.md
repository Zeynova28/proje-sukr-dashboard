# RaumOps ERP — Adım 9: Metraj ve Ataşman

## 1. Kapsam ve Zincir Bağlantısı
`Sözleşme > Sözleşme Pozu > Mahal > Ataşman & Metraj > (Adım 10: Yeşil Defter)`

- **Migration:** [`028_metraj_atasman_step9.sql`](../dashboard/supabase/migrations/028_metraj_atasman_step9.sql) ve geri alma [`028_metraj_atasman_step9.down.sql`](../dashboard/supabase/migrations/028_metraj_atasman_step9.down.sql).
  - `metraj_atasman`: Mahal (`space_id`) ve sözleşme (`contract_id`) bağlı, `taslak > kontrol > onaylandi | reddedildi | iptal` onay akışlı ataşman başlığı; `uq_metraj_atasman_no` kısmi benzersiz indeksi (iptal kayıtları kilit oluşturmaz).
  - `hakedis_metraj_rows` uzantıları: `company_id`, `contract_id`, `space_id`, `atasman_id`, `measurement_line_key`, `computed_qty`, `is_cancelled`, `legacy_sheet_no`.
  - **Kabul #2 DB Kilidi:** `uq_metraj_pos_space_line` kısmi benzersiz indeksi `(contract_id, contract_position_id, space_id, measurement_line_key) WHERE NOT is_cancelled`.
- **İş Motoru:** [`metrajAtasmanEngine.ts`](../dashboard/src/lib/metrajAtasmanEngine.ts)
  - `computeMetrajLineQty`: `adet`, `uzunluk`, `alan`, `hacim`, `agirlik`, `iscilik`, `yuzde`, `tutanak` + `is_deduction` (minha/eksiltme) negatif düşüm, 4 ondalık yuvarlama.
  - `detectDuplicateMetraj`: Türkçe büyük/küçük harf normalizasyonuyla `poz + mahal + ölçü satırı` mükerrerlik denetimi.
  - `validateMetrajForGreenBook`: Onaysız (`approval_status !== 'onaylandi'`), iptal veya daha önce kilitlenmiş (`is_billed` / `green_book_entry_id`) metrajı reddeder (**Kabul #1 & #2**).
  - `canEditMetrajRow` & `transitionAtasmanStatus`: Onaylı/kilitli metraj salt okunur; ataşmanda öz-onay engeli ve red/iptal gerekçesi zorunlu.
- **API:** [`/api/metraj`](../dashboard/src/app/api/metraj/route.ts) (`GET`, `POST`, `PATCH`) — `requireServerAuth` korumalı, `company_id` izolasyonlu, Postgres `23505` hatasında `409 Conflict`, sunucu taraflı `computed_qty` yeniden hesabı ve `audit_logs` kaydı.

## 2. Testler ve Kabul Senaryoları
- [`metraj-atasman-step9.test.ts`](../dashboard/tests/metraj-atasman-step9.test.ts): Ölçüm tipleri, minha, mükerrerlik, onay/kilit kapısı ve ataşman geçişleri.
- [`hakedis-acceptance.test.ts`](../dashboard/tests/hakedis-acceptance.test.ts): **Kabul #1** ve **Kabul #2** `todo` durumundan gerçek çalışan teste geçirildi.
- İzole test DB (`dqvxxvsaormlhmlgmpeu`) üzerinde `028` migration ve gerçek Postgres `23505` mükerrerlik reddi doğrulandı. Canlı veritabanına uygulanmadı.

## 3. KURALLAR.md Kontrolü
- Bu adımda mevcut `EnhancedMetraj.tsx` UI bileşeni bozulmadan korundu; sunucu taraflı miktar doğrulaması (`computeMetrajLineQty`), onaylı/kilitli kayıt salt okunur kilidi (`canEditMetrajRow`) ve mükerrerlik/onay kuralları backend + API + DB düzeyinde zorlandı. `EnhancedMetraj.tsx`'in Adım 10 Yeşil Defter bağlamasıyla tam `KURALLAR.md` (9/9) etkileşimli panele taşınması Adım 10 ekranında birleştirilecektir.
