# Şantiye Paneli – Maliyet ve Bütçe Yönetimi Modülü

Bu doküman, mevcut Şantiye Paneli uygulamasına eklenecek Maliyet ve Bütçe Yönetimi modülünün işlevsel kapsamını, hesaplama kurallarını, veri ilişkilerini, veritabanı taslağını ve geliştirme sırasını tanımlar.

> Uygulama öncesinde mevcut kod ve veritabanı incelenmelidir. Mevcut `projects`, `blocks`, `floors`, `work_items`, `contracts`, `contractors`, hakediş, metraj, stok ve ödeme tabloları varsa yeniden oluşturulmaz; yeni tasarım mevcut yapıyla eşleştirilir. Bu doküman doğrudan migration çalıştırma izni değildir.

## 1. Modülün amacı

Şirket sahibi ve proje yöneticisi şu sorulara cevap alabilmelidir:

- İlk proje bütçesi ve güncel onaylı bütçe nedir?
- Güncel keşif bedeli ne kadardır?
- Hangi sözleşme ve satın almalarla ne kadar taahhüde girilmiştir?
- Bugüne kadar gerçekleşen maliyet nedir?
- Tahakkuk etmiş fakat ödenmemiş borç ne kadardır?
- Ne kadar ödeme yapılmıştır, ne kadarı vadesi gelmiştir?
- Blok, kat, imalat ve maliyet grubuna göre maliyet nedir?
- Proje tamamlandığında tahmini toplam maliyet (EAC) ne olacaktır?
- Bütçe aşımı riski hangi kalemlerdedir?
- Gelecek aylarda ne kadar nakit gerekecektir?

## 2. Birbirinden ayrılması gereken finansal kavramlar

| Kavram | Açıklama |
|---|---|
| İlk bütçe | Başlangıçta onaylanan maliyet hedefi |
| Revize bütçe | Onaylı değişikliklerden sonra geçerli bütçe |
| Keşif | Metraj ve birim fiyatlardan hesaplanan tahmini iş maliyeti |
| Taahhüt | İmzalanmış sözleşme veya onaylı siparişle üstlenilen yükümlülük |
| Gerçekleşen maliyet (AC) | İşin/malzemenin/hizmetin maliyet olarak kayda alındığı tutar |
| Tahakkuk/borç | Kayda alınmış ancak henüz ödenmemiş yükümlülük |
| Ödeme | Banka/kasa üzerinden fiilen çıkan para |
| Kalan taahhüt | Taahhüt kapsamında henüz gerçekleşmemiş tutar |
| ETC | Kalan işi tamamlamak için tahmini ek maliyet |
| EAC | İş bittiğinde beklenen toplam maliyet |
| VAC | Güncel bütçe ile bitiş maliyeti tahmini arasındaki fark |

**Kritik kural:** Hakediş, fatura, maliyet ve ödeme aynı şey değildir. Örneğin 1.000.000 TL'lik hakediş maliyet/tahakkuk olarak kaydedilmiş ve bunun 600.000 TL'si ödenmişse gerçekleşen maliyet 1.000.000 TL, ödeme 600.000 TL, açık borç 400.000 TL'dir. Ödeme ikinci kez maliyet yaratmaz.

KDV dahil/hariç raporlama, stok maliyetinin hangi aşamada tanınacağı, işçilik maliyeti bileşenleri, makine iç kullanım bedeli, genel gider dağıtımı ve döviz kuru politikaları şirket/muhasebe politikasıyla belirlenmelidir. Vergi ve kesinti oranları koda sabit yazılmamalı, güncel mevzuata ve mali müşavir onayına göre yapılandırılmalıdır.

## 3. Menü yapısı

**Maliyet ve Bütçe**
1. Maliyet Özeti
2. Proje Bütçesi
3. Keşif ve Maliyet Planı
4. Taahhütler
5. Gerçekleşen Maliyetler
6. Hakediş ve Faturalar
7. İşçilik Maliyetleri
8. Malzeme Maliyetleri
9. Makine ve Ekipman
10. Genel Giderler
11. Ödemeler ve Borçlar
12. Nakit Akışı
13. Bitiş Maliyeti Tahmini
14. Maliyet Raporları
15. Maliyet Ayarları

## 4. Maliyet özeti ekranı

Filtreler: proje, tarih aralığı, blok, kat, maliyet grubu, maliyet kodu, taşeron/tedarikçi, para birimi ve KDV gösterim tercihi.

KPI kartları:
- İlk onaylı bütçe
- Güncel onaylı bütçe
- Güncel keşif
- Toplam taahhüt
- Gerçekleşen maliyet
- Açık borç
- Ödenen tutar
- Kalan taahhüt
- Kalan bütçe
- ETC ve EAC
- Tahmini bütçe sapması

Grafikler:
- Bütçe / taahhüt / gerçekleşen / EAC karşılaştırması
- Aylık planlanan ve gerçekleşen maliyet
- Blok bazlı maliyet
- İmalat grubu bazlı maliyet
- Taşeron bazlı taahhüt ve gerçekleşen
- Malzeme, işçilik, makine ve genel gider dağılımı
- Aylık nakit çıkışı ve gelecek nakit ihtiyacı
- En yüksek bütçe sapması olan maliyet kalemleri

Her raporda veri tarihi, dönem, para birimi, KDV dahil/hariç durumu ve kullanılan bütçe sürümü gösterilmelidir.

## 5. Bütçe yönetimi

### 5.1 Bütçe türleri
- İlk bütçe: ilk onaylı sürüm.
- Revize bütçe: onaylanan değişikliklerle oluşan yeni sürüm.
- Güncel bütçe: son onaylı sürüm.
- Tahmin bütçesi: henüz resmi bütçe olmayan senaryo çalışması.

Eski sürümün üzerine yazılmaz. Her revizyon yeni sürüm olarak saklanır; gerekçe, oluşturan, onaylayan, tarih ve değişen satırlar kaydedilir.

### 5.2 Bütçe kırılımı
Her bütçe satırı mümkün olduğunca şu boyutlara bağlanır:
- Proje
- Maliyet kodu ve maliyet grubu
- Maliyet merkezi
- Blok
- Kat/mahal
- İmalat kalemi
- Miktar ve birim
- Birim maliyet
- Toplam tutar
- Para birimi
- Dönemsel dağılım
- Açıklama

Örnek gruplar: hafriyat, kaba inşaat, ince inşaat, elektrik, mekanik, peyzaj, altyapı, malzeme, işçilik, makine, nakliye, şantiye genel giderleri, proje/ruhsat/danışmanlık, sigorta/güvenlik, risk karşılığı.

Maliyet grubu üst sınıflandırma; maliyet kodu ise tekil iş/gider sınıflandırmasıdır.

### 5.3 Bütçe revizyon akışı
`Taslak → İnceleme → Onaylandı / Reddedildi`

Onaylanmayan revizyon güncel bütçeyi değiştirmez. Onaylanan revizyon yeni sürüm oluşturur; eski raporlar geçmiş sürüme göre yeniden üretilebilir.

## 6. Keşif ve maliyet planı

Keşif, metraj ve birim fiyatlardan türetilen maliyet hesabıdır; bütçenin kendisi değildir.

Keşif satırı:
- Keşif sürümü
- Poz/kod
- İmalat adı ve teknik açıklama
- Birim
- Toplam miktar
- Birim fiyat
- Malzeme/işçilik/makine alt kırılımı
- Doğrudan maliyet
- Genel gider payı
- Risk payı
- Toplam tutar
- Blok/kat dağılımı
- Kaynak metraj ve belge

Formül: `Keşif satır tutarı = miktar × birim fiyat`

Metraj değişince keşif etkisi gösterilir; onaylı keşif sürümü sessizce değiştirilmez. Keşif artışı otomatik bütçe artışı değildir. Onay sürecinden geçerek bütçe revizyonuna dönüşebilir.

## 7. Taahhüt yönetimi

Taahhüt kaynakları:
- Taşeron sözleşmesi
- Malzeme satın alma siparişi
- Makine kiralama sözleşmesi
- Hizmet/danışmanlık sözleşmesi

Mevcut sözleşme modülü yeniden yazılmamalı; sözleşme ve sözleşme kalemleri maliyet kodu, maliyet merkezi, blok, kat ve imalatla eşleştirilmelidir.

Sözleşme kaleminde miktar, birim, birim fiyat, toplam tutar, para birimi, tarih, avans, kesinti/teminat şartları ve revizyonlar tutulmalıdır.

Formüller:
- `Net taahhüt = onaylı sözleşme/sipariş tutarı − iptal edilen tutar`
- `Kalan taahhüt = net taahhüt − taahhüde karşılık gerçekleşmiş tutar`

Hakediş, sözleşmenin gerçekleşen kısmıdır. Taahhüt ile hakediş toplanarak maliyet bulunmaz.

## 8. Gerçekleşen maliyet yönetimi

### 8.1 Maliyet türleri

**Taşeron ve hizmet:** onaylı hakediş, hizmet faturası, fiyat farkı, ek iş/değişiklik emri, düzeltme.

**Malzeme:** satın alma, nakliye, yükleme/boşaltma, fire, iade, iskonto, stoktan imalata sarf.

**İşçilik:** ücret, işveren maliyetleri, fazla mesai, yol/yemek/konaklama, prim ve yan haklar.

**Makine:** kiralama, yakıt, operatör, bakım, nakliye, şirket makinesi kullanım bedeli.

**Genel gider:** şantiye ofisi, elektrik/su/internet, güvenlik, temizlik, yemek, konaklama, sigorta, ruhsat, danışmanlık ve diğer ortak giderler.

### 8.2 Her maliyetin boyutları
- Proje
- Maliyet kodu
- Maliyet türü
- Maliyet merkezi
- Blok/kat/mahal (uygunsa)
- İmalat kalemi (uygunsa)
- Taşeron/tedarikçi/çalışan/makine
- Kaynak belge ve belge numarası
- Belge tarihi ve maliyet tarihi
- Miktar, birim, birim fiyat
- Tutar, para birimi ve kur
- Raporlama para birimindeki tutar
- Vergi alanları
- Onay durumu
- Kaydı oluşturan/onaylayan

Ortak giderler için zorunlu blok seçtirme; `Proje geneli` maliyet merkezi kullan.

### 8.3 Çift maliyet oluşmasını engelle
Kaynak belgeler kendi tablolarında kalmalı. Raporlamaya onaylı maliyet hareketleri ortak bir maliyet defteri üzerinden aktarılmalıdır.

Örnek kaynaklar:
- Onaylı hakediş satırı
- Onaylı tedarikçi faturası
- Onaylı işçilik tahakkuku
- Stok sarf fişi (maliyet tanıma politikası böyleyse)
- Makine kullanım kaydı

Aynı kaynak satırdan ikinci bir aktif maliyet hareketi oluşması benzersiz kayıt/idempotency kontrolüyle engellenmelidir.

- Hakediş ve aynı yükümlülüğe ait fatura eşleştirilmeli; iki kez maliyet yazılmamalı.
- Malzeme satın alımı ve stok sarfı aynı maliyeti iki kere üretmemeli.
- Bordro ile taşeron hakedişi aynı işçiliği iki kere saymamalı.
- Makine kira faturası ile kullanım kaydı mükerrer olmamalı.
- Ödeme maliyet hareketi üretmemeli.

## 9. Hakediş, fatura, borç ve ödeme

İş akışı:
1. İmalat/metraj gerçekleşir.
2. Hakediş hazırlanır.
3. Hakediş kontrol ve onaydan geçer.
4. Şirket kayıt politikasına göre maliyet/tahakkuk oluşur.
5. Fatura ile eşleştirilir veya fatura kaynağı olarak kaydedilir.
6. Borç/vade kaydı oluşur.
7. Ödeme yapılır.
8. Ödeme borca mahsup edilir.

Borç alanları: kaynak türü/kaydı, tedarikçi, belge no/tarihi, vade, para birimi, brüt tutar, kesinti/mahsup, net borç, durum.

Ödeme alanları: tarih, yöntem, banka/kasa, para birimi, tutar, referans/dekont, açıklama, onay.

Kısmi ödeme ve bir ödemenin birden fazla borca dağıtılması desteklenmelidir. Bunun için `payment_allocations` ara tablosu kullanılır.

Ödeme durumu: taslak, onay bekliyor, kısmen ödendi, ödendi, iptal edildi.

## 10. ETC / EAC / bütçe sapması

- AC: bugüne kadarki gerçekleşen maliyet.
- ETC: kalan işi bitirmek için tahmini ek maliyet.
- EAC: proje bittiğinde beklenen toplam maliyet.
- VAC: bütçe ile EAC arasındaki fark.

Formüller:
- `EAC = AC + ETC`
- `VAC = Güncel onaylı bütçe − EAC`
- `Bütçe sapması (%) = VAC / Güncel onaylı bütçe × 100`
- `Bütçe tüketimi (%) = AC / Güncel onaylı bütçe × 100`

ETC yöntemleri:
1. Kalan miktar × tahmini güncel birim maliyet.
2. Kalan taahhüt + taahhüde bağlanmamış kalan iş.
3. Yönetici tahmini ve gerekçesi.
4. Yeterli veri varsa maliyet performansı eğilimi.

Aynı kalan iş hem kalan taahhüt hem miktar bazlı ETC içinde iki kere sayılmamalıdır. Kullanılan yöntem ve varsayımlar kullanıcıya gösterilmelidir.

İyimser, gerçekçi ve kötümser senaryolar oluşturulabilir. Senaryo tahmini resmi bütçeyi otomatik değiştirmez.

## 11. Nakit akışı

Maliyet ve nakit akışı farklı raporlardır. Maliyet işin ekonomik olarak ne zaman gerçekleştiğini; nakit akışı paranın ne zaman girip çıktığını gösterir.

Dönem bazında:
- Açılış bakiyesi
- Beklenen ödemeler
- Gerçekleşen ödemeler
- Beklenen tahsilatlar (gelir modülü varsa)
- Diğer nakit girişleri
- Net nakit akışı
- Kapanış nakit ihtiyacı

Gelecek ödemeler; onaylı hakediş, fatura, avans ve siparişlerin vade planlarından üretilir. Taahhüt toplamının tamamı aynı anda nakit çıkışı sayılmaz.

## 12. İlişkisel veritabanı taslağı

Aşağıdaki isimler kavramsal öneridir. Önce mevcut tablolarla eşleştir; aynı işi yapan tablo varsa onu kullan veya kontrollü biçimde genişlet.

### Mevcut tablolarla bağlanacak çekirdek
- `projects`
- `blocks`
- `floors`
- `work_items`
- `contractors`
- `contracts`
- `contract_items`
- `users`

### Sınıflandırma
`cost_categories`
- `id`, `name`, `parent_id`, `category_type`, `is_active`

`cost_codes`
- `id`, `code`, `name`, `category_id`, `parent_id`, `unit_id`, `is_active`

`cost_centers`
- `id`, `project_id`, `code`, `name`, `center_type`, `block_id` nullable, `floor_id` nullable, `is_active`

### Bütçe
`budget_versions`
- `id`, `project_id`, `version_no`, `status`, `effective_date`, `currency_code`, `tax_basis`, `revision_reason`, `created_by`, `approved_by`, `approved_at`, `created_at`

`budget_lines`
- `id`, `budget_version_id`, `cost_code_id`, `cost_center_id`, `block_id` nullable, `floor_id` nullable, `work_item_id` nullable, `description`, `quantity`, `unit_id`, `unit_cost`, `amount`, `period_start`, `period_end`

Bir bütçe sürümü birçok bütçe satırı içerir. Onaylı sürümler değiştirilmez; yeni sürüm açılır.

### Keşif
`estimate_versions`
- `id`, `project_id`, `version_no`, `status`, `currency_code`, `effective_date`, `created_by`, `approved_by`, `approved_at`, `revision_reason`

`estimate_lines`
- `id`, `estimate_version_id`, `cost_code_id`, `work_item_id`, `block_id`, `floor_id`, `description`, `quantity`, `unit_id`, `unit_price`, `amount`, `source_metraj_id`

### Taahhüt ve satın alma
Mevcut `contracts` ve `contract_items` kullanılmalı.

`commitment_sources`
- `id`, `project_id`, `source_type`, `source_id`, `status`, `currency_code`, `approved_amount`, `effective_date`

`commitment_lines`
- `id`, `commitment_source_id`, `cost_code_id`, `cost_center_id`, `block_id`, `floor_id`, `work_item_id`, `description`, `quantity`, `unit_id`, `unit_price`, `amount`

Satın alma modülü yoksa `purchase_orders` ve `purchase_order_lines` eklenebilir. Siparişler tedarikçi, proje, maliyet kodu, malzeme, miktar, birim fiyat ve onay durumuna bağlanır.

### Hakediş ve fatura
Mevcut hakediş tabloları varsa onları kullan.

`progress_claims`
- `id`, `project_id`, `contract_id`, `contractor_id`, `claim_no`, `period_start`, `period_end`, `document_date`, `status`, `currency_code`, `gross_amount`, `deduction_amount`, `net_amount`, `approved_by`, `approved_at`

`progress_claim_lines`
- `id`, `progress_claim_id`, `contract_item_id`, `work_item_id`, `cost_code_id`, `block_id`, `floor_id`, `quantity`, `unit_id`, `unit_price`, `gross_amount`, `deduction_amount`, `net_amount`

`supplier_invoices`
- `id`, `project_id`, `supplier_id`, `invoice_no`, `invoice_date`, `due_date`, `currency_code`, `net_amount`, `tax_amount`, `gross_amount`, `status`, `matched_claim_id` nullable, `created_by`, `approved_by`

`supplier_invoice_lines`
- `id`, `supplier_invoice_id`, `cost_code_id`, `cost_center_id`, `block_id`, `work_item_id`, `description`, `quantity`, `unit_id`, `unit_price`, `net_amount`, `tax_amount`, `gross_amount`

### Ortak gerçekleşen maliyet katmanı
`cost_transactions`
- `id`
- `project_id`
- `transaction_date`
- `posting_date`
- `source_type`
- `source_id`
- `source_line_id`
- `cost_code_id`
- `cost_center_id`
- `block_id` nullable
- `floor_id` nullable
- `work_item_id` nullable
- `counterparty_id` nullable
- `description`
- `quantity` nullable
- `unit_id` nullable
- `currency_code`
- `original_amount`
- `exchange_rate`
- `reporting_currency_code`
- `reporting_amount`
- `tax_amount`
- `status`
- `created_by`
- `approved_by`
- `approved_at`
- `reversal_of_id` nullable

Aynı kaynak satır için mükerrer aktif maliyet hareketi veritabanı kısıtı/idempotency ile engellenir. Onaylı kayıt silinmez; ters kayıt/düzeltme kullanılır.

### İşçilik
`labor_entries`
- `id`, `project_id`, `employee_id`, `work_date`, `block_id`, `floor_id`, `work_item_id`, `cost_code_id`, `hours`, `overtime_hours`, `hourly_cost`, `total_cost`, `status`, `approved_by`

Bordro ile taşeron hakedişi aynı işçiliği iki kere maliyetleştirmemelidir. Personel verileri kısıtlı erişim gerektirir.

### Makine
`equipment`
- `id`, `company_id`, `equipment_code`, `name`, `ownership_type`, `is_active`

`equipment_usage`
- `id`, `project_id`, `equipment_id`, `work_date`, `block_id`, `work_item_id`, `operating_hours`, `rate`, `fuel_cost`, `operator_cost`, `other_cost`, `total_cost`, `status`

Kiralama faturası ve kullanım kaydı mükerrer maliyet yaratmamalıdır.

### Malzeme ve stok
Mevcut stok modülü varsa ona bağlan.

`materials`
- `id`, `material_code`, `name`, `unit_id`, `is_active`

`inventory_movements`
- `id`, `project_id`, `material_id`, `movement_type`, `movement_date`, `quantity`, `unit_cost`, `warehouse_id`, `destination_cost_center_id`, `block_id`, `work_item_id`, `source_document_type`, `source_document_id`, `status`

Satın alma stok varlığı, sarf ise proje maliyeti olabilir. Şirketin maliyet tanıma politikası belirlenmeli; aynı malzeme iki kez maliyet olmamalıdır.

### Genel gider ve dağıtım
`overhead_expenses`
- `id`, `project_id`, `expense_date`, `cost_code_id`, `description`, `amount`, `currency_code`, `source_document_id`, `status`

`cost_allocations`
- `id`, `cost_transaction_id`, `cost_center_id`, `block_id`, `floor_id`, `work_item_id`, `allocation_basis`, `allocation_ratio`, `allocated_amount`

Dağıtım anahtarı metrekare, işçilik saati, doğrudan maliyet oranı, makine saati veya onaylı yönetici oranı olabilir. Dağıtım oranları toplamı %100 olmalı; yuvarlama farkı izlenmelidir.

### Borç ve ödeme
`payables`
- `id`, `project_id`, `counterparty_id`, `source_type`, `source_id`, `document_no`, `document_date`, `due_date`, `currency_code`, `gross_amount`, `deduction_amount`, `net_payable`, `status`

`payments`
- `id`, `project_id`, `payment_date`, `payment_method`, `bank_account_id`, `currency_code`, `amount`, `reference_no`, `description`, `status`, `created_by`, `approved_by`

`payment_allocations`
- `id`, `payment_id`, `payable_id`, `allocated_amount`

Bu ara tablo bir ödemenin birden fazla borca, bir borcun da birden fazla ödemeye bağlanmasını sağlar.

### Tahmin ve nakit akışı
`cost_forecasts`
- `id`, `project_id`, `forecast_date`, `scenario`, `version_no`, `status`, `currency_code`, `created_by`, `approved_by`

`cost_forecast_lines`
- `id`, `cost_forecast_id`, `cost_code_id`, `cost_center_id`, `block_id`, `work_item_id`, `remaining_quantity`, `forecast_unit_cost`, `etc_amount`, `risk_amount`, `assumption`

`cashflow_forecasts`
- `id`, `project_id`, `forecast_date`, `period_start`, `period_end`, `opening_balance`, `expected_inflow`, `expected_outflow`, `actual_inflow`, `actual_outflow`, `closing_balance`, `scenario`

### Onay, belge ve denetim
`approval_requests`
- `id`, `project_id`, `entity_type`, `entity_id`, `requested_by`, `status`, `current_approver_id`, `requested_at`, `resolved_at`, `resolution_note`

`attachments`
- `id`, `project_id`, `entity_type`, `entity_id`, `file_name`, `storage_key`, `mime_type`, `file_size`, `uploaded_by`, `uploaded_at`

`audit_logs`
- `id`, `project_id`, `user_id`, `entity_type`, `entity_id`, `action`, `before_data`, `after_data`, `reason`, `created_at`

## 13. İlişkisel ağ / ER diyagramı

```mermaid
erDiagram
    PROJECTS ||--o{ BLOCKS : contains
    BLOCKS ||--o{ FLOORS : contains
    PROJECTS ||--o{ WORK_ITEMS : defines
    PROJECTS ||--o{ COST_CENTERS : has
    PROJECTS ||--o{ BUDGET_VERSIONS : has
    BUDGET_VERSIONS ||--|{ BUDGET_LINES : contains
    COST_CODES ||--o{ BUDGET_LINES : classifies
    COST_CENTERS ||--o{ BUDGET_LINES : assigned_to
    PROJECTS ||--o{ ESTIMATE_VERSIONS : has
    ESTIMATE_VERSIONS ||--|{ ESTIMATE_LINES : contains
    PROJECTS ||--o{ CONTRACTS : has
    CONTRACTORS ||--o{ CONTRACTS : signs
    CONTRACTS ||--|{ CONTRACT_ITEMS : contains
    CONTRACTS ||--o{ PROGRESS_CLAIMS : billed_by
    PROGRESS_CLAIMS ||--|{ PROGRESS_CLAIM_LINES : contains
    PROJECTS ||--o{ PURCHASE_ORDERS : has
    PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_LINES : contains
    PROJECTS ||--o{ SUPPLIER_INVOICES : receives
    SUPPLIER_INVOICES ||--|{ SUPPLIER_INVOICE_LINES : contains
    PROJECTS ||--o{ COST_TRANSACTIONS : records
    COST_CODES ||--o{ COST_TRANSACTIONS : classifies
    COST_CENTERS ||--o{ COST_TRANSACTIONS : assigned_to
    COST_TRANSACTIONS ||--o{ COST_ALLOCATIONS : distributed_as
    PROJECTS ||--o{ PAYABLES : owes
    PAYABLES ||--o{ PAYMENT_ALLOCATIONS : settled_by
    PAYMENTS ||--|{ PAYMENT_ALLOCATIONS : allocates
    PROJECTS ||--o{ COST_FORECASTS : forecasts
    COST_FORECASTS ||--|{ COST_FORECAST_LINES : contains
    PROJECTS ||--o{ LABOR_ENTRIES : records
    PROJECTS ||--o{ EQUIPMENT_USAGE : records
    PROJECTS ||--o{ INVENTORY_MOVEMENTS : records
    PROJECTS ||--o{ OVERHEAD_EXPENSES : records
    PROJECTS ||--o{ APPROVAL_REQUESTS : controls
    PROJECTS ||--o{ AUDIT_LOGS : audits
```

İlişki özeti:
- Proje birçok blok, bütçe sürümü, keşif sürümü ve maliyet merkezi içerir.
- Bütçe sürümü birçok bütçe satırı içerir.
- Sözleşme birçok sözleşme kalemi ve hakediş içerir.
- Hakediş satırları sözleşme kalemleri ve gerçekleşen imalatlarla ilişkilidir.
- Fatura ve hakediş eşleştirmesi mükerrer maliyeti önler.
- Kaynak belgeler ortak `cost_transactions` katmanına maliyet hareketi üretir.
- Bir maliyet hareketi birden fazla maliyet merkezine dağıtılabilir.
- Borç ve ödeme çoktan çoğa ilişkilidir; `payment_allocations` ara tablosu kullanılır.
- Tahmin sürümleri birden fazla tahmin satırı içerir.
- Tüm finansal kayıtlar proje ve kullanıcı yetkisiyle sınırlandırılır.

## 14. Örnek uçtan uca işlem

1. 1. Blok kaba inşaat bütçesi 8.000.000 TL olarak tanımlanır.
2. Taşeron sözleşmesi 6.000.000 TL olarak kaydedilir.
3. Sözleşme kalemleri maliyet kodu, blok ve imalatla eşleştirilir.
4. İmalat/metraj gerçekleşmesi kaydedilir.
5. 1.500.000 TL hakediş hazırlanıp onaylanır.
6. 1.500.000 TL maliyet/tahakkuk ve borç kaydı oluşur.
7. 1.000.000 TL ödeme girilir ve borca mahsup edilir.
8. Gerçekleşen maliyet 1.500.000 TL kalır; açık borç 500.000 TL olur.
9. Sözleşme taahhüdü ve kalan taahhüt ayrı raporlanır.

| Kalem | Tutar |
|---|---:|
| Blok bütçesi | 8.000.000 TL |
| Sözleşme taahhüdü | 6.000.000 TL |
| Gerçekleşen maliyet | 1.500.000 TL |
| Ödenen | 1.000.000 TL |
| Açık borç | 500.000 TL |
| Sözleşme kapsamında kalan tutar | 4.500.000 TL |

Örnek tutarlar KDV hariç ve aynı para birimindedir. Kalan taahhüt gerçekleşen maliyete eklenmez.

## 15. Raporlar

1. Proje toplam bütçe raporu
2. Bütçe revizyon geçmişi
3. Keşif/bütçe karşılaştırması
4. Blok bazlı maliyet
5. Kat bazlı maliyet
6. İmalat grubu maliyeti
7. Taşeron/sözleşme taahhüt raporu
8. Hakediş ve açık borç
9. Tedarikçi fatura raporu
10. Malzeme tüketim maliyeti
11. İşçilik maliyeti
12. Makine kullanım maliyeti
13. Genel gider dağılımı
14. Aylık nakit akışı
15. EAC/ETC/VAC tahmini
16. Bütçe sapması ve risk raporu

PDF/Excel çıktısında proje adı, rapor tarihi, filtre kapsamı, para birimi, KDV durumu, bütçe sürümü ve veri güncellik tarihi bulunmalıdır.

## 16. Yetkilendirme

Örnek roller:
- Şirket sahibi: tüm finansal raporlar, bütçe ve ödeme onayları.
- Proje müdürü: proje bütçesi, maliyet kayıtları, limit dahilinde onay.
- Şantiye şefi: imalat/metraj ve maliyet talebi oluşturma.
- Teknik ofis: keşif, metraj ve hakediş hazırlama.
- Muhasebe: fatura, borç, ödeme ve finansal mutabakat.
- Taşeron: yalnızca kendi sözleşme/hakediş kayıtları.

Yetki yalnızca arayüzde değil sunucu tarafında uygulanmalıdır. Kayıt oluşturan kişi, mümkünse kendi kaydının nihai onayını tek başına verememelidir.

## 17. Teknik ve finansal veri bütünlüğü

- Finansal tutarlarda `DECIMAL/NUMERIC` kullan; `float/double` kullanma.
- Her finansal kayıtta para birimi sakla.
- Dövizli kayıtta işlem kuru, kur tarihi ve raporlama para birimi tutarını sakla.
- KDV dahil/hariç tutarları açıkça ayır.
- Onaylı kayıtları doğrudan silme; ters kayıt/düzeltme kullan.
- Kaynak belge ve maliyet hareketi arasında mükerrerlik kontrolü yap.
- Ödeme maliyet hareketi oluşturmasın.
- Hakediş/fatura eşleştirmesini zorunlu kontrol et.
- Stok satın alma ve sarf maliyet politikasını belirle.
- Genel gider dağıtım oranlarının toplamını doğrula.
- Proje ve firma veri izolasyonunu sunucu tarafında uygula.
- Kullanıcı, tarih, işlem ve gerekçeyi audit log'da tut.
- Raporlarda kullanılan hesaplama tanımını göster.
- Sıfıra bölme, negatif miktar, eksik birim fiyat ve sıfır bütçe durumlarını güvenli ele al.

## 18. Geliştirme sırası

### Faz 0 – Mevcut yapıyı analiz et
- Mevcut proje/blok/kat/imalat/sözleşme/hakediş/metraj/ödeme tablolarını bul.
- Mevcut ilişkileri ve veri sahipliğini belgele.
- Yeni tasarımla eşleştirme haritası çıkar.
- Mükerrer veri ve çift maliyet risklerini raporla.
- Migration planı hazırla; henüz çalıştırma.

### Faz 1 – Maliyet altyapısı
- Maliyet grupları ve kodları
- Maliyet merkezleri
- Bütçe sürümleri ve satırları
- Bütçe revizyon/onay süreci
- İlk bütçe dashboard'u

### Faz 2 – Keşif ve taahhüt
- Keşif sürümleri
- Mevcut sözleşmelere bağlantı
- Sözleşme kalemlerinin maliyet kodlarına eşlenmesi
- Satın alma taahhütleri
- Kalan taahhüt raporu

### Faz 3 – Gerçekleşen maliyet
- Ortak maliyet hareketi katmanı
- Hakediş/fatura eşleştirmesi
- İşçilik
- Malzeme
- Makine
- Genel gider
- Maliyet dağıtımı
- Çift sayım kontrolleri

### Faz 4 – Borç ve ödeme
- Borç kayıtları
- Ödeme ve kısmi ödeme
- Ödeme tahsisi
- Vade takibi
- Açık borç raporu
- Nakit akışı

### Faz 5 – Tahmin ve raporlama
- ETC/EAC/VAC
- İyimser/gerçekçi/kötümser senaryolar
- Aylık maliyet tahmini
- Blok/imalat bazlı sapma
- PDF/Excel raporları
- Yetki ve denetim testleri

## 19. Kabul testleri

**Bütçe**
- İlk bütçe oluşturuluyor.
- Revizyon eski sürümü değiştirmeden yeni sürüm oluşturuyor.
- Onaysız revizyon güncel bütçeye yansımıyor.
- Proje/blok/kat toplamları tutarlı.

**Taahhüt**
- Sözleşme taahhüdü doğru maliyet koduna bağlanıyor.
- Değişiklik emri taahhüdü doğru güncelliyor.
- İptal edilen kalem aktif taahhütte kalmıyor.

**Gerçekleşen maliyet**
- Onaylı hakediş doğru maliyet koduna yazılıyor.
- Aynı hakediş satırı ikinci kez maliyet oluşturmuyor.
- Hakediş ve ona ait fatura mükerrer maliyet yaratmıyor.
- Ödeme yapıldığında gerçekleşen maliyet artmıyor.
- İade/ters kayıt izlenebilir.

**Ödeme**
- Kısmi ödeme doğru bakiye bırakıyor.
- Bir ödeme birden fazla borca dağıtılabiliyor.
- Bir borç birden fazla ödemeyle kapatılabiliyor.
- İptal edilen ödeme borç bakiyesini yeniden açıyor.

**Kaynak maliyetler**
- Satın alma ve stok sarfı iki kez maliyet oluşturmuyor.
- Bordro ve taşeron hakedişi mükerrer sayılmıyor.
- Makine kira faturası ve kullanım kaydı mükerrer sayılmıyor.

**Tahmin**
- EAC = AC + ETC doğru.
- Bütçe sıfırsa yüzde hesaplaması bölme hatası vermiyor.
- Senaryo değişikliği resmi bütçeyi değiştirmiyor.
- Aynı kalan iş hem taahhüt hem ETC içinde iki kez sayılmıyor.

**Güvenlik**
- Kullanıcı başka projenin finansal kayıtlarını göremiyor.
- Taşeron başka taşeronun kayıtlarını göremiyor.
- Yetkisiz kullanıcı bütçe revizyonu/ödeme onayı veremiyor.
- Finansal değişiklikler audit log'a yazılıyor.

## 20. Kod asistanına verilecek görev

```text
Bu dokümanı tamamen oku. Maliyet ve Bütçe Yönetimi modülünü
mevcut Şantiye Paneli uygulamasına entegre etmek için önce
SADECE SALT OKUNUR ANALİZ yap.

1. Mevcut teknoloji yığınını ve mimariyi incele.
2. Proje, blok, kat, imalat, taşeron, sözleşme, hakediş,
   metraj, fatura, stok ve ödeme tablolarını bul.
3. Tabloların alanlarını, foreign key ilişkilerini ve veri
   sahipliğini çıkar.
4. Bu dokümandaki tablolarla mevcut tabloları eşleştir.
5. Zaten bulunan tabloları tekrar oluşturma.
6. Bütçe, keşif, taahhüt, gerçekleşen maliyet, borç ve ödeme
   kavramlarını ayrı tutacak tasarımı raporla.
7. Hakediş/fatura/stok/işçilik/makine çift sayım risklerini açıkla.
8. ER diyagramı, migration planı ve dosya bazlı geliştirme planı hazırla.
9. Test ve geri dönüş planını yaz.

İlk analizde dosya veya veritabanı değiştirme, migration çalıştırma,
paket kurma, veri silme, commit, push veya deploy yapma.
Gizli anahtarları terminale yazdırma.

Analiz raporunu sun ve DUR. Açık onay olmadan değişiklik yapma.

Onaydan sonra küçük fazlarla ilerle. Her fazda yedek, geri dönüş
planı, test, diff incelemesi, çift maliyet kontrolü ve yetki
testlerini tamamla. Mevcut çalışan modülleri bozma.
```

## 21. En kritik mimari kararların özeti

1. Bütçe, keşif, taahhüt, gerçekleşen maliyet ve ödeme ayrı tutulur.
2. Hakediş/fatura aynı yükümlülüğü temsil ediyorsa iki kere maliyet yaratmaz.
3. Ödeme maliyet değildir; borcu kapatır ve nakit hareketi yaratır.
4. Sözleşme toplamı gerçekleşen maliyete eklenmez; taahhüt olarak izlenir.
5. Maliyet mümkün olduğunca proje, maliyet kodu, blok, kat ve imalatla ilişkilendirilir.
6. Ortak giderler proje geneli maliyet merkezinde tutulabilir.
7. Bütçe ve tahmin sürümlenir; geçmiş kayıtlar ezilmez.
8. Stok, işçilik ve makine kaynaklarında çift maliyet engellenir.
9. EAC, ETC ve nakit akışı ayrı hesaplanır.
10. Finansal kayıtlar denetlenebilir ve yetkilendirilmiş olur.
