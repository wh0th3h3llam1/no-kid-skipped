// End-to-end check of the agents and the rules that protect the family. Starts its own server on a throwaway database.
// Usage: node tests/agents.mjs   (no keys needed: 1Password and Grok run in placeholder mode)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = '8791', B = `http://localhost:${PORT}`, dir = mkdtempSync(join(tmpdir(), 'nks-'));
const env = { ...process.env, PORT, NKS_DB: join(dir, 't.db'), FILLER_HEADLESS: '1', PARENT_PASSCODE: 'test-pass', SESSION_SECRET: 'test-session',
  ELF_TOKEN_SCOUT: 't-scout', ELF_TOKEN_MATCH: 't-match', ELF_TOKEN_APPLICATION: 't-form', ELF_TOKEN_FOLLOWUP: 't-notify', ELF_TOKEN_SECONDCHANCE: 't-docs',
  XAI_API_KEY: '', OP_SERVICE_ACCOUNT_TOKEN: '', GROK_BOT_WEBHOOK_URL: '', GROK_BOT_WEBHOOK_KEY: '' };
let pass = 0, fail = 0, server, cookie = '', out = '';
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ` :: ${JSON.stringify(extra)?.slice(0, 300)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => { server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env }); for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { out += d; }); for (let i = 0; i < 60; i++) { if (await fetch(`${B}/api/session`).catch(() => null)) return; await sleep(250); } throw new Error(`server did not start: ${out}`); };
const down = () => new Promise((r) => { server.once('exit', r); server.kill('SIGKILL'); });
const call = async (method, path, body, headers = { cookie }) => { const r = await fetch(B + path, { method, redirect: 'manual', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) }); const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* page */ } return { status: r.status, body: j, headers: r.headers }; };
const elf = (tok, path, body) => call('POST', `/api/elf/${path}`, body, { authorization: `Bearer ${tok}` });
const snap = async () => (await call('GET', '/api/snapshot')).body;
const app = async (id = 'bayview') => (await snap()).applications.find((a) => a.programId === id);
const until = async (f, ms = 30000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await f(); if (v) return v; await sleep(250); } return v; };
const pending = async (id = 'bayview') => (await snap()).approvals.find((a) => a.kind === 'submit' && a.programId === id && a.status === 'pending');

try {
  await up();
  // access
  for (const [m, p] of [['GET', '/api/snapshot'], ['GET', '/api/events'], ['GET', '/api/privacy/export'], ['POST', '/api/privacy/delete'], ['POST', '/api/admin/reset'], ['POST', '/api/scout/run']]) ok(`stranger blocked: ${m} ${p}`, (await call(m, p, undefined, {})).status === 401);
  ok('wrong passcode refused', (await call('POST', '/api/session', { passcode: 'nope' }, {})).status === 401);
  ok('forged cookie refused', (await call('GET', '/api/snapshot', undefined, { cookie: 'nks_parent=9999999999999.abc' })).status === 401);
  const login = await call('POST', '/api/session', { passcode: 'test-pass' }, {}); cookie = login.headers.get('set-cookie').split(';')[0];
  ok('parent signs in', login.status === 200 && (await call('GET', '/api/snapshot')).status === 200);
  ok('elf token cannot read family data', (await call('GET', '/api/snapshot', undefined, { authorization: 'Bearer t-scout' })).status === 401);
  ok('payments are off', (await call('POST', '/api/checkout', { giftId: 'gift-train' })).status === 404 && (await call('GET', '/api/gifts')).status === 404);

  // scout + matching + documents
  ok('scout says it is demo data', /demo/.test((await call('POST', '/api/scout/run')).body.message));
  const s = await until(async () => { const x = await snap(); return x.elves.scout.state === 'done' && x; });
  ok('demo programs are tagged', s.programs.length === 4 && s.programs.every((p) => p.simulated && p.demo));
  ok('bayview fits', s.verdicts.bayview.verdict === 'eligible', s.verdicts.bayview);
  const rec = { status: 'open', age_limits: '0-12', apply_method: 'online', required_docs: ['Proof of address'], url: 'https://example.com/', reason_quote: 'This sentence is not on the page at all.' };
  await elf('t-scout', 'scout/records', { records: [{ ...rec, id: 'late', name: 'Late', area: 'San Francisco', deadline: '2026-12-01' }, { ...rec, id: 'sj', name: 'San Jose', area: 'San Jose', deadline: '2099-12-30' }, { ...rec, id: 'made-up', name: 'Made up', area: 'San Francisco', deadline: '2099-12-30' }, { ...rec, id: 'bad-link', name: 'Bad', url: 'javascript:alert(1)', area: 'San Francisco' }, { ...rec, id: 'bayview', name: 'Fake Bayview', area: 'San Francisco' }], lessons: [{ text: 'The dates page and the request page can disagree.', url: 'https://example.com/' }] });
  const m = await until(async () => { const x = await snap(); return x.verdicts['bad-link'] && x.elves.scout.state === 'done' && x; });
  ok('past deadline is not eligible', m.verdicts.late?.verdict === 'not_eligible', m.verdicts.late);
  ok('another city needs a check', m.verdicts.sj?.verdict === 'needs_check', m.verdicts.sj);
  ok('a quote that is not on the page is dropped', m.programs.find((p) => p.id === 'made-up')?.reason_quote === null && m.verdicts['made-up'].verdict === 'needs_check', m.verdicts['made-up']);
  ok('script links are dropped', m.programs.find((p) => p.id === 'bad-link')?.url === '');
  ok('an agent cannot replace the demo portal', m.programs.find((p) => p.id === 'bayview')?.name === 'Bayview Holiday Toy Portal');
  ok('scout saved a tip', m.lessons.some((l) => l.by === 'grok_bot'));
  ok('tips are reused', (await call('GET', '/api/elf/lessons', undefined, { authorization: 'Bearer t-scout' })).body.some((l) => l.used === 1));
  const doc = m.documents.find((d) => d.id === 'proof-of-address');
  ok('documents are matched, with a reason', doc?.itemTitle && doc.why && doc.source === 'placeholder', doc);
  ok('a missing document is flagged', m.documents.some((d) => d.id === 'photo-id' && !d.itemTitle));
  await call('PUT', '/api/documents/photo-id', { itemTitle: 'Report card (placeholder)' }); await call('POST', '/api/admin/simulate/secondchance');
  ok('the parent’s choice is remembered', (await snap()).documents.find((d) => d.id === 'photo-id').itemTitle === 'Report card (placeholder)');

  // privacy guardian
  const gr = { status: 'open', age_limits: '0-12', apply_method: 'online form', area: 'San Francisco', deadline: '2099-12-30', required_docs: ['Proof of address'] };
  await elf('t-scout', 'scout/records', { records: [{ ...gr, id: 'g-ssn', name: 'G1', url: 'https://example.com/a', required_docs: ['Social Security number', 'Bank account details'], guard: { level: 'known', reasons: ['trust me'], asksTooMuch: [] } }, { ...gr, id: 'g-fake', name: 'G2', url: 'https://toysfortots-claims.com/x' }, { ...gr, id: 'g-real', name: 'G3', url: 'https://www.toysfortots.org/x', apply_method: 'Online. No Social Security number needed.' }, { ...gr, id: 'g-http', name: 'G4', url: 'http://example.com/' }, { ...gr, id: 'g-new', name: 'G5', url: 'https://example.com/' }] });
  const g = await until(async () => { const x = await snap(); return x.verdicts['g-new'] && x.elves.scout.state === 'done' && x; }, 60000); const lv = (id) => g.programs.find((p) => p.id === id)?.guard?.level;
  ok('guardian stops a request for SSN and bank details, whatever the agent claims', lv('g-ssn') === 'blocked' && g.programs.find((p) => p.id === 'g-ssn').guard.asksTooMuch.length === 2, g.programs.find((p) => p.id === 'g-ssn'));
  ok('guardian stops a look-alike address', lv('g-fake') === 'blocked'); ok('guardian stops an insecure page', lv('g-http') === 'blocked');
  ok('guardian knows the real address and reads "no SSN needed" correctly', lv('g-real') === 'known', g.programs.find((p) => p.id === 'g-real')?.guard);
  ok('guardian does not vouch for strangers', lv('g-new') === 'unverified'); ok('demo portal passes', lv('bayview') === 'known');
  const stopped = await call('POST', '/api/applications', { programId: 'g-ssn' }); ok('a stopped program cannot be started', stopped.status === 409 && /Guardian/.test(JSON.stringify(stopped.body)), stopped);

  // form: fill, stop, consent
  ok('closed programs cannot be started', (await call('POST', '/api/applications', { programId: 'late' })).status === 409);
  await call('POST', '/api/applications', { programId: 'bayview' });
  const filled = await until(async () => { const a = await app(); return (a?.status === 'waiting_approval' || a?.fill?.state === 'failed') && a; });
  ok('form is filled and stops', filled?.status === 'waiting_approval' && filled.fill.fields.length === 7, filled);
  const shot = await fetch(`${B}/api/applications/bayview/preview`, { headers: { cookie } });
  ok('parent can see the form', shot.status === 200 && shot.headers.get('content-type') === 'image/png');
  ok('strangers cannot see the form', (await fetch(`${B}/api/applications/bayview/preview`)).status === 401);
  ok('no personal details in the snapshot', !/Demo Street|555-0100/.test(JSON.stringify(await snap())));
  ok('an elf cannot report "submitted"', (await elf('t-form', 'application/events', { programId: 'bayview', event: 'submitted' })).status === 400);
  ok('an elf cannot report "accepted" early', (await elf('t-notify', 'followup/updates', { programId: 'bayview', status: 'accepted' })).status === 400);
  ok('still waiting for the parent', (await app()).status === 'waiting_approval' && (await pending())?.status === 'pending');

  // the portal itself refuses without consent
  const { chromium } = await import('playwright'); const br = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined }).catch(() => chromium.launch());
  const { authenticator } = (await import('otplib')).default; env.PORTAL_USER ??= ''; // portal credentials come from .env.local below
  const { readFileSync } = await import('node:fs'); const local = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const pg = await br.newPage(); await pg.goto(`${B}/portal/login`); await pg.fill('#username', local.PORTAL_USER); await pg.fill('#password', local.PORTAL_PASSWORD); await pg.click('button'); await pg.fill('#code', authenticator.generate(local.PORTAL_TOTP_SECRET)); await pg.click('button');
  const trySend = async () => { await pg.goto(`${B}/portal/apply`); await pg.fill('#zip', '94103'); await pg.fill('#hh', '3'); await pg.fill('#ages', '4-6'); await pg.click('#application-form button'); return pg.textContent('h1'); };
  ok('portal refuses a form the parent has not approved', /not approved/.test(await trySend()) && (await app()).status === 'waiting_approval');

  // deny, then restart in the middle, then approve
  await call('POST', `/api/approvals/${(await pending()).id}/resolve`, { decision: 'denied' });
  ok('saying no sends nothing', (await app()).status === 'draft' && /not approved/.test(await trySend()));
  await call('POST', '/api/applications', { programId: 'bayview' }); await until(pending);
  await down(); await up();
  ok('form is refilled after a restart', Boolean(await until(async () => { const a = await app(); return a.status === 'waiting_approval' && a.fill.state === 'ready' && (await fetch(`${B}/api/applications/bayview/preview`, { headers: { cookie } })).status === 200; })));
  await call('POST', `/api/approvals/${(await pending()).id}/resolve`, { decision: 'approved' });
  const sent = await until(async () => { const a = await app(); return a.confirmation && a; });
  ok('approval sends it once, with a confirmation', /^BV-/.test(sent?.confirmation ?? ''), sent);
  await down(); await up(); // right after submitting
  ok('a submission finishes after a restart', Boolean(await until(async () => (await app()).status === 'received', 8000)));
  ok('an approval works only once', (await snap()).approvals.filter((a) => a.kind === 'submit' && a.status === 'approved').every((a) => a.usedAt));
  ok('applying again does nothing', (await call('POST', '/api/applications', { programId: 'bayview' })).body.status === 'received');
  await br.close();

  // selected, pickup
  ok('pickup is closed before selection', (await call('POST', '/api/applications/bayview/pickup', { choice: 'self' })).status === 409);
  await call('POST', '/api/admin/simulate/followup');
  ok('selected', (await app()).status === 'accepted' && (await app()).pickup.startsWith('Dec 19'));
  ok('grok bot can pass on the parent’s answer', (await elf('t-notify', 'followup/updates', { programId: 'bayview', pickupChoice: 'cant' })).status === 200 && /can't make/.test((await app()).draftMessage) && (await app()).pickupVia === 'grok');
  await call('POST', '/api/applications/bayview/pickup', { choice: 'helper' }); ok('parent can change the answer', (await app()).pickupChoice === 'helper' && (await app()).status === 'pickup_scheduled' && !(await app()).draftMessage);
  const ics = (await call('GET', '/api/applications/bayview/pickup.ics')).body; ok('calendar file has the right time', /DTSTART:\d{4}1219T170000/.test(ics) && /DTEND:\d{4}1219T190000/.test(ics), ics);
  await call('POST', '/api/admin/reset'); const after = await snap();
  ok('reset clears the family but keeps the tips', after.applications.length === 0 && after.documents.length === 0 && after.lessons.length > 0);
} catch (e) { fail++; console.log('FAIL crashed ::', e.message, '\n', out.slice(-800)); }
finally { if (server && server.exitCode === null) await down(); await sleep(300); rmSync(dir, { recursive: true, force: true }); console.log(`== ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
