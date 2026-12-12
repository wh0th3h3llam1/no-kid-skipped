// Owner: agent D. 1Password SDK (@1password/sdk 0.6) with a service account token (read-only, one vault).
// HARD RULE: returns item titles, categories and field LABELS only. Field values are never stored, logged or returned:
// the SDK hands us whole items, and we copy out `title` and discard the rest immediately.
import { existsSync, readFileSync } from 'node:fs';
import type { VaultIndexEntry } from '../../shared/types';

type Result = { source: 'service_account' | 'unavailable'; entries: VaultIndexEntry[]; error: string | null };
let cached: { at: number; value: Result } | null = null;
const TTL = 60_000;

const CATEGORY_LABEL: Record<string, string> = {
  Login: 'Login', SecureNote: 'Secure Note', Identity: 'Identity', Document: 'Document', Password: 'Password', CreditCard: 'Credit Card',
};

export async function listVaultLabels(): Promise<Result> {
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  const token = process.env.OP_SERVICE_ACCOUNT_TOKEN;
  if (!token) return remember({ source: 'unavailable', entries: [], error: 'OP_SERVICE_ACCOUNT_TOKEN not set (create a read-only service account for the Holiday Help vault)' });
  const vaultName = process.env.OP_VAULT_NAME || 'Holiday Help';
  try {
    const { createClient } = await import('@1password/sdk');
    const client = await createClient({ auth: token, integrationName: 'No Kid Skipped', integrationVersion: '1.0.0' });
    const vaults = await client.vaults.list();
    const vault = vaults.find((v) => v.title === vaultName);
    if (!vault) return remember({ source: 'unavailable', entries: [], error: `Vault "${vaultName}" not visible to this service account` });
    const overviews = await client.items.list(vault.id);
    const entries: VaultIndexEntry[] = [];
    for (const o of overviews) {
      const item = await client.items.get(vault.id, o.id);
      const fieldLabels = item.fields.map((f) => f.title).filter((t): t is string => Boolean(t && t.trim()));
      // Documents: list that a file exists, never its name or contents.
      if (String(item.category) === 'Document') fieldLabels.push('attached file');
      entries.push({ itemTitle: item.title, category: CATEGORY_LABEL[String(item.category)] ?? String(item.category), fieldLabels: [...new Set(fieldLabels)] });
    }
    return remember({ source: 'service_account', entries, error: null });
  } catch (e) {
    const msg = String((e as Error)?.message || e).replace(/ops_[A-Za-z0-9_-]+/g, 'ops_***').slice(0, 200);
    return remember({ source: 'unavailable', entries: [], error: `1Password SDK error: ${msg}` });
  }
}

function remember(value: Result): Result { cached = { at: Date.now(), value }; return value; }

/** Whether the server was launched with `op run`, plus a short human note for the proof drawer. */
export function opRunStatus(): { active: boolean; note: string } {
  // `npm run start:op` sets OP_RUN_ACTIVE=1 inside the op run subprocess, so it can only be present when op run launched us.
  if (process.env.OP_RUN_ACTIVE === '1') {
    const injected = ['XAI_API_KEY', 'OP_SERVICE_ACCOUNT_TOKEN', 'STRIPE_SECRET_KEY', 'RESEND_API_KEY'].filter((k) => process.env[k]);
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
