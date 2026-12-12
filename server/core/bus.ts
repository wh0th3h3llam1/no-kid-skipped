// SHARED CONTRACT. Owner: lead. Every state change is emitted here; SSE fans it out to browsers and the 3D scene.
import type { WorldEvent } from '../../shared/types';

type Fn = (e: WorldEvent) => void;
const subs = new Set<Fn>();

export function emit(e: WorldEvent) { for (const f of subs) { try { f(e); } catch { /* one bad listener never breaks the bus */ } } }
export function subscribe(f: Fn) { subs.add(f); return () => { subs.delete(f); }; }
