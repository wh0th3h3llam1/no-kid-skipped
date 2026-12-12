// Parent-app building blocks shared by the workshop home and the sub-pages.
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import type { Application, Approval, PickupChoice, ProgramRecord, Snapshot } from '../../shared/types';
import { ELF_NAMES } from '../../shared/types';
import { appLabel, approvalLabel, day, programName, statusLabel, time, verdictLabel, verdictTone } from '../ui/format';
import { Icon } from '../ui/Icon';
import { BorderBeamCard } from '../cult';

export async function act(label: string, f: () => Promise<unknown>) {
  try { await f(); return true; } catch (e) { toast.error(`${label} didn't work`, { description: e instanceof Error ? e.message : String(e) }); return false; }
}

export function Verdict({ s, id }: { s: Snapshot; id: string }) {
  const v = s.verdicts[id];
  if (s.programs.find((x) => x.id === id)?.guard?.level === 'blocked') return <span className="verdict v-bad">Stopped</span>;
  if (!v) { const p = s.programs.find((x) => x.id === id); return <span className="verdict v-muted">{p ? statusLabel[p.status] : 'Unsorted'}</span>; }
  return <span className={`verdict v-${verdictTone[v.verdict]}`}>{verdictLabel[v.verdict]}</span>;
}

const GUARD = { known: ['v-ok', 'Address recognized'], unverified: ['v-warn', 'Not verified'], blocked: ['v-bad', 'Stopped'] } as const;
/** What the Privacy Guardian thinks of who is asking, and of what they ask for. */
export function GuardNote({ p }: { p: ProgramRecord }) {
  const g = p.guard; if (!g) return null; const [cls, label] = GUARD[g.level];
  return (
    <section className={`guard g-${g.level}`} aria-label="Privacy Guardian">
      <h3><Icon name={g.level === 'blocked' ? 'alert' : 'lock'} size={18} /> Privacy Guardian <span className={`verdict ${cls}`}>{label}</span></h3>
      {g.reasons.map((r) => <p key={r}>{r}</p>)}
      {g.level === 'blocked' && <p><strong>Nothing was shared, and Form Elf won't open this form.</strong></p>}
      {p.required_docs.length > 0 && <p className="small">Asks for: {p.required_docs.join(', ')}</p>}
    </section>
  );
}

export function SimTag({ on }: { on?: boolean }) { return on ? <span className="tag tag-sim">Simulated</span> : null; }

export function ProgramList({ s }: { s: Snapshot }) {
  const setFocus = useWorld((st) => st.setFocus);
  if (!s.programs.length) return <p className="empty">No programs yet. Press Find programs to start a search.</p>;
  return (
    <ul className="prog-list">
      {s.programs.map((p) => (
        <li key={p.id}>
          <button className="prog-row" onClick={() => setFocus({ kind: 'program', id: p.id })}>
            <span className="prog-main"><strong>{p.name}</strong><span className="small">{p.demo ? 'Demo. ' : ''}{p.area}{p.deadline ? `, deadline ${day(p.deadline)}` : ''}</span></span>
            <Verdict s={s} id={p.id} /><SimTag on={p.simulated} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The one place an application can be approved. Shows the real filled-in form before the button. */
function SubmitCard({ a, s }: { a: Approval; s: Snapshot }) {
  const app = s.applications.find((x) => x.programId === a.programId); const fill = app?.fill;
  const [broken, setBroken] = useState(false); const [busy, setBusy] = useState(false);
  const decide = async (d: 'approved' | 'denied') => { setBusy(true); await act('Approval', () => api.resolveApproval(a.id, d)); setBusy(false); };
  const ready = fill?.state === 'ready';
  return (
    <BorderBeamCard className="approval submit-card">
      <div className="approval-head"><Icon name="upload" /><div><strong>{programName(s, a.programId)} is ready to send</strong><p className="small">Form Elf filled it in and stopped. Nothing has been sent.</p></div></div>
      {ready && !broken && <a href={`/api/applications/${a.programId}/preview`} target="_blank" rel="noreferrer" className="form-shot"><img src={`/api/applications/${a.programId}/preview?t=${encodeURIComponent(app!.updatedAt)}`} alt="The filled-in application form" onError={() => setBroken(true)} /><span className="small">Open full size</span></a>}
      {ready && <p className="small">{fill.fields.length} boxes filled. Personal details came from {fill.source === '1password' ? '1Password' : 'placeholder data, because 1Password is not connected yet'}.</p>}
      {fill?.state === 'filling' && <p className="small" role="status">Filling the form again so you can review it.</p>}
      <div className="row">
        <button className="btn btn-red" disabled={busy || !ready} onClick={() => decide('approved')}>Approve and submit</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => decide('denied')}>Don't send</button>
      </div>
    </BorderBeamCard>
  );
}

/** Form Elf's progress, and a way to start over when it stopped. */
export function FillStatus({ app, s }: { app: Application; s: Snapshot }) {
  if (app.status !== 'draft' && app.status !== 'signed_in') return null;
  const p = s.programs.find((x) => x.id === app.programId); const again = () => act('Filling the form', () => api.startApplication(app.programId));
  if (app.fill?.state === 'filling') return <p className="where" role="status"><Icon name="pen" size={16} /> Form Elf is filling {programName(s, app.programId)} now.</p>;
  if (app.fill?.state === 'failed') return <div className="approval"><strong>{programName(s, app.programId)} was not filled in</strong><p className="small bad">{app.fill.error}. Nothing was sent.</p><button className="btn btn-dark btn-sm" onClick={again}>Try again</button></div>;
  if (p && !p.demo) return <div className="approval"><strong>{p.name}: you apply on their page</strong><p className="small">Bring: {p.required_docs.join(', ') || 'nothing listed'}.</p>{p.url && <a className="btn btn-dark btn-sm" href={p.url} target="_blank" rel="noreferrer">Open the official page</a>}</div>;
  return <div className="approval"><strong>{programName(s, app.programId)} was not sent</strong><p className="small">You can have Form Elf fill it in again.</p><button className="btn btn-dark btn-sm" onClick={again}>Fill it again</button></div>;
}

const CHOICES: [PickupChoice, string, string][] = [['self', "I'll go", 'Get a calendar file and a list of what to bring'], ['helper', 'Someone else will go', 'See what they need to bring'], ['cant', "I can't make it", 'Get a message to send, and Scout looks for another program']];
export function PickupCard({ app, s }: { app: Application; s: Snapshot }) {
  const [busy, setBusy] = useState(false);
  if (app.status !== 'accepted' && app.status !== 'pickup_scheduled') return null;
  const p = s.programs.find((x) => x.id === app.programId); const c = app.pickupChoice;
  return (
    <div className="pickup-card">
      <p className="pickup-kicker">{programName(s, app.programId)} <SimTag on={app.simulated} /></p>
      <h3>You were selected. {c ? '' : 'Can you pick up?'}</h3>
      <p>{app.pickup ?? 'The pickup time is not announced yet.'}</p>
      <div className="pickup-choices" role="group" aria-label="Pickup choice">
        {CHOICES.map(([id, label, hint]) => {
          const off = id === 'helper' && p?.helper_pickup === 'no';
          return <button key={id} className="pickup-choice" aria-pressed={c === id} disabled={busy || off} onClick={async () => { setBusy(true); await act('Saving your answer', () => api.choosePickup(app.programId, id)); setBusy(false); }}><strong>{label}</strong><span className="small">{off ? 'This program needs the parent who applied' : hint}</span></button>;
        })}
      </div>
      {(c === 'self' || c === 'helper') && (
        <div className="pickup-next">
          {c === 'helper' && p?.helper_pickup !== 'yes' && <p className="bad">The page doesn't say if someone else may collect. Ask the program first.</p>}
          <p><strong>Bring:</strong> {[...(app.confirmation ? [`confirmation ${app.confirmation}`] : []), ...app.docsNeeded].join(', ') || 'nothing listed'}</p>
          {app.pickup && <a className="btn btn-dark btn-sm" href={`/api/applications/${app.programId}/pickup.ics`}>Add to calendar</a>}
        </div>
      )}
      {c === 'cant' && app.draftMessage && (
        <div className="pickup-next"><p><strong>Ready for you to send.</strong> We haven't contacted the program.</p><blockquote className="quote quote-sm">{app.draftMessage}</blockquote>
          <button className="btn btn-dark btn-sm" onClick={() => navigator.clipboard.writeText(app.draftMessage!).then(() => toast.success('Message copied'), () => toast.error('Copy did not work. Select the text instead.'))}>Copy message</button></div>
      )}
      {app.opSaved && <p className="small"><Icon name={app.opSaved.ok ? 'check' : 'lock'} size={14} /> {app.opSaved.ok ? `1Password: ${app.opSaved.note}` : app.opSaved.note}</p>}
      {app.pickupVia === 'grok' && <p className="small">You answered this in Grok Bot.</p>}
    </div>
  );
}

export function ApprovalCard({ a, s }: { a: Approval; s: Snapshot }) {
  if (a.kind === 'submit' && a.status === 'pending') return <SubmitCard a={a} s={s} />;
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
      <p>Grok Bot filled ZIP, household size and age bands, then stopped. Form Elf adds these from 1Password, and you review the form before it is sent.</p>
      <ul className="checklist">{app.yourTurnFields.map((f) => <li key={f}><Icon name="lock" size={16} /> {f}</li>)}</ul>
      <div className="row">
        <button className="btn btn-dark" onClick={() => act('Filling the form', () => api.startApplication(app.programId))}>Fill the rest</button>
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

const TL = ['Found by Scout', 'Rules checked', 'Sorted by Match', 'Form filled in', 'You approved and sent it', 'Received (demo)', 'Selected', 'Pickup planned'];
export function Timeline({ s, programId }: { s: Snapshot; programId: string }) {
  const app = s.applications.find((a) => a.programId === programId);
  const order = ['draft', 'sign_in_requested', 'signed_in', 'your_turn', 'waiting_approval', 'submitted', 'received', 'accepted', 'pickup_scheduled'];
  const at = app ? order.indexOf(app.status) : -1;
  const done = [
    s.programs.some((p) => p.id === programId), Boolean(s.checks[programId]), Boolean(s.verdicts[programId]),
    at >= order.indexOf('waiting_approval'), at >= order.indexOf('submitted'), at >= order.indexOf('received'), at >= order.indexOf('accepted'), app?.status === 'pickup_scheduled',
  ];
  const next = done.indexOf(false);
  return (
    <ol className="timeline">
      {TL.map((t, i) => <li key={t} className={done[i] ? 'is-done' : i === next ? 'is-next' : ''}><span className="dot">{done[i] && <Icon name="check" size={14} />}</span>{t}{i === 7 && app?.pickup ? `: ${app.pickup}` : ''}</li>)}
    </ol>
  );
}

export function AppStatusLine({ app }: { app: Application }) { return <span className={`verdict ${['submitted', 'received', 'accepted', 'pickup_scheduled'].includes(app.status) ? 'v-ok' : app.status === 'declined' ? 'v-bad' : 'v-warn'}`}>{appLabel[app.status]}</span>; }
