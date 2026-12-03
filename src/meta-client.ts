import axios, { AxiosError, AxiosInstance } from 'axios';
import { InstagramAccountInfo, MetaPageInfo } from './types';

export interface MetaGraphClientOptions {
  appId: string;
  appSecret: string;
  redirectUri?: string;
  apiVersion?: string;
}

/**
 * Standalone Meta Graph API client for Facebook Pages & Instagram Business accounts.
 * Extracted from Orcayo's commerce-channel-service MetaGraphApiService.
 */
export class MetaGraphClient {
  private readonly apiVersion: string;
  private readonly apiBaseUrl: string;
  private readonly http: AxiosInstance;
  private readonly appId: string;
  private readonly appSecret: string;
  private readonly redirectUri: string;

  constructor(options: MetaGraphClientOptions) {
    this.appId = options.appId;
    this.appSecret = options.appSecret;
    this.redirectUri = options.redirectUri || 'http://localhost:3099/callback';
    this.apiVersion = options.apiVersion || 'v25.0';
    this.apiBaseUrl = `https://graph.facebook.com/${this.apiVersion}`;
    this.http = axios.create({ timeout: 60000 });
  }

  private formatAxiosError(error: unknown, context: string): Error {
    const err = error as AxiosError<any>;
    const metaMsg = err.response?.data?.error?.message;
    const detail = metaMsg ? `${metaMsg} (${JSON.stringify(err.response?.data)})` : err.message;
    return new Error(`${context}: ${detail}`);
  }

  generateOAuthUrl(state: string, redirectUri?: string, extraScopes: string[] = []): string {
    const scopes = Array.from(
      new Set([
        'business_management',
        'pages_show_list',
        'pages_manage_metadata',
        'pages_read_engagement',
        'pages_manage_posts',
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_insights',
        ...extraScopes,
      ]),
    ).join(',');

    const params = new URLSearchParams({
      client_id: this.appId,
      redirect_uri: redirectUri || this.redirectUri,
      scope: scopes,
      response_type: 'code',
      state,
    });

    return `https://www.facebook.com/${this.apiVersion}/dialog/oauth?${params.toString()}`;
  }

  async exchangeCodeForToken(
    code: string,
    redirectUri?: string,
  ): Promise<{ access_token: string; token_type: string; expires_in?: number }> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/oauth/access_token`, {
        params: {
          client_id: this.appId,
          client_secret: this.appSecret,
          redirect_uri: redirectUri || this.redirectUri,
          code,
        },
      });
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to exchange code for token');
    }
  }

  async getLongLivedToken(accessToken: string): Promise<{ accessToken: string; expiresIn?: number }> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/oauth/access_token`, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: this.appId,
          client_secret: this.appSecret,
          fb_exchange_token: accessToken,
        },
      });
      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in,
      };
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to get long-lived token');
    }
  }

  async getPages(accessToken: string): Promise<MetaPageInfo[]> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/me/accounts`, {
        params: {
          access_token: accessToken,
          fields: 'id,name,access_token,followers_count,picture',
        },
      });
      const pages = response.data?.data || [];
      const results: MetaPageInfo[] = [];

      for (const page of pages) {
        const ig = await this.getInstagramAccount(page.id, page.access_token || accessToken).catch(
          () => null,
        );
        results.push({
          id: page.id,
          name: page.name,
          accessToken: page.access_token,
          followersCount: page.followers_count,
          pictureUrl: page.picture?.data?.url,
          instagramAccount: ig,
        });
      }

      return results;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to fetch Facebook pages');
    }
  }

  async getInstagramAccount(pageId: string, accessToken: string): Promise<InstagramAccountInfo | null> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/${pageId}`, {
        params: {
          access_token: accessToken,
          fields: 'instagram_business_account{id,username,followers_count,profile_picture_url}',
        },
      });
      const ig = response.data?.instagram_business_account;
      if (!ig) return null;
      return {
        id: ig.id,
        username: ig.username,
        followersCount: ig.followers_count,
        profilePictureUrl: ig.profile_picture_url,
      };
    } catch {
      return null;
    }
  }

  // ==================== FACEBOOK PUBLISHING ====================

  async publishFacebookPost(
    pageId: string,
    pageAccessToken: string,
    message: string,
    link?: string,
    scheduledPublishTime?: Date,
  ): Promise<{ id: string }> {
    try {
      const payload: Record<string, any> = { message };
      if (link) payload.link = link;
      if (scheduledPublishTime) {
        payload.published = false;
        payload.scheduled_publish_time = Math.floor(scheduledPublishTime.getTime() / 1000);
      }

      const response = await this.http.post(`${this.apiBaseUrl}/${pageId}/feed`, payload, {
        params: { access_token: pageAccessToken },
      });
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to publish Facebook post');
    }
  }

  async publishFacebookPhoto(
    pageId: string,
    pageAccessToken: string,
    imageUrl: string,
    caption?: string,
    scheduledPublishTime?: Date,
  ): Promise<{ id: string; post_id?: string }> {
    try {
      const payload: Record<string, any> = { url: imageUrl };
      if (caption) payload.caption = caption;
      if (scheduledPublishTime) {
        payload.published = false;
        payload.scheduled_publish_time = Math.floor(scheduledPublishTime.getTime() / 1000);
      }

      const response = await this.http.post(`${this.apiBaseUrl}/${pageId}/photos`, payload, {
        params: { access_token: pageAccessToken },
      });
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to publish Facebook photo');
    }
  }

  async publishFacebookVideo(
    pageId: string,
    pageAccessToken: string,
    videoUrl: string,
    description?: string,
    scheduledPublishTime?: Date,
  ): Promise<{ id: string }> {
    try {
      const payload: Record<string, any> = { file_url: videoUrl };
      if (description) payload.description = description;
      if (scheduledPublishTime) {
        payload.published = false;
        payload.scheduled_publish_time = Math.floor(scheduledPublishTime.getTime() / 1000);
      }

      const response = await this.http.post(`${this.apiBaseUrl}/${pageId}/videos`, payload, {
        params: { access_token: pageAccessToken },
      });
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to publish Facebook video');
    }
  }

  async publishFacebookPhotoStory(
    pageId: string,
    pageAccessToken: string,
    imageUrl: string,
  ): Promise<{ post_id?: string; success?: boolean }> {
    try {
      const uploadResponse = await this.http.post(
        `${this.apiBaseUrl}/${pageId}/photos`,
        { url: imageUrl, published: false },
        { params: { access_token: pageAccessToken } },
      );
      const photoId = uploadResponse.data.id;

      const storyResponse = await this.http.post(
        `${this.apiBaseUrl}/${pageId}/photo_stories`,
        { photo_id: photoId },
        { params: { access_token: pageAccessToken } },
      );
      return storyResponse.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to publish Facebook photo story');
    }
  }

  // ==================== INSTAGRAM PUBLISHING ====================

  async createInstagramMediaContainer(
    igUserId: string,
    accessToken: string,
    mediaUrl: string,
    mediaType: 'REELS' | 'STORIES' | 'IMAGE' | 'VIDEO',
    caption?: string,
    shareToFeed = true,
  ): Promise<string> {
    try {
      const payload: Record<string, any> = {};
      if (caption && mediaType !== 'STORIES') payload.caption = caption;

      if (mediaType === 'REELS') {
        payload.media_type = 'REELS';
        payload.video_url = mediaUrl;
        payload.share_to_feed = shareToFeed;
      } else if (mediaType === 'STORIES') {
        payload.media_type = 'STORIES';
        if (/\.(mp4|mov|webm)(\?.*)?$/i.test(mediaUrl)) {
          payload.video_url = mediaUrl;
        } else {
          payload.image_url = mediaUrl;
        }
      } else if (mediaType === 'VIDEO') {
        payload.media_type = 'REELS';
        payload.video_url = mediaUrl;
      } else {
        payload.image_url = mediaUrl;
      }

      const response = await this.http.post(`${this.apiBaseUrl}/${igUserId}/media`, payload, {
        params: { access_token: accessToken },
      });
      return response.data.id;
    } catch (error) {
      throw this.formatAxiosError(error, `Failed to create Instagram media container (${mediaType})`);
    }
  }

  async getMediaContainerStatus(
    containerId: string,
    accessToken: string,
  ): Promise<{ status_code: string; id: string }> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/${containerId}`, {
        params: {
          access_token: accessToken,
          fields: 'status_code,id',
        },
      });
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to get Instagram media container status');
    }
  }

  async publishInstagramMedia(
    igUserId: string,
    accessToken: string,
    creationId: string,
  ): Promise<{ id: string }> {
    try {
      const response = await this.http.post(
        `${this.apiBaseUrl}/${igUserId}/media_publish`,
        { creation_id: creationId },
        { params: { access_token: accessToken } },
      );
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to publish Instagram media');
    }
  }

  async waitAndPublishInstagramMedia(
    igUserId: string,
    accessToken: string,
    mediaUrl: string,
    mediaType: 'REELS' | 'STORIES' | 'IMAGE' | 'VIDEO',
    caption?: string,
    pollIntervalMs = 4000,
    maxAttempts = 15,
  ): Promise<{ id: string }> {
    const creationId = await this.createInstagramMediaContainer(
      igUserId,
      accessToken,
      mediaUrl,
      mediaType,
      caption,
    );

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const status = await this.getMediaContainerStatus(creationId, accessToken);
      if (status.status_code === 'FINISHED') {
        return this.publishInstagramMedia(igUserId, accessToken, creationId);
      }
      if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') {
        throw new Error(`Instagram container failed with status: ${status.status_code}`);
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error('Timed out waiting for Instagram media container to finish processing');
  }

  // ==================== FEED & MANAGEMENT ====================

  async getFacebookFeed(pageId: string, pageAccessToken: string, limit = 20): Promise<any[]> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/${pageId}/feed`, {
        params: {
          access_token: pageAccessToken,
          limit,
          fields: 'id,message,story,created_time,permalink_url,full_picture,shares,likes.summary(true)',
        },
      });
      return response.data?.data || [];
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to fetch Facebook feed');
    }
  }

  async getInstagramMedia(igUserId: string, accessToken: string, limit = 20): Promise<any[]> {
    try {
      const response = await this.http.get(`${this.apiBaseUrl}/${igUserId}/media`, {
        params: {
          access_token: accessToken,
          limit,
          fields: 'id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,username,like_count,comments_count',
        },
      });
      return response.data?.data || [];
    } catch (error) {
      throw this.formatAxiosError(error, 'Failed to fetch Instagram media');
    }
  }

  async updateMedia(
    mediaId: string,
    accessToken: string,
    message: string,
    platform: 'FACEBOOK' | 'INSTAGRAM' = 'FACEBOOK',
  ): Promise<boolean> {
    try {
      const params: Record<string, any> = { access_token: accessToken };
      if (platform === 'INSTAGRAM') {
        params.caption = message;
        params.comment_enabled = true;
      } else {
        params.message = message;
      }
      const response = await this.http.post(`${this.apiBaseUrl}/${mediaId}`, null, { params });
      return Boolean(response.data?.success ?? true);
    } catch (error) {
      throw this.formatAxiosError(error, `Failed to update ${platform} media ${mediaId}`);
    }
  }

  async deleteMedia(mediaId: string, accessToken: string): Promise<boolean> {
    try {
      const response = await this.http.delete(`${this.apiBaseUrl}/${mediaId}`, {
        params: { access_token: accessToken },
      });
      return Boolean(response.data?.success ?? true);
    } catch (error) {
      throw this.formatAxiosError(error, `Failed to delete media ${mediaId}`);
    }
  }

  async replyToComment(commentId: string, accessToken: string, message: string): Promise<{ id: string }> {
    try {
      const response = await this.http.post(
        `${this.apiBaseUrl}/${commentId}/replies`,
        { message },
        { params: { access_token: accessToken } },
      );
      return response.data;
    } catch (error) {
      throw this.formatAxiosError(error, `Failed to reply to comment ${commentId}`);
    }
  }
}
