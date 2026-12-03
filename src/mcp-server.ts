#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createMetaSocialRuntime } from './config';

function textResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

async function main() {
  const { publisher } = createMetaSocialRuntime();

  const server = new McpServer({
    name: 'orcayo-meta-social',
    version: '1.0.0',
  });

  const addTool = <T extends Record<string, z.ZodTypeAny>>(
    name: string,
    description: string,
    schema: T,
    handler: (args: { [K in keyof T]: z.infer<T[K]> }) => Promise<unknown>,
  ) => {
    (server.tool as any)(name, description, schema, async (args: any) => textResult(await handler(args)));
  };

  addTool(
    'meta_get_status',
    'Get connected Facebook Page, linked Instagram Business account, and available pages.',
    { accountKey: z.string().optional().describe('Account profile key (default: "default")') },
    async ({ accountKey }) => publisher.getStatus(accountKey || 'default'),
  );

  addTool(
    'meta_select_page',
    'Switch the active Facebook Page and linked Instagram Business account.',
    {
      pageId: z.string().describe('Facebook Page ID to activate'),
      accountKey: z.string().optional(),
    },
    async ({ pageId, accountKey }) => publisher.selectPage(pageId, accountKey || 'default'),
  );

  addTool(
    'meta_publish_facebook_post',
    'Publish or schedule a text, link, or photo post to the connected Facebook Page.',
    {
      message: z.string().describe('Post text/caption'),
      link: z.string().url().optional().describe('Optional URL to attach'),
      imageUrl: z.string().url().optional().describe('Optional public image URL'),
      scheduledFor: z.string().optional().describe('Optional ISO-8601 future timestamp'),
      accountKey: z.string().optional(),
    },
    async ({ message, link, imageUrl, scheduledFor, accountKey }) =>
      publisher.publishFacebookPost(message, {
        link,
        imageUrl,
        scheduledFor: scheduledFor ? new Date(scheduledFor) : undefined,
        accountKey: accountKey || 'default',
      }),
  );

  addTool(
    'meta_publish_facebook_reel',
    'Publish or schedule a video/Reel to the connected Facebook Page.',
    {
      videoUrl: z.string().url().describe('Public video URL'),
      description: z.string().optional(),
      scheduledFor: z.string().optional().describe('Optional ISO-8601 future timestamp'),
      accountKey: z.string().optional(),
    },
    async ({ videoUrl, description, scheduledFor, accountKey }) =>
      publisher.publishFacebookReel(videoUrl, description, {
        scheduledFor: scheduledFor ? new Date(scheduledFor) : undefined,
        accountKey: accountKey || 'default',
      }),
  );

  addTool(
    'meta_publish_instagram',
    'Publish an Image, Reel, or Story to the connected Instagram Business account.',
    {
      mediaUrl: z.string().url().describe('Public image or video URL'),
      mediaType: z.enum(['IMAGE', 'REELS', 'STORIES']).default('IMAGE'),
      caption: z.string().optional(),
      accountKey: z.string().optional(),
    },
    async ({ mediaUrl, mediaType, caption, accountKey }) =>
      publisher.publishInstagramPost(mediaUrl, mediaType, caption, accountKey || 'default'),
  );

  addTool(
    'meta_get_feed',
    'Fetch recent posts from the connected Facebook Page or Instagram Business account.',
    {
      platform: z.enum(['FACEBOOK', 'INSTAGRAM']),
      limit: z.number().int().min(1).max(50).optional(),
      accountKey: z.string().optional(),
    },
    async ({ platform, limit, accountKey }) =>
      publisher.getFeed(platform, limit || 20, accountKey || 'default'),
  );

  addTool(
    'meta_update_post',
    'Update the message or caption of an existing Facebook or Instagram post.',
    {
      mediaId: z.string(),
      message: z.string(),
      platform: z.enum(['FACEBOOK', 'INSTAGRAM']).default('FACEBOOK'),
      accountKey: z.string().optional(),
    },
    async ({ mediaId, message, platform, accountKey }) =>
      publisher.updatePost(mediaId, message, platform, accountKey || 'default'),
  );

  addTool(
    'meta_delete_post',
    'Delete a post or media item from Facebook or Instagram.',
    {
      mediaId: z.string(),
      platform: z.enum(['FACEBOOK', 'INSTAGRAM']).default('FACEBOOK'),
      accountKey: z.string().optional(),
    },
    async ({ mediaId, platform, accountKey }) =>
      publisher.deletePost(mediaId, platform, accountKey || 'default'),
  );

  addTool(
    'meta_reply_comment',
    'Reply to a Facebook or Instagram comment.',
    {
      commentId: z.string(),
      message: z.string(),
      accountKey: z.string().optional(),
    },
    async ({ commentId, message, accountKey }) =>
      publisher.replyToComment(commentId, message, accountKey || 'default'),
  );

  addTool(
    'meta_refresh_token',
    'Refresh the stored long-lived Meta User Access Token.',
    { accountKey: z.string().optional() },
    async ({ accountKey }) => publisher.refreshToken(accountKey || 'default'),
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('MCP server fatal error:', err);
  process.exit(1);
});
