// ============================================================================
// RAUMOPS ERP — ORTAK ONAY ALTYAPISI VE İŞ TAKİBİ MOTORU (ADIM 4)
// Standart akış: taslak > onayda > onayli | iade | iptal
// İki aşamalı hakediş akışı:
//   1) Teknik Onay (proje_muduru / patron): taslak > teknik_onayda > teknik_onayli
//   2) Finansal Tahakkuk (muhasebe / patron): teknik_onayli > tahakkuk_edildi
// İade ve iptalde gerekçe zorunlu; kendi kaydını onaylama varsayılan kapalı.
// ============================================================================

export type ApprovalWorkflowType = 'standard' | 'hakedis_two_stage';

export type ApprovalStatus =
  | 'taslak'
  | 'onayda'
  | 'onayli'
  | 'teknik_onayda'
  | 'teknik_onayli'
  | 'tahakkuk_edildi'
  | 'iade'
  | 'iptal';

export interface ApprovalRecord {
  id: string;
  companyId: string;
  projectId?: string | null;
  workflowType?: ApprovalWorkflowType;
  entityType: string;
  entityId: string;
  title: string;
  status: ApprovalStatus;
  createdBy: string;
  assignedTo?: string | null;
  assignedRole?: string;
  nextAction: string;
  decisionReason?: string;
  technicalApprovedBy?: string | null;
  technicalApprovedAt?: string | null;
  accruedBy?: string | null;
  accruedAt?: string | null;
  events: ApprovalEventRecord[];
}

export interface ApprovalEventRecord {
  fromStatus: ApprovalStatus;
  toStatus: ApprovalStatus;
  actorId: string;
  actorName: string;
  reason: string;
  createdAt: string;
}

const STANDARD_TRANSITIONS: Record<ApprovalStatus, ApprovalStatus[]> = {
  taslak: ['onayda', 'iptal'],
  onayda: ['onayli', 'iade', 'iptal'],
  iade: ['onayda', 'iptal'],
  onayli: [],
  teknik_onayda: [],
  teknik_onayli: [],
  tahakkuk_edildi: [],
  iptal: [],
};

const HAKEDIS_TWO_STAGE_TRANSITIONS: Record<ApprovalStatus, ApprovalStatus[]> = {
  taslak: ['teknik_onayda', 'iptal'],
  teknik_onayda: ['teknik_onayli', 'iade', 'iptal'],
  teknik_onayli: ['tahakkuk_edildi', 'iade', 'iptal'],
  iade: ['teknik_onayda', 'iptal'],
  tahakkuk_edildi: [], // Kilitli — düzeltme sonraki hakedişte
  onayda: [],
  onayli: [],
  iptal: [],
};

const TECHNICAL_APPROVER_ROLES = new Set(['proje_muduru', 'patron', 'sistem_yoneticisi']);
const FINANCIAL_ACCRUAL_ROLES = new Set(['muhasebe', 'patron', 'sistem_yoneticisi']);

export interface TransitionInput {
  record: ApprovalRecord;
  toStatus: ApprovalStatus;
  actorId: string;
  actorName: string;
  actorRole?: string;
  reason?: string;
  allowSelfApproval?: boolean;
  nowIso?: string;
}

export type TransitionResult =
  | {
      ok: true;
      updated: ApprovalRecord;
      notification: {
        targetUserId: string;
        title: string;
        body: string;
        severity: 'info' | 'warning' | 'action_required' | 'success';
      };
    }
  | { ok: false; error: string };

export function isRecordLocked(status: ApprovalStatus): boolean {
  return status === 'onayli' || status === 'tahakkuk_edildi' || status === 'iptal';
}

export function transitionApproval(input: TransitionInput): TransitionResult {
  const { record, toStatus, actorId, actorName, actorRole, allowSelfApproval = false } = input;
  const reason = (input.reason || '').trim();
  const wf: ApprovalWorkflowType = record.workflowType || 'standard';
  const table = wf === 'hakedis_two_stage' ? HAKEDIS_TWO_STAGE_TRANSITIONS : STANDARD_TRANSITIONS;
  const allowedNext = table[record.status] || [];

  if (!allowedNext.includes(toStatus)) {
    return {
      ok: false,
      error: `Geçersiz durum geçişi (${wf}): "${record.status}" durumundan "${toStatus}" durumuna geçilemez.`,
    };
  }

  // İki aşamalı hakediş rol ayrımı: teknik onay vs finansal tahakkuk
  if (wf === 'hakedis_two_stage') {
    if (toStatus === 'teknik_onayli' && actorRole && !TECHNICAL_APPROVER_ROLES.has(actorRole)) {
      return {
        ok: false,
        error: `Teknik onay yalnızca Proje Müdürü, Patron veya Sistem Yöneticisi tarafından verilebilir (mevcut rol: ${actorRole}).`,
      };
    }
    if (toStatus === 'tahakkuk_edildi' && actorRole && !FINANCIAL_ACCRUAL_ROLES.has(actorRole)) {
      return {
        ok: false,
        error: `Finansal tahakkuk yalnızca Muhasebe, Patron veya Sistem Yöneticisi tarafından yapılabilir (mevcut rol: ${actorRole}).`,
      };
    }
  }

  if ((toStatus === 'iade' || toStatus === 'iptal') && reason.length < 3) {
    return {
      ok: false,
      error: `${toStatus === 'iade' ? 'İade' : 'İptal'} işleminde en az 3 karakterli gerekçe zorunludur.`,
    };
  }

  const isApprovalStep =
    toStatus === 'onayli' || toStatus === 'teknik_onayli' || toStatus === 'tahakkuk_edildi';
  if (isApprovalStep && record.createdBy === actorId && !allowSelfApproval) {
    return {
      ok: false,
      error: 'Kişi kendi oluşturduğu kaydı onaylayamaz (şirket ayarında kapalı).',
    };
  }

  const nextActionMap: Record<ApprovalStatus, string> = {
    taslak: 'Onaya gönder',
    onayda: 'Yetkili onayı bekleniyor',
    onayli: 'Tamamlandı (kilitli)',
    teknik_onayda: 'Teknik onay bekleniyor (Proje Müdürü / Patron)',
    teknik_onayli: 'Finansal tahakkuk bekleniyor (Muhasebe)',
    tahakkuk_edildi: 'Tahakkuk edildi ve kilitlendi',
    iade: 'Düzenleyip tekrar onaya gönder',
    iptal: 'İptal edildi',
  };

  const nowIso = input.nowIso || new Date().toISOString();
  const event: ApprovalEventRecord = {
    fromStatus: record.status,
    toStatus,
    actorId,
    actorName,
    reason,
    createdAt: nowIso,
  };

  const updated: ApprovalRecord = {
    ...record,
    status: toStatus,
    assignedRole:
      toStatus === 'teknik_onayda'
        ? 'proje_muduru'
        : toStatus === 'teknik_onayli'
        ? 'muhasebe'
        : record.assignedRole,
    nextAction: nextActionMap[toStatus],
    decisionReason: reason || record.decisionReason,
    technicalApprovedBy: toStatus === 'teknik_onayli' ? actorId : record.technicalApprovedBy,
    technicalApprovedAt: toStatus === 'teknik_onayli' ? nowIso : record.technicalApprovedAt,
    accruedBy: toStatus === 'tahakkuk_edildi' ? actorId : record.accruedBy,
    accruedAt: toStatus === 'tahakkuk_edildi' ? nowIso : record.accruedAt,
    events: [...record.events, event],
  };

  const targetUserId =
    toStatus === 'onayda' || toStatus === 'teknik_onayda'
      ? record.assignedTo || record.createdBy
      : record.createdBy;
  const severity: 'info' | 'warning' | 'action_required' | 'success' =
    toStatus === 'onayda' || toStatus === 'teknik_onayda' || toStatus === 'teknik_onayli'
      ? 'action_required'
      : toStatus === 'onayli' || toStatus === 'tahakkuk_edildi'
      ? 'success'
      : toStatus === 'iade'
      ? 'warning'
      : 'info';

  return {
    ok: true,
    updated,
    notification: {
      targetUserId,
      title: `${record.title} — ${toStatus.toUpperCase()}`,
      body: reason ? `${actorName}: ${reason}` : `${actorName} tarafından "${toStatus}" durumuna alındı.`,
      severity,
    },
  };
}
