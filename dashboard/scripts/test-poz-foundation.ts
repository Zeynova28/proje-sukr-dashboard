import assert from 'node:assert/strict';
import {
  canPerformPozAction,
  requirePozPermission,
  resolvePozRole,
} from '../src/lib/pozPermissions.ts';

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/8]: ${name}`);
}

const admin = { role: 'admin', plan: 'free', plan_status: 'active' };
const mudur = { role: 'user', customer_role: 'muteahhit', plan: 'pro', plan_status: 'active' };
const maliyet = { role: 'user', customer_role: 'maliyet', plan: 'pro', plan_status: 'active' };
const teknik = { role: 'user', customer_role: 'sef', plan: 'pro', plan_status: 'active' };
const okuyucu = { role: 'user', customer_role: 'isci', plan: 'pro', plan_status: 'active' };
const freeUser = { role: 'user', customer_role: 'muteahhit', plan: 'free', plan_status: 'active' };

ok('Rol esleme dogru', () => {
  assert.equal(resolvePozRole(admin), 'sirket_yoneticisi');
  assert.equal(resolvePozRole(mudur), 'yetkili_mudur');
  assert.equal(resolvePozRole(maliyet), 'maliyet_uzmani');
  assert.equal(resolvePozRole(teknik), 'teknik_personel');
  assert.equal(resolvePozRole(okuyucu), 'okuyucu');
});

ok('Yetkisiz kaynak ayari degisikligi 403 (okuyucu)', () => {
  const r = requirePozPermission(okuyucu, 'poz:manage_sources');
  assert.equal(r.allowed, false);
  if (!r.allowed) assert.equal(r.status, 403);
});

ok('Yetkisiz kaynak ayari degisikligi 403 (teknik personel)', () => {
  const r = requirePozPermission(teknik, 'poz:manage_sources');
  assert.equal(r.allowed, false);
  if (!r.allowed) assert.equal(r.status, 403);
});

ok('Yetkisiz kaynak ayari degisikligi 403 (yetkili mudur)', () => {
  const r = requirePozPermission(mudur, 'poz:manage_sources');
  assert.equal(r.allowed, false);
  if (!r.allowed) assert.equal(r.status, 403);
});

ok('Admin kaynak ayarlarini degistirebilir', () => {
  const r = requirePozPermission(admin, 'poz:manage_sources');
  assert.equal(r.allowed, true);
});

ok('Free plan abonelik kapisi 403 doner', () => {
  const r = requirePozPermission(freeUser, 'poz:view');
  assert.equal(r.allowed, false);
  if (!r.allowed) assert.equal(r.status, 403);
});

ok('Maliyet uzmani eslestirme onaylar ama import onaylayamaz', () => {
  assert.equal(canPerformPozAction(maliyet, 'poz:approve_mapping'), true);
  assert.equal(canPerformPozAction(maliyet, 'poz:approve_import'), false);
});

ok('Teknik personel ozel poz olusturur ama yayimlayamaz/arsivleyemez', () => {
  assert.equal(canPerformPozAction(teknik, 'poz:create_custom'), true);
  assert.equal(canPerformPozAction(teknik, 'poz:publish_company'), false);
  assert.equal(canPerformPozAction(teknik, 'poz:archive'), false);
});

console.log(`ALL_POZ_FOUNDATION_TESTS_PASSED (${passed}/8)`);
