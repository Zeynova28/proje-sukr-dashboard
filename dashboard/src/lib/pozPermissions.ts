// RAUMOPS ERP — Poz Yönetimi Yetki Matrisi (Bölüm 9) ve Abonelik Kapısı

export type PozRole =
  | 'okuyucu'
  | 'teknik_personel'
  | 'maliyet_uzmani'
  | 'yetkili_mudur'
  | 'sirket_yoneticisi';

export type PozPermissionKey =
  | 'poz:view'
  | 'poz:create_custom'
  | 'poz:publish_company'
  | 'poz:import_staging'
  | 'poz:approve_import'
  | 'poz:approve_mapping'
  | 'poz:manage_sources'
  | 'poz:archive';

export const POZ_ROLE_PERMISSIONS: Record<PozRole, Record<PozPermissionKey, boolean>> = {
  okuyucu: {
    'poz:view': true,
    'poz:create_custom': false,
    'poz:publish_company': false,
    'poz:import_staging': false,
    'poz:approve_import': false,
    'poz:approve_mapping': false,
    'poz:manage_sources': false,
    'poz:archive': false,
  },
  teknik_personel: {
    'poz:view': true,
    'poz:create_custom': true,
    'poz:publish_company': false,
    'poz:import_staging': true,
    'poz:approve_import': false,
    'poz:approve_mapping': false,
    'poz:manage_sources': false,
    'poz:archive': false,
  },
  maliyet_uzmani: {
    'poz:view': true,
    'poz:create_custom': true,
    'poz:publish_company': true,
    'poz:import_staging': true,
    'poz:approve_import': false,
    'poz:approve_mapping': true,
    'poz:manage_sources': false,
    'poz:archive': true,
  },
  yetkili_mudur: {
    'poz:view': true,
    'poz:create_custom': true,
    'poz:publish_company': true,
    'poz:import_staging': true,
    'poz:approve_import': true,
    'poz:approve_mapping': true,
    'poz:manage_sources': false,
    'poz:archive': true,
  },
  sirket_yoneticisi: {
    'poz:view': true,
    'poz:create_custom': true,
    'poz:publish_company': true,
    'poz:import_staging': true,
    'poz:approve_import': true,
    'poz:approve_mapping': true,
    'poz:manage_sources': true,
    'poz:archive': true,
  },
};

export interface ProfileLike {
  role?: string | null;
  customer_role?: string | null;
  plan?: string | null;
  plan_status?: string | null;
}

/** RaumOps profiles rol alanlarını Poz Yönetimi rolüne eşler */
export function resolvePozRole(profile: ProfileLike | null | undefined): PozRole {
  if (!profile) return 'okuyucu';
  if (profile.role === 'admin') return 'sirket_yoneticisi';
  switch (profile.customer_role) {
    case 'muteahhit':
      return 'yetkili_mudur';
    case 'maliyet':
    case 'butce':
      return 'maliyet_uzmani';
    case 'sef':
    case 'teknik':
      return 'teknik_personel';
    default:
      return 'okuyucu';
  }
}

export function hasPozSubscriptionAccess(profile: ProfileLike | null | undefined): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  return Boolean(profile.plan && profile.plan !== 'free' && profile.plan_status === 'active');
}

export function canPerformPozAction(
  profile: ProfileLike | null | undefined,
  permission: PozPermissionKey
): boolean {
  if (!hasPozSubscriptionAccess(profile)) return false;
  const role = resolvePozRole(profile);
  return POZ_ROLE_PERMISSIONS[role][permission];
}

export function requirePozPermission(
  profile: ProfileLike | null | undefined,
  permission: PozPermissionKey
): { allowed: true; role: PozRole } | { allowed: false; status: 403; reason: string; role: PozRole } {
  const role = resolvePozRole(profile);
  if (!hasPozSubscriptionAccess(profile)) {
    return {
      allowed: false,
      status: 403,
      role,
      reason: 'Poz Yönetimi yalnızca aktif ücretli abonelik planında kullanılabilir.',
    };
  }
  if (!POZ_ROLE_PERMISSIONS[role][permission]) {
    return {
      allowed: false,
      status: 403,
      role,
      reason: `Yetkisiz işlem: "${role}" rolünün "${permission}" izni bulunmamaktadır.`,
    };
  }
  return { allowed: true, role };
}
