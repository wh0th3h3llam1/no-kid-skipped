// Watches snapshot changes and turns them into (1) toasts and (2) the elf chat feed.
// Diff-based so it works for both SSE events and snapshot reloads.
import { create } from 'zustand';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import type { Snapshot, ElfId } from '../../shared/types';
import { ELF_NAMES } from '../../shared/types';
import { appLabel, approvalLabel, programName, verdictLabel } from './format';

export interface FeedItem { id: string; elf: ElfId | 'you' | 'system'; text: string; at: number; simulated?: boolean }
export const useFeed = create<{ items: FeedItem[]; push: (i: Omit<FeedItem, 'id' | 'at'>) => void; clear: () => void }>((set, get) => ({
  items: [],
  push: (i) => set({ items: [{ ...i, id: Math.random().toString(36).slice(2), at: Date.now() }, ...get().items].slice(0, 30) }),
  clear: () => set({ items: [] }),
}));

let started = false;
export function startWatching() {
  if (started) return; started = true;
  let prev: Snapshot | null = null;
  useWorld.subscribe((st) => {
    const s = st.snap; if (!s) return;
    const p = prev; prev = s; if (!p) return;
    const feed = useFeed.getState().push;
    if (s.programs.length === 0 && p.programs.length > 0) { useFeed.getState().clear(); return; }
    for (const r of s.programs) if (!p.programs.some((x) => x.id === r.id)) feed({ elf: 'scout', text: `Found ${r.name}.${r.quote_verified ? ' Its quote is on the official page.' : ''}`, simulated: r.simulated });
    for (const [id, c] of Object.entries(s.checks)) if (!p.checks[id]) feed({ elf: 'system', text: `${c.source === 'xai' ? 'xAI' : 'Rules-only'} check on ${programName(s, id)}: ${c.ok ? 'every rule has its quote' : 'missing a quote, sent back to Scout'}.` });
    for (const [id, v] of Object.entries(s.verdicts)) if (!p.verdicts[id] || p.verdicts[id].verdict !== v.verdict) feed({ elf: 'match', text: `${programName(s, id)}: ${verdictLabel[v.verdict]}. ${v.reason}`, simulated: v.simulated });
    for (const a of s.approvals) {
      const before = p.approvals.find((x) => x.id === a.id);
      if (!before && a.status === 'pending') {
        feed({ elf: a.elf, text: `Asks you to approve: ${approvalLabel[a.kind].toLowerCase()} (${programName(s, a.programId)}).`, simulated: a.simulated });
        toast(`${ELF_NAMES[a.elf]} needs your approval`, { description: `${approvalLabel[a.kind]}. ${a.via === '1password' ? 'Approve on your phone in 1Password' : a.via === 'grok' ? 'Approve in Grok Bot' : 'Review the form, then approve it here'}.` });
      } else if (before && before.status !== a.status) feed({ elf: 'you', text: `${a.status === 'approved' ? 'Approved' : 'Denied'}: ${approvalLabel[a.kind].toLowerCase()}.` });
    }
    for (const a of s.applications) {
      const before = p.applications.find((x) => x.id === a.id);
      if (!before || before.status !== a.status) {
        feed({ elf: ['accepted', 'waitlisted', 'declined', 'pickup_scheduled', 'received'].includes(a.status) ? 'followup' : 'application', text: `${programName(s, a.programId)}: ${appLabel[a.status]}.`, simulated: a.simulated });
        if (a.status === 'your_turn') toast('Your turn', { description: 'Form Elf can fill the rest from 1Password.' });
        if (a.status === 'accepted') toast.success(`${programName(s, a.programId)} selected you`, { description: 'Can you pick up? Choose an answer on the Applications page.', duration: 10000 });
        if (a.status === 'submitted') toast.success(`${programName(s, a.programId)} submitted`);
      }
    }
    for (const l of s.leads) if (!p.leads.some((x) => x.id === l.id)) feed({ elf: 'scout', text: `Another place to try: ${l.title}.`, simulated: l.simulated });
    for (const id of Object.keys(s.elves) as ElfId[]) {
      const a = s.elves[id], b = p.elves[id];
      if (b && a.line !== b.line && id === 'followup') toast(`${ELF_NAMES.followup}`, { description: a.line });
    }
    if (s.demo.lateOpened && !p.demo.lateOpened) { feed({ elf: 'followup', text: 'Bayview Late Signup just opened. Evening pickup, near the T line.' }); toast('Follow-up Elf: Bayview Late Signup just opened', { description: 'Evening pickup, near the T line.' }); }
    for (const w of s.wishes) { const b = p.wishes.find((x) => x.id === w.id); if (b && b.status !== w.status && w.status === 'adopted') { feed({ elf: 'secondchance', text: `A donor gave "${w.wish}". It ships to the pickup site.` }); toast.success('A donor adopted a wish'); } }
    if (s.summary && s.summary.at !== p.summary?.at) feed({ elf: 'system', text: `Today: ${s.summary.text}` });
  });
}
