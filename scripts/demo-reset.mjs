#!/usr/bin/env node
// Resets the demo household and the demo switch on a running server. Signs in with PARENT_PASSCODE from the environment or .env.local.
import { existsSync, readFileSync } from 'node:fs';
const passcode = process.env.PARENT_PASSCODE || (existsSync('.env.local') && readFileSync('.env.local', 'utf8').match(/^PARENT_PASSCODE=(.*)$/m)?.[1]) || '';
const base = process.env.NKS_URL || `http://localhost:${process.env.PORT || 8787}`;
const login = await fetch(`${base}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode }) }).catch(() => null);
const cookie = login?.headers.get('set-cookie')?.split(';')[0] ?? '';
const r = await fetch(`${base}/api/admin/reset`, { method: 'POST', headers: { cookie } }).catch((e) => ({ ok: false, status: 0, statusText: e.message }));
console.log(r.ok ? `Demo reset on ${base}` : `Reset failed on ${base}: ${r.status} ${r.statusText}`);
process.exit(r.ok ? 0 : 1);
