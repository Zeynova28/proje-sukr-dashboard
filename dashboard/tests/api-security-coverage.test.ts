import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function findRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...findRouteFiles(full));
    else if (entry.name === 'route.ts') out.push(full);
  }
  return out;
}

describe('Adım 4 — Korumasız API Ucu Kalmadığını Doğrulayan Güvenlik Testi', () => {
  it('dashboard/src/app/api altındaki TÜM route.ts uçları sunucu yetki kontrolü içerir', () => {
    const apiRoot = path.resolve(process.cwd(), 'src', 'app', 'api');
    const routes = findRouteFiles(apiRoot);
    assert.ok(routes.length >= 9, `En az 9 API ucu bekleniyordu, bulunan: ${routes.length}`);

    const unprotected: string[] = [];
    for (const file of routes) {
      const src = fs.readFileSync(file, 'utf8');
      const hasGuard =
        src.includes('requireServerAuth') ||
        src.includes('requirePozPermission') ||
        src.includes('CRON_SECRET') ||
        src.includes('auth.getUser');
      if (!hasGuard) {
        unprotected.push(path.relative(apiRoot, file));
      }
    }

    assert.deepEqual(
      unprotected,
      [],
      `Korumasız API uçları tespit edildi: ${unprotected.join(', ')}`
    );
  });
});
