import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const LEGACY_SCRIPTS = [
  'test-normalize.ts',
  'test-poz-foundation.ts',
  'test-poz-import-pipeline.ts',
  'test-poz-manual-mapping.ts',
  'test-sozlesme-poz.ts',
  'test-budget-poz.ts',
  'test-smart-poz.ts',
  'test-smart-poz-extended.ts',
];

describe('Mevcut 8 Kritik Hesap, Normalizasyon ve Poz Test Betiği', () => {
  for (const script of LEGACY_SCRIPTS) {
    it(`${script} hatasız geçer`, () => {
      const cwd = process.cwd();
      const scriptPath = path.join(cwd, 'scripts', script);
      const out = execFileSync(
        process.execPath,
        ['--no-warnings', '--import', './scripts/ts-loader.mjs', scriptPath],
        { cwd, encoding: 'utf8', timeout: 30000 }
      );
      assert.ok(out.length > 0, `${script} çıktı üretmedi`);
    });
  }
});
