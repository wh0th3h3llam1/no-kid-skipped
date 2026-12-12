// Agent E: Playwright functional + visual QA against a running server. Usage: node tests/e2e.mjs [baseURL] [outDir]
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8787';
const out = process.argv[3] || 'test-results';
const results = [];
const log = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => { if (m.type() === 'error') log.push('console: ' + m.text()); });
page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => log.push('reqfail: ' + r.url()));
const step = async (name, fn) => { try { await fn(); results.push([name, 'PASS']); } catch (e) { results.push([name, 'FAIL ' + String(e.message).split('\n')[0]]); } await page.screenshot({ path: `${out}/${String(results.length).padStart(2, '0')}-${name}.png` }).catch(() => {}); };
const post = (p, b) => page.evaluate(([p, b]) => fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.status), [p, b]);

await step('landing', async () => { await page.goto(base + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(4000); await page.getByRole('link', { name: /get help/i }).first().waitFor({ timeout: 5000 }); });
await step('app-load', async () => { await page.goto(base + '/app', { waitUntil: 'networkidle' }); await post('/api/admin/reset'); await page.waitForTimeout(4000); });
await step('simulate-scout', async () => { if (await post('/api/admin/simulate/scout') >= 400) throw new Error('scout sim'); await page.waitForTimeout(5000); await page.getByText(/Bayview/).first().waitFor({ timeout: 5000 }); });
await step('simulate-match', async () => { if (await post('/api/admin/simulate/match') >= 400) throw new Error('match sim'); await page.waitForTimeout(4000); });
await step('scroll-check', async () => { await page.mouse.wheel(0, 1600); await page.waitForTimeout(2500); });
await step('application-signin', async () => { if (await post('/api/admin/simulate/application') >= 400) throw new Error('app sim'); await page.waitForTimeout(3000); });
await step('approve-signin', async () => {
  const s = await page.evaluate(() => fetch('/api/snapshot').then((r) => r.json()));
  const a = s.approvals.find((x) => x.status === 'pending'); if (!a) throw new Error('no pending approval');
  await post(`/api/approvals/${a.id}/resolve`, { decision: 'approved' }); await page.waitForTimeout(3500);
});
await step('late-open', async () => { await post('/api/admin/late', { open: true }); await page.waitForTimeout(4000); });
await step('proof', async () => { const p = await page.evaluate(() => fetch('/api/proof').then((r) => r.json())); results.push(['proof-json', JSON.stringify({ xai: p.xai?.configured, op: p.opRun?.active, leak: p.leakcheck?.matches, vault: p.vault?.source, stripe: p.stripe?.mode })]); });
await step('give', async () => { await page.goto(base + '/give', { waitUntil: 'networkidle' }); await page.waitForTimeout(3500); });
await step('start', async () => { await page.goto(base + '/start', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); });
await step('privacy', async () => { await page.goto(base + '/app/privacy', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); });
await step('portal-login-page', async () => { await page.goto(base + '/portal/login'); await page.locator('input[autocomplete="username"]').waitFor({ timeout: 3000 }); });
const fps = await page.goto(base + '/app').then(() => page.waitForTimeout(3000)).then(() => page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : r(Math.round(n / 2)); }; requestAnimationFrame(f); })));
console.log(JSON.stringify({ results, fps, errors: log.slice(0, 20) }, null, 1));
await browser.close();
