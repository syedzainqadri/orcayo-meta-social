import * as fs from 'fs';
import * as path from 'path';
import { TokenEncryption } from './encryption';
import { StoredAccount } from './types';

interface EncryptedStoreFile {
  version: number;
  accounts: Record<string, string>; // accountKey -> encrypted JSON of StoredAccount
}

/**
 * Local encrypted JSON file store for Meta tokens and linked Page/IG IDs.
 * Falls back to direct environment variables when no file store entry exists.
 */
export class LocalTokenStore {
  private readonly filePath: string;
  private readonly encryption: TokenEncryption;

  constructor(encryption: TokenEncryption, storePath?: string) {
    this.encryption = encryption;
    this.filePath = path.resolve(
      storePath || process.env.META_TOKEN_STORE_PATH || './.meta-tokens.enc.json',
    );
  }

  private readRawStore(): EncryptedStoreFile {
    if (!fs.existsSync(this.filePath)) {
      return { version: 1, accounts: {} };
    }
    const raw = fs.readFileSync(this.filePath, 'utf8');
    const parsed = JSON.parse(raw) as EncryptedStoreFile;
    return {
      version: parsed.version || 1,
      accounts: parsed.accounts || {},
    };
  }

  private writeRawStore(store: EncryptedStoreFile): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(store, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  saveAccount(account: StoredAccount): void {
    const store = this.readRawStore();
    store.accounts[account.accountKey] = this.encryption.encrypt(JSON.stringify(account));
    this.writeRawStore(store);
  }

  getAccount(accountKey = 'default'): StoredAccount | null {
    const store = this.readRawStore();
    const encrypted = store.accounts[accountKey];
    if (encrypted) {
      const decrypted = this.encryption.decrypt(encrypted);
      return JSON.parse(decrypted) as StoredAccount;
    }

    // Fallback to direct env variables for headless / CI / System User Token setups
    if (accountKey === 'default' && process.env.META_ACCESS_TOKEN && process.env.FB_PAGE_ID) {
      return {
        accountKey: 'default',
        userAccessToken: process.env.META_ACCESS_TOKEN,
        pageId: process.env.FB_PAGE_ID,
        pageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN,
        instagramBusinessId: process.env.IG_BUSINESS_ID || undefined,
        updatedAt: new Date().toISOString(),
      };
    }

    return null;
  }

  listAccountKeys(): string[] {
    const store = this.readRawStore();
    return Object.keys(store.accounts);
  }

  deleteAccount(accountKey = 'default'): boolean {
    const store = this.readRawStore();
    if (!store.accounts[accountKey]) return false;
    delete store.accounts[accountKey];
    this.writeRawStore(store);
    return true;
  }

  getStorePath(): string {
    return this.filePath;
  }
}
