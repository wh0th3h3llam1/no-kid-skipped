import { useEffect, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { time } from '../ui/format';
import type { Proof } from '../../shared/types';

function Row({ label, ok, children }: { label: string; ok: boolean | null; children: React.ReactNode }) {
  return (
    <div className="proof-row">
      <dt>{label}</dt>
      <dd><span className={`verdict ${ok === null ? 'v-muted' : ok ? 'v-ok' : 'v-bad'}`}>{ok === null ? 'Not tested' : ok ? 'Pass' : 'Fail or not configured'}</span><div className="proof-detail">{children}</div></dd>
    </div>
  );
}

export function ProofDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const live = useWorld((s) => s.snap?.proof);
  const [fresh, setFresh] = useState<Proof | null>(null);
  useEffect(() => { if (open) api.proof().then(setFresh).catch(() => setFresh(null)); }, [open]);
  const p = fresh ?? live;
  return (
    <Sheet open={open} onClose={onClose} title="Proof for judges">
      {!p ? <p>Loading proof.</p> : (
        <dl className="proof">
          <Row label="xAI API" ok={p.xai.configured && !p.xai.error}>
            <p>Model: <code>{p.xai.model ?? 'none'}</code></p>
            <p>Last request id: <code>{p.xai.lastRequestId ?? 'none yet'}</code>{p.xai.lastCached ? ' (cached)' : ''}</p>
            {p.xai.lastAt && <p>At {time(p.xai.lastAt)}</p>}
            {p.xai.error && <p className="bad">{p.xai.error}</p>}
          </Row>
          <Row label="1Password op run" ok={p.opRun.active}><p>{p.opRun.note}</p></Row>
          <Row label="Leak check" ok={p.leakcheck ? p.leakcheck.matches === 0 : null}>
            {p.leakcheck ? <p><code>{p.leakcheck.matches}</code> matches in {p.leakcheck.files} files, {time(p.leakcheck.at)}</p> : <p>Run <code>npm run leakcheck</code>.</p>}
          </Row>
          <Row label="1Password SDK (labels only)" ok={p.vault.source === 'service_account' && !p.vault.error}>
            {p.vault.error && <p className="bad">{p.vault.error}</p>}
            <ul className="plain">{p.vault.entries.map((e) => <li key={e.itemTitle}><strong>{e.itemTitle}</strong> <span className="muted">{e.category}</span><br /><span className="small">{e.fieldLabels.join(', ') || 'no labelled fields'}</span></li>)}</ul>
            <p className="small">Field values are never read into this app.</p>
          </Row>
          <Row label="Stripe" ok={p.stripe.mode !== 'unconfigured'}><p>Mode: <code>{p.stripe.mode}</code></p><p>Last session: <code>{p.stripe.lastSessionId ?? 'none yet'}</code></p></Row>
          <Row label="Portal login + one-time code" ok={p.portal.lastTotpOkAt ? true : null}><p>Last login: {time(p.portal.lastLoginAt) || 'none yet'}</p><p>Last valid code: {time(p.portal.lastTotpOkAt) || 'none yet'}</p></Row>
          <Row label="Parent notifications" ok={p.notify.channel === 'email' ? true : null}><p>Channel: {p.notify.channel === 'email' ? 'email' : 'server log (email not configured)'}</p></Row>
        </dl>
      )}
    </Sheet>
  );
}
