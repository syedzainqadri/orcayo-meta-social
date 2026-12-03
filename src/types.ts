export type SocialPlatform = 'FACEBOOK' | 'INSTAGRAM';

export interface MetaSocialConfig {
  appId: string;
  appSecret: string;
  redirectUri?: string;
  apiVersion?: string;
  encryptionKey: string;
  tokenStorePath?: string;
}

export interface MetaPageInfo {
  id: string;
  name: string;
  accessToken: string;
  followersCount?: number;
  pictureUrl?: string;
  instagramAccount?: InstagramAccountInfo | null;
}

export interface InstagramAccountInfo {
  id: string;
  username: string;
  followersCount?: number;
  profilePictureUrl?: string;
}

export interface StoredAccount {
  accountKey: string;
  userAccessToken: string;
  tokenExpiry?: string;
  pageId: string;
  pageName?: string;
  pageAccessToken: string;
  instagramBusinessId?: string;
  instagramUsername?: string;
  pages?: Array<{
    id: string;
    name: string;
    accessToken: string;
    instagramBusinessId?: string;
    instagramUsername?: string;
  }>;
  updatedAt: string;
}

export interface PublishResult {
  success: boolean;
  platform: SocialPlatform;
  id?: string;
  postType?: 'post' | 'reel' | 'story';
  scheduledFor?: string;
  error?: string;
}
