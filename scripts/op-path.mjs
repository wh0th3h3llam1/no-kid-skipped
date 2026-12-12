// A terminal opened before `winget install` doesn't have op on PATH yet, so look in winget's folder too.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
export function findOp() {
  const dir = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
  if (dir && existsSync(dir)) for (const d of readdirSync(dir)) if (d.startsWith('AgileBits.1Password.CLI')) { const p = join(dir, d, 'op.exe'); if (existsSync(p)) return p; }
  return 'op';
}
