# RaumOps ERP — Sözleşme Pozları, Yeni Birim Fiyat ve İlave İşler (Adım 8)

- **Migration (`027`):** `new_unit_price_requests` tablosu + `contract_positions` üzerinde `position_origin` (`sozlesme | ilave_is | eksilis | yeni_birim_fiyat`), `parent_employer_position_id` (taşeron→işveren poz bağı), `overrun_limit_pct`, `is_cancelled` ve iptal dışı kısmi benzersiz poz indeksi (`UQ(contract_id, poz_no) WHERE NOT is_cancelled`).
- **Motor (`dashboard/src/lib/contractPositionsEngine.ts`) & API (`/api/contracts/positions`):**
  - Keşif, ilave iş, eksilen iş ve yeni birim fiyat toplamlarını deterministik hesaplar ve `%20` (veya sözleşme) iş artış sınırını denetler.
  - **Kabul #8 (AKTİF):** Miktar aşımında yetkili onay veya onaylı ek protokol olmadan kilitlemeyi reddeder.
  - **Kabul #12 (AKTİF):** Taşeron pozlarının toplamı bağlı işveren pozunu aştığında zorunlu uyarı üretir.
  - **Yeni Birim Fiyat Onay Akışı:** `taslak → teknik_kontrol → onaylandi | reddedildi` (kendi önerisini onaylama engelli, red/iptalde gerekçe zorunlu).
  - **Excel TSV Yapıştırma:** `normalizeUnitStrict` ile birim doğrular, mükerrer kodları ayıklar.
