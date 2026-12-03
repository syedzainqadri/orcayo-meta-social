#!/usr/bin/env node
import { createMetaSocialRuntime } from './config';
import { runLocalOAuthFlow } from './oauth-local';

async function main() {
  const [, , command, ...args] = process.argv;

  if (!command || command === 'help' || command === '--help') {
    console.log(`
@orcayo/meta-social CLI

Commands:
  auth [accountKey]                      Start local OAuth callback server (localhost:3099)
  status [accountKey]                    Show connected Facebook Page & Instagram account
  select-page <pageId> [accountKey]      Switch active Facebook Page & linked Instagram account
  refresh [accountKey]                   Refresh long-lived Meta user token
  publish-fb <message> [imageUrl]        Publish a post (or photo) to Facebook Page
  publish-ig <imageUrl> [caption]        Publish an image post to Instagram Business
`);
    return;
  }

  const { client, store, publisher, config } = createMetaSocialRuntime();

  switch (command) {
    case 'auth': {
      const accountKey = args[0] || 'default';
      console.log(`Starting local OAuth callback server on ${config.redirectUri}...`);
      const result = await runLocalOAuthFlow(client, store, {
        accountKey,
        redirectUri: config.redirectUri,
        onAuthUrl: (url) => {
          console.log('\nOpen this URL in your browser to authorize Facebook & Instagram:\n');
          console.log(url);
          console.log('\nWaiting for callback...');
        },
      });
      console.log('\nConnected successfully!');
      console.log(`  Page: ${result.account.pageName} (${result.account.pageId})`);
      console.log(
        `  Instagram: ${result.account.instagramUsername ? `@${result.account.instagramUsername} (${result.account.instagramBusinessId})` : 'None linked'}`,
      );
      console.log(`  Encrypted tokens saved to: ${store.getStorePath()}`);
      break;
    }

    case 'status': {
      const accountKey = args[0] || 'default';
      console.log(JSON.stringify(publisher.getStatus(accountKey), null, 2));
      break;
    }

    case 'select-page': {
      const [pageId, accountKey = 'default'] = args;
      if (!pageId) throw new Error('Usage: orcayo-meta select-page <pageId> [accountKey]');
      console.log(JSON.stringify(publisher.selectPage(pageId, accountKey), null, 2));
      break;
    }

    case 'refresh': {
      const accountKey = args[0] || 'default';
      console.log(JSON.stringify(await publisher.refreshToken(accountKey), null, 2));
      break;
    }

    case 'publish-fb': {
      const [message, imageUrl] = args;
      if (!message) throw new Error('Usage: orcayo-meta publish-fb <message> [imageUrl]');
      console.log(JSON.stringify(await publisher.publishFacebookPost(message, { imageUrl }), null, 2));
      break;
    }

    case 'publish-ig': {
      const [imageUrl, caption] = args;
      if (!imageUrl) throw new Error('Usage: orcayo-meta publish-ig <imageUrl> [caption]');
      console.log(JSON.stringify(await publisher.publishInstagramPost(imageUrl, 'IMAGE', caption), null, 2));
      break;
    }

    default:
      throw new Error(`Unknown command: ${command}. Run "orcayo-meta help" for usage.`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
