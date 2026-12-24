import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { decryptBuffer, encryptBuffer } from '../../scripts/backup-encrypted.mjs';

describe('Entegrasyon — AES-256-GCM Yedek Şifreleme / Çözme & Bütünlük', () => {
  it('Yedek verisi şifrelenir, doğru anahtarla birebir çözülür ve bozuk veride reddedilir', () => {
    const key = crypto.createHash('sha256').update('test-integration-key-32-chars!!').digest();
    const payload = Buffer.from(JSON.stringify({ projects: 2, hakedis: 5, currency: 'TRY' }), 'utf8');
    const enc = encryptBuffer(payload, key);
    assert.notEqual(enc.toString('utf8'), payload.toString('utf8'));
    const dec = decryptBuffer(enc, key);
    assert.deepEqual(dec, payload);

    // Kurcalanmış (tampered) ciphertext auth tag doğrulamasında hata vermeli
    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 0xff;
    assert.throws(() => decryptBuffer(tampered, key));
  });
});
