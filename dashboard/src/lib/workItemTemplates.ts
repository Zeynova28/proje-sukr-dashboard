import type { SupabaseClient } from '@supabase/supabase-js';
import type { WorkItem, WorkSection } from './supabase';

export interface WorkItemTemplate {
  code: string;
  name: string;
  unit: string;
  weight: number;
}

export const SECTION_TABS: { id: WorkSection; label: string; shortLabel: string }[] = [
  { id: 'hafriyat', label: 'Hafriyat', shortLabel: 'Hafriyat' },
  { id: 'kaba', label: 'Kaba İnşaat', shortLabel: 'Kaba İnşaat' },
  { id: 'ince', label: 'İnce İnşaat', shortLabel: 'İnce İnşaat' },
  { id: 'mekanik', label: 'Mekanik', shortLabel: 'Mekanik' },
  { id: 'elektrik', label: 'Elektrik', shortLabel: 'Elektrik' },
];

export const UNIT_OPTIONS = ['Götürü', 'm²', 'm³', 'ton', 'mt', 'Adet', 'Takım'];

export const HAFRIYAT_ITEMS: WorkItemTemplate[] = [
  { code: '1', name: 'Şantiye kurulumu ve mobilizasyon', unit: 'Götürü', weight: 0.5 },
  { code: '2', name: 'Aplikasyon ve kot belirleme', unit: 'Götürü', weight: 0.3 },
  { code: '3', name: 'Bitkisel toprağın sıyrılması', unit: 'm²', weight: 0.3 },
  { code: '4', name: 'Temel kazısı', unit: 'm³', weight: 3.0 },
  { code: '5', name: 'Hafriyat nakliyesi ve dökümü', unit: 'm³', weight: 1.5 },
  { code: '6', name: 'Kazı tabanı tesviyesi', unit: 'm²', weight: 0.3 },
];

export const KABA_ITEMS: WorkItemTemplate[] = [
  { code: '7', name: 'Zemin sıkıştırma', unit: 'm²', weight: 0.4 },
  { code: '8', name: 'Zemin iyileştirme (varsa)', unit: 'm³', weight: 0.5 },
  { code: '9', name: 'Temel altı dolgu ve stabilize serilmesi', unit: 'm³', weight: 0.5 },
  { code: '10', name: 'Grobeton dökülmesi', unit: 'm³', weight: 1.0 },
  { code: '11', name: 'Temel altı su yalıtımı', unit: 'm²', weight: 0.7 },
  { code: '12', name: 'Temel kalıp imalatı', unit: 'm²', weight: 1.5 },
  { code: '13', name: 'Temel demir donatı imalatı', unit: 'ton', weight: 5.0 },
  { code: '14', name: 'Temel beton dökümü', unit: 'm³', weight: 4.0 },
  { code: '15', name: 'Temel bohçalama yalıtımı', unit: 'm²', weight: 2.0 },
  { code: '16', name: 'Temel drenaj imalatı', unit: 'mt', weight: 1.0 },
  { code: '17', name: 'Temel çevresi koruma ve dolgu', unit: 'm³', weight: 0.6 },
  { code: '18', name: 'Bodrum perde kalıp imalatı', unit: 'm²', weight: 1.5 },
  { code: '19', name: 'Bodrum perde demir donatı imalatı', unit: 'ton', weight: 3.0 },
  { code: '20', name: 'Bodrum perde beton dökümü', unit: 'm³', weight: 2.0 },
  { code: '21', name: 'Bodrum perde su yalıtımı', unit: 'm²', weight: 2.0 },
  { code: '22', name: 'Kolon ve perde kalıp imalatı', unit: 'm²', weight: 4.0 },
  { code: '23', name: 'Kolon ve perde demir donatı imalatı', unit: 'ton', weight: 8.0 },
  { code: '24', name: 'Kolon ve perde beton dökümü', unit: 'm³', weight: 5.0 },
  { code: '25', name: 'Kiriş kalıp imalatı', unit: 'm²', weight: 3.0 },
  { code: '26', name: 'Kiriş demir donatı imalatı', unit: 'ton', weight: 5.0 },
  { code: '27', name: 'Döşeme kalıp ve iskele imalatı', unit: 'm²', weight: 4.0 },
  { code: '28', name: 'Kiriş ve döşeme demir donatı imalatı', unit: 'ton', weight: 7.0 },
  { code: '29', name: 'Elektrik ve mekanik tesisat rezervasyonları', unit: 'Adet', weight: 0.5 },
  { code: '30', name: 'Döşeme beton dökümü', unit: 'm³', weight: 4.0 },
  { code: '31', name: 'Merdiven kalıp imalatı', unit: 'm²', weight: 0.7 },
  { code: '32', name: 'Merdiven demir donatı imalatı', unit: 'ton', weight: 0.8 },
  { code: '33', name: 'Merdiven beton dökümü', unit: 'm³', weight: 0.5 },
  { code: '34', name: 'Balkon ve konsol betonarme imalatları', unit: 'm³', weight: 1.0 },
  { code: '35', name: 'Asansör kuyusu imalatları', unit: 'Götürü', weight: 1.0 },
  { code: '36', name: 'Su deposu betonarme imalatı', unit: 'm³', weight: 0.5 },
  { code: '37', name: 'İstinat duvarı imalatı', unit: 'm³', weight: 1.0 },
  { code: '38', name: 'Bodrum ve zemin kat dolgu imalatları', unit: 'm³', weight: 0.7 },
  { code: '39', name: 'Dış cephe tuğla duvar imalatı', unit: 'm²', weight: 4.0 },
  { code: '40', name: 'İç bölme tuğla duvar imalatı', unit: 'm²', weight: 4.0 },
  { code: '41', name: 'Gazbeton duvar imalatı', unit: 'm²', weight: 2.0 },
  { code: '42', name: 'Bims duvar imalatı', unit: 'm²', weight: 1.0 },
  { code: '43', name: 'Şaft duvarı imalatları', unit: 'm²', weight: 0.5 },
  { code: '44', name: 'Baca duvarı imalatları', unit: 'mt', weight: 0.5 },
  { code: '45', name: 'Kapı ve pencere boşluklarının düzenlenmesi', unit: 'Adet', weight: 0.3 },
  { code: '46', name: 'Lento imalatları', unit: 'mt', weight: 0.7 },
  { code: '47', name: 'Duvar hatıl imalatları', unit: 'mt', weight: 0.7 },
  { code: '48', name: 'Betonarme parapet imalatları', unit: 'mt', weight: 0.8 },
  { code: '49', name: 'Merdiven sahanlık ve basamak düzeltmeleri', unit: 'm²', weight: 0.3 },
  { code: '50', name: 'Tesisat geçiş boşluklarının tamamlanması', unit: 'Adet', weight: 0.2 },
  { code: '51', name: 'Çatı eğim betonu imalatı', unit: 'm³', weight: 1.5 },
  { code: '52', name: 'Çatı su yalıtımı', unit: 'm²', weight: 1.5 },
  { code: '53', name: 'Çatı ısı yalıtımı', unit: 'm²', weight: 1.0 },
  { code: '54', name: 'Çatı kaplama imalatı', unit: 'm²', weight: 3.0 },
  { code: '55', name: 'Çatı dere ve oluk imalatları', unit: 'mt', weight: 0.5 },
  { code: '56', name: 'Baca dipleri ve çatı birleşim detayları', unit: 'Adet', weight: 0.3 },
];

export const MEKANIK_ITEMS: WorkItemTemplate[] = [
  { code: '1', name: 'Mekanik şantiye kurulumu ve mobilizasyon', unit: 'Götürü', weight: 0.5 },
  { code: '2', name: 'Mekanik tesisat uygulama projelerinin kontrolü', unit: 'Götürü', weight: 0.5 },
  { code: '3', name: 'Mekanik tesisat şaft ve kolon aplikasyonları', unit: 'Götürü', weight: 0.3 },
  { code: '4', name: 'Temiz su ana besleme boruları', unit: 'mt', weight: 2.0 },
  { code: '5', name: 'Temiz su kolon tesisatı', unit: 'mt', weight: 2.0 },
  { code: '6', name: 'Temiz su kat dağıtım boruları', unit: 'mt', weight: 2.5 },
  { code: '7', name: 'Temiz su daire içi tesisatı', unit: 'mt', weight: 3.0 },
  { code: '8', name: 'Pis su ana gider boruları', unit: 'mt', weight: 2.0 },
  { code: '9', name: 'Pis su kolon tesisatı', unit: 'mt', weight: 2.5 },
  { code: '10', name: 'Pis su kat bağlantı boruları', unit: 'mt', weight: 2.0 },
  { code: '11', name: 'Pis su daire içi tesisatı', unit: 'mt', weight: 2.5 },
  { code: '12', name: 'Yağmur suyu iniş boruları', unit: 'mt', weight: 1.5 },
  { code: '13', name: 'Yağmur suyu yatay toplama hatları', unit: 'mt', weight: 1.0 },
  { code: '14', name: 'Havalandırma ve pis su kolon havalık tesisatı', unit: 'mt', weight: 1.0 },
  { code: '15', name: 'Temiz su vana ve kollektör montajları', unit: 'Adet', weight: 1.5 },
  { code: '16', name: 'Pis su temizleme kapakları ve bağlantı elemanları', unit: 'Adet', weight: 0.5 },
  { code: '17', name: 'Su deposu montajı', unit: 'Adet', weight: 2.0 },
  { code: '18', name: 'Hidrofor sistemi montajı', unit: 'Takım', weight: 3.0 },
  { code: '19', name: 'Su sayaçları ve sayaç bağlantıları', unit: 'Adet', weight: 1.5 },
  { code: '20', name: 'Sıhhi tesisat basınç ve sızdırmazlık testleri', unit: 'Götürü', weight: 0.7 },
  { code: '21', name: 'Isıtma sistemi ana dağıtım boruları', unit: 'mt', weight: 2.5 },
  { code: '22', name: 'Isıtma kolon tesisatı', unit: 'mt', weight: 2.0 },
  { code: '23', name: 'Isıtma kat dağıtım boruları', unit: 'mt', weight: 2.5 },
  { code: '24', name: 'Daire içi kalorifer tesisatı', unit: 'mt', weight: 3.0 },
  { code: '25', name: 'Yerden ısıtma boru tesisatı (varsa)', unit: 'm²', weight: 3.0 },
  { code: '26', name: 'Isıtma kollektörleri montajı', unit: 'Adet', weight: 2.0 },
  { code: '27', name: 'Radyatör montajı', unit: 'Adet', weight: 3.0 },
  { code: '28', name: 'Termostatik vana ve radyatör vanaları', unit: 'Adet', weight: 1.0 },
  { code: '29', name: 'Kombi montajı (varsa)', unit: 'Adet', weight: 3.0 },
  { code: '30', name: 'Kazan ve brülör montajı (varsa)', unit: 'Takım', weight: 4.0 },
  { code: '31', name: 'Sirkülasyon pompası montajı', unit: 'Adet', weight: 2.0 },
  { code: '32', name: 'Genleşme tankı ve emniyet ekipmanları', unit: 'Takım', weight: 1.5 },
  { code: '33', name: 'Isıtma sistemi izolasyon imalatları', unit: 'mt', weight: 1.5 },
  { code: '34', name: 'Isıtma sistemi test ve devreye alma', unit: 'Götürü', weight: 1.0 },
  { code: '35', name: 'Doğalgaz ana kolon tesisatı', unit: 'mt', weight: 2.0 },
  { code: '36', name: 'Daire içi doğalgaz tesisatı', unit: 'mt', weight: 2.0 },
  { code: '37', name: 'Doğalgaz sayaç ve regülatör bağlantıları', unit: 'Adet', weight: 1.0 },
  { code: '38', name: 'Doğalgaz vana ve bağlantı elemanları', unit: 'Adet', weight: 0.5 },
  { code: '39', name: 'Doğalgaz sızdırmazlık testleri', unit: 'Götürü', weight: 0.5 },
  { code: '40', name: 'Mutfak ve banyo egzoz havalandırma kanalları', unit: 'm²', weight: 2.5 },
  { code: '41', name: 'Ortak alan havalandırma kanalları', unit: 'm²', weight: 2.0 },
  { code: '42', name: 'Otopark jet fan / egzoz havalandırma sistemi', unit: 'Takım', weight: 3.0 },
  { code: '43', name: 'Havalandırma fanları montajı', unit: 'Adet', weight: 2.0 },
  { code: '44', name: 'Aspiratör ve menfez montajları', unit: 'Adet', weight: 1.0 },
  { code: '45', name: 'Kanal izolasyon imalatları', unit: 'm²', weight: 1.0 },
  { code: '46', name: 'Yangın dolabı tesisatı', unit: 'Adet', weight: 2.0 },
  { code: '47', name: 'Yangın suyu boru tesisatı', unit: 'mt', weight: 2.0 },
  { code: '48', name: 'Yangın pompa grubu montajı', unit: 'Takım', weight: 2.5 },
  { code: '49', name: 'Yangın hidrant ve vana bağlantıları', unit: 'Adet', weight: 1.0 },
  { code: '50', name: 'Sprinkler tesisatı (varsa)', unit: 'Adet', weight: 2.0 },
  { code: '51', name: 'Yangın tesisatı test ve devreye alma', unit: 'Götürü', weight: 0.5 },
  { code: '52', name: 'Klozet montajı', unit: 'Adet', weight: 2.0 },
  { code: '53', name: 'Lavabo montajı', unit: 'Adet', weight: 1.5 },
  { code: '54', name: 'Batarya ve armatür montajları', unit: 'Adet', weight: 1.5 },
  { code: '55', name: 'Duş seti ve duş bataryası montajı', unit: 'Adet', weight: 1.0 },
  { code: '56', name: 'Eviye ve mutfak bataryası montajı', unit: 'Adet', weight: 1.0 },
  { code: '57', name: 'Sifon ve rezervuar montajları', unit: 'Adet', weight: 1.0 },
  { code: '58', name: 'Süzgeç ve yer gideri montajları', unit: 'Adet', weight: 0.5 },
  { code: '59', name: 'Sıhhi tesisat son bağlantıları', unit: 'Götürü', weight: 1.0 },
  { code: '60', name: 'Mekanik tesisat genel test ve devreye alma', unit: 'Götürü', weight: 1.0 },
];

export const ELEKTRIK_ITEMS: WorkItemTemplate[] = [
  { code: '1', name: 'Elektrik şantiye kurulumu ve mobilizasyon', unit: 'Götürü', weight: 0.5 },
  { code: '2', name: 'Elektrik uygulama projelerinin kontrolü', unit: 'Götürü', weight: 0.5 },
  { code: '3', name: 'Elektrik tesisat aplikasyon ve koordinasyonu', unit: 'Götürü', weight: 0.5 },
  { code: '4', name: 'Temel topraklama tesisatı', unit: 'mt', weight: 2.0 },
  { code: '5', name: 'Topraklama bağlantı filizleri', unit: 'Adet', weight: 0.5 },
  { code: '6', name: 'Eşpotansiyel dengeleme tesisatı', unit: 'Götürü', weight: 1.0 },
  { code: '7', name: 'Ana besleme kablo tavaları', unit: 'mt', weight: 1.5 },
  { code: '8', name: 'Ana besleme boru tesisatı', unit: 'mt', weight: 1.5 },
  { code: '9', name: 'Kat elektrik şaft boru ve tava tesisatı', unit: 'mt', weight: 1.5 },
  { code: '10', name: 'Daire içi elektrik boru tesisatı', unit: 'mt', weight: 3.0 },
  { code: '11', name: 'Ana kolon enerji kabloları', unit: 'mt', weight: 4.0 },
  { code: '12', name: 'Kat dağıtım enerji kabloları', unit: 'mt', weight: 2.0 },
  { code: '13', name: 'Daire içi kablo çekimi', unit: 'mt', weight: 3.0 },
  { code: '14', name: 'Ana elektrik dağıtım panosu montajı', unit: 'Adet', weight: 3.0 },
  { code: '15', name: 'Kat dağıtım panoları montajı', unit: 'Adet', weight: 2.0 },
  { code: '16', name: 'Daire elektrik panoları montajı', unit: 'Adet', weight: 2.5 },
  { code: '17', name: 'Sayaç panoları ve sayaç bağlantıları', unit: 'Adet', weight: 1.5 },
  { code: '18', name: 'Sigorta, kaçak akım rölesi ve şalter montajları', unit: 'Adet', weight: 1.5 },
  { code: '19', name: 'Kablo bağlantı ve uçlandırma işleri', unit: 'Götürü', weight: 1.0 },
  { code: '20', name: 'Ana enerji sistemi testleri', unit: 'Götürü', weight: 0.5 },
  { code: '21', name: 'Aydınlatma buat ve buat kasası montajı', unit: 'Adet', weight: 1.5 },
  { code: '22', name: 'Anahtar ve priz kasası montajı', unit: 'Adet', weight: 1.5 },
  { code: '23', name: 'Aydınlatma kablo çekimi', unit: 'mt', weight: 2.0 },
  { code: '24', name: 'Anahtar tesisatı ve bağlantıları', unit: 'Adet', weight: 1.0 },
  { code: '25', name: 'Priz tesisatı ve bağlantıları', unit: 'Adet', weight: 2.0 },
  { code: '26', name: 'Daire içi aydınlatma armatürleri', unit: 'Adet', weight: 2.0 },
  { code: '27', name: 'Ortak alan aydınlatma armatürleri', unit: 'Adet', weight: 1.5 },
  { code: '28', name: 'Acil aydınlatma armatürleri', unit: 'Adet', weight: 1.0 },
  { code: '29', name: 'Sensörlü aydınlatma sistemleri', unit: 'Adet', weight: 1.0 },
  { code: '30', name: 'Merdiven otomatiği tesisatı', unit: 'Takım', weight: 0.5 },
  { code: '31', name: 'İnterkom ve diafon altyapısı', unit: 'Adet', weight: 1.5 },
  { code: '32', name: 'Görüntülü diafon sistemleri', unit: 'Adet', weight: 2.0 },
  { code: '33', name: 'TV ve uydu anten altyapısı', unit: 'Adet', weight: 1.5 },
  { code: '34', name: 'Data ve internet altyapısı', unit: 'Adet', weight: 2.0 },
  { code: '35', name: 'Telefon tesisatı', unit: 'Adet', weight: 0.5 },
  { code: '36', name: 'Fiber optik altyapı tesisatı', unit: 'mt', weight: 1.0 },
  { code: '37', name: 'Kamera CCTV altyapı tesisatı', unit: 'mt', weight: 1.5 },
  { code: '38', name: 'Kamera sistemleri montajı', unit: 'Adet', weight: 1.5 },
  { code: '39', name: 'Güvenlik ve alarm altyapısı', unit: 'Götürü', weight: 1.0 },
  { code: '40', name: 'Yangın algılama kablo tesisatı', unit: 'mt', weight: 1.5 },
  { code: '41', name: 'Yangın algılama dedektörleri', unit: 'Adet', weight: 1.5 },
  { code: '42', name: 'Yangın ihbar butonları ve sirenler', unit: 'Adet', weight: 1.0 },
  { code: '43', name: 'Yangın alarm kontrol paneli', unit: 'Adet', weight: 1.5 },
  { code: '44', name: 'Yangın algılama sistemi testleri', unit: 'Götürü', weight: 0.5 },
  { code: '45', name: 'Jeneratör altyapı ve enerji bağlantıları', unit: 'Götürü', weight: 2.0 },
  { code: '46', name: 'Jeneratör montajı (varsa)', unit: 'Takım', weight: 3.0 },
  { code: '47', name: 'UPS sistemi altyapısı (varsa)', unit: 'Takım', weight: 1.5 },
  { code: '48', name: 'Asansör enerji besleme tesisatı', unit: 'Götürü', weight: 1.5 },
  { code: '49', name: 'Mekanik cihaz enerji besleme hatları', unit: 'Götürü', weight: 2.0 },
  { code: '50', name: 'Hidrofor ve pompa enerji bağlantıları', unit: 'Adet', weight: 1.0 },
  { code: '51', name: 'Havalandırma cihazları enerji bağlantıları', unit: 'Adet', weight: 1.0 },
  { code: '52', name: 'Otopark elektrik tesisatı', unit: 'Götürü', weight: 2.0 },
  { code: '53', name: 'Otopark aydınlatma ve priz tesisatı', unit: 'Götürü', weight: 1.5 },
  { code: '54', name: 'Yıldırımdan korunma tesisatı', unit: 'Götürü', weight: 2.0 },
  { code: '55', name: 'Dış saha aydınlatma tesisatı', unit: 'Götürü', weight: 1.5 },
  { code: '56', name: 'Bahçe ve çevre aydınlatma armatürleri', unit: 'Adet', weight: 1.0 },
  { code: '57', name: 'Elektrikli araç şarj altyapısı (varsa)', unit: 'Adet', weight: 1.0 },
  { code: '58', name: 'Elektrik tesisatı ölçüm ve kontrol işlemleri', unit: 'Götürü', weight: 1.0 },
  { code: '59', name: 'Elektrik sistemleri test ve devreye alma', unit: 'Götürü', weight: 1.0 },
  { code: '60', name: 'As-built projeler ve geçici kabul hazırlıkları', unit: 'Götürü', weight: 0.5 },
];

export const STANDARD_SECTION_ITEMS: Record<Exclude<WorkSection, 'ince'>, WorkItemTemplate[]> = {
  hafriyat: HAFRIYAT_ITEMS,
  kaba: KABA_ITEMS,
  mekanik: MEKANIK_ITEMS,
  elektrik: ELEKTRIK_ITEMS,
};

/**
 * Proje için eksik olan standart bölümleri (kaba, mekanik, elektrik) Supabase'e ekler.
 * Mevcut ince inşaat kalemlerine dokunmaz.
 */
export async function ensureStandardWorkItems(
  supabase: SupabaseClient,
  projectId: string,
  existing: WorkItem[] = []
): Promise<WorkItem[]> {
  const existingSections = new Set(existing.map((w) => w.section));
  const rowsToInsert: Omit<WorkItem, 'id'>[] = [];
  let baseOrder = existing.reduce((m, w) => Math.max(m, w.sort_order ?? 0), 0) + 1;

  (['hafriyat', 'kaba', 'mekanik', 'elektrik'] as const).forEach((sec) => {
    if (existingSections.has(sec)) return;
    STANDARD_SECTION_ITEMS[sec].forEach((tpl) => {
      rowsToInsert.push({
        project_id: projectId,
        code: tpl.code,
        name: tpl.name,
        category: null,
        section: sec,
        unit: tpl.unit,
        weight: tpl.weight,
        sort_order: baseOrder++,
      });
    });
  });

  if (rowsToInsert.length === 0) return [];
  const { data, error } = await supabase.from('work_items').insert(rowsToInsert).select('*');
  if (error) throw new Error(`Standart imalat kalemleri eklenemedi: ${error.message}`);
  return (data ?? []) as WorkItem[];
}
