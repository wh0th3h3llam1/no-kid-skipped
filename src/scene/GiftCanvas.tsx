// Owner: Agent A. Donor-board hero: one wrapped gift per wish on the Second-Chance bench.
// Adopted wishes wear a brass ribbon and a gift tag, and turn slowly. Hover lifts a box.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useWorld } from '../state/world';
import { readPalette, makeTextures, damp, ease } from './palette';
import { hasWebGL } from './WorkshopCanvas';

interface Gift { g: THREE.Group; ribbonMats: THREE.MeshStandardMaterial[]; tag: THREE.Mesh; lift: number; pop: number; adopted: boolean }

function Bench({ wishCount, adoptedCount }: { wishCount: number; adoptedCount: number }) {
  const { scene, camera, gl, pointer } = useThree();
  const C = useMemo(readPalette, []);
  const T = useMemo(() => makeTextures(C), [C]);
  const root = useMemo(() => new THREE.Group(), []);
  const gifts = useRef<Gift[]>([]);
  const hover = useRef(-1);
  const snow = useRef<THREE.BufferGeometry | null>(null);
  const t = useRef(0);

  useEffect(() => {
    scene.background = new THREE.Color(C.plaster); scene.fog = new THREE.Fog(C.plaster, 14, 30);
    gl.toneMapping = THREE.NeutralToneMapping;
    const mat = (c: string, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    root.add(new THREE.HemisphereLight(C.snow, C.wood, 1.2));
    const sun = new THREE.DirectionalLight(C.paper, 2.2); sun.position.set(-4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -4 }); root.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), mat(C['wood-4'], 0.9)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 20), mat(C.plaster, 0.95)); wall.position.set(0, 6, -3); root.add(wall);
    const top = new THREE.Mesh(new THREE.BoxGeometry(9, 0.14, 1.6), mat(C['wood-3'], 0.7)); top.position.set(0, 1.1, 0); top.castShadow = top.receiveShadow = true; root.add(top);
    [[-4.3, -0.7], [4.3, -0.7], [-4.3, 0.7], [4.3, 0.7]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), mat(C['wood-3'], 0.7)); l.position.set(x, 0.55, z); l.castShadow = true; root.add(l); });
    // snow in front of the wall
    const N = 500, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = -2.5 + Math.random() * 3; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); snow.current = sg;
    root.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.07, map: T.flakeTex(), transparent: true, depthWrite: false, color: C.snow })));
    camera.position.set(0, 4.6, 7.6); camera.lookAt(0, 1.3, 0);
    return () => { scene.background = null; scene.fog = null; };
  }, [C, T, camera, gl, root, scene]);

  // (re)build gifts when the count changes
  useEffect(() => {
    gifts.current.forEach((g) => root.remove(g.g)); gifts.current = [];
    const n = Math.max(1, Math.min(12, wishCount));
    const cols = Math.min(6, n), rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const r = Math.floor(i / cols), c = i % cols, rowN = r === rows - 1 ? n - r * cols : cols;
      const s = 0.62 + ((i * 37) % 5) * 0.05;
      g.position.set((c - (rowN - 1) / 2) * 1.35, 1.17, -0.35 + r * 0.7);
      const paper = [C.red, C.holly, C.kraft, C.steel][i % 4];
      const body = new THREE.Mesh(new RoundedBoxGeometry(s, s * 0.9, s, 3, 0.04), new THREE.MeshStandardMaterial({ color: paper, roughness: 0.85 }));
      body.position.y = (s * 0.9) / 2; body.castShadow = body.receiveShadow = true; g.add(body);
      const ribbonMats: THREE.MeshStandardMaterial[] = [];
      [[0.1, s * 0.9 + 0.01, s + 0.01], [s + 0.01, s * 0.9 + 0.01, 0.1]].forEach(([w, h, d]) => {
        const m = new THREE.MeshStandardMaterial({ color: paper === C.kraft ? C.red : C.paper, roughness: 0.5 }); ribbonMats.push(m);
        const rb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); rb.position.y = (s * 0.9) / 2; g.add(rb);
      });
      const bowM = ribbonMats[0];
      [-1, 1].forEach((k) => { const b = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 18), bowM); b.position.set(k * 0.09, s * 0.9 + 0.06, 0); b.rotation.set(0, Math.PI / 2, k * 0.6); g.add(b); });
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.18), new THREE.MeshStandardMaterial({ map: T.labelTex(['Given'], { w: 384, h: 164, size: 74, bg: C.snow }), side: THREE.DoubleSide }));
      tag.position.set(s / 2 + 0.02, s * 0.55, s / 2 + 0.02); tag.rotation.y = 0.5; tag.visible = false; g.add(tag);
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.userData.gift = i; });
      root.add(g);
      gifts.current.push({ g, ribbonMats, tag, lift: 0, pop: 0, adopted: false });
    }
  }, [wishCount, root, C, T]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05); t.current += dt; const R = useWorld.getState().reducedMotion;
    const brass = new THREE.Color(C.brass);
    gifts.current.forEach((gf, i) => {
      const adopted = i < adoptedCount;
      if (adopted && !gf.adopted) { gf.pop = R ? 1 : 0; gf.ribbonMats.forEach((m) => { m.color.copy(brass); m.metalness = 0.7; m.roughness = 0.35; }); gf.tag.visible = true; }
      gf.adopted = adopted;
      gf.pop = Math.min(1, gf.pop + dt / 0.6);
      gf.lift = R ? (hover.current === i ? 0.12 : 0) : damp(gf.lift, hover.current === i ? 0.12 : 0, 12, dt);
      gf.g.position.y = 1.17 + gf.lift + (1 - ease(gf.pop)) * 0.3 * (adopted ? 1 : 0);
      gf.g.rotation.y = adopted && !R ? Math.sin(t.current * 0.6 + i) * 0.25 : damp(gf.g.rotation.y, 0, 4, dt);
    });
    if (!R && snow.current) {
      const p = snow.current.attributes.position.array as Float32Array;
      for (let i = 0; i < p.length / 3; i++) { p[i * 3 + 1] -= dt * (0.35 + (i % 7) * 0.06); p[i * 3] += Math.sin(t.current * 0.6 + i) * dt * 0.1; if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 7; }
      snow.current.attributes.position.needsUpdate = true;
      // gentle pointer parallax
      camera.position.x = damp(camera.position.x, pointer.x * 0.6, 2, dt); camera.position.y = damp(camera.position.y, 4.6 + pointer.y * 0.25, 2, dt); camera.lookAt(0, 1.3, 0);
    }
  });

  return (
    <primitive
      object={root}
      onPointerMove={(e: { stopPropagation: () => void; object: THREE.Object3D }) => { e.stopPropagation(); const i = e.object.userData.gift; hover.current = typeof i === 'number' ? i : -1; document.body.style.cursor = hover.current >= 0 ? 'pointer' : ''; }}
      onPointerOut={() => { hover.current = -1; document.body.style.cursor = ''; }}
    />
  );
}

export default function GiftCanvas({ wishCount, adoptedIds }: { wishCount: number; adoptedIds: string[] }) {
  const [gl] = useState(hasWebGL);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => { let d = false; const go = () => { if (!d) { d = true; setFontsReady(true); } }; (document.fonts?.ready ?? Promise.resolve()).then(go); const t = window.setTimeout(go, 1500); return () => window.clearTimeout(t); }, []);
  if (!gl) return null;
  return (
    <div className="nks-gift-scene" aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      {fontsReady && (
        <Canvas dpr={[1, 2]} shadows gl={{ antialias: true }} camera={{ fov: 30, near: 0.1, far: 80, position: [0, 4.6, 7.6] }} onCreated={({ gl: r }) => { r.toneMapping = THREE.NeutralToneMapping; }}>
          <Bench wishCount={wishCount} adoptedCount={adoptedIds.length} />
        </Canvas>
      )}
    </div>
  );
}
