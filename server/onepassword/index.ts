// Owner: agent D. 1Password SDK (@1password/sdk 0.6) with a service account token (read-only, one vault).
// HARD RULE: returns item titles, categories and field LABELS only. Field values are never stored, logged or returned:
// the SDK hands us whole items, and we copy out `title` and discard the rest immediately.
import { existsSync, readFileSync } from 'node:fs';
import { opClient, retry, isNetworkError, DOCS_VAULT, DOC_LIST } from './family';
import type { VaultIndexEntry } from '../../shared/types';

type Result = { source: 'service_account' | 'unavailable'; entries: VaultIndexEntry[]; error: string | null; documents?: string[]; documentsLocked?: boolean | null };
let cached: { at: number; value: Result } | null = null;
const TTL = 15 * 60_000; // each refresh reads every item, and accounts have a daily request limit

const CATEGORY_LABEL: Record<string, string> = {
  Login: 'Login', SecureNote: 'Secure Note', Identity: 'Identity', Document: 'Document', Password: 'Password', CreditCard: 'Credit Card',
};

export async function listVaultLabels(): Promise<Result> {
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  const token = process.env.OP_SERVICE_ACCOUNT_TOKEN;
  if (!token) return remember({ source: 'unavailable', entries: [], error: 'OP_SERVICE_ACCOUNT_TOKEN not set (create a service account that can read Holiday Help but not Family Documents)' });
  const vaultName = process.env.OP_VAULT_NAME || 'Holiday Help';
  try {
    const client = await opClient();
    const vaults = await retry(() => client.vaults.list());
    const vault = vaults.find((v) => v.title === vaultName);
    if (!vault) return remember({ source: 'unavailable', entries: [], error: `Vault "${vaultName}" not visible to this service account` });
    // Documents live in their own vault. If this account can open it, stop: the separation isn't in place.
    if (vaults.some((v) => v.title === DOCS_VAULT())) return remember({ source: 'unavailable', entries: [], documentsLocked: false, error: `The service account can open "${DOCS_VAULT()}". Make a new one without it.` });
    const overviews = await retry(() => client.items.list(vault.id));
    const entries: VaultIndexEntry[] = []; let documents: string[] = [];
    for (const o of overviews) {
      const item = await retry(() => client.items.get(vault.id, o.id));
      if (item.title === DOC_LIST) documents = (item.notes || '').split('\n').map((l) => l.trim().slice(0, 80)).filter(Boolean).slice(0, 40);
      const fieldLabels = item.fields.map((f) => f.title).filter((t): t is string => Boolean(t && t.trim()));
      if (String(item.category) === 'Document') return remember({ source: 'unavailable', entries: [], documentsLocked: false, error: `A document is in "${vaultName}". Move it to "${DOCS_VAULT()}", where agents can't reach it.` });
      entries.push({ itemTitle: item.title, category: CATEGORY_LABEL[String(item.category)] ?? String(item.category), fieldLabels: [...new Set(fieldLabels)] });
    }
    return remember({ source: 'service_account', entries, documents, documentsLocked: true, error: null });
  } catch (e) {
    const msg = String((e as Error)?.message || e).replace(/ops_[A-Za-z0-9_-]+/g, 'ops_***').slice(0, 200);
    const failed: Result = { source: 'unavailable', entries: [], error: `1Password SDK error: ${msg}` };
    return isNetworkError(msg) ? failed : remember(failed); // a dropped connection is tried again next time
  }
}

function remember(value: Result): Result { cached = { at: Date.now(), value }; return value; }

/** Whether the server was launched with `op run`, plus a short human note for the proof drawer. */
export function opRunStatus(): { active: boolean; note: string } {
  // `npm run start:op` sets OP_RUN_ACTIVE=1 inside the op run subprocess, so it can only be present when op run launched us.
  if (process.env.OP_RUN_ACTIVE === '1') {
    const injected = ['XAI_API_KEY', 'OP_SERVICE_ACCOUNT_TOKEN', 'GROK_BOT_WEBHOOK_URL'].filter((k) => process.env[k]);
    return { active: true, note: `Started with op run from the 1Password Environment. Injected: ${injected.join(', ') || 'none yet'}. Values are masked in op run output.` };
  }
  if (process.env.OP_SERVICE_ACCOUNT_TOKEN) return { active: false, note: 'A service account token is present, but the server was not started with npm run start:op.' };
  return { active: false, note: 'Not started with op run. Use npm run start:op so secrets load from the 1Password Environment.' };
}

/** Reads .leakcheck.json written by `npm run leakcheck`. */
export function leakcheckResult(): { matches: number; files: number; at: string } | null {
  try {
    if (!existsSync('.leakcheck.json')) return null;
    const j = JSON.parse(readFileSync('.leakcheck.json', 'utf8'));
    return typeof j.matches === 'number' ? { matches: j.matches, files: Number(j.files) || 0, at: String(j.at) } : null;
  } catch { return null; }
}
