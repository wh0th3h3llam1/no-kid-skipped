// Checks the Grok search, quote check, Grok Bot webhook and 1Password code against stand-ins. It does not prove the real services work.
// Usage: npx tsx tests/live-paths.ts
import assert from 'node:assert/strict';
import { searchPrograms, quoteOnPage } from '../server/agents/scout';
import { notifyParent } from '../server/notify/index';

const real = globalThis.fetch; let last: { url: string; init: RequestInit } | null = null;
const reply = (f: (url: string) => Response) => { globalThis.fetch = (async (u: string | URL, init: RequestInit = {}) => { last = { url: String(u), init }; return f(String(u)); }) as typeof fetch; };
const profile = { zip: '94103', kids: [{ ageBand: '4-6' as const }], incomeBracket: '25_50k' as const, transport: 'transit' as const, pickupPref: 'evening' as const, language: 'en' as const, appliedPrograms: [], acceptedPrograms: [] };

process.env.XAI_API_KEY = 'test';
reply(() => Response.json({ id: 'r1', output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'Here you go:\n```json\n{"records":[{"id":"a","name":"A"}],"lessons":[{"text":"Check the dates page"}]}\n```' }] }] }));
const r = await searchPrograms(profile, [{ id: 'l', text: 'Saved tip here', url: null, at: '', by: 'xai', used: 0 }]);
assert.equal(r.records[0].id, 'a'); assert.equal(r.lessons.length, 1); assert.equal(r.requestId, 'r1');
const sent = JSON.parse(String(last!.init.body)); assert.deepEqual(sent.tools, [{ type: 'web_search' }]); assert.match(sent.input[0].content, /Saved tip here/); assert.match(sent.input[0].content, /94103/);
reply(() => new Response('no', { status: 401 })); await assert.rejects(searchPrograms(profile, []), /HTTP 401/);

reply(() => new Response('<p>Apply by <b>December&nbsp;16</b>. It&rsquo;s open.</p>', { headers: { 'content-type': 'text/html' } }));
assert.equal(await quoteOnPage('https://example.com/', 'Apply by December 16. It’s open.'), true);
assert.equal(await quoteOnPage('https://example.com/', 'Apply by December 24. It is open.'), false);
last = null; for (const u of ['http://example.com/', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'file:///etc/passwd']) assert.equal(await quoteOnPage(u, 'Apply by December 16. It’s open.'), null); assert.equal(last, null, 'private addresses are never fetched');
reply(() => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } })); assert.equal(await quoteOnPage('https://example.com/', 'a long enough quote'), null);

const alert = { programId: 'b', program: 'B', status: 'accepted', pickup: null, message: 'm' };
last = null; assert.equal((await notifyParent(alert)).channel, 'app'); assert.equal(last, null);
process.env.GROK_BOT_WEBHOOK_URL = 'https://hook.example/'; process.env.GROK_BOT_WEBHOOK_KEY = 'k';
reply(() => new Response('ok')); assert.equal((await notifyParent(alert)).channel, 'grok_bot'); assert.equal((last!.init.headers as Record<string, string>).authorization, 'Bearer k');
reply(() => new Response('', { status: 429 })); assert.deepEqual(await notifyParent(alert), { channel: 'app', error: 'Grok Bot webhook returned HTTP 429' });
globalThis.fetch = real;
console.log('live-path checks passed');
