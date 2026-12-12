import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { day } from '../ui/format';
import { Icon } from '../ui/Icon';
import { act, SimTag } from './parts';

const KIND: Record<string, string> = { waitlist: 'Waitlist', late_drive: 'Late distribution', three_kings: 'Three Kings Day, Jan 6', donor_wish: 'Donor wish' };
const WISH_STATUS: Record<string, string> = { pending_review: 'Waiting for a person to review', live: 'Live on the donor board', adopted: 'A donor gave this', fulfilled: 'Delivered to the pickup site' };

export function SecondChance() {
  const s = useWorld((st) => st.snap);
  const [busy, setBusy] = useState<string | null>(null);
  if (!s) return <main className="page"><p>Loading.</p></main>;
  return (
    <main id="main" className="page">
      <h1>Second chances</h1>
      <p className="lede">When a program is full, Second-Chance Elf keeps looking. Donor wishes only go out when you switch them on.</p>
      <section>
        <h2>Leads</h2>
        {s.leads.length === 0 ? <p className="empty">No leads yet. Second-Chance Elf runs daily from Dec 20.</p> : (
          <ul className="leads">{s.leads.map((l) => <li key={l.id} className="card"><span className="verdict v-muted">{KIND[l.kind] ?? l.kind}</span> <SimTag on={l.simulated} /><h3 className="h-md">{l.title}</h3><p>{l.detail}</p>{l.date && <p className="small">{day(l.date)}</p>}{l.url && <a href={l.url} target="_blank" rel="noreferrer">Official page</a>}</li>)}</ul>
        )}
      </section>
      <section className="top-gap">
        <h2>Share a wish with donors</h2>
        <p>The wish is rewritten without names or places by xAI, then a person approves it. Donors see an age band and your area, never your family. Gifts ship to the pickup site.</p>
        {s.children.length === 0 && <p className="empty">Add your kids first. <Link to="/app/kids">Add kids</Link></p>}
        {s.children.map((c) => (
          <div key={c.id} className="card">
            <h3 className="h-md">{c.nickname} <span className="small muted">ages {c.ageBand.replace('-', '–')}</span></h3>
            <ul className="plain">
              {c.wishes.map((w, i) => (
                <li key={i} className="row spread">
                  <span><Icon name="gift" size={16} /> {w}</span>
                  <button className="btn btn-sm" disabled={busy === `${c.id}:${i}`} onClick={async () => {
                    setBusy(`${c.id}:${i}`);
                    const ok = await act('Sharing', () => api.publishWish(c.id, i));
                    setBusy(null); if (ok) toast.success('Sent for review', { description: 'A person checks it before donors can see it.' });
                  }}>{busy === `${c.id}:${i}` ? 'Removing details' : 'Share with donors'}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {s.wishes.length > 0 && (<>
          <h3 className="h-sm">Shared wishes</h3>
          <ul className="plain">{s.wishes.map((w) => <li key={w.id}>“{w.wish}” <span className="small">{WISH_STATUS[w.status]}{w.anonymizedBy === 'xai' && w.requestId ? `, xAI request ${w.requestId}` : w.anonymizedBy === 'rules_only' ? ', cleaned by rules only' : ''}</span></li>)}</ul>
        </>)}
      </section>
    </main>
  );
}
