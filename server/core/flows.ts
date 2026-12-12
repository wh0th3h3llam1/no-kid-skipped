// Owner: agent C. Domain logic shared by /api routes, the mock portal and the elf inbox.
// Every state change is persisted, then emitted on the bus (the 3D scene and UI only react to events).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { emit } from './bus';
import { repo } from './db';
import { ruleVerdict } from './rules';
import { searchPrograms, scoutConfigured, quoteOnPage } from '../agents/scout';
import { matchDocument, docId } from '../agents/documents';
import { reviewProgram } from '../agents/guardian';
import { fillForm, pressSubmit, closeForm } from '../agents/filler';
import { opError, saveApplication } from '../onepassword/family';
import {
  DEMO_HID, demoHousehold, demoChildren, scoutRecords as fxRecords, matchVerdicts as fxVerdicts,
  GIFTS, giftForWish, YOUR_TURN_FIELDS, LATE_OPEN_QUOTE,
} from '../../data/fixtures';
import { checkRecord, explainMatch, dailySummary, anonymizeWish, xaiProof } from '../xai/index';
import { listVaultLabels, opRunStatus, leakcheckResult } from '../onepassword/index';
import { stripeMode, createCheckout, confirmSession } from '../stripe/index';
import { notifyParent } from '../notify/index';
import type {
  Household, Child, ProgramRecord, CheckResult, MatchVerdict, Application, Approval, ApprovalKind, ElfId, ElfState, ElfStatus,
  Lead, PublicWish, Order, DocShare, MaskedEmail, Snapshot, ElfProfile, Proof, AppStatus, DocMemory, Lesson, PickupChoice, VaultIndexEntry,
} from '../../shared/types';
import { ELVES } from '../../shared/types';

export const HID = DEMO_HID;
const SHARED = '_shared'; // lessons and job times: program knowledge only, so a family reset keeps it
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
const mem = { portal: { lastTotpOkAt: null as string | null, lastLoginAt: null as string | null }, stripeSession: null as string | null, notify: { channel: 'app' as 'grok_bot' | 'app', lastAt: null as string | null, error: null as string | null } };
export async function buildProof(): Promise<Proof> {
  const x = xaiProof(); const v = await listVaultLabels().catch((e) => ({ source: 'unavailable' as const, entries: [], error: String(e?.message || e) }));
  return {
    xai: { configured: x.configured, model: x.model, lastRequestId: x.lastRequestId, lastAt: x.lastAt, lastCached: x.lastCached, error: x.error },
    opRun: opRunStatus(), leakcheck: leakcheckResult(),
    vault: { ...v },
    stripe: { mode: stripeMode(), lastSessionId: mem.stripeSession },
    portal: { ...mem.portal }, notify: { ...mem.notify },
  };
}
export async function emitProof() { emit({ type: 'proof.updated', proof: await buildProof() }); }
export function markPortal(kind: 'login' | 'totp') { if (kind === 'login') mem.portal.lastLoginAt = now(); else mem.portal.lastTotpOkAt = now(); void emitProof(); }

// ---------- seed / reset
const ELF_IDLE: Record<ElfId, string> = {
  scout: 'Ready to read official program pages', match: 'Waiting for Scout’s records', application: 'Waiting for you to pick a program',
  followup: 'Watching nothing yet', secondchance: 'Will match each requirement to an item in 1Password',
};
export function seed(hid = HID, opts: { blank?: boolean } = {}) {
  repo.clear(hid);
  repo.put('household', hid, 'main', demoHousehold());
  if (!opts.blank) for (const c of demoChildren()) repo.put('child', hid, c.id, c);
  for (const id of ELVES) repo.put<ElfStatus>('elf', hid, id, { id, state: 'idle', line: ELF_IDLE[id], at: now() });
  repo.put('demo', hid, 'main', { lateOpened: false });
}
export function ensureSeed(hid = HID) { if (!repo.get('household', hid, 'main')) seed(hid); }
export function reset(hid = HID) { for (const a of repo.list<Application>('application', hid)) void closeForm(a.programId); seed(hid); emit({ type: 'reset' }); }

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
    documents: repo.list<DocMemory>('document', hid), lessons: repo.list<Lesson>('lesson', SHARED),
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
/** Addresses come from agents reading the web: only https links are kept, plus our own demo portal for demo data. */
const safeUrl = (u: unknown, demo?: boolean) => { const s = String(u || ''); return /^https:\/\//i.test(s) || (demo && s.startsWith('/portal/')) ? s : ''; };
function normalize(r: Partial<ProgramRecord>, simulated?: boolean): ProgramRecord {
  const rec = plainRecord(r, simulated);
  const guard = reviewProgram({ ...rec, url: rec.url || String(r.url || '') }); // judged on the link as given, even when it was too unsafe to keep
  return { ...rec, guard };
}
function plainRecord(r: Partial<ProgramRecord>, simulated?: boolean): ProgramRecord {
  const id = String(r.id || r.name || rid('program')).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  return {
    id, name: String(r.name || id), url: safeUrl(r.url, simulated), checked_at: r.checked_at || now(), status: r.status || 'unknown',
    deadline: r.deadline ?? null, area: String(r.area || ''), age_limits: String(r.age_limits || ''),
    required_docs: Array.isArray(r.required_docs) ? r.required_docs.map(String) : [], apply_method: String(r.apply_method || ''),
    pickup: r.pickup ?? null, duplicate_rule: r.duplicate_rule ?? null, eligibility_class: r.eligibility_class || 'needs_check',
    reason_quote: r.reason_quote ?? null, demo: Boolean(simulated && r.demo), helper_pickup: r.helper_pickup === 'yes' || r.helper_pickup === 'no' ? r.helper_pickup : null, ...(simulated ? { simulated: true } : {}),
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
  const recs = raw.map((r) => normalize(r, simulated)).filter((r) => simulated || !repo.get<ProgramRecord>('program', hid, r.id)?.demo); // an agent can't overwrite the demo portal
  scoutQueue = scoutQueue.then(async () => {
    setElf('scout', 'searching', `Reading ${recs.length} official program pages`, simulated);
    for (const rec of recs) {
      if (!simulated) await verifyQuote(rec);
      repo.put('program', hid, rec.id, rec); emit({ type: 'record.added', record: rec });
      setElf('match', 'working', `Checking ${rec.name} against your family’s facts`, simulated);
      await checkAndMatch(rec, hid);
      await sleep(simulated ? 900 : 200);
    }
    setElf('scout', 'done', simulated ? `Showing ${recs.length} demo program${recs.length === 1 ? '' : 's'}` : `Found ${recs.length} programs, ${recs.filter((r) => r.quote_verified).length} quotes confirmed on the page`, simulated);
    await refreshDocuments(hid);
    const v = repo.list<MatchVerdict>('verdict', hid);
    setElf('match', 'done', `${v.filter((x) => x.verdict === 'eligible').length} eligible, ${v.filter((x) => x.verdict === 'possibly_eligible').length} possible, ${v.filter((x) => x.verdict === 'not_eligible').length} not eligible`, simulated);
  }).catch((e) => { console.error('[scout]', e); setElf('scout', 'error', 'Could not process records'); });
  return { accepted: recs.map((r) => r.id) };
}

async function verifyQuote(rec: ProgramRecord) {
  const found = rec.reason_quote && rec.url ? await quoteOnPage(rec.url, rec.reason_quote) : false;
  rec.quote_verified = found === true;
  if (found === false) rec.reason_quote = null; // not on the page: don't show it as a quote
  if (found === null) addLessons([{ text: `${new URL(rec.url).hostname} can't be read as a plain page. Open it in a real browser to confirm quotes.`, url: rec.url }], 'server');
}

// ---------- lessons: what Scout learned about sources, reused in the next search
export function addLessons(raw: { text?: unknown; url?: unknown }[], by: Lesson['by']) {
  for (const l of raw.slice(0, 10)) {
    const text = String(l?.text || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (text.length < 12 || /\S+@\S+|\d{3}[-. ]\d{4}/.test(text)) continue;
    const id = docId(text); if (repo.get('lesson', SHARED, id)) continue;
    const all = repo.list<Lesson>('lesson', SHARED); if (all.length >= 40) repo.del('lesson', SHARED, all[0].id);
    const lesson: Lesson = { id, text, url: safeUrl(l.url) || null, at: now(), by, used: 0 };
    repo.put('lesson', SHARED, id, lesson); emit({ type: 'lesson.added', lesson });
  }
}
export function lessonsForScout() {
  return repo.list<Lesson>('lesson', SHARED).map((l) => { const lesson = { ...l, used: l.used + 1 }; repo.put('lesson', SHARED, l.id, lesson); emit({ type: 'lesson.added', lesson }); return lesson; });
}

// ---------- Scout runs: live Grok search when a key is present, labelled demo programs otherwise
let scouting = false;
export function runScout(why = 'Searching official pages for programs', hid = HID): string {
  if (!scoutConfigured()) { scoutRecords(fxRecords(), true, hid); return /refused/.test(xaiProof().error ?? '') ? 'xAI refused the API key, so Scout is showing demo programs' : 'No xAI key yet, so Scout is showing demo programs'; }
  if (scouting) return 'Scout is already searching';
  scouting = true;
  repo.put('job', SHARED, 'scout', { lastAt: now() });
  scoutRecords(fxRecords().filter((r) => r.id === 'bayview'), true, hid);
  void scoutQueue.then(async () => {
    setElf('scout', 'searching', why, false, hid);
    const r = await searchPrograms(profile(hid), lessonsForScout());
    addLessons(r.lessons, 'xai');
    if (r.records.length) scoutRecords(r.records, false, hid); else setElf('scout', 'done', 'No open programs found this time', false, hid);
  }).catch((e) => { console.error('[scout]', String(e?.message || e).slice(0, 160)); scoutRecords(fxRecords(), true, hid); void scoutQueue.then(() => setElf('scout', 'error', /\b(400|401|403)\b/.test(String(e?.message || e)) ? 'xAI refused the API key, so these are demo programs.' : 'The live search did not finish, so these are demo programs.', true, hid)); }).finally(() => { scouting = false; });
  return 'Scout is searching the web now. This can take a minute or two.';
}

// ---------- Document Elf
const PLACEHOLDER_VAULT: VaultIndexEntry[] = [{ itemTitle: 'Proof of address (placeholder)', category: 'Document', fieldLabels: [] }, { itemTitle: 'Report card (placeholder)', category: 'Document', fieldLabels: [] }];
/** Names only. The documents are in a vault this app has no access to; a note in the form vault lists what they're called. */
async function vaultForDocs() {
  const v = await listVaultLabels(); const live = v.source === 'service_account';
  return { live, entries: live ? (v.documents ?? []).map((itemTitle): VaultIndexEntry => ({ itemTitle, category: 'Document', fieldLabels: [] })) : PLACEHOLDER_VAULT };
}
export async function refreshDocuments(hid = HID) {
  const { live, entries: vault } = await vaultForDocs();
  const needs = new Map<string, { requirement: string; programIds: string[] }>();
  for (const p of programs(hid)) {
    if (repo.get<MatchVerdict>('verdict', hid, p.id)?.verdict === 'not_eligible') continue;
    for (const requirement of p.required_docs) { const id = docId(requirement); if (!id) continue; const n = needs.get(id) ?? { requirement, programIds: [] }; n.programIds.push(p.id); needs.set(id, n); }
  }
  for (const [id, n] of needs) {
    const old = repo.get<DocMemory>('document', hid, id); const m = matchDocument(n.requirement, vault);
    const kept = old?.chosenBy === 'parent' && (!old.itemTitle || vault.some((x) => x.itemTitle === old.itemTitle)); // the parent's choice is remembered
    const document: DocMemory = { id, ...n, why: m.why, itemTitle: kept ? old!.itemTitle : m.itemTitle, chosenBy: kept ? 'parent' : 'elf', source: live ? '1password' : 'placeholder', updatedAt: now() };
    repo.put('document', hid, id, document); emit({ type: 'document.updated', document });
  }
  documentStatus(!live, hid);
}
function documentStatus(placeholder: boolean, hid = HID) {
  const all = repo.list<DocMemory>('document', hid); const missing = all.filter((d) => !d.itemTitle);
  setElf('secondchance', missing.length ? 'waiting' : 'done', all.length ? `${all.length - missing.length} of ${all.length} requirements matched${missing.length ? `. Still needed: ${missing.map((d) => d.requirement).join(', ')}` : ''}` : 'No documents needed yet', placeholder, hid);
}
export async function chooseDocument(id: string, itemTitle: string | null, hid = HID) {
  const d = repo.get<DocMemory>('document', hid, id); if (!d) return null;
  const { live, entries } = await vaultForDocs();
  if (itemTitle && !entries.some((x) => x.itemTitle === itemTitle)) return null;
  const document: DocMemory = { ...d, itemTitle, chosenBy: 'parent', updatedAt: now() };
  repo.put('document', hid, id, document); emit({ type: 'document.updated', document }); documentStatus(!live, hid); return document;
}
export async function documentOptions() { return (await vaultForDocs()).entries.filter((e) => e.category !== 'Login').map((e) => e.itemTitle); }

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

/** Only this app's own demo portal may be filled in. Real programs get a checklist and the official link. */
export const isDemoPortal = (programId: string, hid = HID) => { const r = repo.get<ProgramRecord>('program', hid, programId); return Boolean(r?.demo && r.url.startsWith('/portal/')); };
const DONE: AppStatus[] = ['submitted', 'received', 'accepted', 'waitlisted', 'pickup_scheduled'];

export function startApplication(programId: string, hid = HID) {
  const rec = repo.get<ProgramRecord>('program', hid, programId); const cur = getApp(programId, hid);
  if (cur && DONE.includes(cur.status)) return cur; // never apply twice
  if (!rec || rec.status !== 'open' || ruleVerdict(rec, profile(hid), programs(hid)).verdict === 'not_eligible') throw new Error('This program is not open to your family');
  if (reviewProgram(rec).level === 'blocked' || rec.guard?.level === 'blocked') throw new Error('Privacy Guardian stopped this one. Open the program to see why.');
  const a = cur ?? putApp(newApp(programId, hid), hid);
  if (isDemoPortal(programId, hid)) void runFill(programId, hid);
  else setElf('application', 'waiting', `${rec.name}: your checklist is ready. Apply on the official page.`, false, hid);
  return a;
}

// ---------- Form Elf: fill, stop, wait for the parent
const filling = new Set<string>();
const formFacts = (hid = HID) => { const h = household(hid); return { zip: h.zip, householdSize: h.ageBands.length + 1, ageBands: h.ageBands }; };
export async function runFill(programId: string, hid = HID) {
  if (filling.has(programId)) return; filling.add(programId);
  const name = progName(programId, hid);
  try {
    setAppStatus(programId, 'draft', { fill: { state: 'filling', fields: [], source: 'placeholder', error: null } }, hid);
    setElf('application', 'working', `Opening ${name} and filling the form`, false, hid);
    const r = await fillForm(programId, formFacts(hid));
    if (!getApp(programId, hid)) { await closeForm(programId); return; } // reset while filling
    setAppStatus(programId, 'waiting_approval', { fill: { state: 'ready', fields: r.fields, source: r.source, error: null } }, hid);
    requestApproval('submit', programId, 'application', 'app', `The ${name} form is filled in. Nothing is sent until you approve it here.`, false, hid);
    setElf('application', 'waiting', `${name} is filled in. Review it, then approve or stop.`, false, hid);
  } catch (e) { fillFailed(programId, e, hid); } finally {
    filling.delete(programId);
    if (consentFor(programId, hid)) void submitApproved(programId, hid); // approved while the form was being refilled after a restart
  }
}
function fillFailed(programId: string, e: unknown, hid = HID) {
  const error = opError(e).split('\n')[0]; if (!getApp(programId, hid)) return;
  setAppStatus(programId, 'draft', { fill: { state: 'failed', fields: [], source: 'placeholder', error } }, hid);
  setElf('application', 'error', `Stopped on ${progName(programId, hid)}. Nothing was sent.`, false, hid);
}
const consentFor = (programId: string, hid = HID) => repo.list<Approval>('approval', hid).find((a) => a.kind === 'submit' && a.programId === programId && a.status === 'approved' && !a.usedAt);
const spend = (a: Approval, hid = HID) => { const approval = { ...a, usedAt: now() }; repo.put('approval', hid, a.id, approval); emit({ type: 'approval.resolved', approval }); };
async function submitApproved(programId: string, hid = HID) {
  if (filling.has(programId)) return; filling.add(programId);
  setElf('application', 'working', `You approved. Submitting to ${progName(programId, hid)}`, false, hid);
  try {
    if (!(await pressSubmit(programId))) { await fillForm(programId, formFacts(hid)); if (!(await pressSubmit(programId))) throw new Error('The form could not be submitted'); }
  } catch (e) { const a = consentFor(programId, hid); if (a) { spend(a, hid); fillFailed(programId, e, hid); } } // withdraw an approval that wasn't used
  finally { filling.delete(programId); }
}
/** Called by the portal when someone presses Submit. Returns null, and sends nothing, without the parent's approval. */
export function portalSubmitted(programId: string, hid = HID): string | null {
  const a = consentFor(programId, hid); if (!a) return null;
  spend(a, hid);
  const confirmation = `BV-${randomBytes(3).toString('hex').toUpperCase()}`;
  submitted(programId, confirmation, hid); return confirmation;
}

// There is no 'submitted' event: only the portal can report a submission, and only with the parent's approval.
export type AppEvent = 'sign_in_requested' | 'signed_in' | 'fields_filled';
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
  }
  return getApp(programId, hid);
}
function submitted(programId: string, confirmation: string, hid = HID) {
  setAppStatus(programId, 'submitted', { confirmation }, hid);
  setElf('application', 'done', `Submitted to ${progName(programId, hid)}`, false, hid);
  setTimeout(() => received(programId, hid), 2000); // recover() finishes this if the server restarts first
}
function received(programId: string, hid = HID) {
  if (getApp(programId, hid)?.status !== 'submitted') return;
  setAppStatus(programId, 'received', {}, hid);
  setElf('followup', 'watching', `Watching ${progName(programId, hid)} for the result`, false, hid);
  void keepRecord(programId, hid);
}
/** Saves the confirmation and pickup details to the parent's 1Password. One write at a time, so an item is never created twice. */
let opWrites: Promise<void> = Promise.resolve();
function keepRecord(programId: string, hid = HID) {
  opWrites = opWrites.then(async () => {
    const a = getApp(programId, hid); if (!a?.confirmation) return;
    const opSaved = await saveApplication({ itemId: a.opSaved?.itemId, program: progName(programId, hid), status: a.status, confirmation: a.confirmation, pickup: a.pickup, bring: a.docsNeeded });
    const cur = getApp(programId, hid); if (cur) putApp({ ...cur, opSaved }, hid);
  }).catch((e) => console.error('[1password]', opError(e)));
  return opWrites;
}

/** Run once at startup: picks up work that a restart interrupted. */
export function recover(hid = HID) {
  for (const a of repo.list<Application>('application', hid)) {
    if (a.status === 'submitted') received(a.programId, hid);
    else if (consentFor(a.programId, hid)) void submitApproved(a.programId, hid);
    else if (a.fill && (a.fill.state === 'filling' || a.status === 'waiting_approval') && isDemoPortal(a.programId, hid)) void runFill(a.programId, hid);
  }
  const hours = Number(process.env.SCOUT_EVERY_HOURS ?? 6);
  if (hours > 0) setInterval(() => {
    const last = repo.get<{ lastAt: string }>('job', SHARED, 'scout')?.lastAt; // starts after the first search, and survives restarts
    if (last && scoutConfigured() && Date.now() - Date.parse(last) > hours * 36e5) runScout('Scheduled check of program pages', hid);
  }, 5 * 60_000).unref();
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
    if (pid && a.kind !== 'publish_wish') { void closeForm(pid); setAppStatus(pid, 'draft', { fill: null }, hid); setElf('application', 'idle', 'Stopped: you declined. Nothing was sent.'); }
    return r;
  }
  if (a.kind === 'sign_in' && pid) {
    setElf('application', 'waiting', `You approved. Waiting for ${progName(pid)} to confirm the sign-in.`, false, hid);
  } else if (a.kind === 'submit' && pid) {
    void submitApproved(pid, hid);
  } else if (a.kind === 'publish_wish' && pid) {
    approveWish(pid, hid);
  }
  return r;
}
export function yourTurnDone(applicationId: string, hid = HID) {
  const a = repo.get<Application>('application', hid, applicationId); if (!a) return null;
  const next = putApp({ ...a, status: 'waiting_approval' }, hid);
  requestApproval('submit', a.programId, 'application', 'app', `${progName(a.programId)} is ready. Nothing is sent until you approve it here.`, a.simulated, hid);
  setElf('application', 'waiting', 'Waiting for your approval before submitting', a.simulated);
  return next;
}

// ---------- Follow-up + Second-Chance + late opening
export const UPDATE_STATUSES: AppStatus[] = ['received', 'accepted', 'waitlisted', 'declined', 'pickup_scheduled'];
export async function followupUpdate(programId: string, status: AppStatus, pickup: string | null, note: string, simulated?: boolean, hid = HID) {
  const cur = getApp(programId, hid);
  if (!cur || ![...DONE, 'declined'].includes(cur.status)) throw new Error('No submitted application for this program');
  if (cur.status === status && (!pickup || cur.pickup === pickup)) return cur; // nothing changed, so no message
  const a = setAppStatus(programId, status, { ...(pickup ? { pickup: pickup.slice(0, 160) } : {}), ...(simulated ? { simulated: true } : {}) }, hid);
  const program = progName(programId, hid);
  const line = (note || `${program}: ${status.replace(/_/g, ' ')}.${pickup ? ` Pickup ${pickup}.` : ''}`).slice(0, 300);
  setElf('followup', status === 'accepted' ? 'waiting' : 'done', line, simulated, hid);
  void keepRecord(programId, hid);
  await alertParent({ programId, program, status, pickup: a.pickup, message: status === 'accepted' ? `${line} Can you pick up? Reply: I'll go, someone else will go, or I can't make it.` : line });
  return getApp(programId, hid);
}
async function alertParent(a: Parameters<typeof notifyParent>[0]) {
  const r = await notifyParent(a); mem.notify = { channel: r.channel, lastAt: now(), error: r.error }; void emitProof();
}

/** The parent's answer about pickup, from the app or relayed by Grok Bot. Nothing is sent to the program. */
export function choosePickup(programId: string, choice: PickupChoice, via: 'app' | 'grok' = 'app', hid = HID) {
  const a = getApp(programId, hid); const rec = repo.get<ProgramRecord>('program', hid, programId);
  if (!a || !['accepted', 'pickup_scheduled'].includes(a.status)) throw new Error('Pickup opens once the program selects you');
  if (choice === 'helper' && rec?.helper_pickup === 'no') throw new Error('This program only hands gifts to the parent who applied');
  const name = progName(programId, hid);
  const next = setAppStatus(programId, choice === 'cant' ? 'accepted' : 'pickup_scheduled', {
    pickupChoice: choice, pickupVia: via,
    draftMessage: choice === 'cant' ? `Hello, we were selected by ${name}${a.confirmation ? ` (confirmation ${a.confirmation})` : ''}. We can't make the pickup${a.pickup ? ` on ${a.pickup}` : ''}. Is there another time, or should our place go to another family? Thank you.` : null,
  }, hid);
  setElf('followup', 'done', choice === 'self' ? `You're picking up from ${name}` : choice === 'helper' ? `Someone else will pick up from ${name}` : `A message to ${name} is ready for you to send`, false, hid);
  void keepRecord(programId, hid);
  if (choice === 'cant') runScout('You can’t make that pickup, so I’m looking for another program', hid);
  return next;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Calendar file for pickups written like "Dec 19, 5-7 PM, place". Null when the time can't be read for certain. */
export function pickupCalendar(programId: string, hid = HID): string | null {
  const a = getApp(programId, hid); const m = a?.pickup?.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{1,2})(?: ?(AM|PM))? ?[-–] ?(\d{1,2}) ?(AM|PM),? ?(.*)$/i);
  if (!a || !m) return null;
  const mon = MONTHS.indexOf(m[1].toLowerCase()); if (mon < 0) return null;
  const h24 = (h: string, ap: string) => (Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0);
  const d = new Date(); const year = d.getFullYear() + (mon < d.getMonth() ? 1 : 0); const two = (n: number | string) => String(n).padStart(2, '0');
  const at = (h: number) => `${year}${two(mon + 1)}${two(m[2])}T${two(h)}0000`; const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, ' ');
  // times without a zone are read as local time, which is where the pickup is
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//No Kid Skipped//EN', 'BEGIN:VEVENT', `UID:${a.id}@nks`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${at(h24(m[3], m[4] || m[6]))}`, `DTEND:${at(h24(m[5], m[6]))}`, `SUMMARY:${esc(`Pick up gifts: ${progName(programId, hid)}`)}`, `LOCATION:${esc(m[7])}`,
    `DESCRIPTION:${esc(`Bring: ${a.docsNeeded.join(', ') || 'nothing listed'}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export function secondChanceLeads(raw: Partial<Lead>[], simulated?: boolean, hid = HID) {
  const out: Lead[] = [];
  for (const l of raw) {
    const lead: Lead = { id: String(l.id || rid('lead')), kind: (l.kind as Lead['kind']) || 'late_drive', title: String(l.title || 'Lead'), detail: String(l.detail || ''), url: safeUrl(l.url) || null, date: l.date ?? null, ...(simulated ? { simulated: true } : {}) };
    repo.put('lead', hid, lead.id, lead); emit({ type: 'lead.added', lead }); out.push(lead);
  }
  setElf('scout', 'done', `Saved ${out.length} more places to try`, simulated);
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
    await alertParent({ programId: rec.id, program: rec.name, status: 'open', pickup: rec.pickup, message: line });
  } else setElf('followup', 'watching', 'Watching Bayview Late Signup', true);
}

// ---------- simulate (demo control): plays one elf step with fixture data, tagged simulated
export async function simulate(elf: ElfId, hid = HID): Promise<string> {
  switch (elf) {
    case 'scout': return runScout(undefined, hid);
    case 'match': return `Match posted ${matchVerdicts(fxVerdicts(), true, hid).length} verdicts`;
    case 'application': {
      if (!repo.get('program', hid, 'bayview')) return 'No programs yet. Run Scout first.';
      startApplication('bayview', hid); return 'Form Elf is on Bayview';
    }
    case 'followup': {
      const a = getApp('bayview', hid);
      if (a?.status !== 'received') return 'The lottery needs a received Bayview application';
      await followupUpdate('bayview', 'accepted', 'Dec 19, 5-7 PM, Bayview Rec Center (T line)', 'You were selected in the Bayview lottery.', true, hid);
      return 'Bayview lottery drawn: selected';
    }
    case 'secondchance': await refreshDocuments(hid); return 'Document Elf checked every requirement';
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
