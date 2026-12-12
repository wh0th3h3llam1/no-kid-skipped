import { useState } from 'react';
import { toast } from 'sonner';
import { Sheet } from '../ui/Sheet';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { ELF_NAMES, type ElfId } from '../../shared/types';
import { day, elfStateLabel, statusLabel, time } from '../ui/format';
import { ElfOrb } from '../ui/Elves';
import { act, AppStatusLine, SimTag, Timeline, Verdict } from './parts';

const ELF_ABOUT: Record<ElfId, { does: string; never: string; feature: string }> = {
  scout: { does: 'Reads 211, Toys for Tots, Angel Tree, churches, fire stations and school pages. Records deadlines, rules with quotes, pickup details.', never: 'Guesses whether a program is open or who qualifies.', feature: 'Cloud computer and browser, daily routine' },
  match: { does: 'Compares your non-sensitive facts with each rule and sorts every program.', never: 'Invents or stretches eligibility.', feature: 'Reasoning over shared memory' },
  application: { does: 'Signs in through 1Password for Agents, fills only safe fields, then hands the rest to you.', never: 'Sees a password, or submits without your approval.', feature: 'Browser actions, 1Password for Agents, approvals' },
  followup: { does: 'Tracks acceptances, waitlists, pickup times and documents. Sends a short daily update.', never: 'Messages you when nothing changed.', feature: 'Scheduled routine, persistent memory' },
  secondchance: { does: 'Joins waitlists, finds late and Three Kings Day drives, drafts anonymized wish cards for donors.', never: 'Publishes a wish without your opt-in and a human review.', feature: 'Long-running multi-step work' },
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
        {p.reason_quote && <blockquote className="quote">“{p.reason_quote}”<cite>Quoted by Scout Elf</cite></blockquote>}
        {v && <p><strong>Match Elf:</strong> {v.reason}</p>}
        {c && <p className="small">{c.source === 'xai' ? `xAI check, request ${c.requestId ?? 'id pending'}${c.cached ? ' (cached)' : ''}` : 'Checked by rules only; xAI not configured'}: {c.note}</p>}
        <MaskedEmailField programId={p.id} />
        <h3 className="h-sm">Shared with this program</h3>
        <p className="small">ZIP {s.household.zip}, household of {s.household.ageBands.length + 1}, {s.household.ageBands.map((b) => `ages ${b}`).join(' and ')}. Names, birthdates, documents, ID numbers and your story stay in 1Password.</p>
        {app ? <><p>Application: <AppStatusLine app={app} /></p><Timeline s={s} programId={p.id} /></>
          : (v?.verdict === 'eligible' && p.status === 'open') ? <button className="btn btn-dark" onClick={() => act('Starting', () => api.startApplication(p.id)).then((ok) => ok && toast('Application Elf is on it'))}>Ask Application Elf to apply</button>
          : <p className="small">The Application Elf only applies to programs sorted as eligible and open.</p>}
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
        <p>Passwords, one-time codes, documents, IDs and your story live here. The elves never get a key.</p>
        <p>When the Application Elf needs to sign in, 1Password asks you on your phone, then fills the login itself. The elf gets a signed-in page, sealed.</p>
        <h3 className="h-sm">What this app can see</h3>
        {s.proof.vault.entries.length ? <ul className="plain">{s.proof.vault.entries.map((v) => <li key={v.itemTitle}><strong>{v.itemTitle}</strong>: {v.fieldLabels.join(', ')}</li>)}</ul>
          : <p className="small">Item names and field labels only, read through a read-only service account. {s.proof.vault.error ?? ''}</p>}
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
