# Tasarım Sistemi ve Responsive Layout Kuralları

Bu projede yapılacak tüm yeni ekranlar, paneller, kartlar, widget'lar ve animasyonlar **`C:\Users\zeyte\OneDrive\Masaüstü\WEB-APPS`** referans klasöründeki iki temel kaynağa göre tasarlanacaktır:

## 1. Layout & Navigasyon (Referans: `core-2-dashboard-builder-react`)
- **Masaüstü Yapısı:** Solda sabit `Sidebar` (`lg:w-64` / `xl:w-72`), üstte sabit `Header` (`h-16`) ve içerik alanı (`lg:pl-64 xl:pl-72`).
- **Mobil & Tablet Responsive Yapısı (`< lg` / `< 1024px`):**
  - Sidebar mobilde soldan kayan **Drawer** (`-translate-x-full` ↔ `translate-x-0`, `transition-transform duration-300`) olarak açılır; arkasında karartma (`bg-zinc-950/50 backdrop-blur-[1px]`) bulunur.
  - Mobildeki Drawer içindeki menü, proje seçici ve aksiyonlar **masaüstü Sidebar ile birebir aynı** yapıda olmalıdır.
  - Header mobilde sol tarafta menü (hamburger) butonu, ortada/solda sayfa başlığı ve sağda kompakt aksiyon butonları içerir; taşma (overflow) olmaz.
  - Tablolar mobilde yatay kaydırılabilir (`overflow-x-auto`) veya kart görünümüne uyumlu olur.

## 2. Widget, Kart ve Animasyon Dili (Referans: `Panora`)
- **Widget Kabuğu (`src/components/ui/widget.tsx`):**
  - Tüm KPI, özet ve içerik kartları `motion/react` (`motion.article`) ile sarılır.
  - **Giriş Animasyonu:** Staggered (`delay: 0.05 * index`), `initial={{ opacity: 0, y: 16, scale: 0.97, filter: "blur(4px)" }}` → `animate={{ opacity: 1, y: 0, scale: 1, filter: "none" }}`, spring geçiş (`stiffness: 260, damping: 26`).
  - **Etkileşim:** Hover'da hafif yükselme (`whileHover={{ y: -3 }}`), tıklanabilir kartlarda basılma hissi (`whileTap={{ scale: 0.98 }}`).
  - **Köşe ve Yüzey:** Yumuşak squircle/rounded köşeler (`rounded-2xl`), ince iç halka (`ring-1 ring-zinc-200/80`), temiz beyaz yüzey (`bg-white`).
  - **Widget Başlığı (`WidgetHeader`):** Renkli dairesel ikon chip'i (`size-7 rounded-full`), başlık ve alt başlık düzeni.
- **Animasyon Erişilebilirliği:** `useReducedMotion()` her zaman kontrol edilir.
- **iOS Tarzı Scrollbar & Layout Sabitliği:** `html { scrollbar-gutter: stable; }` kullanılır; scrollbar'lar ince (`6px`), yuvarlatılmış ve yalnızca `:hover` durumunda yarı saydam görünür, yokken layout kaymaz.
- **İkon Kütüphanesi:** Tüm ikonlar **`@hugeicons/react`** ve **`@hugeicons/core-free-icons`** (Hugeicons) üzerinden kullanılır (`<HugeiconsIcon icon={...} />`).
- **Rozet (Badge) & Modal Kuralları:** Badge'ler şeffaf değil, **dolu renkli (fill) ve beyaz yazılı (`text-white`)** olur. Düzenleme formları sağ yan panel yerine **ekranın ortasında açılan animasyonlu popup modal** olarak tasarlanır.

## 3. Yasaklar
- Referans sistem dışına çıkan rastgele kart stilleri, tutarsız padding veya koyu/açık arka plan çakışmaları kullanılmaz.
- Mobilde kırılan, taşan veya masaüstü menüsünden farklı çalışan ayrı bir mobil menü yapısı kurulmaz.
