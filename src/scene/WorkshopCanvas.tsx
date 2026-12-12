// Owner: Agent A. The live 3D workshop. Contract: 01_SHARED_CONTRACTS.md → "Scene contract".
// Full-viewport fixed canvas behind the DOM. Reads useWorld; writes only setFocus.
// Also dispatches window event 'nks:hover' (detail: 'program:<id>' | 'elf:<id>' | 'vault' | 'drawer' | null) for optional DOM tooltips.
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorld, type Focus } from '../state/world';
import type { ElfId } from '../../shared/types';
import { readPalette } from './palette';
import { Workshop } from './build/workshop';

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
  const ws = useMemo(() => new Workshop(readPalette(), useWorld.getState().reducedMotion), []);
  const hover = useRef<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    scene.background = ws.background; scene.fog = ws.fog;
    gl.toneMapping = THREE.NeutralToneMapping;
    return () => { scene.background = null; scene.fog = null; document.body.style.cursor = ''; };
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

export default function WorkshopCanvas({ mode }: { mode: 'landing' | 'app' }) {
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
      {fontsReady && (
        <SceneBoundary>
          <Canvas
            dpr={[1, 2]}
            shadows
            gl={{ antialias: true, powerPreference: 'high-performance' }}
            camera={{ fov: 28, near: 0.1, far: 200, position: [-6, 3.5, -1.2] }}
            onCreated={({ gl: r }) => { r.toneMapping = THREE.NeutralToneMapping; }}
          >
            <World mode={mode} onReady={() => { if (wrap.current) wrap.current.dataset.sceneReady = 'true'; }} />
          </Canvas>
        </SceneBoundary>
      )}
    </div>
  );
}
