import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { requireServerAuth } from '../../src/lib/serverGuard';

describe('E2E — Sunucu Guard Anonim / Eksik Oturum Reddi', () => {
  it('Bearer token olmayan istek 401 veya 500 (env yoksa) ile reddedilir, asla geçiş vermez', async () => {
    const fakeReq = new Request('http://localhost:3000/api/approvals', { method: 'GET' });
    const res = await requireServerAuth(fakeReq, { resource: 'hakedis', action: 'view' });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.ok(res.response.status === 401 || res.response.status === 500);
    }
  });
});
