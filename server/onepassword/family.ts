// 1Password for the Form Elf: reads made-up family details and the demo portal login, and writes confirmations back.
// Values live in memory only for the few seconds a form is being filled. They are never logged, stored, returned by an API or sent to Grok.
import type { Client, Item } from '@1password/sdk';
import { authenticator } from 'otplib';

export type Source = '1password' | 'placeholder';
export interface FamilyDetails { name: string; address: string; phone: string; need: string }
export interface PortalLogin { username: string; password: string; otp: () => Promise<string> }

const VAULT = () => process.env.OP_VAULT_NAME || 'Holiday Help';
export const DOCS_VAULT = () => process.env.OP_DOCUMENTS_VAULT || 'Family Documents'; // must stay invisible to the service account
export const DOC_LIST = 'Document list (names only)';
const APPS_VAULT = () => process.env.OP_APPLICATIONS_VAULT || 'Applications';
const ITEMS = { family: 'Family profile (demo)', address: 'Family address (demo)', story: 'My story', portal: 'Bayview Holiday Toy Portal (demo)' };

const NETWORK = /sending request|reqwest|connect|timed? ?out|reset|closed|network/i;
export const isNetworkError = (m: string) => NETWORK.test(m);
/** Event Wi-Fi drops requests. Reading twice is harmless, so try again before giving up. */
export async function retry<T>(f: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= tries || !NETWORK.test(String((e as Error)?.message || e))) throw e; await new Promise((ok) => setTimeout(ok, 400 * i)); }
}

let client: Promise<Client> | null = null;
export const opConfigured = () => Boolean(process.env.OP_SERVICE_ACCOUNT_TOKEN);
export const opError = (e: unknown) => String((e as Error)?.message || e).replace(/ops_[A-Za-z0-9_-]+/g, 'ops_***').slice(0, 200);
export function opClient(): Promise<Client> {
  if (!client) {
    client = import('@1password/sdk').then((m) => retry(() => m.createClient({ auth: process.env.OP_SERVICE_ACCOUNT_TOKEN!, integrationName: 'WishRelay', integrationVersion: '1.1.0' })));
    client.catch(() => { client = null; });
  }
  return client;
}

const vaultIds = new Map<string, string>(); const itemIds = new Map<string, string>(); // ids are cached to spare the daily 1Password request limit
async function vaultId(title: string) {
  if (!vaultIds.has(title)) for (const v of await retry(async () => (await opClient()).vaults.list())) vaultIds.set(v.title, v.id);
  const id = vaultIds.get(title); if (!id) throw new Error(`Vault "${title}" is not visible to this service account`);
  return id;
}
async function getItem(title: string): Promise<Item> {
  const c = await opClient(); const vid = await vaultId(VAULT());
  if (!itemIds.has(title)) for (const i of await retry(() => c.items.list(vid))) itemIds.set(i.title, i.id);
  const id = itemIds.get(title); if (!id) throw new Error(`Item "${title}" is not in the vault "${VAULT()}"`);
  return retry(() => c.items.get(vid, id));
}
const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const field = (i: Item, ...names: string[]) => i.fields.find((f) => f.value && names.some((n) => key(f.title) === n || key(f.id) === n));

export async function familyDetails(): Promise<{ details: FamilyDetails; source: Source }> {
  if (!opConfigured()) return { source: 'placeholder', details: { name: 'Jordan Example (placeholder)', address: '100 Demo Street, San Francisco, CA', phone: '555-0100', need: 'PLACEHOLDER: made-up story until 1Password is connected.' } };
  const [p, s] = [await getItem(ITEMS.family), await getItem(ITEMS.story)];
  const name = [field(p, 'firstname')?.value, field(p, 'lastname')?.value].filter(Boolean).join(' ');
  const details = { name, address: field(p, 'address')?.value ?? (await getItem(ITEMS.address).then((i) => i.notes.trim()).catch(() => '')), phone: field(p, 'phone', 'defphone', 'cellphone', 'homephone')?.value ?? '', need: s.notes || '' };
  const missing = Object.entries(details).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`1Password is missing: ${missing.join(', ')} (check "${ITEMS.family}" and "${ITEMS.story}")`);
  return { source: '1password', details };
}

export async function portalLogin(): Promise<PortalLogin> {
  if (!opConfigured()) return { username: process.env.PORTAL_USER!, password: process.env.PORTAL_PASSWORD!, otp: async () => authenticator.generate(process.env.PORTAL_TOTP_SECRET!) };
  const i = await getItem(ITEMS.portal);
  const username = field(i, 'username')?.value, password = field(i, 'password')?.value;
  if (!username || !password) throw new Error(`"${ITEMS.portal}" has no username or password`);
  return {
    username, password,
    otp: async () => { // asked for at the last moment so the code is still valid
      const d = (await getItem(ITEMS.portal)).fields.find((f) => f.details?.type === 'Otp')?.details;
      if (d?.type !== 'Otp' || !d.content.code) throw new Error(`"${ITEMS.portal}" has no working one-time password`);
      return d.content.code;
    },
  };
}

/** Our demo portal has one account: the one in 1Password. Read at startup, kept in memory, so the two can't drift apart. */
export async function adoptPortalAccount(): Promise<void> {
  if (!opConfigured()) return;
  try {
    const i = await getItem(ITEMS.portal); const raw = i.fields.find((f) => f.details?.type === 'Otp')?.value ?? '';
    const set = { PORTAL_USER: field(i, 'username')?.value, PORTAL_PASSWORD: field(i, 'password')?.value, PORTAL_TOTP_SECRET: raw.startsWith('otpauth') ? new URL(raw).searchParams.get('secret') : raw.replace(/\s/g, '') };
    if (Object.values(set).every(Boolean)) Object.assign(process.env, set); else console.warn(`[1password] "${ITEMS.portal}" is missing a username, password or one-time password`);
  } catch (e) { console.warn(`[1password] demo portal account not loaded: ${opError(e)}`); }
}

/** Keeps the parent's own record of an application in a separate vault. */
export async function saveApplication(a: { itemId?: string; program: string; status: string; confirmation: string; pickup: string | null; bring: string[] }): Promise<{ ok: boolean; note: string; itemId?: string }> {
  if (!opConfigured()) return { ok: false, note: 'Not saved yet, because 1Password is not connected' };
  try {
    const { ItemCategory } = await import('@1password/sdk');
    const c = await opClient(); const vid = await vaultId(APPS_VAULT());
    const notes = [`Status: ${a.status}`, `Confirmation: ${a.confirmation}`, `Pickup: ${a.pickup ?? 'not announced'}`, `Bring: ${a.bring.join(', ') || 'nothing listed'}`].join('\n');
    if (a.itemId) { await retry(async () => { const cur = await c.items.get(vid, a.itemId!); await c.items.put({ ...cur, notes }); }); return { ok: true, note: `Updated in "${APPS_VAULT()}"`, itemId: a.itemId }; }
    const title = `${a.program} application`, started = Date.now() - 60_000; let first = true;
    const made = await retry(async () => {
      const dup = first ? null : (await c.items.list(vid)).find((i) => i.title === title && new Date(i.createdAt).getTime() > started); first = false; // a dropped reply must not leave two copies
      return dup ?? c.items.create({ category: ItemCategory.SecureNote, vaultId: vid, title, notes, tags: ['no-kid-skipped'] });
    });
    return { ok: true, note: `Saved in "${APPS_VAULT()}"`, itemId: made.id };
  } catch (e) { return { ok: false, note: `Could not save: ${opError(e)}`, itemId: a.itemId }; }
}
