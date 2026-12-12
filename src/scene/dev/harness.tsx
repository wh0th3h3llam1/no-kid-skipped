// Owner: Agent A. Dev-only harness (not imported by the app): renders the scene with a fake snapshot and replays events.
import { createRoot } from 'react-dom/client';
import WorkshopCanvas from '../WorkshopCanvas';
import GiftCanvas from '../GiftCanvas';
import { useWorld, type Step } from '../../state/world';
import type { Snapshot, ProgramRecord, ElfId } from '../../../shared/types';

const now = () => new Date().toISOString();
const prog = (id: string, name: string, status: ProgramRecord['status'], dup: string | null = null): ProgramRecord => ({ id, name, url: '', checked_at: now(), status, deadline: null, area: 'SF', age_limits: '0-12', required_docs: [], apply_method: 'online', pickup: id === 'bayview' ? 'Dec 19, 5-7 PM, Bayview Rec Center' : null, duplicate_rule: dup, eligibility_class: 'eligible', reason_quote: null, demo: true });
const elves = Object.fromEntries((['scout', 'match', 'application', 'followup', 'secondchance'] as ElfId[]).map((id) => [id, { id, state: 'idle', line: '', at: now() }])) as Snapshot['elves'];
const snap: Snapshot = {
  household: { zip: '94103', ageBands: ['4-6', '9-11'], incomeBracket: '25_50k', transport: 'transit', pickupPref: 'evening', language: 'en', consentAt: now(), onboarded: true },
  children: [], programs: [], checks: {}, verdicts: {}, applications: [], approvals: [], elves, leads: [], wishes: [], orders: [], docShares: [], documents: [], lessons: [], maskedEmails: [], summary: null,
  proof: {} as Snapshot['proof'], demo: { lateOpened: false },
};
const q = new URLSearchParams(location.search);
const mode = (q.get('mode') as 'landing' | 'app') || 'app';
if (q.get('reduced')) useWorld.getState().setReducedMotion(true);
if (mode === 'app') useWorld.getState().setSnapshot(snap);
useWorld.getState().setStep((q.get('step') as Step) || 'hero');
const W = useWorld.getState();
const at = (ms: number, f: () => void) => setTimeout(f, ms);
if (mode === 'app' && !q.get('gift')) {
  const P = [prog('bayview', 'Bayview Holiday Toy Portal', 'open'), prog('hilltop', 'Hilltop Family Gift Program', 'open', 'Families registered...'), prog('harbor', 'Harbor Lights Toy Giveaway', 'closed'), prog('bayview-late', 'Bayview Late Signup', 'not_open_yet')];
  at(200, () => { W.apply({ type: 'elf.status', status: { id: 'scout', state: 'searching', line: 'reading', at: now() } }); P.forEach((r) => W.apply({ type: 'record.added', record: r })); });
  at(2500, () => P.forEach((r) => W.apply({ type: 'record.checked', result: { recordId: r.id, ok: r.id !== 'bayview-late', missing: [], unquoted: r.id === 'bayview-late' ? ['status'] : [], note: '', model: 'grok', requestId: 'x', cached: false, source: 'xai', at: now() } })));
  at(4500, () => { const v = { bayview: 'eligible', hilltop: 'possibly_eligible', harbor: 'not_eligible', 'bayview-late': 'needs_check' } as const; P.forEach((r) => W.apply({ type: 'match.verdict', verdict: { programId: r.id, verdict: v[r.id as keyof typeof v], reason: '', quote: null, by: 'rules' } })); W.apply({ type: 'elf.status', status: { id: 'followup', state: 'watching', line: '', at: now() } }); W.apply({ type: 'elf.status', status: { id: 'application', state: 'waiting', line: '', at: now() } }); });
  at(6000, () => W.apply({ type: 'approval.requested', approval: { id: 'a1', kind: 'sign_in', programId: 'bayview', elf: 'application', status: 'pending', via: '1password', createdAt: now(), resolvedAt: null, note: '' } }));
  at(7000, () => W.apply({ type: 'approval.resolved', approval: { id: 'a1', kind: 'sign_in', programId: 'bayview', elf: 'application', status: 'approved', via: '1password', createdAt: now(), resolvedAt: now(), note: '' } }));
  at(8000, () => { W.apply({ type: 'application.updated', application: { id: 'ap1', programId: 'bayview', status: 'submitted', pickup: null, docsNeeded: [], yourTurnFields: [], maskedEmail: null, updatedAt: now() } }); W.apply({ type: 'lead.added', lead: { id: 'l1', kind: 'three_kings', title: 'x', detail: '', url: null, date: null } }); });
  at(9000, () => { W.apply({ type: 'admin.late', open: true }); W.apply({ type: 'record.added', record: { ...P[3], status: 'open' } }); W.apply({ type: 'match.verdict', verdict: { programId: 'bayview-late', verdict: 'eligible', reason: '', quote: null, by: 'rules' } }); });
  at(10000, () => W.apply({ type: 'application.updated', application: { id: 'ap1', programId: 'bayview', status: 'pickup_scheduled', pickup: 'Dec 19, 5-7 PM, Bayview Rec Center', docsNeeded: [], yourTurnFields: [], maskedEmail: null, updatedAt: now() } }));
  if (q.get('later')) at(Number(q.get('later')), () => useWorld.getState().setStep(q.get('later2') as Step));
}
createRoot(document.getElementById('root')!).render(q.get('gift') ? <div style={{ position: 'fixed', inset: 0 }}><GiftCanvas wishCount={6} adoptedIds={['a', 'b']} /></div> : <WorkshopCanvas mode={mode} />);
(window as unknown as { W: typeof useWorld }).W = useWorld;
