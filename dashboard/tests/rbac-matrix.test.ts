import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ROLES,
  assertNotLastAdmin,
  checkAccess,
  resolveUnifiedRole,
  type AccessContext,
  type UnifiedRole,
} from '../src/lib/rbac';

const makeCtx = (role: UnifiedRole, overrides?: Partial<AccessContext>): AccessContext => ({
  userId: `user-${role}`,
  role,
  isActive: true,
  companyId: 'comp-A',
  assignedProjectIds: ['proj-1'],
  partyId: role === 'taseron' ? 'party-sub-1' : null,
  targetCompanyId: 'comp-A',
  targetProjectId: 'proj-1',
  targetPartyId: role === 'taseron' ? 'party-sub-1' : null,
  ...overrides,
});

describe('Adım 4 — 9 Rol İçin İzin ve Red Testleri (Varsayılan Red)', () => {
  it('Tüm 9 rol tanımlıdır', () => {
    assert.equal(ALL_ROLES.length, 9);
  });

  it('sistem_yoneticisi tüm kritik kaynaklarda yetkili, audit_log üzerinde silme/iptal yok', () => {
    const ctx = makeCtx('sistem_yoneticisi');
    assert.equal(checkAccess(ctx, 'user_role_param', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'audit_log', 'view').allowed, true);
    assert.equal(checkAccess(ctx, 'audit_log', 'cancel').allowed, false);
  });

  it('patron hakediş onaylar/iptal eder ama kullanıcı rolü değiştiremez', () => {
    const ctx = makeCtx('patron');
    assert.equal(checkAccess(ctx, 'hakedis', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'user_role_param', 'update').allowed, false);
  });

  it('proje_muduru metraj ve yeşil defter onaylar, fatura oluşturamaz', () => {
    const ctx = makeCtx('proje_muduru');
    assert.equal(checkAccess(ctx, 'metraj', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'green_book', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'finance_invoice', 'create').allowed, false);
  });

  it('saha_muhendisi metraj girer ama onaylayamaz ve hakediş göremez', () => {
    const ctx = makeCtx('saha_muhendisi');
    assert.equal(checkAccess(ctx, 'metraj', 'create').allowed, true);
    assert.equal(checkAccess(ctx, 'metraj', 'approve').allowed, false);
    assert.equal(checkAccess(ctx, 'hakedis', 'view').allowed, false);
  });

  it('hakedis_sorumlusu hakediş hazırlar ama kendi onaylayamaz', () => {
    const ctx = makeCtx('hakedis_sorumlusu');
    assert.equal(checkAccess(ctx, 'hakedis', 'create').allowed, true);
    assert.equal(checkAccess(ctx, 'hakedis', 'approve').allowed, false);
  });

  it('muhasebe fatura/tahsilat yönetir, metraj düzenleyemez', () => {
    const ctx = makeCtx('muhasebe');
    assert.equal(checkAccess(ctx, 'finance_invoice', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'metraj', 'update').allowed, false);
  });

  it('satin_alma satın alma/stok yönetir, hakediş ve metraj göremez', () => {
    const ctx = makeCtx('satin_alma');
    assert.equal(checkAccess(ctx, 'procurement_stock', 'approve').allowed, true);
    assert.equal(checkAccess(ctx, 'hakedis', 'view').allowed, false);
    assert.equal(checkAccess(ctx, 'metraj', 'view').allowed, false);
  });

  it('taseron yalnızca kendi party_id kaydını görür, başkasının kaydına erişemez ve onaylayamaz', () => {
    const ownCtx = makeCtx('taseron', { partyId: 'party-sub-1', targetPartyId: 'party-sub-1' });
    const otherCtx = makeCtx('taseron', { partyId: 'party-sub-1', targetPartyId: 'party-sub-2' });
    assert.equal(checkAccess(ownCtx, 'hakedis', 'view').allowed, true);
    assert.equal(checkAccess(ownCtx, 'metraj', 'create').allowed, true);
    assert.equal(checkAccess(ownCtx, 'metraj', 'approve').allowed, false);
    assert.equal(checkAccess(otherCtx, 'hakedis', 'view').allowed, false);
  });

  it('izleyici yalnızca görüntüler; hiçbir ekleme/düzenleme/onay/dışa aktarma yapamaz', () => {
    const ctx = makeCtx('izleyici');
    assert.equal(checkAccess(ctx, 'contract', 'view').allowed, true);
    assert.equal(checkAccess(ctx, 'contract', 'create').allowed, false);
    assert.equal(checkAccess(ctx, 'contract', 'export').allowed, false);
  });
});

describe('Adım 4 — Firma, Proje, Pasif Kullanıcı, Eski Rol Taşıma ve Son Yönetici Koruması', () => {
  it('Farklı şirket kaydına erişim (sistem_yoneticisi dahil) reddedilir', () => {
    const ctx = makeCtx('sistem_yoneticisi', { companyId: 'comp-A', targetCompanyId: 'comp-B' });
    const res = checkAccess(ctx, 'contract', 'view');
    assert.equal(res.allowed, false);
  });

  it('Atanmamış proje kaydına erişim reddedilir', () => {
    const ctx = makeCtx('proje_muduru', { assignedProjectIds: ['proj-1'], targetProjectId: 'proj-2' });
    assert.equal(checkAccess(ctx, 'metraj', 'view').allowed, false);
  });

  it('Pasif kullanıcının tüm erişimleri reddedilir', () => {
    const ctx = makeCtx('patron', { isActive: false });
    assert.equal(checkAccess(ctx, 'contract', 'view').allowed, false);
  });

  it('Eski profiles rolleri 9 birleşik role doğru taşınır', () => {
    assert.equal(resolveUnifiedRole({ role: 'admin' }), 'sistem_yoneticisi');
    assert.equal(resolveUnifiedRole({ role: 'user', customer_role: 'muteahhit' }), 'patron');
    assert.equal(resolveUnifiedRole({ role: 'user', customer_role: 'sef' }), 'proje_muduru');
    assert.equal(resolveUnifiedRole({ role: 'user', customer_role: 'isci' }), 'saha_muhendisi');
    assert.equal(resolveUnifiedRole({ role: 'user', customer_role: null }), 'izleyici');
  });

  it('Son aktif sistem yöneticisi pasifleştirilemez veya rolü düşürülemez', () => {
    const members = [
      { userId: 'u1', role: 'sistem_yoneticisi' as UnifiedRole, isActive: true },
      { userId: 'u2', role: 'proje_muduru' as UnifiedRole, isActive: true },
    ];
    assert.equal(assertNotLastAdmin(members, 'u1', 'sistem_yoneticisi', false).ok, false);
    assert.equal(assertNotLastAdmin(members, 'u1', 'patron', true).ok, false);
    assert.equal(assertNotLastAdmin(members, 'u2', 'izleyici', false).ok, true);
  });
});
