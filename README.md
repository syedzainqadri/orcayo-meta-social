# @orcayo/meta-social

Standalone, private Meta (Facebook Pages & Instagram Business) OAuth, encrypted token management, publishing SDK, CLI, and local `stdio` MCP server.

## Features
- **Localhost OAuth Callback (`orcayo-meta auth`)**: Spins up a temporary `http://localhost:3099/callback` server to capture Meta's OAuth code, exchange for a 60-day long-lived token, discover Pages & linked Instagram Business accounts, and store them AES-256-CBC encrypted in `.meta-tokens.enc.json` (no live server or database required).
- **Direct Token Fallback**: Supports `META_ACCESS_TOKEN`, `FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN`, and `IG_BUSINESS_ID` directly in `.env` for headless/System User setups.
- **Facebook & Instagram Publishing**: Posts, Photos, Reels/Videos, Stories, scheduled posts, feed reading, editing, deleting, and comment replies.
- **Local MCP Server (`orcayo-meta-mcp`)**: Exposes tools over `stdio` for AI agents (Antigravity, Claude, etc.).

## Setup
```bash
npm install
npm run build
cp .env.example .env
# Fill in FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, and a 64-char hex ENCRYPTION_KEY
```

### 1. Authorize Locally
Add `http://localhost:3099/callback` to **Valid OAuth Redirect URIs** in your Meta App, then run:
```bash
npm run auth
```

### 2. Use as a Local MCP Server
```json
{
  "mcpServers": {
    "orcayo-meta-social": {
      "command": "node",
      "args": ["/path/to/orcayo-meta-social/dist/mcp-server.js"],
      "env": {
        "FACEBOOK_APP_ID": "...",
        "FACEBOOK_APP_SECRET": "...",
        "ENCRYPTION_KEY": "...",
        "META_TOKEN_STORE_PATH": "/path/to/orcayo-meta-social/.meta-tokens.enc.json"
      }
    }
  }
}
```

### 3. Use in Another Node/NestJS Project
```bash
npm install /path/to/orcayo-meta-social
```
```ts
import { createMetaSocialRuntime } from '@orcayo/meta-social';
const { publisher } = createMetaSocialRuntime();
await publisher.publishFacebookPost('Hello from @orcayo/meta-social!');
```
