import * as dotenv from 'dotenv';
import { TokenEncryption } from './encryption';
import { MetaGraphClient } from './meta-client';
import { LocalTokenStore } from './token-store';
import { SocialPublisher } from './social-publisher';
import { MetaSocialConfig } from './types';

export function loadConfigFromEnv(envPath?: string): MetaSocialConfig {
  dotenv.config(envPath ? { path: envPath } : undefined);

  const appId = (process.env.FACEBOOK_APP_ID || '').trim();
  const appSecret = (process.env.FACEBOOK_APP_SECRET || '').trim();
  const encryptionKey = (process.env.ENCRYPTION_KEY || '').trim();

  if (!appId || !appSecret) {
    throw new Error('FACEBOOK_APP_ID and FACEBOOK_APP_SECRET are required in environment variables.');
  }
  if (!encryptionKey) {
    throw new Error('ENCRYPTION_KEY (64-char hex) is required in environment variables.');
  }

  return {
    appId,
    appSecret,
    redirectUri: (process.env.FACEBOOK_OAUTH_REDIRECT_URI || 'http://localhost:3099/callback').trim(),
    apiVersion: (process.env.META_API_VERSION || 'v25.0').trim(),
    encryptionKey,
    tokenStorePath: process.env.META_TOKEN_STORE_PATH,
  };
}

export function createMetaSocialRuntime(config?: MetaSocialConfig) {
  const cfg = config || loadConfigFromEnv();
  const encryption = new TokenEncryption(cfg.encryptionKey);
  const store = new LocalTokenStore(encryption, cfg.tokenStorePath);
  const client = new MetaGraphClient({
    appId: cfg.appId,
    appSecret: cfg.appSecret,
    redirectUri: cfg.redirectUri,
    apiVersion: cfg.apiVersion,
  });
  const publisher = new SocialPublisher(client, store);
  return { config: cfg, encryption, store, client, publisher };
}
