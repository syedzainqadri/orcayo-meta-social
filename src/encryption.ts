import * as crypto from 'crypto';

/**
 * AES-256-CBC token encryption compatible with Orcayo's commerce-channel-service.
 * Format: <iv_hex>:<encrypted_hex>
 */
export class TokenEncryption {
  private readonly key: Buffer;

  constructor(hexKey: string) {
    const trimmed = (hexKey || '').trim();
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      throw new Error(
        'ENCRYPTION_KEY must be a valid 64-character hex string (32 bytes). Generate one with: openssl rand -hex 32',
      );
    }
    this.key = Buffer.from(trimmed, 'hex');
  }

  encrypt(plainText: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', this.key, iv);
    let encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
  }

  decrypt(cipherText: string): string {
    if (!cipherText) return '';
    if (!this.isEncrypted(cipherText)) {
      return cipherText;
    }
    const [ivHex, encrypted] = cipherText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', this.key, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  isEncrypted(value: string): boolean {
    const parts = value.split(':');
    if (parts.length !== 2) return false;
    return /^[0-9a-fA-F]+$/.test(parts[0]) && /^[0-9a-fA-F]+$/.test(parts[1]);
  }
}
