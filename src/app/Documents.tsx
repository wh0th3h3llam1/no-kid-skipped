import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { day, programName } from '../ui/format';
import { Icon } from '../ui/Icon';
import { act, SimTag } from './parts';

const BY = { grok_bot: 'Learned by Grok Bot', xai: 'Learned from a Grok search', server: 'Learned while checking a quote' } as const;

export function Documents() {
  const s = useWorld((st) => st.snap);
  const [options, setOptions] = useState<string[]>([]);
  const count = s?.documents.length ?? 0;
  useEffect(() => { api.documentOptions().then(setOptions).catch(() => {}); }, [count]);
  if (!s) return <main className="page"><p>Loading.</p></main>;
  const placeholder = s.documents.some((d) => d.source === 'placeholder');
  return (
    <main id="main" className="page">
      <h1>Documents</h1>
      <p className="lede">Document Elf remembers which item in 1Password covers each requirement, so you only sort this out once. It remembers item names, never what's inside.</p>
      {placeholder && <p className="where"><Icon name="alert" size={16} /> 1Password isn't connected yet, so these item names are placeholders.</p>}
      {s.documents.length === 0 ? <p className="empty">Nothing to collect yet. Requirements appear once Scout finds programs.</p> : (
        <ul className="doc-list">
          {s.documents.map((d) => (
            <li key={d.id} className={d.itemTitle ? 'has' : 'needs'}>
              <Icon name={d.itemTitle ? 'check' : 'alert'} size={20} />
              <div className="doc-what"><h2 className="h-md">{d.requirement}</h2><p>{d.why}</p><p className="small">For {d.programIds.map((id) => programName(s, id)).join(', ')}</p></div>
              <label className="doc-item">1Password item
                <select value={d.itemTitle ?? ''} onChange={(e) => act('Saving', () => api.chooseDocument(d.id, e.target.value || null)).then((ok) => ok && toast.success('Remembered for every program'))}>
                  <option value="">Not in 1Password yet</option>
                  {[...new Set([...(d.itemTitle ? [d.itemTitle] : []), ...options])].map((o) => <option key={o}>{o}</option>)}
                </select>
                <span className="small">{d.chosenBy === 'parent' ? 'You chose this' : d.itemTitle ? 'Matched by Document Elf' : 'Add it, or bring the paper copy'}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <section className="top-gap">
        <h2>What Scout has learned</h2>
        <p>Tips about program websites, reused in every later search. No family information is saved here.</p>
        {s.lessons.length === 0 ? <p className="empty">No tips saved yet.</p> : <ul className="lessons">{s.lessons.map((l) => <li key={l.id}><p>{l.text}</p><p className="small">{BY[l.by]}, {day(l.at)}. Used in {l.used} later {l.used === 1 ? 'search' : 'searches'}.</p></li>)}</ul>}
      </section>
      {s.leads.length > 0 && <section className="top-gap"><h2>More places to try</h2><ul className="leads">{s.leads.map((l) => <li key={l.id} className="card"><h3 className="h-md">{l.title}</h3><SimTag on={l.simulated} /><p>{l.detail}</p>{l.date && <p className="small">{day(l.date)}</p>}{l.url && <a href={l.url} target="_blank" rel="noreferrer">Official page</a>}</li>)}</ul></section>}
    </main>
  );
}
