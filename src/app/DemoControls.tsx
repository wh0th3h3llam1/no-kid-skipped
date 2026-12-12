import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import { ELVES, ELF_NAMES } from '../../shared/types';

async function run(label: string, f: () => Promise<unknown>) {
  try { await f(); } catch (e) { toast.error(`${label} failed`, { description: e instanceof Error ? e.message : String(e) }); }
}

export function DemoControls() {
  const [open, setOpen] = useState(false);
  const late = useWorld((s) => s.snap?.demo.lateOpened ?? false);
  const wishes = useWorld((s) => s.snap?.wishes);
  const pendingWishes = useMemo(() => (wishes ?? []).filter((w) => w.status === 'pending_review'), [wishes]);
  const pushCue = useWorld((s) => s.pushCue);
  return (
    <section className={`demo ${open ? 'is-open' : ''}`} aria-label="Demo control">
      <button className="demo-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Demo control</button>
      {open && (
        <div className="demo-body">
          <p className="small">Plays an elf's next step here when Grok Bot isn't driving. Everything it creates is tagged Simulated.</p>
          <div className="demo-grid">
            {ELVES.map((e) => <button key={e} className="btn btn-sm" onClick={() => run(ELF_NAMES[e], () => api.admin.simulate(e))}>Simulate {ELF_NAMES[e]}</button>)}
          </div>
          <div className="demo-grid">
            <button className="btn btn-sm btn-red" aria-pressed={late} onClick={() => run('Late signup', () => api.admin.late(!late))}>{late ? 'Close Bayview Late Signup' : 'Open Bayview Late Signup'}</button>
            <button className="btn btn-sm" onClick={() => pushCue({ kind: 'shake' })}>Shake the workshop</button>
            <button className="btn btn-sm" disabled={!pendingWishes.length} onClick={() => run('Approve wishes', () => Promise.all(pendingWishes.map((w) => api.admin.approveWish(w.id))))}>Approve {pendingWishes.length || ''} pending wish{pendingWishes.length === 1 ? '' : 'es'}</button>
            <button className="btn btn-sm btn-ghost" onClick={() => { if (confirm('Reset the demo household and all events?')) run('Reset', () => api.admin.reset()); }}>Reset demo</button>
          </div>
        </div>
      )}
    </section>
  );
}
