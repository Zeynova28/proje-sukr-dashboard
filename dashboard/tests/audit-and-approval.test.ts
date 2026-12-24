import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { redactSensitiveFields } from '../src/lib/rbac';
import { isRecordLocked, transitionApproval, type ApprovalRecord } from '../src/lib/approvalEngine';

const sampleApproval = (): ApprovalRecord => ({
  id: 'req-1',
  companyId: 'comp-A',
  projectId: 'proj-1',
  entityType: 'hakedis_reports',
  entityId: 'hak-01',
  title: 'Hak.01 — A Blok Kaba Yapı',
  status: 'taslak',
  createdBy: 'user-hazirlayan',
  assignedTo: 'user-mudur',
  assignedRole: 'proje_muduru',
  nextAction: 'Onaya gönder',
  events: [],
});

describe('Adım 4 — İşlem Geçmişi Sır Maskeleme ve Ortak Onay Altyapısı', () => {
  it('redactSensitiveFields parola, token ve gizli anahtarları temizler', () => {
    const cleaned = redactSensitiveFields({
      email: 'ali@ornek.com',
      password: 'super-secret-password',
      nested: { api_key: 'sk_live_123', token: 'jwt-xyz', amount: 1500 },
    });
    assert.equal(cleaned.email, 'ali@ornek.com');
    assert.equal(cleaned.password, '[REDACTED]');
    assert.equal(cleaned.nested.api_key, '[REDACTED]');
    assert.equal(cleaned.nested.token, '[REDACTED]');
    assert.equal(cleaned.nested.amount, 1500);
  });

  it('taslak > onayda > iade (gerekçe zorunlu) > onayda > onayli akışı ve zaman çizgisi çalışır', () => {
    // 1) taslak -> onayda
    const s1 = transitionApproval({
      record: sampleApproval(),
      toStatus: 'onayda',
      actorId: 'user-hazirlayan',
      actorName: 'Hakediş Sorumlusu',
    });
    assert.equal(s1.ok, true);
    if (!s1.ok) return;
    assert.equal(s1.notification.targetUserId, 'user-mudur');
    assert.equal(s1.notification.severity, 'action_required');

    // 2) gerekçesiz iade reddedilir
    const badReturn = transitionApproval({
      record: s1.updated,
      toStatus: 'iade',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
      reason: ' ',
    });
    assert.equal(badReturn.ok, false);

    // 3) gerekçeli iade kabul edilir
    const s2 = transitionApproval({
      record: s1.updated,
      toStatus: 'iade',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
      reason: 'Ataşman tutanağı eksik',
    });
    assert.equal(s2.ok, true);
    if (!s2.ok) return;
    assert.equal(s2.updated.status, 'iade');
    assert.equal(s2.notification.targetUserId, 'user-hazirlayan');

    // 4) tekrar onaya gönder -> başka yetkili onaylar
    const s3 = transitionApproval({
      record: s2.updated,
      toStatus: 'onayda',
      actorId: 'user-hazirlayan',
      actorName: 'Hakediş Sorumlusu',
    });
    assert.equal(s3.ok, true);
    if (!s3.ok) return;

    // 5) kişi kendi kaydını onaylayamaz (allowSelfApproval=false)
    const selfTry = transitionApproval({
      record: s3.updated,
      toStatus: 'onayli',
      actorId: 'user-hazirlayan',
      actorName: 'Hakediş Sorumlusu',
      allowSelfApproval: false,
    });
    assert.equal(selfTry.ok, false);

    // 6) yetkili onaylar -> kilitli olur
    const s4 = transitionApproval({
      record: s3.updated,
      toStatus: 'onayli',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
    });
    assert.equal(s4.ok, true);
    if (!s4.ok) return;
    assert.equal(isRecordLocked(s4.updated.status), true);
    assert.equal(s4.updated.events.length, 4);

    // 7) onaylı kayıt tekrar değiştirilemez
    const afterLock = transitionApproval({
      record: s4.updated,
      toStatus: 'iptal',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
      reason: 'İptal denemesi',
    });
    assert.equal(afterLock.ok, false);
  });

  it('allowSelfApproval=true şirket ayarında kişi kendi kaydını onaylayabilir', () => {
    const s1 = transitionApproval({
      record: sampleApproval(),
      toStatus: 'onayda',
      actorId: 'user-hazirlayan',
      actorName: 'Tek Kişi Şirket',
    });
    assert.equal(s1.ok, true);
    if (!s1.ok) return;
    const s2 = transitionApproval({
      record: s1.updated,
      toStatus: 'onayli',
      actorId: 'user-hazirlayan',
      actorName: 'Tek Kişi Şirket',
      allowSelfApproval: true,
    });
    assert.equal(s2.ok, true);
  });

  it('İki aşamalı hakediş onayı: Teknik Onay (proje_muduru) ve Finansal Tahakkuk (muhasebe) ayrı adımlardır', () => {
    const hak: ApprovalRecord = {
      ...sampleApproval(),
      workflowType: 'hakedis_two_stage',
      status: 'taslak',
    };

    // 1) Teknik onaya gönder
    const step1 = transitionApproval({
      record: hak,
      toStatus: 'teknik_onayda',
      actorId: 'user-hazirlayan',
      actorName: 'Hakediş Sorumlusu',
      actorRole: 'hakedis_sorumlusu',
    });
    assert.equal(step1.ok, true);
    if (!step1.ok) return;

    // 2) Muhasebe teknik onay veremez; teknik onay olmadan tahakkuka atlanamaz
    const wrongRoleTech = transitionApproval({
      record: step1.updated,
      toStatus: 'teknik_onayli',
      actorId: 'user-muhasebe',
      actorName: 'Muhasebe',
      actorRole: 'muhasebe',
    });
    assert.equal(wrongRoleTech.ok, false);

    const skipTech = transitionApproval({
      record: step1.updated,
      toStatus: 'tahakkuk_edildi',
      actorId: 'user-muhasebe',
      actorName: 'Muhasebe',
      actorRole: 'muhasebe',
    });
    assert.equal(skipTech.ok, false);

    // 3) Proje müdürü teknik onayı verir -> sıradaki sorumlu muhasebe olur
    const step2 = transitionApproval({
      record: step1.updated,
      toStatus: 'teknik_onayli',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
      actorRole: 'proje_muduru',
    });
    assert.equal(step2.ok, true);
    if (!step2.ok) return;
    assert.equal(step2.updated.assignedRole, 'muhasebe');
    assert.equal(step2.updated.technicalApprovedBy, 'user-mudur');
    assert.equal(isRecordLocked(step2.updated.status), false);

    // 4) Proje müdürü finansal tahakkuk yapamaz
    const wrongRoleAccrual = transitionApproval({
      record: step2.updated,
      toStatus: 'tahakkuk_edildi',
      actorId: 'user-mudur',
      actorName: 'Proje Müdürü',
      actorRole: 'proje_muduru',
    });
    assert.equal(wrongRoleAccrual.ok, false);

    // 5) Muhasebe finansal tahakkuku tamamlar -> kayıt kilitlenir
    const step3 = transitionApproval({
      record: step2.updated,
      toStatus: 'tahakkuk_edildi',
      actorId: 'user-muhasebe',
      actorName: 'Muhasebe',
      actorRole: 'muhasebe',
    });
    assert.equal(step3.ok, true);
    if (!step3.ok) return;
    assert.equal(step3.updated.accruedBy, 'user-muhasebe');
    assert.equal(isRecordLocked(step3.updated.status), true);
  });
});
