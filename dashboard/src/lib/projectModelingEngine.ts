// ============================================================================
// RAUMOPS ERP — MOTOR 1: PROJECT MODELING ENGINE
// - 14 hazır proje türü + boş proje şablonu
// - 33 yerleşik yapı türü + müşteri özel yapı türü oluşturma
// - Sınırsız derinlikte dinamik yapı ağacı + döngü engeli
// - Bağımsız blok / kat / bağımsız bölüm / mahal üreteci
// - Toplu çoğaltma (çakışmasız kodlama + açık kopyalama seçenekleri)
// - Güvenli silme / arşivleme / taşıma koruması & yapı versiyonlama
// - Excel/TSV toplu yapı içe/dışa aktarım
// ============================================================================

export interface StructureNodeTypeDef {
  code: string;
  name: string;
  icon: string;
  description: string;
  allowedParentCodes: string[];
  allowedChildCodes: string[];
  isSystem: boolean;
  sortOrder: number;
}

export interface ProjectTemplateDef {
  code: string;
  name: string;
  sector: string;
  description: string;
  suggestedBlocks: Array<BlockGeneratorInput>;
  defaultCategoryCodes: string[];
}

export interface StructureNode {
  id: string;
  company_id: string;
  project_id: string;
  parent_id: string | null;
  node_type_code: string;
  name: string;
  code: string;
  sort_order: number;
  metadata: {
    area_m2?: number;
    volume_m3?: number;
    floor_height_m?: number;
    mahal_type?: string;
    description?: string;
    [key: string]: unknown;
  };
  status: 'active' | 'archived' | 'cancelled';
  version: number;
}

export interface StructureTreeNode extends StructureNode {
  depth: number;
  pathCodes: string[];
  children: StructureTreeNode[];
}

export interface MahalTemplateItem {
  code: string;
  name: string;
  mahal_type: string;
  area_m2?: number;
  floor_height_m?: number;
}

export interface BlockGeneratorInput {
  blockName: string;
  blockCode: string;
  basementCount: number;
  hasGroundFloor: boolean;
  normalFloorCount: number;
  hasMezzanine?: boolean;
  hasTechnicalFloor?: boolean;
  hasRoofFloor?: boolean;
  floorNamingStyle?: 'B_Z_N' | 'TURKCE';
  unitsPerFloor?: number;
  unitPrefix?: string;
  mahalTemplate?: MahalTemplateItem[];
  commonAreasPerFloor?: MahalTemplateItem[];
}

/** 33 Yerleşik Yapı Türü (Müşteri kendi özel türünü de ekleyebilir) */
export const DEFAULT_STRUCTURE_NODE_TYPES: StructureNodeTypeDef[] = [
  { code: 'proje', name: 'Proje', icon: 'folder', description: 'Kök proje düğümü', allowedParentCodes: [], allowedChildCodes: ['etap', 'faz', 'bina', 'blok', 'kule', 'villa', 'yol_kesimi', 'guzergah', 'kopru', 'altyapi_hatti', 'ozel_alan'], isSystem: true, sortOrder: 1 },
  { code: 'etap', name: 'Etap', icon: 'layers', description: 'Proje etabı', allowedParentCodes: ['proje'], allowedChildCodes: ['faz', 'bina', 'blok', 'villa', 'yol_kesimi', 'altyapi_hatti', 'ozel_alan'], isSystem: true, sortOrder: 2 },
  { code: 'faz', name: 'Faz', icon: 'layers', description: 'Uygulama fazı', allowedParentCodes: ['proje', 'etap'], allowedChildCodes: ['bina', 'blok', 'kule', 'villa', 'ozel_alan'], isSystem: true, sortOrder: 3 },
  { code: 'bina', name: 'Bina', icon: 'building', description: 'Bağımsız yapı/bina', allowedParentCodes: ['proje', 'etap', 'faz'], allowedChildCodes: ['blok', 'kule', 'kat', 'bodrum', 'zemin', 'asma_kat', 'teknik_kat', 'cati', 'ortak_alan'], isSystem: true, sortOrder: 4 },
  { code: 'blok', name: 'Blok', icon: 'building2', description: 'Yapı bloğu', allowedParentCodes: ['proje', 'etap', 'faz', 'bina'], allowedChildCodes: ['kat', 'bodrum', 'zemin', 'asma_kat', 'teknik_kat', 'cati', 'ortak_alan', 'teknik_hacim'], isSystem: true, sortOrder: 5 },
  { code: 'kule', name: 'Kule', icon: 'building2', description: 'Yüksek yapı kulesi', allowedParentCodes: ['proje', 'etap', 'bina'], allowedChildCodes: ['kat', 'bodrum', 'zemin', 'asma_kat', 'teknik_kat', 'cati'], isSystem: true, sortOrder: 6 },
  { code: 'kat', name: 'Normal Kat', icon: 'grid', description: 'Normal kat seviyesi', allowedParentCodes: ['bina', 'blok', 'kule', 'villa'], allowedChildCodes: ['bagimsiz_bolum', 'daire', 'ofis', 'magaza', 'oda', 'mahal', 'koridor', 'teknik_hacim', 'ortak_alan'], isSystem: true, sortOrder: 7 },
  { code: 'bodrum', name: 'Bodrum Kat', icon: 'arrow-down', description: 'Bodrum katı (B1, B2...)', allowedParentCodes: ['bina', 'blok', 'kule', 'villa'], allowedChildCodes: ['bagimsiz_bolum', 'mahal', 'teknik_hacim', 'ortak_alan', 'ozel_alan'], isSystem: true, sortOrder: 8 },
  { code: 'zemin', name: 'Zemin Kat', icon: 'home', description: 'Zemin kat (Z)', allowedParentCodes: ['bina', 'blok', 'kule', 'villa'], allowedChildCodes: ['bagimsiz_bolum', 'daire', 'ofis', 'magaza', 'mahal', 'koridor', 'ortak_alan'], isSystem: true, sortOrder: 9 },
  { code: 'asma_kat', name: 'Asma Kat', icon: 'layers', description: 'Asma kat', allowedParentCodes: ['bina', 'blok', 'kule'], allowedChildCodes: ['ofis', 'magaza', 'mahal', 'ortak_alan'], isSystem: true, sortOrder: 10 },
  { code: 'teknik_kat', name: 'Teknik Kat', icon: 'wrench', description: 'Mekanik/elektrik teknik kat', allowedParentCodes: ['bina', 'blok', 'kule'], allowedChildCodes: ['teknik_hacim', 'mahal', 'ozel_alan'], isSystem: true, sortOrder: 11 },
  { code: 'cati', name: 'Çatı Katı', icon: 'triangle', description: 'Çatı / teras seviyesi', allowedParentCodes: ['bina', 'blok', 'kule', 'villa'], allowedChildCodes: ['daire', 'mahal', 'teknik_hacim', 'ortak_alan'], isSystem: true, sortOrder: 12 },
  { code: 'bagimsiz_bolum', name: 'Bağımsız Bölüm', icon: 'door', description: 'Genel bağımsız bölüm', allowedParentCodes: ['kat', 'zemin', 'bodrum', 'cati'], allowedChildCodes: ['mahal', 'oda', 'ozel_alan'], isSystem: true, sortOrder: 13 },
  { code: 'daire', name: 'Daire', icon: 'home', description: 'Konut dairesi', allowedParentCodes: ['kat', 'zemin', 'cati'], allowedChildCodes: ['mahal', 'oda', 'ozel_alan'], isSystem: true, sortOrder: 14 },
  { code: 'ofis', name: 'Ofis', icon: 'briefcase', description: 'Ofis bağımsız bölümü', allowedParentCodes: ['kat', 'zemin', 'asma_kat'], allowedChildCodes: ['mahal', 'oda', 'ozel_alan'], isSystem: true, sortOrder: 15 },
  { code: 'magaza', name: 'Mağaza', icon: 'store', description: 'Ticari mağaza/dükkan', allowedParentCodes: ['zemin', 'kat', 'asma_kat', 'bodrum'], allowedChildCodes: ['mahal', 'ozel_alan'], isSystem: true, sortOrder: 16 },
  { code: 'oda', name: 'Oda', icon: 'square', description: 'Oda / klinik / otel odası', allowedParentCodes: ['bagimsiz_bolum', 'daire', 'ofis', 'kat'], allowedChildCodes: ['mahal', 'ozel_alan'], isSystem: true, sortOrder: 17 },
  { code: 'mahal', name: 'Mahal', icon: 'layout', description: 'İmalat yapılan fiziksel mahal', allowedParentCodes: ['bagimsiz_bolum', 'daire', 'ofis', 'magaza', 'oda', 'kat', 'zemin', 'bodrum', 'cati'], allowedChildCodes: ['ozel_alan'], isSystem: true, sortOrder: 18 },
  { code: 'koridor', name: 'Koridor', icon: 'move-horizontal', description: 'Kat koridoru / hol', allowedParentCodes: ['kat', 'zemin', 'bodrum', 'cati'], allowedChildCodes: ['mahal', 'ozel_alan'], isSystem: true, sortOrder: 19 },
  { code: 'teknik_hacim', name: 'Teknik Hacim', icon: 'cpu', description: 'Kazan dairesi, trafo, şaft vb.', allowedParentCodes: ['blok', 'kat', 'bodrum', 'teknik_kat', 'cati'], allowedChildCodes: ['mahal', 'ozel_alan'], isSystem: true, sortOrder: 20 },
  { code: 'ortak_alan', name: 'Ortak Alan', icon: 'users', description: 'Bağımsız bölüm dışı ortak alan', allowedParentCodes: ['bina', 'blok', 'kat', 'zemin', 'bodrum', 'cati'], allowedChildCodes: ['mahal', 'koridor', 'ozel_alan'], isSystem: true, sortOrder: 21 },
  { code: 'villa', name: 'Villa', icon: 'home', description: 'Müstakil villa', allowedParentCodes: ['proje', 'etap', 'faz'], allowedChildCodes: ['bodrum', 'zemin', 'kat', 'cati', 'havuz', 'bahce'], isSystem: true, sortOrder: 22 },
  { code: 'havuz', name: 'Havuz', icon: 'waves', description: 'Yüzme / süs havuzu', allowedParentCodes: ['proje', 'etap', 'villa', 'peyzaj_alani'], allowedChildCodes: ['teknik_hacim', 'ozel_alan'], isSystem: true, sortOrder: 23 },
  { code: 'bahce', name: 'Bahçe', icon: 'trees', description: 'Bahçe alanı', allowedParentCodes: ['proje', 'etap', 'villa', 'peyzaj_alani'], allowedChildCodes: ['ozel_alan'], isSystem: true, sortOrder: 24 },
  { code: 'peyzaj_alani', name: 'Peyzaj Alanı', icon: 'leaf', description: 'Açık peyzaj / çevre düzenleme', allowedParentCodes: ['proje', 'etap', 'faz'], allowedChildCodes: ['havuz', 'bahce', 'ozel_alan'], isSystem: true, sortOrder: 25 },
  { code: 'yol_kesimi', name: 'Yol Kesimi', icon: 'route', description: 'Karayolu / saha yolu kesimi', allowedParentCodes: ['proje', 'etap', 'guzergah'], allowedChildCodes: ['km_araligi', 'kopru', 'altyapi_hatti', 'ozel_alan'], isSystem: true, sortOrder: 26 },
  { code: 'guzergah', name: 'Güzergâh', icon: 'map', description: 'Lineer proje güzergâhı', allowedParentCodes: ['proje', 'etap'], allowedChildCodes: ['yol_kesimi', 'km_araligi', 'kopru', 'altyapi_hatti'], isSystem: true, sortOrder: 27 },
  { code: 'km_araligi', name: 'Kilometre Aralığı', icon: 'milestone', description: 'KM 0+000 – KM 1+000 dilimi', allowedParentCodes: ['yol_kesimi', 'guzergah', 'altyapi_hatti'], allowedChildCodes: ['ozel_alan'], isSystem: true, sortOrder: 28 },
  { code: 'kopru', name: 'Köprü / Sanat Yapısı', icon: 'bridge', description: 'Köprü, viyadük, menfez', allowedParentCodes: ['proje', 'etap', 'yol_kesimi', 'guzergah'], allowedChildCodes: ['kopru_ayagi', 'tabliye', 'ozel_alan'], isSystem: true, sortOrder: 29 },
  { code: 'kopru_ayagi', name: 'Köprü Ayağı', icon: 'columns', description: 'Kenar / orta ayak (P1, P2...)', allowedParentCodes: ['kopru'], allowedChildCodes: ['ozel_alan'], isSystem: true, sortOrder: 30 },
  { code: 'tabliye', name: 'Tabliye', icon: 'minus', description: 'Köprü üst yapı tabliyesi', allowedParentCodes: ['kopru'], allowedChildCodes: ['ozel_alan'], isSystem: true, sortOrder: 31 },
  { code: 'altyapi_hatti', name: 'Altyapı Hattı', icon: 'git-branch', description: 'İçme suyu, kanalizasyon, yağmursuyu, enerji hattı', allowedParentCodes: ['proje', 'etap', 'guzergah', 'yol_kesimi'], allowedChildCodes: ['km_araligi', 'ozel_alan'], isSystem: true, sortOrder: 32 },
  { code: 'ozel_alan', name: 'Özel Yapı Alanı', icon: 'box', description: 'Müşteriye özel alt alan', allowedParentCodes: ['*'], allowedChildCodes: ['*'], isSystem: true, sortOrder: 33 },
];

export const DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE: MahalTemplateItem[] = [
  { code: 'SLN', name: 'Salon', mahal_type: 'yasam', area_m2: 28, floor_height_m: 2.9 },
  { code: 'MTF', name: 'Mutfak', mahal_type: 'islak_hacim', area_m2: 12, floor_height_m: 2.9 },
  { code: 'BNY', name: 'Banyo', mahal_type: 'islak_hacim', area_m2: 6, floor_height_m: 2.7 },
  { code: 'YO1', name: 'Yatak Odası 1', mahal_type: 'oda', area_m2: 16, floor_height_m: 2.9 },
  { code: 'YO2', name: 'Yatak Odası 2', mahal_type: 'oda', area_m2: 12, floor_height_m: 2.9 },
  { code: 'ANT', name: 'Antre', mahal_type: 'sirkulasyon', area_m2: 7, floor_height_m: 2.7 },
  { code: 'BLK', name: 'Balkon', mahal_type: 'dis_alan', area_m2: 5, floor_height_m: 2.9 },
];

/** 14 Hazır Proje Türü + Boş Proje Şablonu */
export const DEFAULT_PROJECT_TEMPLATES: ProjectTemplateDef[] = [
  { code: 'konut_toplu', name: 'Konut ve Toplu Konut', sector: 'konut', description: 'Çok bloklu, bodrum + zemin + normal kat + daire + mahal şablonlu toplu konut.', suggestedBlocks: [{ blockName: 'A Blok', blockCode: 'A', basementCount: 2, hasGroundFloor: true, normalFloorCount: 8, hasRoofFloor: true, unitsPerFloor: 4, mahalTemplate: DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE }], defaultCategoryCodes: ['hafriyat', 'temel', 'betonarme', 'duvar', 'siva', 'sap', 'seramik', 'parke', 'boya', 'elektrik', 'mekanik'] },
  { code: 'tek_blok_konut', name: 'Tek Blok Konut', sector: 'konut', description: 'Tek blok apartman projesi.', suggestedBlocks: [{ blockName: 'Ana Blok', blockCode: 'A', basementCount: 1, hasGroundFloor: true, normalFloorCount: 5, hasRoofFloor: true, unitsPerFloor: 2, mahalTemplate: DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE }], defaultCategoryCodes: ['temel', 'betonarme', 'duvar', 'siva', 'boya', 'elektrik', 'mekanik'] },
  { code: 'cok_bloklu_konut', name: 'Çok Bloklu Konut', sector: 'konut', description: 'Farklı kat yüksekliklerine sahip çoklu konut blokları.', suggestedBlocks: [{ blockName: 'A Blok', blockCode: 'A', basementCount: 2, hasGroundFloor: true, normalFloorCount: 8, hasRoofFloor: true, unitsPerFloor: 4 }, { blockName: 'B Blok', blockCode: 'B', basementCount: 1, hasGroundFloor: true, normalFloorCount: 5, unitsPerFloor: 2 }], defaultCategoryCodes: ['hafriyat', 'temel', 'betonarme', 'cephe', 'peyzaj'] },
  { code: 'villa_mustakil', name: 'Villa ve Müstakil Konut', sector: 'konut', description: 'Müstakil villalar, havuz ve bahçe alanları.', suggestedBlocks: [{ blockName: 'Villa 1', blockCode: 'V1', basementCount: 1, hasGroundFloor: true, normalFloorCount: 2, hasRoofFloor: true, unitsPerFloor: 1 }], defaultCategoryCodes: ['temel', 'betonarme', 'su_yalitimi', 'cephe', 'peyzaj'] },
  { code: 'ticari_bina', name: 'Ticari Bina', sector: 'ticari', description: 'Mağaza, asma kat ve ticari hacimli yapı.', suggestedBlocks: [{ blockName: 'Ticari Blok', blockCode: 'T1', basementCount: 2, hasGroundFloor: true, hasMezzanine: true, normalFloorCount: 4, unitsPerFloor: 4 }], defaultCategoryCodes: ['betonarme', 'cephe', 'dograma', 'hvac', 'yangin'] },
  { code: 'ofis', name: 'Ofis Projesi', sector: 'ticari', description: 'Çok katlı plaza / ofis kulesi.', suggestedBlocks: [{ blockName: 'Ofis Kulesi', blockCode: 'K1', basementCount: 3, hasGroundFloor: true, hasTechnicalFloor: true, normalFloorCount: 12, unitsPerFloor: 6 }], defaultCategoryCodes: ['betonarme', 'cephe', 'asma_tavan', 'hvac', 'asansor', 'otomasyon'] },
  { code: 'avm', name: 'AVM (Alışveriş Merkezi)', sector: 'ticari', description: 'Geniş ortak alan, mağaza ve otopark katlı AVM.', suggestedBlocks: [{ blockName: 'AVM Ana Bina', blockCode: 'AVM', basementCount: 3, hasGroundFloor: true, normalFloorCount: 3, hasTechnicalFloor: true, unitsPerFloor: 12 }], defaultCategoryCodes: ['betonarme', 'celik', 'hvac', 'yangin', 'asansor', 'otomasyon'] },
  { code: 'otel', name: 'Otel', sector: 'turizm', description: 'Oda katları, lobi, spa ve teknik hacimler.', suggestedBlocks: [{ blockName: 'Otel Bloğu', blockCode: 'O1', basementCount: 2, hasGroundFloor: true, hasMezzanine: true, normalFloorCount: 7, hasTechnicalFloor: true, unitsPerFloor: 10 }], defaultCategoryCodes: ['betonarme', 'alcipan', 'seramik', 'hvac', 'yangin', 'asansor'] },
  { code: 'hastane', name: 'Hastane', sector: 'saglik', description: 'Poliklinik, ameliyathane, servis ve teknik katlı sağlık yapısı.', suggestedBlocks: [{ blockName: 'Hastane A Blok', blockCode: 'HA', basementCount: 2, hasGroundFloor: true, hasTechnicalFloor: true, normalFloorCount: 6, unitsPerFloor: 8 }], defaultCategoryCodes: ['betonarme', 'hvac', 'elektrik', 'yangin', 'otomasyon', 'test_devreye_alma'] },
  { code: 'fabrika_endustriyel', name: 'Fabrika ve Endüstriyel Tesis', sector: 'endustriyel', description: 'Çelik hol, idari bina ve makine montaj alanları.', suggestedBlocks: [{ blockName: 'Üretim Holü', blockCode: 'H1', basementCount: 0, hasGroundFloor: true, hasMezzanine: true, normalFloorCount: 0, unitsPerFloor: 2 }], defaultCategoryCodes: ['hafriyat', 'temel', 'celik', 'cephe', 'makine_montaji', 'otomasyon'] },
  { code: 'yol', name: 'Yol Projesi', sector: 'altyapi', description: 'Güzergâh ve kilometre aralığı bazlı yol projesi.', suggestedBlocks: [], defaultCategoryCodes: ['hafriyat', 'yol', 'altyapi', 'cevre_duzenleme'] },
  { code: 'altyapi', name: 'Altyapı Projesi', sector: 'altyapi', description: 'İçme suyu, kanalizasyon, yağmursuyu ve enerji hatları.', suggestedBlocks: [], defaultCategoryCodes: ['hafriyat', 'altyapi', 'temiz_su', 'pis_su', 'test_devreye_alma'] },
  { code: 'kopru_sanat', name: 'Köprü ve Sanat Yapıları', sector: 'altyapi', description: 'Köprü ayakları, tabliye ve yaklaşım dolgu yapısı.', suggestedBlocks: [], defaultCategoryCodes: ['hafriyat', 'temel', 'betonarme', 'celik', 'su_yalitimi'] },
  { code: 'ozel_proje', name: 'Özel Proje', sector: 'ozel', description: 'Serbest tanımlanabilir karma yapı modeli.', suggestedBlocks: [], defaultCategoryCodes: ['hafriyat', 'betonarme', 'elektrik', 'mekanik'] },
  { code: 'bos_proje', name: 'Boş Proje (Sıfırdan Modelle)', sector: 'bos', description: 'Hiçbir varsayılan düğüm eklemeden sıfırdan yapı ağacı kur.', suggestedBlocks: [], defaultCategoryCodes: [] },
];

let _uidSeq = 1;
function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${(_uidSeq++).toString(36)}`;
}

/** Müşteriye özel yapı türü oluşturur */
export function createCustomNodeType(input: {
  code: string;
  name: string;
  icon?: string;
  description?: string;
  allowedParentCodes?: string[];
  allowedChildCodes?: string[];
}): StructureNodeTypeDef {
  const cleanCode = input.code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_');
  if (!cleanCode || !input.name.trim()) {
    throw new Error('Özel yapı türü için kod ve isim zorunludur.');
  }
  return {
    code: cleanCode,
    name: input.name.trim(),
    icon: input.icon || 'box',
    description: input.description || '',
    allowedParentCodes: input.allowedParentCodes ?? ['*'],
    allowedChildCodes: input.allowedChildCodes ?? ['*'],
    isSystem: false,
    sortOrder: 99,
  };
}

/** Döngüsel parent ilişkisi kontrolü */
export function detectStructureCycle(
  nodes: Pick<StructureNode, 'id' | 'parent_id'>[],
  nodeId: string,
  newParentId: string | null
): boolean {
  if (!newParentId) return false;
  if (nodeId === newParentId) return true;
  const parentMap = new Map<string, string | null>();
  for (const n of nodes) parentMap.set(n.id, n.parent_id);
  let curr: string | null | undefined = newParentId;
  let guard = 0;
  while (curr) {
    if (curr === nodeId) return true;
    curr = parentMap.get(curr);
    if (++guard > 128) return true;
  }
  return false;
}

/** Düz düğüm listesini sınırsız derinlikte ağaca çevirir */
export function buildStructureTree(nodes: StructureNode[]): StructureTreeNode[] {
  const active = nodes.filter((n) => n.status === 'active');
  const byParent = new Map<string | null, StructureNode[]>();
  for (const n of active) {
    const key = n.parent_id ?? null;
    const arr = byParent.get(key) ?? [];
    arr.push(n);
    byParent.set(key, arr);
  }
  const build = (parentId: string | null, depth: number, pathCodes: string[]): StructureTreeNode[] => {
    const list = (byParent.get(parentId) ?? []).slice().sort((a, b) => a.sort_order - b.sort_order);
    return list.map((n) => {
      const nextPath = [...pathCodes, n.code];
      return {
        ...n,
        depth,
        pathCodes: nextPath,
        children: build(n.id, depth + 1, nextPath),
      };
    });
  };
  return build(null, 0, []);
}

/** Bağımsız Blok + Kat + Bağımsız Bölüm + Mahal üreteci (B2, B1, Z, Asma, 1..N, Teknik, Çatı) */
export function generateBlockStructure(input: {
  companyId: string;
  projectId: string;
  parentId: string | null;
  block: BlockGeneratorInput;
  sortOrder?: number;
}): StructureNode[] {
  const { companyId, projectId, parentId, block } = input;
  const created: StructureNode[] = [];
  const blockId = makeLocalId('blk');

  created.push({
    id: blockId,
    company_id: companyId,
    project_id: projectId,
    parent_id: parentId,
    node_type_code: 'blok',
    name: block.blockName.trim(),
    code: block.blockCode.trim().toUpperCase(),
    sort_order: input.sortOrder ?? 1,
    metadata: {
      basementCount: block.basementCount,
      normalFloorCount: block.normalFloorCount,
      hasGroundFloor: block.hasGroundFloor,
    },
    status: 'active',
    version: 1,
  });

  const floors: Array<{ typeCode: string; code: string; name: string; floorNumberForUnits: number | null }> = [];

  // Bodrumlar: B2, B1 (en derinden yukarı)
  for (let b = block.basementCount; b >= 1; b--) {
    floors.push({
      typeCode: 'bodrum',
      code: `B${b}`,
      name: block.floorNamingStyle === 'TURKCE' ? `${b}. Bodrum Kat` : `B${b}`,
      floorNumberForUnits: null,
    });
  }
  if (block.hasGroundFloor) {
    floors.push({
      typeCode: 'zemin',
      code: 'Z',
      name: block.floorNamingStyle === 'TURKCE' ? 'Zemin Kat' : 'Z',
      floorNumberForUnits: 0,
    });
  }
  if (block.hasMezzanine) {
    floors.push({
      typeCode: 'asma_kat',
      code: 'ASMA',
      name: 'Asma Kat',
      floorNumberForUnits: null,
    });
  }
  for (let f = 1; f <= block.normalFloorCount; f++) {
    floors.push({
      typeCode: 'kat',
      code: `K${f}`,
      name: `${f}. Kat`,
      floorNumberForUnits: f,
    });
  }
  if (block.hasTechnicalFloor) {
    floors.push({
      typeCode: 'teknik_kat',
      code: 'TEK',
      name: 'Teknik Kat',
      floorNumberForUnits: null,
    });
  }
  if (block.hasRoofFloor) {
    floors.push({
      typeCode: 'cati',
      code: 'CATI',
      name: 'Çatı Katı',
      floorNumberForUnits: null,
    });
  }

  let floorOrder = 1;
  for (const fl of floors) {
    const floorId = makeLocalId('flr');
    created.push({
      id: floorId,
      company_id: companyId,
      project_id: projectId,
      parent_id: blockId,
      node_type_code: fl.typeCode,
      name: fl.name,
      code: fl.code,
      sort_order: floorOrder++,
      metadata: {},
      status: 'active',
      version: 1,
    });

    // Ortak alanlar (bağımsız bölüm olmadan)
    if (block.commonAreasPerFloor?.length) {
      let cOrd = 1;
      for (const ca of block.commonAreasPerFloor) {
        created.push({
          id: makeLocalId('ca'),
          company_id: companyId,
          project_id: projectId,
          parent_id: floorId,
          node_type_code: 'ortak_alan',
          name: ca.name,
          code: ca.code,
          sort_order: cOrd++,
          metadata: { area_m2: ca.area_m2, mahal_type: ca.mahal_type },
          status: 'active',
          version: 1,
        });
      }
    }

    // Bağımsız bölümler (Daire / Ofis vb.)
    const unitsCount = fl.floorNumberForUnits !== null ? Number(block.unitsPerFloor ?? 0) : 0;
    const prefix = block.unitPrefix || 'Daire';
    for (let u = 1; u <= unitsCount; u++) {
      const unitNo = fl.floorNumberForUnits === 0 ? `Z${String(u).padStart(2, '0')}` : `${fl.floorNumberForUnits}${String(u).padStart(2, '0')}`;
      const unitId = makeLocalId('unt');
      created.push({
        id: unitId,
        company_id: companyId,
        project_id: projectId,
        parent_id: floorId,
        node_type_code: 'daire',
        name: `${prefix} ${unitNo}`,
        code: `D${unitNo}`,
        sort_order: u,
        metadata: {},
        status: 'active',
        version: 1,
      });

      if (block.mahalTemplate?.length) {
        let mOrd = 1;
        for (const m of block.mahalTemplate) {
          created.push({
            id: makeLocalId('mhl'),
            company_id: companyId,
            project_id: projectId,
            parent_id: unitId,
            node_type_code: 'mahal',
            name: m.name,
            code: m.code,
            sort_order: mOrd++,
            metadata: {
              area_m2: m.area_m2,
              floor_height_m: m.floor_height_m,
              mahal_type: m.mahal_type,
            },
            status: 'active',
            version: 1,
          });
        }
      }
    }
  }

  return created;
}

/** Toplu çoğaltma: Blok, kat, bağımsız bölüm veya mahal alt ağacını çakışmasız kopyalar */
export function cloneStructureSubtree(input: {
  allNodes: StructureNode[];
  sourceNodeId: string;
  targetParentId: string | null;
  newRootName: string;
  newRootCode: string;
  copyWorkMappings?: boolean;
  copyProgressHistory?: boolean;
}): {
  clonedNodes: StructureNode[];
  idMap: Record<string, string>;
  copyOptionsApplied: { workMappings: boolean; progressHistory: boolean };
} {
  const sourceRoot = input.allNodes.find((n) => n.id === input.sourceNodeId && n.status === 'active');
  if (!sourceRoot) throw new Error('Kopyalanacak kaynak yapı öğesi bulunamadı.');

  // Aynı parent altında kod çakışmasını önle
  const existingSiblingCodes = new Set(
    input.allNodes
      .filter((n) => n.status === 'active' && n.parent_id === input.targetParentId)
      .map((n) => n.code.toUpperCase())
  );
  let safeCode = input.newRootCode.trim().toUpperCase();
  let suffix = 2;
  while (existingSiblingCodes.has(safeCode)) {
    safeCode = `${input.newRootCode.trim().toUpperCase()}_${suffix++}`;
  }

  const childrenMap = new Map<string, StructureNode[]>();
  for (const n of input.allNodes) {
    if (n.status !== 'active' || !n.parent_id) continue;
    const arr = childrenMap.get(n.parent_id) ?? [];
    arr.push(n);
    childrenMap.set(n.parent_id, arr);
  }

  const clonedNodes: StructureNode[] = [];
  const idMap: Record<string, string> = {};

  const walk = (orig: StructureNode, mappedParentId: string | null, isRoot: boolean) => {
    const newId = makeLocalId('cln');
    idMap[orig.id] = newId;
    clonedNodes.push({
      ...orig,
      id: newId,
      parent_id: mappedParentId,
      name: isRoot ? input.newRootName.trim() : orig.name,
      code: isRoot ? safeCode : orig.code,
      metadata: { ...orig.metadata },
      version: 1,
    });
    for (const ch of childrenMap.get(orig.id) ?? []) {
      walk(ch, newId, false);
    }
  };

  walk(sourceRoot, input.targetParentId, true);

  return {
    clonedNodes,
    idMap,
    copyOptionsApplied: {
      workMappings: Boolean(input.copyWorkMappings),
      // Varsayılan olarak gerçekleşme geçmişi ASLA otomatik kopyalanmaz
      progressHistory: Boolean(input.copyProgressHistory),
    },
  };
}

/** Güvenli silme kontrolü: Bağlı imalat/gerçekleşme/fotoğraf varsa doğrudan silmeyi engeller */
export function evaluateNodeDeleteSafety(input: {
  nodeId: string;
  allNodes: StructureNode[];
  linkedLocationCount: number;
  linkedProgressCount: number;
  linkedPhotoCount: number;
  linkedSubcontractorCount: number;
}): {
  canHardDelete: boolean;
  descendantCount: number;
  reasons: string[];
  recommendedActions: Array<'iptal' | 'arsivle' | 'baska_alana_tasi' | 'yetkili_duzeltme'>;
} {
  // Alt düğüm sayısı
  const stack = [input.nodeId];
  let descendantCount = 0;
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const n of input.allNodes) {
      if (n.parent_id === curr && n.status === 'active') {
        descendantCount++;
        stack.push(n.id);
      }
    }
  }

  const reasons: string[] = [];
  if (descendantCount > 0) reasons.push(`${descendantCount} adet alt yapı öğesi bağlı.`);
  if (input.linkedLocationCount > 0) reasons.push(`${input.linkedLocationCount} adet imalat paketi eşleştirmesi var.`);
  if (input.linkedProgressCount > 0) reasons.push(`${input.linkedProgressCount} adet gerçekleşme/metraj kaydı var.`);
  if (input.linkedPhotoCount > 0) reasons.push(`${input.linkedPhotoCount} adet saha fotoğrafı bağlı.`);
  if (input.linkedSubcontractorCount > 0) reasons.push(`${input.linkedSubcontractorCount} adet taşeron ataması var.`);

  return {
    canHardDelete: reasons.length === 0,
    descendantCount,
    reasons,
    recommendedActions: reasons.length > 0 ? ['iptal', 'arsivle', 'baska_alana_tasi', 'yetkili_duzeltme'] : [],
  };
}

/** Excel/TSV toplu yapı içe aktarım ayrıştırıcısı (ParentCode \t TypeCode \t Code \t Name \t AreaM2) */
export function parseStructureTsv(
  tsvText: string,
  companyId: string,
  projectId: string
): { nodes: StructureNode[]; errors: string[] } {
  const lines = tsvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const nodes: StructureNode[] = [];
  const errors: string[] = [];
  const codeToId = new Map<string, string>();

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(/\t|;/).map((c) => c.trim());
    if (i === 0 && /parent|ust_kod|kod/i.test(cols[0] || '')) continue;
    const [parentCode, typeCode, code, name, areaRaw] = cols;
    if (!code || !name) {
      errors.push(`Satır ${i + 1}: Kod ve Ad zorunludur.`);
      continue;
    }
    const parentId = parentCode && parentCode !== '-' ? codeToId.get(parentCode.toUpperCase()) ?? null : null;
    const id = makeLocalId('tsv');
    codeToId.set(code.toUpperCase(), id);
    nodes.push({
      id,
      company_id: companyId,
      project_id: projectId,
      parent_id: parentId,
      node_type_code: typeCode || 'ozel_alan',
      code: code.toUpperCase(),
      name,
      sort_order: i + 1,
      metadata: areaRaw ? { area_m2: Number(areaRaw.replace(',', '.')) || 0 } : {},
      status: 'active',
      version: 1,
    });
  }
  return { nodes, errors };
}

export function exportStructureTsv(nodes: StructureNode[]): string {
  const idToCode = new Map<string, string>();
  for (const n of nodes) idToCode.set(n.id, n.code);
  const header = 'UST_KOD\tYAPI_TURU\tKOD\tAD\tALAN_M2';
  const rows = nodes
    .filter((n) => n.status === 'active')
    .map((n) => `${n.parent_id ? idToCode.get(n.parent_id) || '-' : '-'}\t${n.node_type_code}\t${n.code}\t${n.name}\t${n.metadata.area_m2 ?? ''}`);
  return [header, ...rows].join('\n');
}
