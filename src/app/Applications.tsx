import { useWorld } from '../state/world';
import { programName, time } from '../ui/format';
import { ApprovalCard, AppStatusLine, FillStatus, PickupCard, SimTag, Timeline, YourTurn } from './parts';
import type { AppStatus } from '../../shared/types';

const LANES: { title: string; statuses: AppStatus[] }[] = [
  { title: 'In progress', statuses: ['draft', 'sign_in_requested', 'signed_in', 'your_turn', 'waiting_approval'] },
  { title: 'Applied', statuses: ['submitted', 'received'] },
  { title: 'Waitlisted', statuses: ['waitlisted'] },
  { title: 'Selected and pickup', statuses: ['accepted', 'pickup_scheduled'] },
];

export function Applications() {
  const s = useWorld((st) => st.snap);
  const setFocus = useWorld((st) => st.setFocus);
  if (!s) return <main className="page"><p>Loading applications.</p></main>;
  const pending = s.approvals.filter((a) => a.status === 'pending');
  const done = s.approvals.filter((a) => a.status !== 'pending').slice(-6).reverse();
  return (
    <main id="main" className="page wide">
      <h1>Applications</h1>
      <p className="lede">Every application, where it stands, and every approval you've given.</p>
      <div className="lanes">
        {LANES.map((l) => {
          const apps = s.applications.filter((a) => l.statuses.includes(a.status));
          return (
            <section key={l.title} className="lane" aria-label={l.title}>
              <h2 className="h-sm">{l.title} <span className="count">{apps.length}</span></h2>
              {apps.length === 0 && <p className="empty small">None.</p>}
              {apps.map((a) => (
                <article key={a.id} className="card">
                  <button className="linklike" onClick={() => setFocus({ kind: 'program', id: a.programId })}><strong>{programName(s, a.programId)}</strong></button>
                  <p><AppStatusLine app={a} /> <SimTag on={a.simulated} /></p>
                  {a.confirmation && <p className="small">Confirmation {a.confirmation}</p>}
                  {a.pickup && <p className="small">Pickup: {a.pickup}</p>}
                  {a.docsNeeded.length > 0 && <p className="small">Bring: {a.docsNeeded.join(', ')}</p>}
                  {a.maskedEmail && <p className="small">Masked email: {a.maskedEmail}</p>}
                  <p className="small muted">Updated {time(a.updatedAt)}</p>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {s.applications.length === 0 && <p className="empty">No applications yet. Pick a program in the workshop and Form Elf fills it in.</p>}
      <div className="two-col top-gap">
        <section>
          <h2>Waiting for you</h2>
          {pending.length === 0 && s.applications.every((a) => !['your_turn', 'draft', 'signed_in', 'accepted', 'pickup_scheduled'].includes(a.status)) && <p className="empty">Nothing waiting.</p>}
          {s.applications.map((a) => <PickupCard key={a.id} app={a} s={s} />)}
          {s.applications.map((a) => <FillStatus key={a.id} app={a} s={s} />)}
          {pending.map((a) => <ApprovalCard key={a.id} a={a} s={s} />)}
          {s.applications.filter((a) => a.status === 'your_turn').map((a) => <YourTurn key={a.id} app={a} s={s} />)}
          {done.length > 0 && <><h3 className="h-sm">Recent decisions</h3>{done.map((a) => <ApprovalCard key={a.id} a={a} s={s} />)}</>}
        </section>
        <section>
          {s.applications[0] && <><h2>{programName(s, s.applications[0].programId)}</h2><Timeline s={s} programId={s.applications[0].programId} /></>}
        </section>
      </div>
    </main>
  );
}
