// Lazy 3D slot: the DOM renders first; the scene (owned by agent A) streams in behind it.
// import.meta.glob keeps the build green even before src/scene/* exists.
import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react';

const scenes = import.meta.glob('../scene/{WorkshopCanvas,GiftCanvas}.tsx');
type AnyProps = Record<string, unknown>;
function load(name: 'WorkshopCanvas' | 'GiftCanvas'): ComponentType<AnyProps> | null {
  const l = scenes[`../scene/${name}.tsx`];
  return l ? lazy(l as () => Promise<{ default: ComponentType<AnyProps> }>) : null;
}
const Workshop = load('WorkshopCanvas');
const Gift = load('GiftCanvas');

// Probe once per page: every getContext('webgl') call creates a real GPU context, and browsers
// drop the oldest (the live scene) after ~16. Release the probe context immediately.
let webglOk: boolean | null = null;
export function hasWebGL() {
  if (webglOk !== null) return webglOk;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webglOk = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { webglOk = false; }
  return webglOk;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('3D scene failed, showing the static workshop instead.', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** A finished-looking still when WebGL or the scene is unavailable. */
export function StaticWorkshop({ label = 'The sorting workshop' }: { label?: string }) {
  return (
    <div className="scene-fallback" role="img" aria-label={`${label}: a conveyor belt carries gift boxes past a checking press into four bins, beside a green safe.`}>
      <div className="sf-window" /><div className="sf-belt" /><div className="sf-bins"><span /><span /><span /><span /></div><div className="sf-safe" />
    </div>
  );
}

export function WorkshopScene({ mode }: { mode: 'landing' | 'app' }) {
  const fallback = <StaticWorkshop />;
  if (!Workshop || !hasWebGL()) return <div className="scene-layer">{fallback}</div>;
  return (
    <div className="scene-layer">
      <Boundary fallback={fallback}><Suspense fallback={<div className="scene-loading">Building the workshop</div>}><Workshop mode={mode} /></Suspense></Boundary>
    </div>
  );
}

export function GiftScene(props: { wishCount: number; adoptedIds: string[] }) {
  const fallback = <div className="gift-fallback" role="img" aria-label="Wrapped gift boxes on a wooden bench" />;
  if (!Gift || !hasWebGL()) return fallback;
  return <Boundary fallback={fallback}><Suspense fallback={fallback}><Gift {...props} /></Suspense></Boundary>;
}
