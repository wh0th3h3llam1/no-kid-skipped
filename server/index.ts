// Owner: lead. Mounts every module. Run with `npm run dev:api`, or `npm run start:op` (secrets from the 1Password Environment).
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { existsSync, readFileSync } from 'node:fs';
import { loadLocalEnv } from './env';

loadLocalEnv(); loadLocalEnv('.env'); // non-secret local defaults from .env.local; never overrides variables injected by `op run`

const { coreRoutes } = await import('./core/routes');
const { portalRoutes } = await import('./portal/routes');
const { inboxRoutes } = await import('./inbox/routes');

const app = new Hono();
app.route('/', coreRoutes);     // /api/**            (agent C)
app.route('/portal', portalRoutes); // mock Bayview portal, labelled Demo site (agent C)
app.route('/inbox', inboxRoutes);   // elf inbox: Scout signs in here through 1Password for Agents (agent C)

if (existsSync('dist/index.html')) {
  app.use('/assets/*', serveStatic({ root: './dist' }));
  app.use('/*', serveStatic({ root: './dist' }));
  const html = readFileSync('dist/index.html', 'utf8');
  app.get('*', (c) => c.html(html)); // SPA fallback
}

const port = Number(process.env.PORT || 8787);
const { dropRefusedKey } = await import('./xai/index'); await dropRefusedKey();
const { adoptPortalAccount } = await import('./onepassword/family'); await adoptPortalAccount();
const { recover } = await import('./core/flows');
// overrideGlobalObjects off: the 1Password SDK needs the real Request and fails with "error sending request" otherwise.
serve({ fetch: app.fetch, port, overrideGlobalObjects: false }, () => { console.log(`WishRelay on http://localhost:${port}`); recover(); });
