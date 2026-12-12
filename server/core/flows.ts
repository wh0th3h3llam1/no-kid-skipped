// Owner: agent C. Domain logic shared by /api routes, the mock portal and the elf inbox.
// Every state change is persisted, then emitted on the bus (the 3D scene and UI only react to events).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { emit } from './bus';
import { repo } from './db';
import { ruleVerdict } from './rules';
import {
  DEMO_HID, demoHousehold, demoChildren, scoutRecords as fxRecords, matchVerdicts as fxVerdicts, secondChanceLeads as fxLeads,
  GIFTS, giftForWish, YOUR_TURN_FIELDS, LATE_OPEN_QUOTE,
} from '../../data/fixtures';
import { checkRecord, explainMatch, dailySummary, anonymizeWish, xaiProof } from '../xai/index';
import { listVaultLabels, opRunStatus, leakcheckResult } from '../onepassword/index';
import { stripeMode, createCheckout, confirmSession } from '../stripe/index';
import { notifyParent } from '../notify/index';
import type {
  Household, Child, ProgramRecord, CheckResult, MatchVerdict, Application, Approval, ApprovalKind, ElfId, ElfState, ElfStatus,
  Lead, PublicWish, Order, DocShare, MaskedEmail, Snapshot, ElfProfile, Proof, AppStatus,
} from '../../shared/types';
import { ELVES } from '../../shared/types';

export const HID = DEMO_HID;
const now = () => new Date().toISOString();
const rid = (p: string) => `${p}-${randomBytes(4).toString('hex')}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- env: secrets come from `op run`; missing ones get in-memory randoms (names warned, values never printed)
const missing: string[] = [];
export function envOr(name: string, gen: () => string): string {
  if (!process.env[name]) { process.env[name] = gen(); missing.push(name); }
  return process.env[name]!;
}
export const base32 = (n = 20) => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; const b = randomBytes(n); let s = ''; for (const x of b) s += a[x % 32]; return s; };
const tok = () => randomBytes(24).toString('base64url');
export const ELF_TOKENS: Record<ElfId, string> = {
  scout: envOr('ELF_TOKEN_SCOUT', tok), match: envOr('ELF_TOKEN_MATCH', tok), application: envOr('ELF_TOKEN_APPLICATION', tok),
  followup: envOr('ELF_TOKEN_FOLLOWUP', tok), secondchance: envOr('ELF_TOKEN_SECONDCHANCE', tok),
};
envOr('PORTAL_USER', () => 'bayview-parent'); envOr('PORTAL_PASSWORD', tok); envOr('PORTAL_TOTP_SECRET', () => base32());
envOr('INBOX_USER', () => 'scout-elf'); envOr('INBOX_PASSWORD', tok); envOr('SESSION_SECRET', tok);
if (missing.length) console.warn(`[env] generated in-memory values for: ${missing.join(', ')} (run \`npm run secrets:init\` or load the 1Password Environment)`);

export function elfForToken(bearer: string | undefined | null): ElfId | null {
  if (!bearer) return null;
  const b = Buffer.from(bearer);
  for (const id of ELVES) { const t = Buffer.from(ELF_TOKENS[id]); if (t.length === b.length && timingSafeEqual(t, b)) return id; }
  return null;
}
export function safeEqual(a: string, b: string) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }

// ---------- proof memory (non-sponsor parts)
const mem = { portal: { lastTotpOkAt: null as string | null, lastLoginAt: null as string | null }, stripeSession: null as string | null, notify: { channel: 'log' as 'email' | 'log', lastId: null as string | null } };
export async function buildProof(): Promise<Proof> {
  const x = xaiProof(); const v = await listVaultLabels().catch((e) => ({ source: 'unavailable' as const, entries: [], error: String(e?.message || e) }));
  return {
    xai: { configured: x.configured, model: x.model, lastRequestId: x.lastRequestId, lastAt: x.lastAt, lastCached: x.lastCached, error: x.error },
    opRun: opRunStatus(), leakcheck: leakcheckResult(),
    vault: { source: v.source, entries: v.entries, error: v.error },
    stripe: { mode: stripeMode(), lastSessionId: mem.stripeSession },
    portal: { ...mem.portal }, notify: { ...mem.notify },
  };
}
export async function emitProof() { emit({ type: 'proof.updated', proof: await buildProof() }); }
export function markPortal(kind: 'login' | 'totp') { if (kind === 'login') mem.portal.lastLoginAt = now(); else mem.portal.lastTotpOkAt = now(); void emitProof(); }
async function notify(subject: string, text: string) {
  const r = await notifyParent({ subject, text }).catch((e) => ({ channel: 'log' as const, id: null, error: String(e) }));
  mem.notify = { channel: r.channel, lastId: r.id };
}

// ---------- seed / reset
const ELF_IDLE: Record<ElfId, string> = {
  scout: 'Ready to read official program pages', match: 'Waiting for Scout’s records', application: 'Waiting for a program to apply to',
  followup: 'Watching nothing yet', secondchance: 'Will look for second chances when a program is full',
};
export function seed(hid = HID, opts: { blank?: boolean } = {}) {
  repo.clear(hid);
  repo.put('household', hid, 'main', demoHousehold());
  if (!opts.blank) for (const c of demoChildren()) repo.put('child', hid, c.id, c);
  for (const id of ELVES) repo.put<ElfStatus>('elf', hid, id, { id, state: 'idle', line: ELF_IDLE[id], at: now() });
  repo.put('demo', hid, 'main', { lateOpened: false });
}
export function ensureSeed(hid = HID) { if (!repo.get('household', hid, 'main')) seed(hid); }
export function reset(hid = HID) { seed(hid); emit({ type: 'reset' }); }

// ---------- reads
export const household = (hid = HID) => repo.get<Household>('household', hid, 'main') ?? demoHousehold();
export function profile(hid = HID): ElfProfile {
  const h = household(hid); const apps = repo.list<Application>('application', hid);
  const kids = repo.list<Child>('child', hid).map((c) => ({ ageBand: c.ageBand }));
  return {
    zip: h.zip, kids: kids.length ? kids : h.ageBands.map((ageBand) => ({ ageBand })), incomeBracket: h.incomeBracket,
    transport: h.transport, pickupPref: h.pickupPref, language: h.language,
    appliedPrograms: apps.filter((a) => !['draft', 'declined'].includes(a.status)).map((a) => a.programId),
    acceptedPrograms: apps.filter((a) => ['accepted', 'pickup_scheduled'].includes(a.status)).map((a) => a.programId),
  };
}
const toRecord = <T extends { [k: string]: unknown }>(arr: T[], key: string) => Object.fromEntries(arr.map((x) => [x[key] as string, x]));
export async function snapshot(hid = HID): Promise<Snapshot> {
  ensureSeed(hid);
  const elves = toRecord(repo.list<ElfStatus>('elf', hid) as unknown as Record<string, unknown>[], 'id') as unknown as Snapshot['elves'];
  for (const id of ELVES) if (!elves[id]) elves[id] = { id, state: 'idle', line: ELF_IDLE[id], at: now() };
  return {
    household: household(hid), children: repo.list<Child>('child', hid), programs: repo.list<ProgramRecord>('program', hid),
    checks: toRecord(repo.list<CheckResult>('check', hid) as unknown as Record<string, unknown>[], 'recordId') as unknown as Snapshot['checks'],
    verdicts: toRecord(repo.list<MatchVerdict>('verdict', hid) as unknown as Record<string, unknown>[], 'programId') as unknown as Snapshot['verdicts'],
    applications: repo.list<Application>('application', hid), approvals: repo.list<Approval>('approval', hid), elves,
    leads: repo.list<Lead>('lead', hid), wishes: repo.list<PublicWish>('wish', hid), orders: repo.list<Order>('order', hid),
    docShares: repo.list<DocShare>('docshare', hid), maskedEmails: repo.list<MaskedEmail>('masked', hid),
    summary: repo.get('summary', hid, 'main'), proof: await buildProof(),
    demo: repo.get<{ lateOpened: boolean }>('demo', hid, 'main') ?? { lateOpened: false },
  };
}

// ---------- elf status
export function setElf(id: ElfId, state: ElfState, line: string, simulated?: boolean, hid = HID) {
  const status: ElfStatus = { id, state, line, at: now(), ...(simulated ? { simulated: true } : {}) };
  repo.put('elf', hid, id, status); emit({ type: 'elf.status', status });
}

// ---------- Scout → xAI check → rules → Match
const programs = (hid = HID) => repo.list<ProgramRecord>('program', hid);
function normalize(r: Partial<ProgramRecord>, simulated?: boolean): ProgramRecord {
  const id = String(r.id || r.name || rid('program')).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  return {
    id, name: String(r.name || id), url: String(r.url || ''), checked_at: r.checked_at || now(), status: r.status || 'unknown',
    deadline: r.deadline ?? null, area: String(r.area || ''), age_limits: String(r.age_limits || ''),
    required_docs: Array.isArray(r.required_docs) ? r.required_docs.map(String) : [], apply_method: String(r.apply_method || ''),
    pickup: r.pickup ?? null, duplicate_rule: r.duplicate_rule ?? null, eligibility_class: r.eligibility_class || 'needs_check',
    reason_quote: r.reason_quote ?? null, demo: Boolean(r.demo), ...(simulated ? { simulated: true } : {}),
  };
}
async function checkAndMatch(rec: ProgramRecord, hid = HID) {
  const result = await checkRecord(rec).catch((e): CheckResult => ({ recordId: rec.id, ok: false, missing: [], unquoted: [], note: `Check failed: ${String(e?.message || e).slice(0, 120)}`, model: null, requestId: null, cached: false, source: 'rules_only', at: now() }));
  repo.put('check', hid, rec.id, result); emit({ type: 'record.checked', result });
  const verdict = ruleVerdict(rec, profile(hid), programs(hid));
  repo.put('verdict', hid, rec.id, verdict); emit({ type: 'match.verdict', verdict });
  void emitProof();
  // Optional plain-language explanation; never changes the verdict.
  explainMatch(rec, profile(hid), verdict).then((ex) => {
    if (ex.requestId && ex.text && ex.text !== verdict.reason) {
      const v2: MatchVerdict = { ...verdict, reason: ex.text, explanationRequestId: ex.requestId };
      repo.put('verdict', hid, rec.id, v2); emit({ type: 'match.verdict', verdict: v2 });
    }
  }).catch(() => {});
}
let scoutQueue: Promise<void> = Promise.resolve();
export function scoutRecords(raw: Partial<ProgramRecord>[], simulated?: boolean, hid = HID) {
  const recs = raw.map((r) => normalize(r, simulated));
  scoutQueue = scoutQueue.then(async () => {
    setElf('scout', 'searching', `Reading ${recs.length} official program pages`, simulated);
    for (const rec of recs) {
      repo.put('program', hid, rec.id, rec); emit({ type: 'record.added', record: rec });
      setElf('match', 'working', `Checking ${rec.name} against your family’s facts`, simulated);
      await checkAndMatch(rec, hid);
      await sleep(simulated ? 900 : 200);
    }
    setElf('scout', 'done', `Found ${programs(hid).length} programs, every rule quoted`, simulated);
    const v = repo.list<MatchVerdict>('verdict', hid);
    setElf('match', 'done', `${v.filter((x) => x.verdict === 'eligible').length} eligible, ${v.filter((x) => x.verdict === 'possibly_eligible').length} possible, ${v.filter((x) => x.verdict === 'not_eligible').length} not eligible`, simulated);
  }).catch((e) => { console.error('[scout]', e); setElf('scout', 'error', 'Could not process records'); });
  return { accepted: recs.map((r) => r.id) };
}

export function matchVerdicts(raw: Partial<MatchVerdict>[], simulated?: boolean, hid = HID) {
  const out: MatchVerdict[] = [];
  for (const m of raw) {
    const rec = repo.get<ProgramRecord>('program', hid, String(m.programId)); if (!rec) continue;
    const rules = ruleVerdict(rec, profile(hid), programs(hid));
    const agree = m.verdict === rules.verdict;
    const verdict: MatchVerdict = agree
      ? { programId: rec.id, verdict: rules.verdict, reason: String(m.reason || rules.reason), quote: m.quote ?? rules.quote, by: 'match-elf', ...(simulated ? { simulated: true } : {}) }
      : { programId: rec.id, verdict: 'needs_check', reason: `Match Elf said ${m.verdict}, the posted rules say ${rules.verdict}. A person should check.`, quote: rules.quote, by: 'match-elf', ...(simulated ? { simulated: true } : {}) };
    repo.put('verdict', hid, rec.id, verdict); emit({ type: 'match.verdict', verdict }); out.push(verdict);
  }
  setElf('match', 'done', `Matched ${out.length} programs to your family`, simulated);
  return out;
}

// ---------- applications + approvals
const appId = (programId: string) => `app-${programId}`;
export const getApp = (programId: string, hid = HID) => repo.get<Application>('application', hid, appId(programId));
function putApp(a: Application, hid = HID) { a.updatedAt = now(); repo.put('application', hid, a.id, a); emit({ type: 'application.updated', application: a }); return a; }
function setAppStatus(programId: string, status: AppStatus, patch: Partial<Application> = {}, hid = HID) {
  const a = getApp(programId, hid) ?? newApp(programId, hid); return putApp({ ...a, ...patch, status }, hid);
}
function newApp(programId: string, hid = HID): Application {
  const rec = repo.get<ProgramRecord>('program', hid, programId);
  const masked = repo.get<MaskedEmail>('masked', hid, programId);
  return { id: appId(programId), programId, status: 'draft', pickup: null, docsNeeded: rec?.required_docs ?? [], yourTurnFields: [], maskedEmail: masked?.address ?? null, updatedAt: now() };
}
function requestApproval(kind: ApprovalKind, programId: string | null, elf: ElfId, via: Approval['via'], note: string, simulated?: boolean, hid = HID) {
  // one pending approval per kind+program
  const existing = repo.list<Approval>('approval', hid).find((a) => a.kind === kind && a.programId === programId && a.status === 'pending');
  if (existing) return existing;
  const approval: Approval = { id: rid('apr'), kind, programId, elf, status: 'pending', via, createdAt: now(), resolvedAt: null, note, ...(simulated ? { simulated: true } : {}) };
  repo.put('approval', hid, approval.id, approval); emit({ type: 'approval.requested', approval }); return approval;
}
const progName = (id: string, hid = HID) => repo.get<ProgramRecord>('program', hid, id)?.name ?? id;

export function startApplication(programId: string, hid = HID) {
  const a = getApp(programId, hid) ?? putApp(newApp(programId, hid), hid);
  setElf('application', 'working', `Preparing the ${progName(programId)} application`);
  return a;
}

export type AppEvent = 'sign_in_requested' | 'signed_in' | 'fields_filled' | 'submitted';
export function applicationEvent(programId: string, event: AppEvent, note = '', simulated?: boolean, hid = HID) {
  const name = progName(programId, hid);
  switch (event) {
    case 'sign_in_requested':
      setAppStatus(programId, 'sign_in_requested', simulated ? { simulated: true } : {}, hid);
      requestApproval('sign_in', programId, 'application', '1password', note || `Application Elf asks to sign in to ${name}. Approve on your phone in 1Password; the login and one-time code are filled without the elf seeing them.`, simulated, hid);
      setElf('application', 'waiting', 'Waiting for you to approve sign-in in 1Password', simulated);
      break;
    case 'signed_in': {
      const pend = repo.list<Approval>('approval', hid).find((a) => a.kind === 'sign_in' && a.programId === programId && a.status === 'pending');
      if (pend) resolveApprovalRecord(pend, 'approved', note || 'Portal confirmed the login and one-time code', hid);
      setAppStatus(programId, 'signed_in', {}, hid);
      setElf('application', 'working', `Signed in to ${name}. Password hidden from elf.`, simulated);
      break;
    }
    case 'fields_filled':
      setAppStatus(programId, 'your_turn', { yourTurnFields: YOUR_TURN_FIELDS }, hid);
      setElf('application', 'waiting', 'Filled ZIP, household size and age bands. Your turn: identity fields with 1Password.', simulated);
      break;
    case 'submitted': {
      const pend = repo.list<Approval>('approval', hid).find((a) => a.kind === 'submit' && a.programId === programId && a.status === 'pending');
      if (pend) resolveApprovalRecord(pend, 'approved', note || 'Submission received by the portal', hid);
      submitted(programId, simulated, hid);
      break;
    }
  }
  return getApp(programId, hid);
}
function submitted(programId: string, simulated?: boolean, hid = HID) {
  const rec = repo.get<ProgramRecord>('program', hid, programId);
  setAppStatus(programId, 'submitted', {}, hid);
  setElf('application', 'done', `Submitted to ${rec?.name ?? programId}`, simulated);
  setTimeout(() => {
    setAppStatus(programId, 'received', { pickup: rec?.pickup ?? null }, hid);
    setElf('followup', 'watching', `Watching ${rec?.name ?? programId} for pickup details`, simulated);
  }, 2000);
}
function resolveApprovalRecord(a: Approval, decision: 'approved' | 'denied', note?: string, hid = HID) {
  const approval: Approval = { ...a, status: decision, resolvedAt: now(), note: note ? `${a.note} ${note}.`.trim() : a.note };
  repo.put('approval', hid, a.id, approval); emit({ type: 'approval.resolved', approval }); return approval;
}
export function resolveApproval(id: string, decision: 'approved' | 'denied', hid = HID) {
  const a = repo.get<Approval>('approval', hid, id); if (!a) return null;
  if (a.status !== 'pending') return a;
  const r = resolveApprovalRecord(a, decision, undefined, hid);
  const pid = a.programId;
  if (decision === 'denied') {
    if (pid && a.kind !== 'publish_wish') { setAppStatus(pid, 'draft', {}, hid); setElf('application', 'idle', 'Stopped: you declined. Nothing was sent.'); }
    return r;
  }
  if (a.kind === 'sign_in' && pid) {
    setAppStatus(pid, 'signed_in', {}, hid);
    setElf('application', 'working', `Signed in to ${progName(pid)}. Password hidden from elf.`, a.simulated);
    if (a.simulated) setTimeout(() => applicationEvent(pid, 'fields_filled', '', true, hid), 1500);
  } else if (a.kind === 'submit' && pid) {
    submitted(pid, a.simulated, hid);
  } else if (a.kind === 'publish_wish' && pid) {
    approveWish(pid, hid);
  }
  return r;
}
export function yourTurnDone(applicationId: string, hid = HID) {
  const a = repo.get<Application>('application', hid, applicationId); if (!a) return null;
  const next = putApp({ ...a, status: 'waiting_approval' }, hid);
  requestApproval('submit', a.programId, 'application', 'grok', `Application Elf is ready to submit ${progName(a.programId)}. Review the summary and approve in Grok Bot.`, a.simulated, hid);
  setElf('application', 'waiting', 'Waiting for your approval in Grok Bot before submitting', a.simulated);
  return next;
}

// ---------- Follow-up + Second-Chance + late opening
export async function followupUpdate(programId: string, status: AppStatus, pickup: string | null, note: string, simulated?: boolean, hid = HID) {
  const a = setAppStatus(programId, status, pickup ? { pickup } : {}, hid);
  const line = note || `${progName(programId)}: ${status.replace(/_/g, ' ')}${pickup ? `. Pickup ${pickup}` : ''}`;
  setElf('followup', 'done', line, simulated);
  await notify('No Kid Skipped update', line);
  return a;
}
export function secondChanceLeads(raw: Partial<Lead>[], simulated?: boolean, hid = HID) {
  const out: Lead[] = [];
  for (const l of raw) {
    const lead: Lead = { id: String(l.id || rid('lead')), kind: (l.kind as Lead['kind']) || 'late_drive', title: String(l.title || 'Lead'), detail: String(l.detail || ''), url: l.url ?? null, date: l.date ?? null, ...(simulated ? { simulated: true } : {}) };
    repo.put('lead', hid, lead.id, lead); emit({ type: 'lead.added', lead }); out.push(lead);
  }
  setElf('secondchance', 'done', `Found ${repo.list('lead', hid).length} second chances, including Three Kings Day`, simulated);
  return out;
}
export async function setLate(open: boolean, hid = HID) {
  repo.put('demo', hid, 'main', { lateOpened: open });
  const cur = repo.get<ProgramRecord>('program', hid, 'bayview-late') ?? normalize(fxRecords().find((r) => r.id === 'bayview-late')!, true);
  const rec: ProgramRecord = open
    ? { ...cur, status: 'open', reason_quote: LATE_OPEN_QUOTE, deadline: '2026-12-20', eligibility_class: 'eligible', checked_at: now() }
    : { ...cur, status: 'not_open_yet', reason_quote: null, deadline: null, eligibility_class: 'needs_check', checked_at: now() };
  repo.put('program', hid, rec.id, rec); emit({ type: 'record.added', record: rec });
  emit({ type: 'admin.late', open });
  await checkAndMatch(rec, hid);
  if (open) {
    const line = 'Bayview Late Signup just opened. Evening pickup, near the T line.';
    setElf('followup', 'done', line, true);
    await notify('Bayview Late Signup just opened', line);
    void emitProof();
  } else setElf('followup', 'watching', 'Watching Bayview Late Signup', true);
}

// ---------- simulate (demo control): plays one elf step with fixture data, tagged simulated
export async function simulate(elf: ElfId, hid = HID): Promise<string> {
  switch (elf) {
    case 'scout': scoutRecords(fxRecords(), true, hid); return 'Scout posted 4 demo records';
    case 'match': return `Match posted ${matchVerdicts(fxVerdicts(), true, hid).length} verdicts`;
    case 'application': {
      const open = repo.list<Application>('application', hid).find((x) => ['draft', 'signed_in'].includes(x.status));
      if (!open && !repo.get('program', hid, 'bayview')) return 'No programs yet. Run Scout first.';
      const a = open ?? getApp('bayview', hid) ?? startApplication('bayview', hid);
      if (a.status === 'draft') { applicationEvent(a.programId, 'sign_in_requested', '', true, hid); return 'Application Elf asked to sign in'; }
      if (a.status === 'signed_in') { applicationEvent(a.programId, 'fields_filled', '', true, hid); return 'Application Elf filled safe fields'; }
      return `Application is ${a.status.replace(/_/g, ' ')}: waiting for the parent`;
    }
    case 'followup': {
      const a = getApp('bayview', hid);
      if (a && ['submitted', 'received', 'accepted'].includes(a.status)) {
        await followupUpdate('bayview', 'pickup_scheduled', 'Dec 19, 5-7 PM, Bayview Rec Center (T line)', 'Bayview accepted you. Pickup Dec 19, 5-7 PM at Bayview Rec Center. Bring photo ID and proof of address.', true, hid);
        return 'Follow-up scheduled pickup';
      }
      setElf('followup', 'watching', 'Checked every program. Nothing changed.', true); return 'Nothing changed';
    }
    case 'secondchance': secondChanceLeads(fxLeads(), true, hid); return 'Second-Chance posted 3 leads';
  }
}

// ---------- wishes, donors, orders
const areaFor = (zip: string) => (zip.startsWith('941') ? 'San Francisco' : `ZIP area ${zip.slice(0, 3)}xx`);
export async function publishWish(childId: string, wishIndex: number, hid = HID) {
  const c = repo.get<Child>('child', hid, childId); if (!c) throw new Error('child not found');
  const text = c.wishes[wishIndex]; if (!text) throw new Error('wish not found');
  repo.put('child', hid, c.id, { ...c, shareWithDonors: true });
  setElf('secondchance', 'working', 'Removing personal details from a wish before donors see it');
  const an = await anonymizeWish(text, c.ageBand).catch(() => ({ wish: text, requestId: null, source: 'rules_only' as const }));
  const wish: PublicWish = { id: `wish-${c.id}-${wishIndex}`, ageBand: c.ageBand, area: areaFor(household(hid).zip), wish: an.wish, giftId: giftForWish(text), status: 'pending_review', anonymizedBy: an.source, requestId: an.requestId };
  repo.put('wish', hid, wish.id, wish); emit({ type: 'wish.updated', wish });
  setElf('secondchance', 'done', 'A wish is waiting for review before it goes on the donor board');
  void emitProof();
  return wish;
}
export function approveWish(id: string, hid = HID) {
  const w = repo.get<PublicWish>('wish', hid, id); if (!w) return null;
  const wish: PublicWish = { ...w, status: 'live' }; repo.put('wish', hid, id, wish); emit({ type: 'wish.updated', wish }); return wish;
}
export const publicWishes = () => repo.listAnyHousehold<PublicWish>('wish').filter((w) => w.status !== 'pending_review');

export async function checkout(giftId: string, wishId: string | null, buyer: 'donor' | 'parent', origin: string, hid = HID) {
  const gift = GIFTS.find((g) => g.id === giftId); if (!gift) throw new Error('gift not found');
  const order: Order = { id: rid('ord'), wishId, giftId, buyer, amountCents: gift.priceCents, stripeSessionId: null, mode: stripeMode(), status: 'created', createdAt: now() };
  repo.put('order', hid, order.id, order); emit({ type: 'order.updated', order });
  const r = await createCheckout({ gift, orderId: order.id, wishId, buyer, origin }).catch((e) => ({ url: null, sessionId: null, mode: stripeMode(), error: String(e?.message || e) }));
  const o2: Order = { ...order, stripeSessionId: r.sessionId, mode: r.mode };
  repo.put('order', hid, o2.id, o2); emit({ type: 'order.updated', order: o2 });
  if (r.sessionId) { mem.stripeSession = r.sessionId; void emitProof(); }
  return { url: r.url, sessionId: r.sessionId, mode: r.mode, orderId: o2.id, error: r.error };
}
export function markPaid(orderId: string, hid = HID) {
  const o = repo.get<Order>('order', hid, orderId); if (!o) return null;
  if (o.status !== 'created') return o;
  const order: Order = { ...o, status: 'paid' }; repo.put('order', hid, orderId, order); emit({ type: 'order.updated', order });
  if (o.wishId) { const w = repo.get<PublicWish>('wish', hid, o.wishId); if (w) { const wish: PublicWish = { ...w, status: 'adopted' }; repo.put('wish', hid, w.id, wish); emit({ type: 'wish.updated', wish }); } }
  setElf('secondchance', 'done', 'A donor gave a gift. It ships to the pickup site, never your home.');
  return order;
}
export async function confirmCheckout(sessionId: string, hid = HID) {
  const r = await confirmSession(sessionId);
  const orderId = r.orderId ?? repo.list<Order>('order', hid).find((o) => o.stripeSessionId === sessionId)?.id ?? null;
  if (r.paid && orderId) { markPaid(orderId, hid); return { status: 'paid' }; }
  return { status: orderId ? 'unpaid' : 'unknown' };
}

// ---------- documents, masked email, summary
export function recordDocShare(b: { programId: string; itemName: string; recipientNote: string; expiresAt: string }, hid = HID) {
  const share: DocShare = { id: rid('share'), programId: String(b.programId), itemName: String(b.itemName).slice(0, 120), recipientNote: String(b.recipientNote || '').slice(0, 200), expiresAt: b.expiresAt || new Date(Date.now() + 7 * 864e5).toISOString(), sharedAt: now() };
  repo.put('docshare', hid, share.id, share); emit({ type: 'doc.shared', share }); return share;
}
export function setMasked(programId: string, address: string, hid = HID) {
  const m: MaskedEmail = { programId, address: String(address).slice(0, 200) }; repo.put('masked', hid, programId, m);
  const a = getApp(programId, hid); if (a) putApp({ ...a, maskedEmail: m.address }, hid);
  return m;
}
export async function refreshSummary(hid = HID) {
  const s = await snapshot(hid);
  const r = await dailySummary(s).catch(() => ({ text: `${s.programs.length} programs found, ${s.applications.length} applications in progress.`, requestId: null, source: 'rules_only' as const }));
  const summary = { text: r.text, requestId: r.requestId, at: now(), source: r.source };
  repo.put('summary', hid, 'main', summary); emit({ type: 'summary.updated', summary }); void emitProof();
  return summary;
}
