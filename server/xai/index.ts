// Owner: agent D. Real xAI API calls through the OpenAI SDK (v4) pointed at https://api.x.ai/v1.
// Every function works with XAI_API_KEY missing: returns source:'rules_only' results and records the reason in proof.
// The key is read from process.env only (injected by `op run`); it is never logged or returned.
import OpenAI from 'openai';
import type { ProgramRecord, CheckResult, ElfProfile, MatchVerdict, Snapshot, AgeBand } from '../../shared/types';

export interface XaiProof { configured: boolean; model: string | null; lastRequestId: string | null; lastAt: string | null; lastCached: boolean; error: string | null }

const proof: XaiProof = { configured: false, model: null, lastRequestId: null, lastAt: null, lastCached: false, error: null };
const cache = new Map<string, unknown>();
let client: OpenAI | null = null;
let resolvedModel: string | null = null;
let modelPromise: Promise<string | null> | null = null;

function getClient(): OpenAI | null {
  if (!process.env.XAI_API_KEY) return null;
  if (!client) client = new OpenAI({ apiKey: process.env.XAI_API_KEY, baseURL: process.env.XAI_BASE_URL || 'https://api.x.ai/v1', timeout: 10_000, maxRetries: 0 });
  return client;
}

export function xaiProof(): XaiProof {
  return { ...proof, configured: Boolean(process.env.XAI_API_KEY), model: resolvedModel ?? process.env.XAI_MODEL ?? null, error: process.env.XAI_API_KEY ? proof.error : refused || 'XAI_API_KEY not set (load it from the 1Password Environment with op run)' };
}

/** A key xAI refuses would make every step wait and fail. Test it once at startup; if it is refused, run without it and say so. */
let refused = '';
export async function dropRefusedKey() {
  if (!process.env.XAI_API_KEY) return;
  const { error } = await modelCheck();
  if (!/^HTTP 40[013]/.test(error ?? '')) return;
  refused = 'xAI refused this API key. Create one at console.x.ai, put it in .env and restart.';
  process.env.XAI_API_KEY = ''; client = null; console.warn(`[xai] ${refused}`);
}

/** GET /v1/models; picks XAI_MODEL if available, else the newest grok-4* model, else the first grok model listed. */
export async function modelCheck(): Promise<{ model: string | null; available: string[]; error: string | null }> {
  const c = getClient();
  if (!c) return { model: null, available: [], error: 'XAI_API_KEY not set' };
  try {
    const available: string[] = [];
    for await (const m of c.models.list()) available.push(m.id);
    // Short checks use a quick model; Scout's web search uses XAI_MODEL (see agents/scout.ts).
    const wanted = process.env.XAI_FAST_MODEL || available.filter((id) => /^grok-4.*non-reasoning/.test(id)).sort().at(-1) || process.env.XAI_MODEL || 'grok-4.7';
    let model: string | null = null;
    if (wanted && available.includes(wanted)) model = wanted;
    else {
      const grok4 = available.filter((id) => /^grok-4/.test(id) && !/image|vision|imagine|embed/i.test(id)).sort().reverse();
      const anyGrok = available.filter((id) => /^grok/.test(id) && !/image|vision|imagine|embed/i.test(id)).sort().reverse();
      model = grok4[0] ?? anyGrok[0] ?? available[0] ?? null;
    }
    resolvedModel = model; proof.model = model; proof.error = process.env.XAI_FAST_MODEL && model !== wanted ? `XAI_FAST_MODEL "${wanted}" not listed; using ${model}` : null;
    return { model, available, error: proof.error };
  } catch (e) {
    const msg = errMsg(e); proof.error = msg; return { model: null, available: [], error: msg };
  }
}

async function model(): Promise<string | null> {
  if (resolvedModel) return resolvedModel;
  if (!modelPromise) modelPromise = modelCheck().then((r) => r.model).finally(() => { modelPromise = null; });
  return modelPromise;
}

function errMsg(e: unknown): string {
  const any = e as { status?: number; message?: string };
  const m = (any?.message || String(e)).replace(/(xai-|grok_)[A-Za-z0-9_]+/g, '$1***'); // never echo a key
  return any?.status ? `HTTP ${any.status}: ${m.slice(0, 160)}` : m.slice(0, 160);
}

/** One JSON-mode chat call with caching: on failure returns the last good result for this key, marked cached. */
async function askJSON<T>(cacheKey: string, system: string, user: string): Promise<{ data: T; requestId: string | null; cached: boolean; model: string | null } | null> {
  const c = getClient();
  if (!c) return null;
  const m = await model();
  if (!m) { proof.error = proof.error || 'No xAI model available'; return fallback<T>(cacheKey); }
  try {
    const { data, response } = await c.chat.completions.create({
      model: m,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }).withResponse();
    const requestId = response.headers.get('x-request-id') || response.headers.get('request-id') || data.id || null;
    const text = data.choices[0]?.message?.content ?? '{}';
    const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as T;
    cache.set(cacheKey, { data: parsed, requestId, model: m });
    Object.assign(proof, { lastRequestId: requestId, lastAt: new Date().toISOString(), lastCached: false, error: null, model: m });
    return { data: parsed, requestId, cached: false, model: m };
  } catch (e) {
    proof.error = errMsg(e);
    return fallback<T>(cacheKey);
  }
}

function fallback<T>(cacheKey: string) {
  const hit = cache.get(cacheKey) as { data: T; requestId: string | null; model: string | null } | undefined;
  if (!hit) return null;
  proof.lastCached = true; proof.lastAt = new Date().toISOString();
  return { ...hit, cached: true };
}

const REQUIRED = ['name', 'url', 'status', 'area', 'age_limits', 'apply_method'] as const;

function rulesCheck(r: ProgramRecord): Pick<CheckResult, 'missing' | 'unquoted'> {
  const missing: string[] = REQUIRED.filter((k) => !r[k]);
  if (r.status === 'open' && !r.deadline) missing.push('deadline');
  const unquoted: string[] = [];
  if (r.duplicate_rule && !r.reason_quote) unquoted.push('duplicate_rule');
  if (r.status !== 'unknown' && !r.reason_quote && !r.duplicate_rule) unquoted.push('status');
  return { missing, unquoted };
}

/** Fields present + every rule backed by a verbatim quote. */
export async function checkRecord(r: ProgramRecord): Promise<CheckResult> {
  const base = rulesCheck(r);
  const at = new Date().toISOString();
  const res = await askJSON<{ missing?: string[]; unquoted?: string[]; note?: string }>(
    `check:${r.id}:${r.checked_at}:${r.status}`,
    'You audit records that an AI agent extracted from official holiday toy program web pages. ' +
      'Check (1) that every required field is present and plausible: name, url, status, area, age_limits, apply_method, and deadline when status is open; ' +
      '(2) that every rule or status claim (status, duplicate_rule) is backed by a verbatim quote in reason_quote. ' +
      'Never guess eligibility or invent facts. Reply as JSON: {"missing": string[] field names, "unquoted": string[] rule names lacking a verbatim quote, "note": one plain sentence for a parent}.',
    JSON.stringify({ ...r, eligibility_class: undefined, guard: undefined }), // those two are our own opinions, not claims from the page
  );
  if (!res) {
    const ok = !base.missing.length && !base.unquoted.length;
    return { recordId: r.id, ok, ...base, note: ok ? 'All fields present and rules quoted (rules check only, xAI not reached).' : `Needs a look: ${[...base.missing, ...base.unquoted].join(', ')} (rules check only, xAI not reached).`, model: null, requestId: null, cached: false, source: 'rules_only', at };
  }
  // Union with deterministic rules so the model can only add findings, never erase one.
  const missing = [...new Set([...(res.data.missing ?? []), ...base.missing])];
  const unquoted = [...new Set([...(res.data.unquoted ?? []), ...base.unquoted])];
  return { recordId: r.id, ok: !missing.length && !unquoted.length, missing, unquoted, note: String(res.data.note || '').slice(0, 240) || 'Checked by xAI.', model: res.model, requestId: res.requestId, cached: res.cached, source: 'xai', at };
}

/** Plain-language explanation of a deterministic verdict. Never changes the verdict. */
export async function explainMatch(r: ProgramRecord, p: ElfProfile, v: MatchVerdict): Promise<{ text: string; requestId: string | null }> {
  const res = await askJSON<{ text?: string }>(
    `explain:${r.id}:${v.verdict}:${p.appliedPrograms.join(',')}`,
    'Explain to a stressed parent, in at most 2 short plain sentences, why a holiday toy program got this eligibility verdict. ' +
      'Do not change or soften the verdict. Quote the rule if one is given. No names. Reply as JSON {"text": string}.',
    JSON.stringify({ program: { name: r.name, status: r.status, age_limits: r.age_limits, duplicate_rule: r.duplicate_rule, quote: v.quote ?? r.reason_quote }, family: { kids: p.kids, zip: p.zip, transport: p.transport, appliedPrograms: p.appliedPrograms }, verdict: v.verdict, ruleReason: v.reason }),
  );
  if (!res?.data.text) return { text: v.reason, requestId: null };
  return { text: String(res.data.text).slice(0, 320), requestId: res.requestId };
}

export async function dailySummary(s: Snapshot): Promise<{ text: string; requestId: string | null; source: 'xai' | 'rules_only' }> {
  const facts = {
    programs: s.programs.map((p) => ({ name: p.name, status: p.status, verdict: s.verdicts[p.id]?.verdict ?? null, deadline: p.deadline, pickup: p.pickup })),
    applications: s.applications.map((a) => ({ program: s.programs.find((p) => p.id === a.programId)?.name ?? a.programId, status: a.status, pickup: a.pickup, docsNeeded: a.docsNeeded })),
    pendingApprovals: s.approvals.filter((a) => a.status === 'pending').map((a) => a.kind),
    leads: s.leads.map((l) => l.title),
    language: s.household.language,
  };
  const rules = () => {
    const pending = facts.pendingApprovals.length;
    const pickup = s.applications.find((a) => a.pickup)?.pickup;
    return `${s.applications.length} application${s.applications.length === 1 ? '' : 's'} in progress${pending ? `, ${pending} waiting for your approval` : ''}.${pickup ? ` Next pickup: ${pickup}.` : ''}`;
  };
  const res = await askJSON<{ text?: string }>(
    `summary:${JSON.stringify(facts)}`,
    'Write a parent\'s daily update about holiday toy program applications in exactly 2 short plain sentences. Mention only what needs action or changed: approvals waiting, deadlines, pickups and documents to bring. ' +
      'No names, no invented facts. Write in the language code given. Reply as JSON {"text": string}.',
    JSON.stringify(facts),
  );
  if (!res?.data.text) return { text: rules(), requestId: null, source: 'rules_only' };
  return { text: String(res.data.text).slice(0, 400), requestId: res.requestId, source: 'xai' };
}

const PII = [
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g,                                   // emails
  /\(?\b\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g,                         // phone numbers
  /\b\d{1,5}\s+\w+(\s\w+)?\s(st|street|ave|avenue|rd|road|blvd|way|ln|lane|dr|drive)\b\.?/gi, // street addresses
  /\b\d{5}(-\d{4})?\b/g,                                             // zip codes
];

/** Remove names, schools, addresses, phone numbers etc. from a wish before the donor board. */
export async function anonymizeWish(text: string, ageBand: AgeBand): Promise<{ wish: string; requestId: string | null; source: 'xai' | 'rules_only' }> {
  const scrubbed = PII.reduce((t, re) => t.replace(re, '[removed]'), text).slice(0, 300);
  const res = await askJSON<{ wish?: string }>(
    `wish:${ageBand}:${scrubbed}`,
    'Rewrite a child\'s holiday wish for a public donor board. Remove every name (child, parent, sibling, pet), school, street, address, phone, email and any detail that could identify the family, ' +
      'including exact age (the age band is shown separately). Keep the gift itself and sizes. Max 12 words, lowercase start, no quotes. Reply as JSON {"wish": string}.',
    JSON.stringify({ wish: scrubbed, ageBand }),
  );
  // Rules-only fallback can't tell names from brands, so it drops every capitalised word (the wish still needs admin review).
  if (!res?.data.wish) return { wish: scrubbed.replace(/\b[A-Z][a-z]{1,}\b/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 120), requestId: null, source: 'rules_only' };
  // Defense in depth: re-apply the regex scrub to the model output.
  return { wish: PII.reduce((t, re) => t.replace(re, '[removed]'), String(res.data.wish)).slice(0, 120), requestId: res.requestId, source: 'xai' };
}

export async function translate(text: string, to: 'es'): Promise<{ text: string; requestId: string | null }> {
  const res = await askJSON<{ text?: string }>(
    `tr:${to}:${text}`,
    `Translate the user's text into ${to === 'es' ? 'Latin American Spanish' : to}, plain and warm, same length. Reply as JSON {"text": string}.`,
    text,
  );
  return res?.data.text ? { text: String(res.data.text), requestId: res.requestId } : { text, requestId: null };
}
