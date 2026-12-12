import { useState } from 'react';
import { toast } from 'sonner';
import { Sheet } from '../ui/Sheet';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { ELF_NAMES, type ElfId } from '../../shared/types';
import { day, elfStateLabel, statusLabel, time } from '../ui/format';
import { ElfOrb } from '../ui/Elves';
import { act, AppStatusLine, GuardNote, SimTag, Timeline, Verdict } from './parts';

const ELF_ABOUT: Record<ElfId, { does: string; never: string; feature: string }> = {
  scout: { does: 'Searches for programs, records deadlines and rules with quotes, and saves tips for its next search.', never: 'Guesses whether a program is open.', feature: 'Cloud browser on a schedule, with the Grok API as backup' },
  match: { does: 'Compares each program with your kids’ ages, your area and today’s date.', never: 'Stretches a rule.', feature: 'Explains the result in plain words' },
  application: { does: 'Signs in with 1Password, fills every box and stops for you.', never: 'Sends a form. Only you can.', feature: 'Can start the form through 1Password for Agents' },
  followup: { does: 'Tells you when you’re selected and asks who will pick up.', never: 'Accepts or cancels a place for you.', feature: 'Wakes up by webhook and messages your phone' },
  secondchance: { does: 'Remembers which 1Password item covers each requirement and why it’s needed.', never: 'Keeps or shares what is inside a document.', feature: 'Not used. This stays between the app and 1Password' },
};

export function FocusDrawer() {
  const focus = useWorld((s) => s.focus);
  const setFocus = useWorld((s) => s.setFocus);
  const s = useWorld((st) => st.snap);
  const close = () => setFocus(null);
  const open = Boolean(focus);
  if (!s) return null;

  if (focus?.kind === 'program') {
    const p = s.programs.find((x) => x.id === focus.id);
    if (!p) return null;
    const c = s.checks[p.id], v = s.verdicts[p.id], app = s.applications.find((a) => a.programId === p.id);
    return (
      <Sheet open={open} onClose={close} title={p.name}>
        <div className="row"><Verdict s={s} id={p.id} /><span className="verdict v-muted">{statusLabel[p.status]}</span>{p.demo && <span className="tag">Demo program</span>}<SimTag on={p.simulated} /></div>
        <dl className="facts">
          <dt>Where</dt><dd>{p.area}</dd>
          <dt>Deadline</dt><dd>{p.deadline ? day(p.deadline) : 'Not stated'}</dd>
          <dt>Ages</dt><dd>{p.age_limits}</dd>
          <dt>Apply</dt><dd>{p.apply_method}</dd>
          <dt>Pickup</dt><dd>{p.pickup ?? 'Not announced'}</dd>
          <dt>Bring</dt><dd>{p.required_docs.join(', ') || 'Nothing listed'}</dd>
          <dt>Source</dt><dd><a href={p.url} target="_blank" rel="noreferrer">Official page</a>, checked {time(p.checked_at)}</dd>
        </dl>
        <GuardNote p={p} />
        {p.reason_quote && <blockquote className="quote">“{p.reason_quote}”<cite>{p.quote_verified ? 'Found word for word on the page' : p.demo ? 'Demo quote' : 'Not confirmed on the page yet'}</cite></blockquote>}
        {v && <p><strong>Match Elf:</strong> {v.reason}</p>}
        {c && <p className="small">{c.source === 'xai' ? `xAI check, request ${c.requestId ?? 'id pending'}${c.cached ? ' (cached)' : ''}` : 'Checked by rules only; xAI not configured'}: {c.note}</p>}
        <MaskedEmailField programId={p.id} />
        <p className="small">Nothing about your family goes to this program until you approve the form.</p>
        {app ? <><p>Application: <AppStatusLine app={app} /></p><Timeline s={s} programId={p.id} /></>
          : (v?.verdict === 'eligible' && p.guard?.level !== 'blocked' && p.status === 'open') ? <button className="btn btn-dark" onClick={() => act('Starting', () => api.startApplication(p.id)).then((ok) => ok && toast('Form Elf is on it'))}>{p.demo ? 'Fill in the form' : 'Prepare a checklist'}</button>
          : p.guard?.level === 'blocked' ? null : <p className="small">Form Elf only works on programs that are open and fit your family.</p>}
      </Sheet>
    );
  }
  if (focus?.kind === 'elf') {
    const e = s.elves[focus.id], about = ELF_ABOUT[focus.id];
    return (
      <Sheet open={open} onClose={close} title={ELF_NAMES[focus.id]}>
        <div className="row"><ElfOrb id={focus.id} size={64} /><div><p><strong>{elfStateLabel[e?.state ?? 'idle']}</strong></p><p>{e?.line}</p><SimTag on={e?.simulated} /></div></div>
        <dl className="facts"><dt>Does</dt><dd>{about.does}</dd><dt>Never</dt><dd>{about.never}</dd><dt>Grok Bot</dt><dd>{about.feature}</dd></dl>
      </Sheet>
    );
  }
  if (focus?.kind === 'vault') {
    return (
      <Sheet open={open} onClose={close} title="Your 1Password vault">
        <p>Passwords, one-time codes, documents, your address and your story live here. Grok never receives them.</p>
        <p>Documents are in a separate vault that this app and the elves can't open. They only get a list of names.</p>
        <p>This app reads your details for the few seconds it takes to fill a form, then forgets them.</p>
        <h3 className="h-sm">What this app can see</h3>
        {s.proof.vault.entries.length ? <ul className="plain">{s.proof.vault.entries.map((v) => <li key={v.itemTitle}><strong>{v.itemTitle}</strong>: {v.fieldLabels.join(', ')}</li>)}</ul>
          : <p className="small">Item names and field labels, read through a limited service account. {s.proof.vault.error ?? ''}</p>}
      </Sheet>
    );
  }
  if (focus?.kind === 'drawer') {
    return (
      <Sheet open={open} onClose={close} title="What stays home">
        <ul className="checklist">{['Names and birthdates', 'Documents and ID numbers', 'Income proof', 'Your family story', 'Passwords and one-time codes'].map((x) => <li key={x}><span className="strike">{x}</span></li>)}</ul>
        <p>All of it stays in 1Password. The elves' shared memory holds only ZIP, kids' age bands, income bracket, transport and pickup time.</p>
      </Sheet>
    );
  }
  return null;
}

function MaskedEmailField({ programId }: { programId: string }) {
  const current = useWorld((s) => s.snap?.maskedEmails.find((m) => m.programId === programId)?.address ?? '');
  const [v, setV] = useState(current);
  return (
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); act('Saving', () => api.setMaskedEmail(programId, v)).then((ok) => ok && toast.success('Masked email saved')); }}>
      <label>Masked email for this program<input type="email" value={v} placeholder="made in 1Password with Fastmail" onChange={(e) => setV(e.target.value)} /></label>
      <button className="btn btn-sm">Save</button>
    </form>
  );
}
