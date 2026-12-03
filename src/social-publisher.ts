import { MetaGraphClient } from './meta-client';
import { LocalTokenStore } from './token-store';
import { PublishResult, SocialPlatform, StoredAccount } from './types';

/**
 * High-level Facebook & Instagram publisher backed by LocalTokenStore and MetaGraphClient.
 */
export class SocialPublisher {
  constructor(
    private readonly client: MetaGraphClient,
    private readonly store: LocalTokenStore,
  ) {}

  private requireAccount(accountKey = 'default'): StoredAccount {
    const account = this.store.getAccount(accountKey);
    if (!account) {
      throw new Error(
        `No connected Meta account found for "${accountKey}". Run "orcayo-meta auth" or set META_ACCESS_TOKEN and FB_PAGE_ID in .env.`,
      );
    }
    return account;
  }

  getStatus(accountKey = 'default') {
    const account = this.store.getAccount(accountKey);
    if (!account) {
      return { connected: false, accountKey };
    }
    return {
      connected: true,
      accountKey: account.accountKey,
      pageId: account.pageId,
      pageName: account.pageName,
      instagramBusinessId: account.instagramBusinessId,
      instagramUsername: account.instagramUsername,
      tokenExpiry: account.tokenExpiry,
      pages: (account.pages || []).map((p) => ({
        id: p.id,
        name: p.name,
        instagramBusinessId: p.instagramBusinessId,
        instagramUsername: p.instagramUsername,
      })),
      updatedAt: account.updatedAt,
    };
  }

  selectPage(pageId: string, accountKey = 'default') {
    const account = this.requireAccount(accountKey);
    const page = account.pages?.find((p) => p.id === pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found in stored pages for "${accountKey}".`);
    }
    account.pageId = page.id;
    account.pageName = page.name;
    account.pageAccessToken = page.accessToken;
    account.instagramBusinessId = page.instagramBusinessId;
    account.instagramUsername = page.instagramUsername;
    account.updatedAt = new Date().toISOString();
    this.store.saveAccount(account);
    return this.getStatus(accountKey);
  }

  async refreshToken(accountKey = 'default') {
    const account = this.requireAccount(accountKey);
    const refreshed = await this.client.getLongLivedToken(account.userAccessToken);
    account.userAccessToken = refreshed.accessToken;
    account.tokenExpiry = new Date(
      Date.now() + (refreshed.expiresIn ? refreshed.expiresIn * 1000 : 55 * 24 * 60 * 60 * 1000),
    ).toISOString();
    account.updatedAt = new Date().toISOString();
    this.store.saveAccount(account);
    return { success: true, tokenExpiry: account.tokenExpiry };
  }

  async publishFacebookPost(
    message: string,
    options: { link?: string; imageUrl?: string; scheduledFor?: Date; accountKey?: string } = {},
  ): Promise<PublishResult> {
    const account = this.requireAccount(options.accountKey);
    if (options.imageUrl) {
      const res = await this.client.publishFacebookPhoto(
        account.pageId,
        account.pageAccessToken,
        options.imageUrl,
        message,
        options.scheduledFor,
      );
      return {
        success: true,
        platform: 'FACEBOOK',
        postType: 'post',
        id: res.post_id || res.id,
        scheduledFor: options.scheduledFor?.toISOString(),
      };
    }

    const res = await this.client.publishFacebookPost(
      account.pageId,
      account.pageAccessToken,
      message,
      options.link,
      options.scheduledFor,
    );
    return {
      success: true,
      platform: 'FACEBOOK',
      postType: 'post',
      id: res.id,
      scheduledFor: options.scheduledFor?.toISOString(),
    };
  }

  async publishFacebookReel(
    videoUrl: string,
    description?: string,
    options: { scheduledFor?: Date; accountKey?: string } = {},
  ): Promise<PublishResult> {
    const account = this.requireAccount(options.accountKey);
    const res = await this.client.publishFacebookVideo(
      account.pageId,
      account.pageAccessToken,
      videoUrl,
      description,
      options.scheduledFor,
    );
    return {
      success: true,
      platform: 'FACEBOOK',
      postType: 'reel',
      id: res.id,
      scheduledFor: options.scheduledFor?.toISOString(),
    };
  }

  async publishFacebookPhotoStory(imageUrl: string, accountKey = 'default'): Promise<PublishResult> {
    const account = this.requireAccount(accountKey);
    const res = await this.client.publishFacebookPhotoStory(
      account.pageId,
      account.pageAccessToken,
      imageUrl,
    );
    return {
      success: true,
      platform: 'FACEBOOK',
      postType: 'story',
      id: res.post_id,
    };
  }

  async publishInstagramPost(
    mediaUrl: string,
    mediaType: 'IMAGE' | 'REELS' | 'STORIES' = 'IMAGE',
    caption?: string,
    accountKey = 'default',
  ): Promise<PublishResult> {
    const account = this.requireAccount(accountKey);
    if (!account.instagramBusinessId) {
      throw new Error('No Instagram Business account is linked to the selected Facebook Page.');
    }
    const res = await this.client.waitAndPublishInstagramMedia(
      account.instagramBusinessId,
      account.pageAccessToken || account.userAccessToken,
      mediaUrl,
      mediaType,
      caption,
    );
    return {
      success: true,
      platform: 'INSTAGRAM',
      postType: mediaType === 'REELS' ? 'reel' : mediaType === 'STORIES' ? 'story' : 'post',
      id: res.id,
    };
  }

  async getFeed(platform: SocialPlatform, limit = 20, accountKey = 'default') {
    const account = this.requireAccount(accountKey);
    if (platform === 'FACEBOOK') {
      return this.client.getFacebookFeed(account.pageId, account.pageAccessToken, limit);
    }
    if (!account.instagramBusinessId) {
      throw new Error('No Instagram Business account is linked to the selected Facebook Page.');
    }
    return this.client.getInstagramMedia(
      account.instagramBusinessId,
      account.pageAccessToken || account.userAccessToken,
      limit,
    );
  }

  async updatePost(
    mediaId: string,
    message: string,
    platform: SocialPlatform = 'FACEBOOK',
    accountKey = 'default',
  ) {
    const account = this.requireAccount(accountKey);
    const token = platform === 'FACEBOOK' ? account.pageAccessToken : account.pageAccessToken || account.userAccessToken;
    const success = await this.client.updateMedia(mediaId, token, message, platform);
    return { success, mediaId, platform };
  }

  async deletePost(mediaId: string, platform: SocialPlatform = 'FACEBOOK', accountKey = 'default') {
    const account = this.requireAccount(accountKey);
    const token = platform === 'FACEBOOK' ? account.pageAccessToken : account.pageAccessToken || account.userAccessToken;
    const success = await this.client.deleteMedia(mediaId, token);
    return { success, mediaId, platform };
  }

  async replyToComment(commentId: string, message: string, accountKey = 'default') {
    const account = this.requireAccount(accountKey);
    const res = await this.client.replyToComment(commentId, account.pageAccessToken, message);
    return { success: true, id: res.id };
  }
}
