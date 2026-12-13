// SHARED CONTRACT. Owner: lead. All HTTP calls from the browser go through here.
import { useEffect } from 'react';
import { useWorld } from './world';
import type { Snapshot, WorldEvent, Household, Child, PublicWish, Gift, Proof, PickupChoice, DocMemory } from '../../shared/types';

async function j<T>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  if (!r.ok) { const t = await r.text().catch(() => ''); let m = ''; try { m = JSON.parse(t).error; } catch { /* not JSON */ } throw new Error(m || `${method} ${url} → ${r.status} ${t.slice(0, 200)}`); }
  return r.status === 204 ? (undefined as T) : r.json();
}

export const api = {
  session: () => j<{ signedIn: boolean }>('GET', '/api/session'),
  signIn: (passcode: string) => j<{ signedIn: boolean }>('POST', '/api/session', { passcode }),
  signOut: () => j<void>('DELETE', '/api/session'),
  runScout: () => j<{ message: string }>('POST', '/api/scout/run'),
  choosePickup: (programId: string, choice: PickupChoice) => j<void>('POST', `/api/applications/${programId}/pickup`, { choice }),
  documentOptions: () => j<string[]>('GET', '/api/documents/options'),
  chooseDocument: (id: string, itemTitle: string | null) => j<DocMemory>('PUT', `/api/documents/${id}`, { itemTitle }),
  snapshot: () => j<Snapshot>('GET', '/api/snapshot'),
  proof: () => j<Proof>('GET', '/api/proof'),
  saveHousehold: (h: Partial<Household>) => j<Household>('PUT', '/api/household', h),
  addChild: (c: Omit<Child, 'id'>) => j<Child>('POST', '/api/children', c),
  updateChild: (id: string, c: Partial<Child>) => j<Child>('PUT', `/api/children/${id}`, c),
  deleteChild: (id: string) => j<void>('DELETE', `/api/children/${id}`),
  resolveApproval: (id: string, decision: 'approved' | 'denied') => j<void>('POST', `/api/approvals/${id}/resolve`, { decision }),
  yourTurnDone: (applicationId: string) => j<void>('POST', `/api/applications/${applicationId}/your-turn-done`),
  startApplication: (programId: string) => j<void>('POST', `/api/applications`, { programId }),
  recordDocShare: (b: { programId: string; itemName: string; recipientNote: string; expiresAt: string }) => j<void>('POST', '/api/doc-shares', b),
  setMaskedEmail: (programId: string, address: string) => j<void>('PUT', '/api/masked-emails', { programId, address }),
  publishWish: (childId: string, wishIndex: number) => j<PublicWish>('POST', '/api/wishes/publish', { childId, wishIndex }),
  refreshSummary: () => j<void>('POST', '/api/summary/refresh'),
  publicWishes: () => j<PublicWish[]>('GET', '/api/public/wishes'),
  gifts: () => j<Gift[]>('GET', '/api/gifts'),
  checkout: (b: { giftId: string; wishId?: string | null; buyer: 'donor' | 'parent' }) => j<{ url: string | null; sessionId: string | null; mode: string; orderId: string }>('POST', '/api/checkout', b),
  confirmCheckout: (sessionId: string) => j<{ status: string }>('GET', `/api/checkout/confirm?session_id=${encodeURIComponent(sessionId)}`),
  exportData: () => j<unknown>('GET', '/api/privacy/export'),
  deleteData: () => j<void>('POST', '/api/privacy/delete'),
  // Demo controls (labelled "Demo control" in UI). simulate = plays an elf step locally when Grok Bot is not driving; events carry simulated:true.
  admin: {
    late: (open: boolean) => j<void>('POST', '/api/admin/late', { open }),
    reset: () => j<void>('POST', '/api/admin/reset'),
    simulate: (elf: string) => j<{ message: string }>('POST', `/api/admin/simulate/${elf}`),
    approveWish: (id: string) => j<void>('POST', `/api/admin/wishes/${id}/approve`),
  },
};

/** Mount once at the app root: loads the snapshot, then streams WorldEvents over SSE (falls back to polling). */
export function useWorldSync() {
  const { setSnapshot, apply, setConnected, setSignedIn } = useWorld.getState();
  useEffect(() => {
    let es: EventSource | null = null; let poll: number | undefined; let dead = false;
    const load = () => api.snapshot().then((s) => !dead && setSnapshot(s)).catch(() => {});
    const open = () => {
      es = new EventSource('/api/events');
      es.onopen = () => setConnected(true);
      es.onmessage = (m) => {
        try { const e = JSON.parse(m.data) as WorldEvent; if (e.type === 'reset') load(); else apply(e); } catch { /* heartbeat */ }
      };
      es.onerror = () => { setConnected(false); es?.close(); if (!poll) poll = window.setInterval(load, 3000); window.setTimeout(() => { if (!dead) { clearInterval(poll); poll = undefined; open(); } }, 5000); };
    };
    api.session().then((s) => { if (dead) return; setSignedIn(s.signedIn); if (s.signedIn) { load(); open(); } }).catch(() => !dead && setSignedIn(false));
    return () => { dead = true; es?.close(); clearInterval(poll); };
  }, []);
}
