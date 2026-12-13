// SHARED CONTRACT. Owner: lead. Scene (agent A) and UI (agent B) both read this store.
import { create } from 'zustand';
import type { Snapshot, WorldEvent, ElfId } from '../../shared/types';

export type Focus =
  | { kind: 'program'; id: string }
  | { kind: 'elf'; id: ElfId }
  | { kind: 'vault' }
  | { kind: 'drawer' }   // the parent's locked drawer (withheld data)
  | null;

/** Scroll story steps on the workshop home and landing. Scene frames the camera per step. */
export const STEPS = ['hero', 'find', 'check', 'match', 'disclose', 'approve', 'watch', 'second', 'pickup'] as const;
export type Step = typeof STEPS[number];

/** Transient 3D cues the scene should play once (stamp, envelope, jar lift...). UI pushes, scene consumes. */
export type Cue =
  | { kind: 'stamp'; programId: string; ok: boolean }
  | { kind: 'sort'; programId: string }
  | { kind: 'envelope' }            // 1Password filled login delivered sealed to Application Elf
  | { kind: 'submit'; programId: string }
  | { kind: 'late-open' }
  | { kind: 'wish-box'; wishId: string }
  | { kind: 'shake' };

interface WorldState {
  snap: Snapshot | null;
  connected: boolean;
  signedIn: boolean | null; // null until the server answers
  setSignedIn: (v: boolean) => void;
  focus: Focus;
  step: Step;
  reducedMotion: boolean;
  cues: (Cue & { at: number })[];
  setSnapshot: (s: Snapshot) => void;
  apply: (e: WorldEvent) => void;
  setConnected: (c: boolean) => void;
  setFocus: (f: Focus) => void;
  setStep: (s: Step) => void;
  setReducedMotion: (r: boolean) => void;
  pushCue: (c: Cue) => void;
  takeCues: () => (Cue & { at: number })[];
}

const upsert = <T,>(arr: T[], item: T, key: (t: T) => string) => {
  const k = key(item); const i = arr.findIndex((x) => key(x) === k);
  if (i < 0) return [...arr, item]; const out = arr.slice(); out[i] = item; return out;
};

export const useWorld = create<WorldState>((set, get) => ({
  snap: null,
  connected: false,
  signedIn: null,
  setSignedIn: (signedIn) => set({ signedIn }),
  focus: null,
  step: 'hero',
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  cues: [],
  setSnapshot: (snap) => set({ snap }),
  setConnected: (connected) => set({ connected }),
  setFocus: (focus) => set({ focus }),
  setStep: (step) => set({ step }),
  setReducedMotion: (reducedMotion) => { document.documentElement.dataset.motion = reducedMotion ? 'reduced' : 'full'; set({ reducedMotion }); },
  pushCue: (c) => set({ cues: [...get().cues, { ...c, at: performance.now() }] }),
  takeCues: () => { const c = get().cues; if (c.length) set({ cues: [] }); return c; },
  apply: (e) => {
    const s = get().snap; if (!s) return;
    const push = get().pushCue;
    switch (e.type) {
      case 'record.added': set({ snap: { ...s, programs: upsert(s.programs, e.record, (p) => p.id) } }); break;
      case 'record.checked': set({ snap: { ...s, checks: { ...s.checks, [e.result.recordId]: e.result } } }); push({ kind: 'stamp', programId: e.result.recordId, ok: e.result.ok }); break;
      case 'match.verdict': set({ snap: { ...s, verdicts: { ...s.verdicts, [e.verdict.programId]: e.verdict } } }); push({ kind: 'sort', programId: e.verdict.programId }); break;
      case 'approval.requested':
      case 'approval.resolved': {
        set({ snap: { ...s, approvals: upsert(s.approvals, e.approval, (a) => a.id) } });
        if (e.type === 'approval.resolved' && e.approval.kind === 'sign_in' && e.approval.status === 'approved') push({ kind: 'envelope' });
        break;
      }
      case 'application.updated': {
        set({ snap: { ...s, applications: upsert(s.applications, e.application, (a) => a.id) } });
        if (e.application.status === 'submitted') push({ kind: 'submit', programId: e.application.programId });
        break;
      }
      case 'elf.status': set({ snap: { ...s, elves: { ...s.elves, [e.status.id]: e.status } } }); break;
      case 'lead.added': set({ snap: { ...s, leads: upsert(s.leads, e.lead, (l) => l.id) } }); break;
      case 'wish.updated': set({ snap: { ...s, wishes: upsert(s.wishes, e.wish, (w) => w.id) } }); if (e.wish.status === 'adopted') push({ kind: 'wish-box', wishId: e.wish.id }); break;
      case 'order.updated': set({ snap: { ...s, orders: upsert(s.orders, e.order, (o) => o.id) } }); break;
      case 'doc.shared': set({ snap: { ...s, docShares: upsert(s.docShares, e.share, (d) => d.id) } }); break;
      case 'summary.updated': set({ snap: { ...s, summary: e.summary } }); break;
      case 'admin.late': set({ snap: { ...s, demo: { ...s.demo, lateOpened: e.open } } }); if (e.open) push({ kind: 'late-open' }); break;
      case 'document.updated': set({ snap: { ...s, documents: upsert(s.documents, e.document, (d) => d.id) } }); break;
      case 'lesson.added': set({ snap: { ...s, lessons: upsert(s.lessons, e.lesson, (l) => l.id) } }); break;
      case 'proof.updated': set({ snap: { ...s, proof: e.proof } }); break;
      case 'reset': break; // caller refetches the snapshot
    }
  },
}));
