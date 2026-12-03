import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { TokenEncryption } from './encryption';
import { LocalTokenStore } from './token-store';

test('TokenEncryption encrypts and decrypts tokens', () => {
  const key = crypto.randomBytes(32).toString('hex');
  const enc = new TokenEncryption(key);
  const cipher = enc.encrypt('EAAB_test_token_123');
  assert.equal(enc.isEncrypted(cipher), true);
  assert.equal(enc.decrypt(cipher), 'EAAB_test_token_123');
});

test('LocalTokenStore persists and retrieves encrypted accounts', () => {
  const key = crypto.randomBytes(32).toString('hex');
  const enc = new TokenEncryption(key);
  const tmpFile = path.join(os.tmpdir(), `meta-tokens-test-${Date.now()}.enc.json`);
  const store = new LocalTokenStore(enc, tmpFile);

  try {
    store.saveAccount({
      accountKey: 'default',
      userAccessToken: 'user-tok',
      pageId: '12345',
      pageName: 'Test Page',
      pageAccessToken: 'page-tok',
      instagramBusinessId: '98765',
      instagramUsername: 'test_ig',
      updatedAt: new Date().toISOString(),
    });

    const loaded = store.getAccount('default');
    assert.ok(loaded);
    assert.equal(loaded.pageId, '12345');
    assert.equal(loaded.instagramBusinessId, '98765');
    assert.equal(loaded.pageAccessToken, 'page-tok');

    const rawOnDisk = fs.readFileSync(tmpFile, 'utf8');
    assert.equal(rawOnDisk.includes('page-tok'), false);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
