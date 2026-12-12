import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import type { ElfProfile, Snapshot } from '../../shared/types';
import { day, programName } from '../ui/format';
import { act } from './parts';

function deriveProfile(s: Snapshot): ElfProfile {
  return {
    zip: s.household.zip, kids: s.household.ageBands.map((ageBand) => ({ ageBand })), incomeBracket: s.household.incomeBracket,
    transport: s.household.transport, pickupPref: s.household.pickupPref, language: s.household.language,
    appliedPrograms: s.applications.map((a) => a.programId), acceptedPrograms: s.applications.filter((a) => ['accepted', 'pickup_scheduled'].includes(a.status)).map((a) => a.programId),
  };
}

export function Privacy() {
  const s = useWorld((st) => st.snap);
  const [profile, setProfile] = useState<{ data: ElfProfile; from: 'server' | 'browser' } | null>(null);
  useEffect(() => {
    if (!s) return;
    fetch('/api/privacy/elf-profile', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: ElfProfile) => setProfile({ data, from: 'server' }))
      .catch(() => setProfile({ data: deriveProfile(s), from: 'browser' }));
  }, [s?.household, s?.applications.length]);
  if (!s) return <main className="page"><p>Loading.</p></main>;

  const exportData = async () => {
    await act('Export', async () => {
      const data = await api.exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'no-kid-skipped-export.json'; a.click(); URL.revokeObjectURL(url);
    });
  };

  return (
    <main id="main" className="page">
      <h1>Privacy</h1>
      <p className="lede">Exactly what the elves remember, what this app can see in 1Password, and how to take it all back.</p>
      <section className="card">
        <h2 className="h-md">The elves' shared memory</h2>
        <p className="small">{profile?.from === 'server' ? 'Fetched live from the same endpoint the elves read.' : 'Built in your browser with the same rules as the elves\' profile endpoint.'}</p>
        <pre className="code">{profile ? JSON.stringify(profile.data, null, 2) : 'Loading'}</pre>
      </section>
      <section className="card">
        <h2 className="h-md">What this app sees in 1Password</h2>
        <p className="small">Through a limited service account on one vault. Your documents are in another vault it can't open, so the elves only get a list of names. Name, address, phone and story are read only while a form is being filled, and are never saved or sent to Grok. Confirmations are saved to a separate vault.</p>
        {s.proof.vault.entries.length ? <ul className="plain">{s.proof.vault.entries.map((e) => <li key={e.itemTitle}><strong>{e.itemTitle}</strong>: {e.fieldLabels.join(', ') || 'no labelled fields'}</li>)}</ul>
          : <p className="empty">Not connected{s.proof.vault.error ? `: ${s.proof.vault.error}` : ''}.</p>}
      </section>
      <section className="card">
        <h2 className="h-md">Masked emails and shared documents</h2>
        {s.maskedEmails.length === 0 && s.docShares.length === 0 && <p className="empty">None yet.</p>}
        <ul className="plain">
          {s.maskedEmails.map((m) => <li key={m.programId}>{programName(s, m.programId)}: {m.address}</li>)}
          {s.docShares.map((d) => <li key={d.id}>{d.itemName} to {d.recipientNote} ({programName(s, d.programId)}), link expires {day(d.expiresAt)}</li>)}
        </ul>
      </section>
      <section className="card">
        <h2 className="h-md">Trusted helper</h2>
        <p>Add a grandparent, school counselor or volunteer to your Holiday Help vault in 1Password Families. They can help if you get locked out. This app never gets their access.</p>
      </section>
      <div className="row">
        <button className="btn btn-dark" onClick={exportData}>Export my data</button>
        <button className="btn btn-red" onClick={() => { if (confirm('Delete your household, kids, wishes and applications from this app? This cannot be undone. Items in 1Password are not touched.')) act('Delete', () => api.deleteData()).then((ok) => ok && toast.success('Deleted')); }}>Delete my data</button>
      </div>
    </main>
  );
}
