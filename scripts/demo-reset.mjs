#!/usr/bin/env node
// Resets the demo household and the demo switch on a running server.
const base = process.env.NKS_URL || `http://localhost:${process.env.PORT || 8787}`;
const r = await fetch(`${base}/api/admin/reset`, { method: 'POST' }).catch((e) => ({ ok: false, status: 0, statusText: e.message }));
console.log(r.ok ? `Demo reset on ${base}` : `Reset failed on ${base}: ${r.status} ${r.statusText}`);
process.exit(r.ok ? 0 : 1);
