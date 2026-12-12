// Parent-app building blocks shared by the workshop home and the sub-pages.
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import type { Application, Approval, ProgramRecord, Snapshot } from '../../shared/types';
import { ELF_NAMES } from '../../shared/types';
import { appLabel, approvalLabel, day, programName, statusLabel, time, verdictLabel, verdictTone } from '../ui/format';
import { Icon } from '../ui/Icon';

export async function act(label: string, f: () => Promise<unknown>) {
  try { await f(); return true; } catch (e) { toast.error(`${label} didn't work`, { description: e instanceof Error ? e.message : String(e) }); return false; }
}

export function Verdict({ s, id }: { s: Snapshot; id: string }) {
  const v = s.verdicts[id];
  if (!v) { const p = s.programs.find((x) => x.id === id); return <span className="verdict v-muted">{p ? statusLabel[p.status] : 'Unsorted'}</span>; }
  return <span className={`verdict v-${verdictTone[v.verdict]}`}>{verdictLabel[v.verdict]}</span>;
}

export function SimTag({ on }: { on?: boolean }) { return on ? <span className="tag tag-sim">Simulated</span> : null; }

export function ProgramList({ s }: { s: Snapshot }) {
  const setFocus = useWorld((st) => st.setFocus);
  if (!s.programs.length) return <p className="empty">No programs yet. Scout Elf reads official pages and drops each one into the chute. Run Scout from Grok Bot, or from Demo control.</p>;
  return (
    <ul className="prog-list">
      {s.programs.map((p) => (
        <li key={p.id}>
          <button className="prog-row" onClick={() => setFocus({ kind: 'program', id: p.id })}>
            <span className="prog-main"><strong>{p.name}</strong><span className="small">{p.area}{p.deadline ? `, deadline ${day(p.deadline)}` : ''}</span></span>
            <Verdict s={s} id={p.id} /><SimTag on={p.simulated} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ApprovalCard({ a, s }: { a: Approval; s: Snapshot }) {
  const where = a.via === '1password' ? 'Approve on your phone in 1Password' : a.via === 'grok' ? 'Approve in the Grok Bot app' : 'Approve here';
  return (
    <div className={`approval a-${a.status}`}>
      <div className="approval-head"><Icon name={a.kind === 'sign_in' ? 'key' : a.kind === 'share_document' ? 'doc' : a.kind === 'publish_wish' ? 'gift' : 'upload'} />
        <div><strong>{approvalLabel[a.kind]}</strong><p className="small">{ELF_NAMES[a.elf]} for {programName(s, a.programId)}. {time(a.createdAt)}</p></div><SimTag on={a.simulated} /></div>
      {a.status === 'pending' ? (
        <>
          <p className="where"><Icon name="shield" size={16} /> {where}. This button only records what you decided there.</p>
          <div className="row">
            <button className="btn btn-dark" onClick={() => act('Approval', () => api.resolveApproval(a.id, 'approved'))}>Mark approved</button>
            <button className="btn btn-ghost" onClick={() => act('Denial', () => api.resolveApproval(a.id, 'denied'))}>Mark denied</button>
          </div>
        </>
      ) : <p className={`small ${a.status === 'approved' ? 'ok' : 'bad'}`}>{a.status === 'approved' ? 'Approved' : 'Denied'} {time(a.resolvedAt)}</p>}
    </div>
  );
}

export function YourTurn({ app, s }: { app: Application; s: Snapshot }) {
  return (
    <div className="your-turn">
      <h3>Your turn on {programName(s, app.programId)}</h3>
      <p>The elf filled ZIP, household size and age bands, then stopped. Open the portal tab and fill these with 1Password autofill. The elf never sees them.</p>
      <ul className="checklist">{app.yourTurnFields.map((f) => <li key={f}><Icon name="lock" size={16} /> {f}</li>)}</ul>
      <div className="row">
        <a className="btn btn-ghost" href="/portal/apply" target="_blank" rel="noreferrer">Open the portal tab</a>
        <button className="btn btn-dark" onClick={() => act('Saving', () => api.yourTurnDone(app.id))}>I filled them</button>
      </div>
    </div>
  );
}

export function DocShareForm({ programs, defaultProgram }: { programs: ProgramRecord[]; defaultProgram?: string }) {
  const [programId, setProgramId] = useState(defaultProgram ?? programs[0]?.id ?? '');
  const [itemName, setItemName] = useState('Proof of address');
  const [recipientNote, setRecipientNote] = useState('Program coordinator');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  if (!programs.length) return null;
  return (
    <form className="share-form" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const ok = await act('Recording the share', () => api.recordDocShare({ programId, itemName, recipientNote, expiresAt: new Date(Date.now() + days * 864e5).toISOString() }));
      setBusy(false); if (ok) toast.success('Share recorded', { description: 'Only the program, item name and expiry are stored here.' });
    }}>
      <p className="small">Make the link in 1Password: open the item, choose Share, one recipient, view only, expires in {days} days. Then record it here. This app never receives the document.</p>
      <label>Program<select value={programId} onChange={(e) => setProgramId(e.target.value)}>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>1Password item<select value={itemName} onChange={(e) => setItemName(e.target.value)}>{['Proof of address', 'Proof of income', 'School enrollment letter', 'Report card'].map((d) => <option key={d}>{d}</option>)}</select></label>
      <label>Shared with<input value={recipientNote} onChange={(e) => setRecipientNote(e.target.value)} maxLength={60} /></label>
      <label>Expires in (days)<input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value) || 7)} /></label>
      <button className="btn btn-dark" disabled={busy}>{busy ? 'Recording' : 'Record the share'}</button>
    </form>
  );
}

const TL = ['Found by Scout', 'Checked by xAI', 'Sorted by Match', 'You approved sign-in', 'Submitted', 'Received (demo)', 'Pickup scheduled'];
export function Timeline({ s, programId }: { s: Snapshot; programId: string }) {
  const app = s.applications.find((a) => a.programId === programId);
  const order = ['draft', 'sign_in_requested', 'signed_in', 'your_turn', 'waiting_approval', 'submitted', 'received', 'accepted', 'pickup_scheduled'];
  const at = app ? order.indexOf(app.status) : -1;
  const done = [
    s.programs.some((p) => p.id === programId), Boolean(s.checks[programId]), Boolean(s.verdicts[programId]),
    at >= order.indexOf('signed_in'), at >= order.indexOf('submitted'), at >= order.indexOf('received'), app?.status === 'pickup_scheduled',
  ];
  const next = done.indexOf(false);
  return (
    <ol className="timeline">
      {TL.map((t, i) => <li key={t} className={done[i] ? 'is-done' : i === next ? 'is-next' : ''}><span className="dot">{done[i] && <Icon name="check" size={14} />}</span>{t}{i === 6 && app?.pickup ? `: ${app.pickup}` : ''}</li>)}
    </ol>
  );
}

export function AppStatusLine({ app }: { app: Application }) { return <span className={`verdict ${['submitted', 'received', 'accepted', 'pickup_scheduled'].includes(app.status) ? 'v-ok' : app.status === 'declined' ? 'v-bad' : 'v-warn'}`}>{appLabel[app.status]}</span>; }
