#!/usr/bin/env node
// Starts the app with every key injected by `op run` from the 1Password Environment. Works on Windows, Mac and Linux.
// Usage: npm run start:op -- <environment-id>   (or set OP_ENVIRONMENT_ID; the id is not a secret)
import { spawn } from 'node:child_process';
import { findOp } from './op-path.mjs';
const id = process.argv[2] || process.env.OP_ENVIRONMENT_ID;
if (!id || !/^[A-Za-z0-9-]+$/.test(id)) { console.error('Give the 1Password Environment ID: npm run start:op -- <environment-id>'); process.exit(1); }
const child = spawn(findOp(), ['run', '--environment', id, '--', process.execPath, 'node_modules/tsx/dist/cli.mjs', 'server/index.ts'], { stdio: 'inherit', env: { ...process.env, OP_RUN_ACTIVE: '1' } });
child.on('error', (e) => { console.error(`Could not start op: ${e.message}`); process.exit(1); });
child.on('exit', (code) => process.exit(code ?? 1));
