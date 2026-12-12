#!/usr/bin/env node
// Generates local demo credentials into .env.local (gitignored). Never overwrites an existing value.
// Prints variable NAMES only. Move the values into the 1Password Environment "no-kid-skipped" afterwards.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import otplib from 'otplib';
import QRCode from 'qrcode';

const { authenticator } = otplib;
const FILE = '.env.local';
const existing = {};
if (existsSync(FILE)) for (const l of readFileSync(FILE, 'utf8').split('\n')) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) existing[m[1]] = m[2]; }

const tok = (n = 24) => randomBytes(n).toString('base64url');
const wanted = {
  ELF_TOKEN_SCOUT: () => tok(), ELF_TOKEN_MATCH: () => tok(), ELF_TOKEN_APPLICATION: () => tok(), ELF_TOKEN_FOLLOWUP: () => tok(), ELF_TOKEN_SECONDCHANCE: () => tok(),
  SESSION_SECRET: () => tok(32),
  PARENT_PASSCODE: () => tok(9),
  PORTAL_USER: () => 'parent.demo@bayview-portal.example',
  PORTAL_PASSWORD: () => tok(18),
  PORTAL_TOTP_SECRET: () => authenticator.generateSecret(),
  INBOX_USER: () => 'scout-elf@nks.example',
  INBOX_PASSWORD: () => tok(18),
};
const added = [];
for (const [k, gen] of Object.entries(wanted)) if (!existing[k] && !process.env[k]) { existing[k] = gen(); added.push(k); }
writeFileSync(FILE, Object.entries(existing).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });

const user = existing.PORTAL_USER || process.env.PORTAL_USER;
const secret = existing.PORTAL_TOTP_SECRET || process.env.PORTAL_TOTP_SECRET;
if (user && secret) {
  mkdirSync('data', { recursive: true });
  await QRCode.toFile('data/portal-totp-qr.png', authenticator.keyuri(user, 'Bayview Holiday Toy Portal (demo)', secret), { width: 360 });
}

console.log(added.length ? `Added to ${FILE}: ${added.join(', ')}` : `${FILE} already has every variable; nothing changed.`);
console.log('TOTP QR for the portal Login item written to data/portal-totp-qr.png (scan it into 1Password, then delete the file).');
console.log('Next: copy these values into the 1Password Environment "no-kid-skipped" (see docs/1password/setup.md), then delete .env.local.');
