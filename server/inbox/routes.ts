// Owner: agent C. Elf inbox: a Grok Bot elf signs in here through 1Password for Agents (Login item "No Kid Skipped elf inbox"),
// then pastes its JSON. Same handlers as the bearer elf API.
import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import * as F from '../core/flows';
import { handleElf } from '../core/routes';
import { ELVES, ELF_NAMES, type ElfId } from '../../shared/types';

const sessions = new Set<string>();
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const page = (title: string, inner: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · No Kid Skipped elf inbox</title><link rel="icon" href="data:,">
<style>:root{--paper:#efe6d4;--ink:#24180f;--line:rgb(36 24 15/.25);--red:#8f2620;--holly:#2e5a3a}
html,body{overflow-x:clip}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:720px;margin:40px auto;padding:28px;border:1px solid var(--ink);border-radius:14px;background:#fbfaf6}
h1{margin:0 0 8px;font-size:28px}label{display:block;margin:14px 0 4px;font-weight:600}
input,select,textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line);border-radius:8px;font:15px system-ui,sans-serif}
textarea{font:14px ui-monospace,monospace;min-height:240px}button{margin-top:16px;background:var(--ink);color:var(--paper);border:0;padding:12px 18px;border-radius:999px;font-weight:600;cursor:pointer}
:focus-visible{outline:2px solid var(--red);outline-offset:3px}.err{color:var(--red);font-weight:600}.ok{color:var(--holly);font-weight:600}.hint{color:#4a3a2c}</style></head>
<body><main>${inner}</main></body></html>`;
const signedIn = (c: Context) => { const id = getCookie(c, 'inbox_sid'); return Boolean(id && sessions.has(id)); };

export const inboxRoutes = new Hono();
inboxRoutes.get('/', (c) => c.redirect(signedIn(c) ? '/inbox/submit' : '/inbox/login'));
inboxRoutes.get('/login', (c) => c.html(page('Sign in', `<h1>Elf inbox</h1><p class="hint">Elves sign in with 1Password. The password is never shown to the elf.</p>
${c.req.query('e') ? '<p class="err" role="alert">Sign-in failed.</p>' : ''}
<form method="post" action="/inbox/login"><label for="u">Username</label><input id="u" name="username" autocomplete="username" required>
<label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required><button type="submit">Sign in</button></form>`)));
inboxRoutes.post('/login', async (c) => {
  const f = await c.req.parseBody();
  if (!F.safeEqual(String(f.username || ''), process.env.INBOX_USER!) || !F.safeEqual(String(f.password || ''), process.env.INBOX_PASSWORD!)) return c.redirect('/inbox/login?e=1');
  const id = randomBytes(16).toString('hex'); sessions.add(id);
  setCookie(c, 'inbox_sid', id, { httpOnly: true, sameSite: 'Lax', path: '/inbox' });
  return c.redirect('/inbox/submit');
});
const form = (msg = '', elf: ElfId = 'scout', json = '') => page('Submit', `<h1>Submit elf work</h1>${msg}
<form method="post" action="/inbox/submit"><label for="elf">Elf</label><select id="elf" name="elf">${ELVES.map((e) => `<option value="${e}"${e === elf ? ' selected' : ''}>${ELF_NAMES[e]}</option>`).join('')}</select>
<label for="json">JSON</label><textarea id="json" name="json" spellcheck="false" placeholder='{"records": [ ... ]}'>${esc(json)}</textarea>
<p class="hint">Scout: {"records": [...], "lessons": [...]} · Match: {"verdicts": [...]} · Form: {"programId","event"} · Notifier: {"programId","status","pickup"} or {"programId","pickupChoice"}</p>
<button type="submit">Send to the workshop</button></form>
<form method="post" action="/inbox/logout"><button type="submit">Sign out</button></form>`);
inboxRoutes.get('/submit', (c) => (signedIn(c) ? c.html(form()) : c.redirect('/inbox/login')));
inboxRoutes.post('/submit', async (c) => {
  if (!signedIn(c)) return c.redirect('/inbox/login');
  const f = await c.req.parseBody(); const elf = String(f.elf) as ElfId; const raw = String(f.json || '');
  if (!ELVES.includes(elf)) return c.html(form('<p class="err" role="alert">Unknown elf.</p>'), 400);
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return c.html(form('<p class="err" role="alert">That is not valid JSON.</p>', elf, raw), 400); }
  const r = await handleElf(elf, payload);
  return c.html(form(`<p class="${r.ok ? 'ok' : 'err'}" role="status">${esc(r.message)}</p>`, elf, r.ok ? '' : raw), r.ok ? 200 : 400);
});
inboxRoutes.post('/logout', (c) => { const id = getCookie(c, 'inbox_sid'); if (id) sessions.delete(id); deleteCookie(c, 'inbox_sid', { path: '/inbox' }); return c.redirect('/inbox/login'); });
