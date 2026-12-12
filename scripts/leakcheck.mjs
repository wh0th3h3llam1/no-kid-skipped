#!/usr/bin/env node
// Scans the repo for secret-shaped strings. Prints counts and file paths only, never the matched text.
// Writes .leakcheck.json {matches, files, at} for the proof drawer.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', 'dist', 'data', '.git', 'test-results', '.vite']);
const SKIP_FILES = new Set(['.env.local', '.env', '.leakcheck.json', 'package-lock.json']);
const PATTERNS = [
  /\bxai-[A-Za-z0-9]{20,}/,                 // xAI API key
  /\bsk_(live|test)_[A-Za-z0-9]{10,}/,      // Stripe secret key
  /\brk_(live|test)_[A-Za-z0-9]{10,}/,      // Stripe restricted key
  /\bwhsec_[A-Za-z0-9]{10,}/,               // Stripe webhook secret
  /\bops_[A-Za-z0-9_-]{20,}/,               // 1Password service account token
  /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/,   // Resend API key
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,     // private keys
];
const TEXT_EXT = /\.(m?[jt]sx?|json|md|html|css|ya?ml|toml|txt|sh|env|example|cjs)$|^\.env/;

let matches = 0; let files = 0; const hits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!SKIP_DIRS.has(name)) walk(p); continue; }
    if (SKIP_FILES.has(name) || !TEXT_EXT.test(name) || st.size > 2_000_000) continue;
    files++;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => { for (const re of PATTERNS) if (re.test(line)) { matches++; hits.push(`${relative(ROOT, p)}:${i + 1}`); } });
  }
}
walk(ROOT);
const at = new Date().toISOString();
writeFileSync(join(ROOT, '.leakcheck.json'), JSON.stringify({ matches, files, at }, null, 2));
console.log(`leakcheck: ${matches} match${matches === 1 ? '' : 'es'} in ${files} files scanned`);
for (const h of hits) console.log(`  possible secret at ${h}`);
process.exit(matches ? 1 : 0);
