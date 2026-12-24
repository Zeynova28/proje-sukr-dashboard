#!/usr/bin/env node
/**
 * RaumOps ERP — Şifreli Veritabanı ve Dosya (Storage) Yedekleme Betiği
 * - AES-256-GCM şifreleme + SHA-256 bütünlük doğrulaması
 * - Saklama süresi (retention, varsayılan 30 gün) ile eski yedek temizliği
 * - pg_dump varsa tam SQL/custom dump, yoksa Supabase REST mantıksal yedek
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const BACKUP_DIR = process.env.BACKUP_DIR || path.resolve(process.cwd(), '..', 'backups');
const RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || '30');
const RAW_KEY = process.env.BACKUP_ENCRYPTION_KEY || '';
const DB_URL = process.env.BACKUP_DB_URL || '';
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const MODE = process.env.BACKUP_MODE || 'auto'; // auto | pg_dump | logical | fixture

function deriveKey(secret) {
  if (!secret || secret.length < 16) {
    throw new Error('BACKUP_ENCRYPTION_KEY en az 16 karakter olmalıdır.');
  }
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptBuffer(plainBuf, keyBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: [12-byte IV][16-byte AUTH_TAG][CIPHERTEXT]
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptBuffer(encBuf, keyBuf) {
  const iv = encBuf.subarray(0, 12);
  const tag = encBuf.subarray(12, 28);
  const data = encBuf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function pruneOldBackups(dir, retentionDays) {
  if (!fs.existsSync(dir)) return 0;
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  for (const name of fs.readdirSync(dir)) {
    if (!name.startsWith('raumops_backup_')) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.mtimeMs < cutoff) {
      fs.unlinkSync(full);
      removed += 1;
    }
  }
  return removed;
}

async function exportLogicalFromSupabase(url, serviceKey, tables) {
  const data = {};
  const counts = {};
  for (const t of tables) {
    const res = await fetch(`${url}/rest/v1/${t}?select=*`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    if (!res.ok) {
      counts[t] = -1;
      continue;
    }
    const rows = await res.json();
    data[t] = rows;
    counts[t] = Array.isArray(rows) ? rows.length : 0;
  }

  let storageBuckets = [];
  const bRes = await fetch(`${url}/storage/v1/bucket`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (bRes.ok) {
    storageBuckets = await bRes.json();
  }
  return { format: 'logical-json-v1', exported_at: new Date().toISOString(), counts, storageBuckets, tables: data };
}

async function main() {
  const t0 = Date.now();
  const keyBuf = deriveKey(RAW_KEY);
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let plainBuf;
  let backupKind = 'logical';
  let tableCounts = {};

  if ((MODE === 'pg_dump' || MODE === 'auto') && DB_URL) {
    plainBuf = execFileSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', DB_URL], {
      maxBuffer: 256 * 1024 * 1024,
    });
    backupKind = 'pg_dump_custom';
  } else if ((MODE === 'logical' || MODE === 'auto') && SUPABASE_URL && SUPABASE_SERVICE_KEY) {
    const tables = (process.env.BACKUP_TABLES || 'projects,position_sources,position_library,position_price_versions,site_settings,budget_versions,budget_audit_logs')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = await exportLogicalFromSupabase(SUPABASE_URL, SUPABASE_SERVICE_KEY, tables);
    tableCounts = payload.counts;
    plainBuf = Buffer.from(JSON.stringify(payload), 'utf8');
    backupKind = 'supabase_logical_json';
  } else if (MODE === 'fixture' && process.env.BACKUP_FIXTURE_PATH) {
    const rawStr = fs.readFileSync(process.env.BACKUP_FIXTURE_PATH, 'utf8').replace(/^\uFEFF/, '');
    plainBuf = Buffer.from(rawStr, 'utf8');
    const parsed = JSON.parse(rawStr);
    tableCounts = parsed.counts || {};
    backupKind = 'fixture_logical_json';
  } else {
    throw new Error('Yedek kaynağı eksik: BACKUP_DB_URL veya (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) tanımlayın.');
  }

  const plainSha256 = sha256Hex(plainBuf);
  const encBuf = encryptBuffer(plainBuf, keyBuf);
  const encSha256 = sha256Hex(encBuf);

  const encFile = path.join(BACKUP_DIR, `raumops_backup_${stamp}.enc`);
  const manifestFile = `${encFile}.manifest.json`;
  fs.writeFileSync(encFile, encBuf);
  const manifest = {
    created_at: new Date().toISOString(),
    kind: backupKind,
    cipher: 'aes-256-gcm',
    plain_bytes: plainBuf.length,
    encrypted_bytes: encBuf.length,
    plain_sha256: plainSha256,
    encrypted_sha256: encSha256,
    retention_days: RETENTION_DAYS,
    table_counts: tableCounts,
    elapsed_ms: Date.now() - t0,
  };
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');
  const pruned = pruneOldBackups(BACKUP_DIR, RETENTION_DAYS);

  console.log(JSON.stringify({ ok: true, file: encFile, manifest: manifestFile, pruned, ...manifest }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('BACKUP_ERROR:', err.message);
    process.exit(1);
  });
}
