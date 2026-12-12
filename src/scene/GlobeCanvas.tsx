// The live snow globe (the earlier workshop scene is still in WorkshopCanvas.tsx). Contract: 01_SHARED_CONTRACTS.md → "Scene contract".
// Full-viewport fixed canvas behind the DOM. Reads useWorld; writes only setFocus.
// Also dispatches window event 'nks:hover' (detail: 'program:<id>' | 'elf:<id>' | 'vault' | 'drawer' | null) for optional DOM tooltips.
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createPortal } from 'react-dom';
import { useWorld, type Focus } from '../state/world';
import { ELF_NAMES, type ElfId, type ProgramRecord, type Snapshot } from '../../shared/types';
import { createGlobe, houseState } from './build/globe';

export function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('[scene] disabled:', e); }
  render() { return this.state.failed ? null : this.props.children; }
}

function pickId(o: THREE.Object3D | null): string | null {
  while (o) { if (o.userData.pick) return o.userData.pick as string; o = o.parent; }
  return null;
}
function toFocus(id: string): Focus {
  if (id.startsWith('program:')) return { kind: 'program', id: id.slice(8) };
  if (id.startsWith('elf:')) return { kind: 'elf', id: id.slice(4) as ElfId };
  if (id === 'vault') return { kind: 'vault' };
  if (id === 'drawer') return { kind: 'drawer' };
  return null;
}

function World({ mode, onReady }: { mode: 'landing' | 'app'; onReady: () => void }) {
  const { scene, camera, size, gl } = useThree();
  const ws = useMemo(() => createGlobe(gl, useWorld.getState().reducedMotion), [gl]);
  const hover = useRef<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    scene.background = ws.background; scene.fog = ws.fog;
    const el = gl.domElement; let x: number | null = null; el.style.touchAction = 'pan-y';
    const down = (e: PointerEvent) => { x = e.clientX; };
    const move = (e: PointerEvent) => { if (x !== null) { ws.drag(e.clientX - x); x = e.clientX; } };
    const up = () => { x = null; };
    const shake = () => ws.shake();
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); el.addEventListener('dblclick', shake);
    return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('dblclick', shake);
      scene.background = null; scene.fog = null; document.body.style.cursor = ''; };
  }, [ws, scene, gl]);

  useFrame((_, delta) => {
    const st = useWorld.getState();
    for (const c of st.takeCues()) ws.cue(c);
    ws.update(Math.min(delta, 0.05), {
      snap: st.snap, step: st.step, focus: st.focus, reduced: st.reducedMotion, hover: hover.current,
      camera: camera as THREE.PerspectiveCamera, mode, width: size.width, height: size.height,
    });
    if (!ready.current) { ready.current = true; onReady(); }
  });

  const setHover = (id: string | null) => {
    if (id === hover.current) return;
    hover.current = id;
    document.body.style.cursor = id ? 'pointer' : '';
    window.dispatchEvent(new CustomEvent('nks:hover', { detail: id }));
  };

  return (
    <primitive
      object={ws.root}
      onPointerMove={(e: { stopPropagation: () => void; object: THREE.Object3D }) => { e.stopPropagation(); setHover(pickId(e.object)); }}
      onPointerOut={() => setHover(null)}
      onClick={(e: { stopPropagation: () => void; object: THREE.Object3D; delta: number }) => {
        e.stopPropagation();
        if (e.delta > 6) return; // a drag, not a click
        const id = pickId(e.object); if (!id) return;
        const f = toFocus(id); if (f) useWorld.getState().setFocus(f);
      }}
    />
  );
}

/** Names the house, elf or lockbox under the pointer. */
function HoverTag() {
  const [id, setId] = useState<string | null>(null); const ref = useRef<HTMLDivElement>(null); const pos = useRef({ x: 0, y: 0 });
  const snap = useWorld((s) => s.snap);
  useEffect(() => {
    const put = () => { if (ref.current) ref.current.style.transform = `translate(${pos.current.x + 14}px, ${pos.current.y + 14}px)`; };
    const on = (e: Event) => { setId((e as CustomEvent<string | null>).detail); requestAnimationFrame(put); };
    const move = (e: PointerEvent) => { pos.current = { x: e.clientX, y: e.clientY }; put(); };
    window.addEventListener('nks:hover', on); window.addEventListener('pointermove', move);
    return () => { window.removeEventListener('nks:hover', on); window.removeEventListener('pointermove', move); };
  }, []);
  if (!id) return null;
  const p = id.startsWith('program:') ? snap?.programs.find((x) => x.id === id.slice(8)) : null;
  const elf = id.startsWith('elf:') ? (id.slice(4) as ElfId) : null;
  const [title, sub] = p && snap ? [p.name, houseNote(snap, p)] : elf ? [ELF_NAMES[elf], snap?.elves[elf]?.line ?? ''] : id === 'vault' ? ['1Password lockbox', 'See what stays private'] : ['', ''];
  return title ? createPortal(<div ref={ref} className="globe-tag">{title}<small>{sub}</small></div>, document.body) : null;
}
const NOTE: Record<string, string> = { open: 'Open and a good fit', maybe: 'Open, needs a check', closed: 'Closed', soon: 'Not open yet', tied: 'Doesn\u2019t fit your family' };
const houseNote = (s: Snapshot, p: ProgramRecord) => (p.guard?.level === 'blocked' ? 'Stopped by Privacy Guardian' : NOTE[houseState(s, p)]);

export default function GlobeCanvas({ mode }: { mode: 'landing' | 'app' }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [gl] = useState(hasWebGL);

  useEffect(() => {
    // Tags and signs are drawn into canvas textures, so wait for the webfonts (max 1.5 s).
    let done = false; const go = () => { if (!done) { done = true; setFontsReady(true); } };
    (document.fonts?.ready ?? Promise.resolve()).then(go); const t = window.setTimeout(go, 1500);
    return () => window.clearTimeout(t);
  }, []);

  if (!gl) return null; // UI renders its own static fallback when there is no WebGL

  return (
    <div ref={wrap} className="nks-scene" aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
      <HoverTag />
      {fontsReady && (
        <SceneBoundary>
          <Canvas
            dpr={[1, 2]}
            shadows
            gl={{ antialias: true, powerPreference: 'high-performance' }}
            camera={{ fov: 32, near: 0.1, far: 200, position: [0, 22, 12] }}
            onCreated={({ gl: r }) => { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; }}
          >
            <World mode={mode} onReady={() => { if (wrap.current) wrap.current.dataset.sceneReady = 'true'; }} />
          </Canvas>
        </SceneBoundary>
      )}
    </div>
  );
}
