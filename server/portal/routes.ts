// Owner: agent C. Mock "Bayview Holiday Toy Portal" (fictional, labelled Demo site). Deliberately plain civic look so it reads
// as an external site. Login + one-time code are real checks, so 1Password for Agents fills something real.
import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import { authenticator } from 'otplib';
import * as F from '../core/flows';

authenticator.options = { window: 1 };
type Stage = 'otp' | 'in';
const sessions = new Map<string, { stage: Stage; at: number }>();
const portalSubmissions: { programId: string; confirmation: string; at: string; zip: string; householdSize: string; ageBands: string[]; identityProvided: boolean }[] = [];

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const page = (title: string, inner: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Bayview Holiday Toy Portal (demo)</title><link rel="icon" href="data:,">
<style>
:root{--ink:#1b2430;--muted:#4b5563;--line:#c9ced6;--bg:#f4f5f7;--card:#fff;--brand:#1f4e79;--warn-bg:#fff4d6;--warn:#6b4a00;--ok:#1d5e3a;--bad:#9b1c1c}
html,body{overflow-x:clip}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,"Times New Roman",serif}
.demo{background:var(--warn-bg);color:var(--warn);padding:8px 16px;font:14px/1.4 system-ui,sans-serif;border-bottom:1px solid var(--line)}
header{background:var(--brand);color:#fff;padding:14px 24px;font:600 18px system-ui,sans-serif}
main{max-width:560px;margin:32px auto;background:var(--card);border:1px solid var(--line);padding:28px}
h1{font-size:26px;margin:0 0 12px}label{display:block;margin:14px 0 4px;font:600 15px system-ui,sans-serif}
input,select,textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line);font:16px system-ui,sans-serif;border-radius:4px}
.hint{color:var(--muted);font:14px system-ui,sans-serif}.err{color:var(--bad);font:600 15px system-ui,sans-serif}.ok{color:var(--ok);font:600 15px system-ui,sans-serif}
button{margin-top:20px;background:var(--brand);color:#fff;border:0;padding:12px 18px;font:600 16px system-ui,sans-serif;border-radius:4px;cursor:pointer}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #f0b400;outline-offset:2px}
fieldset{border:1px solid var(--line);margin-top:18px;padding:12px 14px}legend{font:600 15px system-ui,sans-serif;padding:0 6px}
</style></head><body><div class="demo" role="note">Demo site: Bayview Holiday Toy Portal is fictional, built for the No Kid Skipped demo. Use synthetic data only.</div>
<header>Bayview Holiday Toy Portal</header><main>${inner}</main></body></html>`;

const sess = (c: Context) => { const id = getCookie(c, 'portal_sid'); return id ? sessions.get(id) ?? null : null; };
const startSess = (c: Context, stage: Stage) => { const id = randomBytes(16).toString('hex'); sessions.set(id, { stage, at: Date.now() }); setCookie(c, 'portal_sid', id, { httpOnly: true, sameSite: 'Lax', path: '/portal' }); };
const setStage = (c: Context, stage: Stage) => { const id = getCookie(c, 'portal_sid'); if (id && sessions.has(id)) sessions.set(id, { stage, at: Date.now() }); };

const programOf = (id: unknown) => { const p = String(id || 'bayview'); return F.isDemoPortal(p) ? p : 'bayview'; };

export const portalRoutes = new Hono();
portalRoutes.get('/', (c) => c.redirect('/portal/login'));

portalRoutes.get('/login', (c) => c.html(page('Sign in', `<h1>Sign in</h1><p class="hint">Families apply here for holiday toys. Deadline December 16.</p>
${c.req.query('e') ? '<p class="err" role="alert">That username or password is not right.</p>' : ''}
<form method="post" action="/portal/login" autocomplete="on">
<label for="username">Username</label><input id="username" name="username" autocomplete="username" required>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in</button></form>`)));

portalRoutes.post('/login', async (c) => {
  const f = await c.req.parseBody();
  const ok = F.safeEqual(String(f.username || ''), process.env.PORTAL_USER!) && F.safeEqual(String(f.password || ''), process.env.PORTAL_PASSWORD!);
  if (!ok) return c.redirect('/portal/login?e=1');
  startSess(c, 'otp'); F.markPortal('login');
  return c.redirect('/portal/otp');
});

portalRoutes.get('/otp', (c) => {
  if (!sess(c)) return c.redirect('/portal/login');
  return c.html(page('One-time code', `<h1>Enter your one-time code</h1><p class="hint">Open your authenticator and enter the 6-digit code.</p>
${c.req.query('e') ? '<p class="err" role="alert">That code did not match. Try the current code.</p>' : ''}
<form method="post" action="/portal/otp"><label for="code">6-digit code</label>
<input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>
<button type="submit">Verify</button></form>`));
});

portalRoutes.post('/otp', async (c) => {
  const s = sess(c); if (!s) return c.redirect('/portal/login');
  const code = String((await c.req.parseBody()).code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code) || !authenticator.check(code, process.env.PORTAL_TOTP_SECRET!)) return c.redirect('/portal/otp?e=1');
  setStage(c, 'in'); F.markPortal('totp');
  return c.redirect('/portal/apply');
});

portalRoutes.get('/apply', (c) => {
  const s = sess(c); if (!s || s.stage !== 'in') return c.redirect('/portal/login');
  const programId = programOf(c.req.query('program'));
  // Real evidence of a completed sign-in: the login and one-time code both passed.
  if (['draft', 'sign_in_requested'].includes(F.getApp(programId)?.status ?? '')) F.applicationEvent(programId, 'signed_in', 'Portal confirmed the login and one-time code');
  return c.html(page('Apply', `<h1>Holiday toy application</h1><p class="ok">Signed in.</p>
<form id="application-form" method="post" action="/portal/apply"><input type="hidden" name="program" value="${esc(programId)}">
<fieldset><legend>Household</legend>
<label for="zip">ZIP code</label><input id="zip" name="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code" required>
<label for="hh">Household size</label><input id="hh" name="household_size" inputmode="numeric" required>
<label for="ages">Children's age bands</label><input id="ages" name="age_bands" placeholder="e.g. 4-6, 9-11" required></fieldset>
<fieldset><legend>Parent provides with 1Password autofill</legend>
<p class="hint">Filled from 1Password. Nothing is sent until the parent approves.</p>
<label for="name">Parent full name</label><input id="name" name="name" autocomplete="name">
<label for="addr">Home address</label><input id="addr" name="address" autocomplete="street-address">
<label for="tel">Phone</label><input id="tel" name="phone" type="tel" autocomplete="tel">
<label for="need">Explain your need</label><textarea id="need" name="need" rows="4"></textarea></fieldset>
<p class="hint">Documents are not uploaded here. Bring photo ID and proof of address to pickup.</p>
<button type="submit">Submit application</button></form>`));
});

portalRoutes.post('/apply', async (c) => {
  const s = sess(c); if (!s || s.stage !== 'in') return c.redirect('/portal/login');
  const f = await c.req.parseBody();
  const programId = programOf(f.program); const confirmation = F.portalSubmitted(programId);
  if (!confirmation) return c.html(page('Approval needed', `<h1>The parent has not approved this</h1><p class="err" role="alert">Nothing was submitted.</p><p>The parent approves it in No Kid Skipped first.</p>`), 403);
  // Identity values are never stored: only whether they were provided.
  portalSubmissions.push({ programId, confirmation, at: new Date().toISOString(), zip: String(f.zip || '').slice(0, 5), householdSize: String(f.household_size || '').slice(0, 3),
    ageBands: String(f.age_bands || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean).slice(0, 6), identityProvided: Boolean(f.name && f.address) });
  return c.redirect('/portal/status');
});

portalRoutes.get('/status', (c) => {
  const s = sess(c); if (!s || s.stage !== 'in') return c.redirect('/portal/login');
  const last = portalSubmissions[portalSubmissions.length - 1]; const app = last ? F.getApp(last.programId) : null; const picked = app && ['accepted', 'pickup_scheduled'].includes(app.status);
  return c.html(page('Status', `<h1>Application status</h1>${last ? `<p class="ok">Received (demo) on ${esc(new Date(last.at).toLocaleString('en-US'))}.</p>
<p>Confirmation ${esc(last.confirmation)}.</p><p>${picked ? `Selected. Pickup: ${esc(app.pickup ?? 'to be announced')}. Bring photo ID and proof of address.` : 'The drawing has not happened yet.'}</p>` : '<p>No application yet.</p>'}
<form method="post" action="/portal/logout"><button type="submit">Sign out</button></form>`));
});
portalRoutes.post('/logout', (c) => { const id = getCookie(c, 'portal_sid'); if (id) sessions.delete(id); deleteCookie(c, 'portal_sid', { path: '/portal' }); return c.redirect('/portal/login'); });
