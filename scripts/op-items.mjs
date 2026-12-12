#!/usr/bin/env node
// Creates the made-up demo items in 1Password. Safe to run twice: anything that already exists is left alone.
// Values go to `op` on stdin, so they never show up on a command line or on screen.
// Before: 1Password app > Settings > Developer > turn on "Integrate with 1Password CLI", then run `npm run secrets:init`.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { findOp } from './op-path.mjs';

const OP = findOp();
const FAMILY = process.env.OP_VAULT_NAME || 'Holiday Help', APPS = process.env.OP_APPLICATIONS_VAULT || 'Applications', DOCS = process.env.OP_DOCUMENTS_VAULT || 'Family Documents', PERSONAL = process.env.OP_PERSONAL_VAULT || 'Private';
const URL_ = (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '');
const env = { ...process.env };
if (existsSync('.env.local')) for (const l of readFileSync('.env.local', 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !env[m[1]]) env[m[1]] = m[2]; }
for (const k of ['PORTAL_USER', 'PORTAL_PASSWORD', 'PORTAL_TOTP_SECRET', 'INBOX_USER', 'INBOX_PASSWORD']) if (!env[k]) { console.error(`${k} is missing. Run: npm run secrets:init`); process.exit(1); }

const op = (args, input) => spawnSync(OP, args, { input, encoding: 'utf8', stdio: [input === undefined ? 'inherit' : 'pipe', 'pipe', 'pipe'] });
const must = (what, r) => { if (r.status !== 0) { console.error(`${what} failed: ${(r.error?.message || r.stderr || '').trim().split('\n')[0]}`); process.exit(1); } return r.stdout; };
must('1Password sign-in', op(['vault', 'list', '--format=json']));
const vaults = JSON.parse(op(['vault', 'list', '--format=json']).stdout).map((v) => v.name);
for (const v of [FAMILY, DOCS, APPS]) if (!vaults.includes(v)) { must(`Creating the vault "${v}"`, op(['vault', 'create', v])); console.log(`Made the vault "${v}"`); }

const text = (id, label, value) => ({ id, type: 'STRING', label, value });
const login = (title, path, user, password, otp) => ({ title, category: 'LOGIN', urls: [{ primary: true, href: URL_ + path }], fields: [
  { id: 'username', type: 'STRING', purpose: 'USERNAME', label: 'username', value: user }, { id: 'password', type: 'CONCEALED', purpose: 'PASSWORD', label: 'password', value: password },
  ...(otp ? [{ id: 'totp', type: 'OTP', label: 'one-time password', value: otp }] : [])] });
const issuer = 'Bayview Holiday Toy Portal (demo)';
const portal = login('Bayview Holiday Toy Portal (demo)', '/portal/login', env.PORTAL_USER, env.PORTAL_PASSWORD, `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(env.PORTAL_USER)}?secret=${env.PORTAL_TOTP_SECRET}&issuer=${encodeURIComponent(issuer)}`);
const inbox = login('No Kid Skipped elf inbox', '/inbox/login', env.INBOX_USER, env.INBOX_PASSWORD);
const note = (title, body) => ({ title, category: 'SECURE_NOTE', fields: [{ id: 'notesPlain', type: 'STRING', purpose: 'NOTES', label: 'notesPlain', value: body }] });

const plan = [
  [FAMILY, portal],
  [FAMILY, { title: 'Family profile (demo)', category: 'IDENTITY', fields: [text('firstname', 'first name', 'Jordan'), text('lastname', 'last name', 'Example'), text('nks_address', 'address', '100 Demo Street, San Francisco, CA'), text('nks_phone', 'phone', '555-0100')] }],
  [FAMILY, note('My story', 'DEMO: I work two part-time jobs and want my two kids to have something to open this year.')],
  [DOCS, note('Proof of address (synthetic)', 'SYNTHETIC DEMO DOCUMENT for a fictional family.')],
  [DOCS, note('Report card (synthetic)', 'SYNTHETIC DEMO DOCUMENT for a fictional child.')],
  // The only thing the app learns about documents: what they are called.
  [FAMILY, note('Document list (names only)', 'Proof of address (synthetic)\nReport card (synthetic)')],
  // Grok Bot's 1Password connection only offers logins from your own Personal/Private vault.
  [PERSONAL, portal], [PERSONAL, inbox],
];
const have = {};
for (const [vault, item] of plan) {
  if (!have[vault]) { const r = op(['item', 'list', '--vault', vault, '--format=json']); if (r.status !== 0) { console.warn(`Skipped "${item.title}": the vault "${vault}" was not found. Set OP_PERSONAL_VAULT to your own vault's name.`); continue; } have[vault] = JSON.parse(r.stdout).map((i) => i.title); }
  if (have[vault].includes(item.title)) { console.log(`Already there: ${vault} / ${item.title}`); continue; }
  must(`Creating "${item.title}"`, op(['item', 'create', '--vault', vault, '-'], JSON.stringify(item))); console.log(`Made: ${vault} / ${item.title}`);
}
console.log(`\nNext, the service account. It must NOT get "${DOCS}": that is what keeps documents away from the agents. It prints a token once: put it in the 1Password Environment as OP_SERVICE_ACCOUNT_TOKEN, not in a chat.
  op service-account create nks-backend --vault "${FAMILY}:read_items" --vault "${APPS}:read_items,write_items"`);
