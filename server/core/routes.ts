// Owner: agent C. Every /api route from 01_SHARED_CONTRACTS.md.
import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { getCookie, setCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import { subscribe } from './bus';
import { repo } from './db';
import * as F from './flows';
import { GIFTS } from '../../data/fixtures';
import { handleWebhook } from '../stripe/index';
import type { Household, Child, ElfId, ElfState, ProgramRecord, MatchVerdict, Lead, AppStatus } from '../../shared/types';
import { ELVES } from '../../shared/types';

F.ensureSeed();
export const coreRoutes = new Hono();

// Session: no auth yet → every visitor gets the demo household (so the demo never blocks on sign-in).
coreRoutes.use('/api/*', async (c, next) => {
  if (!getCookie(c, 'nks_sid')) setCookie(c, 'nks_sid', randomBytes(16).toString('hex'), { httpOnly: true, sameSite: 'Lax', path: '/' });
  await next();
});

const body = async <T>(c: Context): Promise<T> => { try { return (await c.req.json()) as T; } catch { return {} as T; } };
const bad = (c: Context, msg: string, code: 400 | 401 | 403 | 404 = 400) => c.json({ error: msg }, code);

// ---------- read
coreRoutes.get('/api/snapshot', async (c) => c.json(await F.snapshot()));
coreRoutes.get('/api/proof', async (c) => c.json(await F.buildProof()));
coreRoutes.get('/api/events', (c) => streamSSE(c, async (stream) => {
  const queue: string[] = []; let wake: (() => void) | null = null;
  const off = subscribe((e) => { queue.push(JSON.stringify(e)); wake?.(); });
  let alive = true; stream.onAbort(() => { alive = false; off(); wake?.(); });
  await stream.write(': connected\n\n');
  let last = Date.now();
  while (alive) {
    while (queue.length) await stream.writeSSE({ data: queue.shift()! });
    if (Date.now() - last > 15000) { await stream.write(': ping\n\n'); last = Date.now(); }
    await new Promise<void>((r) => { wake = r; setTimeout(r, 15000); });
    wake = null;
  }
}));

// ---------- household + children
coreRoutes.put('/api/household', async (c) => {
  const b = await body<Partial<Household> & { consent?: boolean }>(c);
  const cur = F.household();
  const allowed: (keyof Household)[] = ['zip', 'ageBands', 'incomeBracket', 'transport', 'pickupPref', 'language', 'onboarded', 'consentAt'];
  const next: Household = { ...cur };
  for (const k of allowed) if (b[k] !== undefined) (next as unknown as Record<string, unknown>)[k] = b[k];
  if (b.consent && !next.consentAt) next.consentAt = new Date().toISOString();
  if (typeof next.zip === 'string') next.zip = next.zip.replace(/\D/g, '').slice(0, 5);
  repo.put('household', F.HID, 'main', next);
  return c.json(next);
});
coreRoutes.post('/api/children', async (c) => {
  const b = await body<Partial<Child>>(c);
  const child: Child = { id: `child-${randomBytes(4).toString('hex')}`, nickname: String(b.nickname || 'Kid').slice(0, 40), ageBand: b.ageBand || '4-6', sizes: String(b.sizes || '').slice(0, 80), wishes: (b.wishes || []).map(String).slice(0, 3), shareWithDonors: Boolean(b.shareWithDonors) };
  return c.json(repo.put('child', F.HID, child.id, child));
});
coreRoutes.put('/api/children/:id', async (c) => {
  const cur = repo.get<Child>('child', F.HID, c.req.param('id')); if (!cur) return bad(c, 'not found', 404);
  const b = await body<Partial<Child>>(c);
  const next: Child = { ...cur, ...b, id: cur.id, wishes: (b.wishes ?? cur.wishes).map(String).slice(0, 3) };
  return c.json(repo.put('child', F.HID, cur.id, next));
});
coreRoutes.delete('/api/children/:id', (c) => { repo.del('child', F.HID, c.req.param('id')); return c.body(null, 204); });

// ---------- applications + approvals
coreRoutes.post('/api/applications', async (c) => {
  const { programId } = await body<{ programId?: string }>(c); if (!programId) return bad(c, 'programId required');
  if (!repo.get('program', F.HID, programId)) return bad(c, 'unknown program', 404);
  return c.json(F.startApplication(programId));
});
coreRoutes.post('/api/applications/:id/your-turn-done', (c) => { const a = F.yourTurnDone(c.req.param('id')); return a ? c.json(a) : bad(c, 'not found', 404); });
coreRoutes.post('/api/approvals/:id/resolve', async (c) => {
  const { decision } = await body<{ decision?: 'approved' | 'denied' }>(c);
  if (decision !== 'approved' && decision !== 'denied') return bad(c, 'decision must be approved or denied');
  const a = F.resolveApproval(c.req.param('id'), decision); return a ? c.json(a) : bad(c, 'not found', 404);
});

// ---------- documents, masked email, wishes, summary
coreRoutes.post('/api/doc-shares', async (c) => {
  const b = await body<{ programId?: string; itemName?: string; recipientNote?: string; expiresAt?: string }>(c);
  if (!b.programId || !b.itemName) return bad(c, 'programId and itemName required');
  return c.json(F.recordDocShare({ programId: b.programId, itemName: b.itemName, recipientNote: b.recipientNote || '', expiresAt: b.expiresAt || '' }));
});
coreRoutes.put('/api/masked-emails', async (c) => {
  const b = await body<{ programId?: string; address?: string }>(c);
  if (!b.programId || !b.address || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.address)) return bad(c, 'programId and a valid address required');
  return c.json(F.setMasked(b.programId, b.address));
});
coreRoutes.post('/api/wishes/publish', async (c) => {
  const b = await body<{ childId?: string; wishIndex?: number }>(c);
  try { return c.json(await F.publishWish(String(b.childId), Number(b.wishIndex ?? 0))); } catch (e) { return bad(c, String((e as Error).message), 404); }
});
coreRoutes.post('/api/summary/refresh', async (c) => c.json(await F.refreshSummary()));

// ---------- privacy
// Parent-facing view of exactly what the elves' shared memory receives (same builder as GET /api/elf/profile).
coreRoutes.get('/api/privacy/elf-profile', (c) => c.json(F.profile()));

coreRoutes.get('/api/privacy/export', (c) => {
  c.header('content-disposition', 'attachment; filename="no-kid-skipped-export.json"');
  return c.json({ exportedAt: new Date().toISOString(), note: 'Passwords, documents, IDs and your story live only in 1Password and are not in this export.', rows: repo.dump(F.HID) });
});
coreRoutes.post('/api/privacy/delete', (c) => { F.seed(F.HID, { blank: true }); repo.put('household', F.HID, 'main', { ...F.household(), onboarded: false }); return c.body(null, 204); });

// ---------- donors + checkout
coreRoutes.get('/api/public/wishes', (c) => c.json(F.publicWishes()));
coreRoutes.get('/api/gifts', (c) => c.json(GIFTS));
coreRoutes.post('/api/checkout', async (c) => {
  const b = await body<{ giftId?: string; wishId?: string | null; buyer?: 'donor' | 'parent' }>(c);
  if (!b.giftId) return bad(c, 'giftId required');
  const origin = c.req.header('origin') || `${c.req.header('x-forwarded-proto') || 'http'}://${c.req.header('host')}`;
  try { return c.json(await F.checkout(b.giftId, b.wishId ?? null, b.buyer === 'parent' ? 'parent' : 'donor', origin)); } catch (e) { return bad(c, String((e as Error).message), 404); }
});
coreRoutes.get('/api/checkout/confirm', async (c) => {
  const id = c.req.query('session_id'); if (!id) return bad(c, 'session_id required');
  return c.json(await F.confirmCheckout(id));
});
coreRoutes.post('/api/stripe/webhook', async (c) => {
  const raw = await c.req.text();
  const r = await handleWebhook(raw, c.req.header('stripe-signature') ?? null).catch(() => ({ paidOrderId: null, sessionId: null }));
  if (r.paidOrderId) F.markPaid(r.paidOrderId);
  return c.json({ received: true });
});

// ---------- demo controls (labelled "Demo control" in the UI)
coreRoutes.post('/api/admin/late', async (c) => { const { open } = await body<{ open?: boolean }>(c); await F.setLate(Boolean(open)); return c.json({ ok: true }); });
coreRoutes.post('/api/admin/reset', (c) => { F.reset(); return c.json({ ok: true }); });
coreRoutes.post('/api/admin/simulate/:elf', async (c) => {
  const elf = c.req.param('elf') as ElfId; if (!ELVES.includes(elf)) return bad(c, 'unknown elf', 404);
  return c.json({ ok: true, message: await F.simulate(elf) });
});
coreRoutes.post('/api/admin/wishes/:id/approve', (c) => { const w = F.approveWish(c.req.param('id')); return w ? c.json(w) : bad(c, 'not found', 404); });

// ---------- Elf API (Grok Bot backup path). Bearer token per elf; each token only reaches its own route.
export type ElfHandlerResult = { ok: boolean; message: string; data?: unknown };
/** Shared by the bearer API and the /inbox submit page. */
export async function handleElf(elf: ElfId, payload: Record<string, unknown>): Promise<ElfHandlerResult> {
  switch (elf) {
    case 'scout': {
      const records = payload.records as Partial<ProgramRecord>[] | undefined;
      if (!Array.isArray(records) || !records.length) return { ok: false, message: 'Expected {"records": [...]}' };
      return { ok: true, message: `Accepted ${records.length} records`, data: F.scoutRecords(records.slice(0, 50)) };
    }
    case 'match': {
      const verdicts = payload.verdicts as Partial<MatchVerdict>[] | undefined;
      if (!Array.isArray(verdicts)) return { ok: false, message: 'Expected {"verdicts": [...]}' };
      return { ok: true, message: 'Verdicts checked against the posted rules', data: F.matchVerdicts(verdicts) };
    }
    case 'application': {
      const { programId, event, note } = payload as { programId?: string; event?: F.AppEvent; note?: string };
      if (!programId || !event || !['sign_in_requested', 'signed_in', 'fields_filled', 'submitted'].includes(event)) return { ok: false, message: 'Expected {"programId","event":"sign_in_requested|signed_in|fields_filled|submitted"}' };
      if (!F.getApp(programId)) F.startApplication(programId);
      return { ok: true, message: `Application ${event}`, data: F.applicationEvent(programId, event, note || '') };
    }
    case 'followup': {
      const { programId, status, pickup, note } = payload as { programId?: string; status?: AppStatus; pickup?: string; note?: string };
      if (!programId || !status) return { ok: false, message: 'Expected {"programId","status","pickup?","note?"}' };
      return { ok: true, message: 'Update recorded and parent notified', data: await F.followupUpdate(programId, status, pickup ?? null, note || '') };
    }
    case 'secondchance': {
      const leads = payload.leads as Partial<Lead>[] | undefined;
      if (!Array.isArray(leads)) return { ok: false, message: 'Expected {"leads": [...]}' };
      return { ok: true, message: `Recorded ${leads.length} leads`, data: F.secondChanceLeads(leads.slice(0, 30)) };
    }
  }
}
const ELF_ROUTE: Record<string, ElfId> = { scout: 'scout', match: 'match', application: 'application', followup: 'followup', secondchance: 'secondchance' };
const ELF_PATH: Record<ElfId, string> = { scout: 'records', match: 'verdicts', application: 'events', followup: 'updates', secondchance: 'leads' };

coreRoutes.use('/api/elf/*', async (c, next) => {
  const auth = c.req.header('authorization')?.replace(/^Bearer\s+/i, '');
  const elf = F.elfForToken(auth); if (!elf) return bad(c, 'invalid elf token', 401);
  c.set('elf' as never, elf as never); await next();
});
coreRoutes.get('/api/elf/profile', (c) => c.json(F.profile()));
coreRoutes.post('/api/elf/status', async (c) => {
  const elf = c.get('elf' as never) as ElfId; const b = await body<{ state?: ElfState; line?: string }>(c);
  const states: ElfState[] = ['idle', 'searching', 'working', 'waiting', 'watching', 'done', 'error'];
  if (!b.state || !states.includes(b.state)) return bad(c, `state must be one of ${states.join(', ')}`);
  F.setElf(elf, b.state, String(b.line || '').slice(0, 160)); return c.json({ ok: true });
});
coreRoutes.post('/api/elf/:elf/:action', async (c) => {
  const elf = c.get('elf' as never) as ElfId; const target = ELF_ROUTE[c.req.param('elf')];
  if (!target || target !== elf || ELF_PATH[target] !== c.req.param('action')) return bad(c, 'this token cannot use this endpoint', 403);
  const r = await handleElf(elf, await body<Record<string, unknown>>(c));
  return c.json(r, r.ok ? 200 : 400);
});
