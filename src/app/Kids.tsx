import { useState } from 'react';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import type { AgeBand, Child } from '../../shared/types';
import { Icon } from '../ui/Icon';
import { act } from './parts';

const BANDS: AgeBand[] = ['0-3', '4-6', '7-8', '9-11', '12-14', '15-17'];

function KidForm({ kid, onDone }: { kid?: Child; onDone: () => void }) {
  const [k, setK] = useState<Omit<Child, 'id'>>(kid ?? { nickname: '', ageBand: '4-6', sizes: '', wishes: ['', '', ''], shareWithDonors: false });
  const wishes = [0, 1, 2].map((i) => k.wishes[i] ?? '');
  return (
    <form className="kid-form" onSubmit={async (e) => {
      e.preventDefault();
      const body = { ...k, wishes: wishes.filter(Boolean) };
      const ok = await act('Saving', () => kid ? api.updateChild(kid.id, body) : api.addChild(body));
      if (ok) { toast.success('Saved'); onDone(); }
    }}>
      <label>Nickname<input required maxLength={30} value={k.nickname} onChange={(e) => setK({ ...k, nickname: e.target.value })} /></label>
      <label>Age band<select value={k.ageBand} onChange={(e) => setK({ ...k, ageBand: e.target.value as AgeBand })}>{BANDS.map((b) => <option key={b} value={b}>{b.replace('-', '–')}</option>)}</select></label>
      <label>Sizes<input maxLength={60} value={k.sizes} onChange={(e) => setK({ ...k, sizes: e.target.value })} /></label>
      {wishes.map((w, i) => <label key={i}>Wish {i + 1}<input maxLength={80} value={w} onChange={(e) => { const ws = [...wishes]; ws[i] = e.target.value; setK({ ...k, wishes: ws }); }} /></label>)}
      <div className="row"><button className="btn btn-dark">Save</button><button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export function Kids() {
  const kids = useWorld((s) => s.snap?.children);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  if (!kids) return <main className="page"><p>Loading.</p></main>;
  return (
    <main id="main" className="page">
      <h1>Kids and wishes</h1>
      <p className="lede">Nicknames only. Wishes stay private until you choose to share one with donors.</p>
      {kids.length === 0 && editing !== 'new' && <p className="empty">No kids added yet.</p>}
      <ul className="kid-list">
        {kids.map((k) => (
          <li key={k.id} className="card">
            {editing === k.id ? <KidForm kid={k} onDone={() => setEditing(null)} /> : (<>
              <div className="row spread"><h2 className="h-md">{k.nickname}</h2><span className="verdict v-muted">ages {k.ageBand.replace('-', '–')}</span></div>
              {k.sizes && <p className="small">Sizes: {k.sizes}</p>}
              <ul className="plain">{k.wishes.map((w) => <li key={w}><Icon name="gift" size={16} /> {w}</li>)}</ul>
              <div className="row">
                <button className="btn btn-sm" onClick={() => setEditing(k.id)}>Edit</button>
                <button className="btn btn-sm btn-ghost" onClick={() => { if (confirm(`Remove ${k.nickname}?`)) act('Removing', () => api.deleteChild(k.id)); }}><Icon name="trash" size={16} /> Remove</button>
              </div>
            </>)}
          </li>
        ))}
        {editing === 'new' && <li className="card"><KidForm onDone={() => setEditing(null)} /></li>}
      </ul>
      {editing !== 'new' && <button className="btn btn-dark" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> Add a child</button>}
    </main>
  );
}
