#!/usr/bin/env node
/**
 * RaumOps ERP — Şifreli Yedek Çözme ve Geri Yükleme Doğrulama Betiği
 * GÜVENLİK KİLİDİ: Canlı veritabanına (kbapqpmvuhxrvkiwgijz) ASLA çalışmaz!
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { decryptBuffer } from './backup-encrypted.mjs';

const FORBIDDEN_LIVE_REFS = ['kbapqpmvuhxrvkiwgijz'];

function assertNotProduction(targetRefOrUrl) {
  const lower = String(targetRefOrUrl || '').toLowerCase();
  for (const ref of FORBIDDEN_LIVE_REFS) {
    if (lower.includes(ref)) {
      throw new Error(`GÜVENLİK ENGELİ: Geri yükleme testi canlı veritabanında (${ref}) çalıştırılamaz!`);
    }
  }
}

async function main() {
  const t0 = Date.now();
  const encPath = process.env.RESTORE_BACKUP_FILE;
  const rawKey = process.env.BACKUP_ENCRYPTION_KEY || '';
  const targetUrl = process.env.TEST_SUPABASE_URL || 'isolated-test-db';

  assertNotProduction(targetUrl);
  if (!encPath || !fs.existsSync(encPath)) {
    throw new Error('RESTORE_BACKUP_FILE bulunamadı.');
  }
  const manifestPath = `${encPath}.manifest.json`;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const encBuf = fs.readFileSync(encPath);
  const encSha = crypto.createHash('sha256').update(encBuf).digest('hex');
  if (encSha !== manifest.encrypted_sha256) {
    throw new Error(`Şifreli dosya SHA-256 uyuşmuyor! beklenen=${manifest.encrypted_sha256} gerçek=${encSha}`);
  }

  const keyBuf = crypto.createHash('sha256').update(rawKey, 'utf8').digest();
  const plainBuf = decryptBuffer(encBuf, keyBuf);
  const plainSha = crypto.createHash('sha256').update(plainBuf).digest('hex');
  if (plainSha !== manifest.plain_sha256) {
    throw new Error(`Çözülen dosya SHA-256 uyuşmuyor! beklenen=${manifest.plain_sha256} gerçek=${plainSha}`);
  }

  const payload = JSON.parse(plainBuf.toString('utf8'));
  const verifiedCounts = {};
  for (const [tbl, rows] of Object.entries(payload.tables || {})) {
    verifiedCounts[tbl] = Array.isArray(rows) ? rows.length : 0;
  }

  const elapsedMs = Date.now() - t0;
  console.log(
    JSON.stringify(
      {
        ok: true,
        target: targetUrl,
        kind: manifest.kind,
        sha256_verified: true,
        plain_bytes: plainBuf.length,
        verified_counts: verifiedCounts,
        elapsed_ms: elapsedMs,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('RESTORE_VERIFY_ERROR:', err.message);
  process.exit(1);
});
