import * as http from 'http';
import * as crypto from 'crypto';
import { MetaGraphClient } from './meta-client';
import { LocalTokenStore } from './token-store';
import { StoredAccount } from './types';

export interface LocalOAuthResult {
  account: StoredAccount;
  pagesCount: number;
}

/**
 * Starts a temporary local HTTP server to capture Meta's OAuth callback
 * without needing a live remote server.
 */
export async function runLocalOAuthFlow(
  client: MetaGraphClient,
  store: LocalTokenStore,
  options: {
    redirectUri?: string;
    accountKey?: string;
    preferredPageId?: string;
    onAuthUrl?: (url: string) => void;
    timeoutMs?: number;
  } = {},
): Promise<LocalOAuthResult> {
  const redirectUri = options.redirectUri || process.env.FACEBOOK_OAUTH_REDIRECT_URI || 'http://localhost:3099/callback';
  const parsed = new URL(redirectUri);
  const port = Number(parsed.port || 3099);
  const callbackPath = parsed.pathname || '/callback';
  const accountKey = options.accountKey || 'default';
  const state = crypto.randomBytes(16).toString('hex');
  const authUrl = client.generateOAuthUrl(state, redirectUri);

  return new Promise<LocalOAuthResult>((resolve, reject) => {
    let settled = false;
    const server = http.createServer(async (req, res) => {
      try {
        if (!req.url) return;
        const reqUrl = new URL(req.url, `http://localhost:${port}`);
        if (reqUrl.pathname !== callbackPath) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }

        const errorParam = reqUrl.searchParams.get('error_description') || reqUrl.searchParams.get('error');
        if (errorParam) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end(`<h2>Meta Authorization Failed</h2><p>${errorParam}</p>`);
          settled = true;
          server.close();
          reject(new Error(`Meta OAuth error: ${errorParam}`));
          return;
        }

        const code = reqUrl.searchParams.get('code');
        const returnedState = reqUrl.searchParams.get('state');
        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>Invalid OAuth state or missing code</h2>');
          settled = true;
          server.close();
          reject(new Error('Invalid OAuth state or missing authorization code'));
          return;
        }

        const shortToken = await client.exchangeCodeForToken(code, redirectUri);
        const longToken = await client.getLongLivedToken(shortToken.access_token);
        const pages = await client.getPages(longToken.accessToken);

        if (!pages.length) {
          throw new Error('No Facebook Pages found for this Meta account.');
        }

        const selectedPage =
          (options.preferredPageId && pages.find((p) => p.id === options.preferredPageId)) ||
          pages.find((p) => p.instagramAccount) ||
          pages[0];

        const expiryDate = new Date(
          Date.now() + (longToken.expiresIn ? longToken.expiresIn * 1000 : 55 * 24 * 60 * 60 * 1000),
        ).toISOString();

        const account: StoredAccount = {
          accountKey,
          userAccessToken: longToken.accessToken,
          tokenExpiry: expiryDate,
          pageId: selectedPage.id,
          pageName: selectedPage.name,
          pageAccessToken: selectedPage.accessToken,
          instagramBusinessId: selectedPage.instagramAccount?.id,
          instagramUsername: selectedPage.instagramAccount?.username,
          pages: pages.map((p) => ({
            id: p.id,
            name: p.name,
            accessToken: p.accessToken,
            instagramBusinessId: p.instagramAccount?.id,
            instagramUsername: p.instagramAccount?.username,
          })),
          updatedAt: new Date().toISOString(),
        };

        store.saveAccount(account);

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          `<h2>Meta Account Connected!</h2>
           <p><strong>Facebook Page:</strong> ${selectedPage.name} (${selectedPage.id})</p>
           <p><strong>Instagram:</strong> ${selectedPage.instagramAccount ? `@${selectedPage.instagramAccount.username} (${selectedPage.instagramAccount.id})` : 'None linked to this page'}</p>
           <p>You can close this tab and return to your terminal / AI agent.</p>`,
        );

        settled = true;
        server.close();
        resolve({ account, pagesCount: pages.length });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/html' });
        res.end(`<h2>Error</h2><p>${(err as Error).message}</p>`);
        if (!settled) {
          settled = true;
          server.close();
          reject(err);
        }
      }
    });

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        server.close();
        reject(new Error('OAuth callback timed out waiting for browser authorization.'));
      }
    }, options.timeoutMs || 180000);

    server.on('close', () => clearTimeout(timeout));
    server.listen(port, '127.0.0.1', () => {
      if (options.onAuthUrl) {
        options.onAuthUrl(authUrl);
      }
    });
  });
}
