import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findV2GroupForTab,
  getVisibleNavTreeForRole,
  LEGACY_ROUTE_REDIRECTS,
  LEGACY_TO_V2_ALIAS_MAP,
  NAV_TREE_V2_GROUPS,
  resolveLegacyRoute,
  searchNavTreeV2,
} from '../src/lib/navTreeV2';
import { NAV_CATEGORIES } from '../src/lib/navCategories';

describe('RaumOps nav_tree_v2 — 6 Ana Menü, Ara İş Kuralı, Redirect & RBAC Güvenlik Testleri', () => {
  it('Sol ana menü kesin olarak 6 gruptan oluşur (01..06)', () => {
    assert.equal(NAV_TREE_V2_GROUPS.length, 6);
    assert.deepEqual(
      NAV_TREE_V2_GROUPS.map((g) => g.label),
      [
        '01. Kontrol Kulesi',
        '02. Sözleşme & Keşif',
        '03. Saha & Teknik Ofis',
        '04. Hakediş Yönetimi',
        '05. Tedarik & Puantaj',
        '06. Finans & Raporlama',
      ]
    );
  });

  it('Ara işler (Ataçman, Kesinti/Mahsup, Onay/Kilit, Bildirim/Denetim, Vardiya/Zimmet) ana menüde primary olarak AÇILMAZ', () => {
    const primaryKeys = NAV_TREE_V2_GROUPS.flatMap((g) => g.primaryItems.map((i) => i.legacy_key));
    const forbiddenPrimaryKeys = [
      'notifications_audit',
      'contract_amendments',
      'site_attachments',
      'site_waybill_match',
      'site_space_revisions',
      'hakedis_icmal',
      'hakedis_deductions',
      'hakedis_approval_lock',
      'agency',
    ];
    for (const key of forbiddenPrimaryKeys) {
      assert.equal(primaryKeys.includes(key), false, `${key} sol ana menüde primary olmamalı`);
      const mapping = LEGACY_TO_V2_ALIAS_MAP.find((m) => m.legacy_key === key);
      assert.ok(mapping, `${key} eşleştirme sözlüğünde bulunmalı`);
      assert.notEqual(mapping.kind, 'primary');
      assert.ok(mapping.parent_route, `${key} için parent_route tanımlı olmalı`);
    }
  });

  it('Mevcut NAV_CATEGORIES içindeki TÜM eski sekme anahtarları LEGACY_TO_V2_ALIAS_MAP içinde eksiksiz eşlenir', () => {
    const legacyTabIds = NAV_CATEGORIES.flatMap((c) => c.tabs.map((t) => t.id));
    for (const id of legacyTabIds) {
      const found = LEGACY_TO_V2_ALIAS_MAP.some(
        (m) => m.legacy_key === id || m.dashboard_tab === id
      );
      assert.equal(found, true, `Eski sekme '${id}' nav_tree_v2 eşleştirme tablosunda eksik`);
    }
    const g = findV2GroupForTab('hakedis');
    assert.equal(g.id, 'hakedis_yonetimi');
  });

  it('Rol bazlı gizleme: saha_muhendisi Hakediş ve Finans gruplarını görmez; sistem_yoneticisi 6 grubu da görür', () => {
    const adminGroups = getVisibleNavTreeForRole('sistem_yoneticisi');
    assert.equal(adminGroups.length, 6);

    const sahaGroups = getVisibleNavTreeForRole('saha_muhendisi');
    const sahaGroupIds = sahaGroups.map((g) => g.id);
    assert.equal(sahaGroupIds.includes('hakedis_yonetimi'), false);
    assert.equal(sahaGroupIds.includes('finans_raporlama'), false);
    assert.equal(sahaGroupIds.includes('saha_teknik_ofis'), true);

    const taseronGroups = getVisibleNavTreeForRole('taseron');
    const taseronIds = taseronGroups.map((g) => g.id);
    assert.equal(taseronIds.includes('tedarik_puantaj'), false);
    assert.equal(taseronIds.includes('hakedis_yonetimi'), true);
  });

  it('Eski link yönlendirmeleri (301/replace) project_id, period_id, contract_id parametrelerini korur (sıfır 404)', () => {
    assert.ok(LEGACY_ROUTE_REDIRECTS.length >= 8);

    const r1 = resolveLegacyRoute('/atacman', '?project_id=p1&contract_id=c1&period_id=2');
    assert.equal(r1.redirected, true);
    assert.equal(r1.targetUrl, '/yesil-defter?drawer=atacman&project_id=p1&contract_id=c1&period_id=2');

    const r2 = resolveLegacyRoute('/kesintiler', '?project_id=p1&period_id=3');
    assert.equal(r2.redirected, true);
    assert.equal(r2.targetUrl, '/hakedis-hesabi?tab=kesintiler&project_id=p1&period_id=3');

    const r3 = resolveLegacyRoute('/yesil-defter', '?project_id=p1');
    assert.equal(r3.redirected, false);
    assert.equal(r3.targetUrl, '/yesil-defter?project_id=p1');
  });

  it('Global Arama bulunabilirlik testi: Yeşil Defter, Ataçman ve Kesinti tek aramada bulunur', () => {
    const yd = searchNavTreeV2('yeşil defter', 'proje_muduru');
    assert.ok(yd.some((i) => i.route === '/yesil-defter'));

    const att = searchNavTreeV2('ataçman', 'saha_muhendisi');
    assert.ok(att.some((i) => i.drawer_param === 'atacman'));

    const kes = searchNavTreeV2('kesinti', 'hakedis_sorumlusu');
    assert.ok(kes.some((i) => i.tab_param === 'kesintiler'));

    // Yetkisiz rol (saha_muhendisi) aramada bile Hakediş Kesinti sekmesini göremez
    const kesUnauthorized = searchNavTreeV2('kesinti', 'saha_muhendisi');
    assert.equal(kesUnauthorized.some((i) => i.legacy_key === 'hakedis_deductions'), false);
  });
});
