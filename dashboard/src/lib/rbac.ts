// ============================================================================
// RAUMOPS ERP — MERKEZİ ROL & YETKİ MOTORU (ADIM 4)
// Varsayılan red (default-deny), en az yetki, 9 rol × 11 kaynak × 6 işlem.
// ============================================================================

export type UnifiedRole =
  | 'sistem_yoneticisi'
  | 'patron'
  | 'proje_muduru'
  | 'saha_muhendisi'
  | 'hakedis_sorumlusu'
  | 'muhasebe'
  | 'satin_alma'
  | 'taseron'
  | 'izleyici';

export type RbacResource =
  | 'project_party'
  | 'contract'
  | 'position'
  | 'metraj'
  | 'green_book'
  | 'hakedis'
  | 'finance_invoice'
  | 'procurement_stock'
  | 'field_diary_hse'
  | 'user_role_param'
  | 'audit_log';

export type RbacAction = 'view' | 'create' | 'update' | 'approve' | 'cancel' | 'export';

export interface PermissionRule {
  allowed: boolean;
  ownOnly?: boolean;
  projectScoped?: boolean;
}

export const ALL_ROLES: { key: UnifiedRole; label: string; desc: string }[] = [
  { key: 'sistem_yoneticisi', label: 'Sistem Yöneticisi', desc: 'Tüm sistem, rol, yetki ve şirket ayarları' },
  { key: 'patron', label: 'Patron / Üst Yönetim', desc: 'Tüm projelerde onay, iptal ve yönetim raporları' },
  { key: 'proje_muduru', label: 'Proje Müdürü', desc: 'Atandığı projelerde teknik onay ve saha yönetimi' },
  { key: 'saha_muhendisi', label: 'Saha Mühendisi', desc: 'Metraj, ataşman, günlük, puantaj ve İSG girişi' },
  { key: 'hakedis_sorumlusu', label: 'Hakediş Sorumlusu', desc: 'Sözleşme, poz, yeşil defter ve hakediş hazırlama' },
  { key: 'muhasebe', label: 'Muhasebe / Finans', desc: 'Tahakkuk, fatura, tahsilat, kur ve vergi parametreleri' },
  { key: 'satin_alma', label: 'Satın Alma', desc: 'Talep, teklif, sipariş, tedarikçi ve depo stok' },
  { key: 'taseron', label: 'Taşeron', desc: 'Yalnızca kendi firma/sözleşme kayıtları ve taslak metraj' },
  { key: 'izleyici', label: 'İzleyici', desc: 'Salt okunur görüntüleme, değişiklik yetkisi yok' },
];

export const ALL_RESOURCES: { key: RbacResource; label: string }[] = [
  { key: 'project_party', label: 'Proje & Firma / Cari' },
  { key: 'contract', label: 'Sözleşme & Ek Protokol' },
  { key: 'position', label: 'Poz Kütüphanesi & Analiz' },
  { key: 'metraj', label: 'Metraj & Ataşman' },
  { key: 'green_book', label: 'Yeşil Defter' },
  { key: 'hakedis', label: 'Hakediş & Kesin Hesap' },
  { key: 'finance_invoice', label: 'Fatura, Tahsilat & Kur' },
  { key: 'procurement_stock', label: 'Satın Alma & Stok' },
  { key: 'field_diary_hse', label: 'Günlük, Puantaj, İSG/Dosya' },
  { key: 'user_role_param', label: 'Kullanıcı, Rol & Parametre' },
  { key: 'audit_log', label: 'İşlem Geçmişi (Audit)' },
];

export const ALL_ACTIONS: { key: RbacAction; label: string; short: string }[] = [
  { key: 'view', label: 'Gör', short: 'G' },
  { key: 'create', label: 'Ekle', short: 'E' },
  { key: 'update', label: 'Düzenle', short: 'D' },
  { key: 'approve', label: 'Onayla', short: 'O' },
  { key: 'cancel', label: 'İptal', short: 'İ' },
  { key: 'export', label: 'Dışa Aktar', short: 'X' },
];

const allow = (actions: RbacAction[], opts?: { ownOnly?: boolean; projectScoped?: boolean }): Partial<Record<RbacAction, PermissionRule>> => {
  const out: Partial<Record<RbacAction, PermissionRule>> = {};
  for (const a of actions) out[a] = { allowed: true, ...opts };
  return out;
};

const ALL_6: RbacAction[] = ['view', 'create', 'update', 'approve', 'cancel', 'export'];

export const DEFAULT_RBAC_MATRIX: Record<UnifiedRole, Partial<Record<RbacResource, Partial<Record<RbacAction, PermissionRule>>>>> = {
  sistem_yoneticisi: {
    project_party: allow(ALL_6),
    contract: allow(ALL_6),
    position: allow(ALL_6),
    metraj: allow(ALL_6),
    green_book: allow(ALL_6),
    hakedis: allow(ALL_6),
    finance_invoice: allow(ALL_6),
    procurement_stock: allow(ALL_6),
    field_diary_hse: allow(ALL_6),
    user_role_param: allow(ALL_6),
    audit_log: allow(['view', 'export']),
  },
  patron: {
    project_party: allow(['view', 'approve', 'export']),
    contract: allow(['view', 'approve', 'cancel', 'export']),
    position: allow(['view', 'approve', 'export']),
    metraj: allow(['view', 'export']),
    green_book: allow(['view', 'approve', 'export']),
    hakedis: allow(['view', 'approve', 'cancel', 'export']),
    finance_invoice: allow(['view', 'approve', 'cancel', 'export']),
    procurement_stock: allow(['view', 'approve', 'cancel', 'export']),
    field_diary_hse: allow(['view', 'export']),
    user_role_param: allow(['view', 'export']),
    audit_log: allow(['view', 'export']),
  },
  proje_muduru: {
    project_party: allow(['view', 'create', 'update', 'export'], { projectScoped: true }),
    contract: allow(['view', 'create', 'update', 'approve', 'export'], { projectScoped: true }),
    position: allow(['view', 'create', 'update', 'approve', 'export']),
    metraj: allow(ALL_6, { projectScoped: true }),
    green_book: allow(['view', 'approve', 'cancel', 'export'], { projectScoped: true }),
    hakedis: allow(['view', 'approve', 'export'], { projectScoped: true }),
    finance_invoice: allow(['view', 'export'], { projectScoped: true }),
    procurement_stock: allow(['view', 'create', 'approve', 'export'], { projectScoped: true }),
    field_diary_hse: allow(ALL_6, { projectScoped: true }),
    user_role_param: allow(['view'], { projectScoped: true }),
    audit_log: allow(['view'], { projectScoped: true }),
  },
  saha_muhendisi: {
    project_party: allow(['view'], { projectScoped: true }),
    contract: allow(['view'], { projectScoped: true }),
    position: allow(['view']),
    metraj: allow(['view', 'create', 'update', 'export'], { projectScoped: true }),
    green_book: allow(['view'], { projectScoped: true }),
    procurement_stock: allow(['view', 'create'], { projectScoped: true }),
    field_diary_hse: allow(['view', 'create', 'update', 'export'], { projectScoped: true }),
  },
  hakedis_sorumlusu: {
    project_party: allow(['view', 'create', 'update', 'export']),
    contract: allow(['view', 'create', 'update', 'export']),
    position: allow(['view', 'create', 'update', 'approve', 'export']),
    metraj: allow(['view', 'create', 'update', 'export']),
    green_book: allow(['view', 'create', 'update', 'export']),
    hakedis: allow(['view', 'create', 'update', 'export']),
    finance_invoice: allow(['view', 'export']),
    procurement_stock: allow(['view']),
    field_diary_hse: allow(['view', 'export']),
  },
  muhasebe: {
    project_party: allow(['view', 'create', 'update', 'export']),
    contract: allow(['view', 'export']),
    position: allow(['view', 'export']),
    metraj: allow(['view', 'export']),
    green_book: allow(['view', 'export']),
    hakedis: allow(['view', 'approve', 'cancel', 'export']),
    finance_invoice: allow(ALL_6),
    procurement_stock: allow(['view', 'export']),
    field_diary_hse: allow(['view', 'export']),
    user_role_param: allow(['view', 'create', 'update']),
    audit_log: allow(['view']),
  },
  satin_alma: {
    project_party: allow(['view', 'create', 'update', 'export']),
    contract: allow(['view', 'export']),
    position: allow(['view', 'export']),
    finance_invoice: allow(['view']),
    procurement_stock: allow(ALL_6),
    field_diary_hse: allow(['view']),
  },
  taseron: {
    project_party: allow(['view'], { ownOnly: true }),
    contract: allow(['view', 'export'], { ownOnly: true }),
    position: allow(['view'], { ownOnly: true }),
    metraj: allow(['view', 'create', 'update'], { ownOnly: true }),
    green_book: allow(['view'], { ownOnly: true }),
    hakedis: allow(['view', 'export'], { ownOnly: true }),
    finance_invoice: allow(['view', 'export'], { ownOnly: true }),
    field_diary_hse: allow(['view', 'create'], { ownOnly: true }),
  },
  izleyici: {
    project_party: allow(['view']),
    contract: allow(['view']),
    position: allow(['view']),
    metraj: allow(['view']),
    green_book: allow(['view']),
    hakedis: allow(['view']),
    finance_invoice: allow(['view']),
    procurement_stock: allow(['view']),
    field_diary_hse: allow(['view']),
  },
};

export interface RoleOverride {
  role_key: UnifiedRole;
  resource_key: RbacResource;
  action_key: RbacAction;
  allowed: boolean;
  own_only?: boolean;
}

/** Eski profiles/company_members rollerini 9 birleşik role taşır (varsayılan: izleyici) */
export function resolveUnifiedRole(input: {
  unified_role?: string | null;
  company_role?: string | null;
  role?: string | null;
  customer_role?: string | null;
} | null | undefined): UnifiedRole {
  if (!input) return 'izleyici';
  const valid = new Set<string>(ALL_ROLES.map((r) => r.key));
  if (input.unified_role && valid.has(input.unified_role)) return input.unified_role as UnifiedRole;
  if (input.company_role && valid.has(input.company_role)) return input.company_role as UnifiedRole;
  if (input.role === 'admin' || input.company_role === 'sirket_yoneticisi') return 'sistem_yoneticisi';
  if (input.customer_role === 'muteahhit' || input.company_role === 'yetkili_mudur') return 'patron';
  if (input.customer_role === 'sef') return 'proje_muduru';
  if (input.company_role === 'maliyet_uzmani') return 'hakedis_sorumlusu';
  if (input.customer_role === 'isci' || input.company_role === 'teknik_personel') return 'saha_muhendisi';
  return 'izleyici';
}

export interface AccessContext {
  userId: string;
  role: UnifiedRole;
  isActive: boolean;
  companyId: string | null;
  assignedProjectIds?: string[];
  partyId?: string | null;
  targetCompanyId?: string | null;
  targetProjectId?: string | null;
  targetPartyId?: string | null;
  overrides?: RoleOverride[];
}

export interface AccessDecision {
  allowed: boolean;
  reason?: string;
  ownOnly?: boolean;
}

/** Varsayılan red (default-deny) merkezi yetki kararı */
export function checkAccess(
  ctx: AccessContext,
  resource: RbacResource,
  action: RbacAction
): AccessDecision {
  if (!ctx.isActive) {
    return { allowed: false, reason: 'Kullanıcı hesabı pasif durumda.' };
  }

  // Firma izolasyonu (sistem_yoneticisi dahil şirket sınırı korunur)
  if (ctx.companyId && ctx.targetCompanyId && ctx.companyId !== ctx.targetCompanyId) {
    return { allowed: false, reason: 'Farklı şirketin kaydına erişim reddedildi.' };
  }

  // Proje izolasyonu (proje bazlı atama varsa)
  if (
    ctx.role !== 'sistem_yoneticisi' &&
    ctx.role !== 'patron' &&
    ctx.targetProjectId &&
    ctx.assignedProjectIds &&
    ctx.assignedProjectIds.length > 0 &&
    !ctx.assignedProjectIds.includes(ctx.targetProjectId)
  ) {
    return { allowed: false, reason: 'Bu projeye atanmamış kullanıcının erişimi reddedildi.' };
  }

  // Override kontrolü
  const override = ctx.overrides?.find(
    (o) => o.role_key === ctx.role && o.resource_key === resource && o.action_key === action
  );
  const rule = override
    ? { allowed: override.allowed, ownOnly: override.own_only }
    : DEFAULT_RBAC_MATRIX[ctx.role]?.[resource]?.[action];

  if (!rule || !rule.allowed) {
    return {
      allowed: false,
      reason: `Yetkisiz işlem: "${ctx.role}" rolünün "${resource}:${action}" izni yok.`,
    };
  }

  // Taşeron / ownOnly kayıt izolasyonu
  if (rule.ownOnly) {
    if (!ctx.partyId || (ctx.targetPartyId && ctx.targetPartyId !== ctx.partyId)) {
      return {
        allowed: false,
        reason: 'Taşeron kullanıcı yalnızca kendi firma/sözleşme kayıtlarına erişebilir.',
      };
    }
    return { allowed: true, ownOnly: true };
  }

  return { allowed: true };
}

/** Son aktif sistem yöneticisinin silinmesini/pasifleştirilmesini engeller */
export function assertNotLastAdmin(
  members: Array<{ userId: string; role: UnifiedRole; isActive: boolean }>,
  targetUserId: string,
  nextRole: UnifiedRole,
  nextIsActive: boolean
): { ok: true } | { ok: false; error: string } {
  const target = members.find((m) => m.userId === targetUserId);
  if (!target) return { ok: true };
  const wasActiveAdmin = target.role === 'sistem_yoneticisi' && target.isActive;
  const staysActiveAdmin = nextRole === 'sistem_yoneticisi' && nextIsActive;
  if (wasActiveAdmin && !staysActiveAdmin) {
    const otherActiveAdmins = members.filter(
      (m) => m.userId !== targetUserId && m.role === 'sistem_yoneticisi' && m.isActive
    );
    if (otherActiveAdmins.length === 0) {
      return { ok: false, error: 'Son aktif sistem yöneticisi silinemez veya pasifleştirilemez.' };
    }
  }
  return { ok: true };
}

const SENSITIVE_KEY_RE = /(password|passwd|secret|token|apikey|api_key|authorization|service_role|private_key)/i;

/** İşlem geçmişine yazılmadan önce parola ve sırları temizler */
export function redactSensitiveFields<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitiveFields(item)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      out[k] = redactSensitiveFields(v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}
