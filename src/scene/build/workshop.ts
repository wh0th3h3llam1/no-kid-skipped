// Owner: Agent A. Imperative three.js port of mockups/02-sorting-workshop, driven by live state from useWorld.
// Rule: every moving part reflects real state. An elf that did nothing stays still.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Snapshot, ProgramRecord, ElfId, ElfState, Application } from '../../../shared/types';
import type { Cue, Focus, Step } from '../../state/world';
import { makeTextures, canvasTex, clamp, lerp, ease, smooth, damp, type Tone } from '../palette';

const V3 = THREE.Vector3;
type Bin = 'eligible' | 'possibly' | 'closed' | 'notyet';

export interface FrameCtx {
  snap: Snapshot | null; step: Step; focus: Focus; reduced: boolean; hover: string | null;
  camera: THREE.PerspectiveCamera; mode: 'landing' | 'app'; width: number; height: number;
}

interface BoxRec {
  id: string; order: number; g: THREE.Group; lid: THREE.Group; ribbon: THREE.Group; stamp: THREE.Mesh; knot: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial; tagPivot: THREE.Group; tagQ0: THREE.Quaternion; label: THREE.Mesh | null; labelKey: string;
  s: number; target: number; bin: Bin | null; slot: THREE.Vector3; hopFrom: THREE.Vector3 | null; hopK: number;
  queueOff: number; lift: number; stampKey: string; grey: number; fall: number; knotK: number; seen: boolean;
}
interface Elf { id: ElfId; g: THREE.Group; head: THREE.Group; arms: THREE.Group[]; lantern: THREE.Mesh; lanternMat: THREE.MeshStandardMaterial; baseRotY: number; baseY: number; turn: number }

const STEP_VIEWS: Record<Step, [number[], number[]]> = {
  hero: [[2.2, 8.6, 25.5], [1.6, 2.1, 0.6]],
  find: [[-5.2, 4.9, 12.8], [-7.2, 1.9, 0.3]],
  check: [[-0.6, 5.2, 12.4], [-1.6, 1.4, 0.3]],
  match: [[4.4, 6.6, 12.8], [3.4, 1.0, 1.8]],
  disclose: [[0.9, 4.7, 10.6], [-0.2, 1.0, 2.9]],
  approve: [[12.8, 5.2, 11.8], [9.5, 1.5, 1.0]],
  watch: [[4.0, 7.6, 13.6], [3.3, 2.3, 2.2]],
  second: [[-2.6, 5.4, 13.2], [-6.0, 1.1, 3.4]],
  pickup: [[1.9, 3.7, 6.9], [0.7, 0.9, 2.6]],
};

const DEMO: ProgramRecord[] = [
  ['bayview', 'Bayview Holiday Toy Portal', 'eligible'], ['hilltop', 'Hilltop Family Gift Program', 'possibly_eligible'],
  ['harbor', 'Harbor Lights Toy Giveaway', 'not_eligible'], ['bayview-late', 'Bayview Late Signup', 'eligible'],
].map(([id, name, ec]) => ({ id, name, url: '', checked_at: '', status: id === 'harbor' ? 'closed' : 'open', deadline: null, area: '', age_limits: '', required_docs: [], apply_method: '', pickup: null, duplicate_rule: id === 'hilltop' ? 'x' : null, eligibility_class: ec as ProgramRecord['eligibility_class'], reason_quote: null, demo: true }));

function shortName(n: string) {
  const stop = new Set(['Holiday', 'Toy', 'Family', 'Gift', 'Program', 'Portal', 'Giveaway', 'Drive', 'The']);
  const w = n.split(/\s+/).filter((x) => !stop.has(x));
  return (w.length ? w : n.split(/\s+/)).slice(0, 3).join(' ');
}

export class Workshop {
  root = new THREE.Group();
  background: THREE.Color;
  fog: THREE.Fog;
  private C: Record<Tone, string>;
  private T: ReturnType<typeof makeTextures>;
  private rnd: () => number;
  private t = 0;
  private boxes = new Map<string, BoxRec>();
  private boxCount = 0;
  private elves = {} as Record<ElfId, Elf>;
  // handles
  private beltTex!: THREE.CanvasTexture; private rollers: THREE.Mesh[] = []; private ram!: THREE.Group; private gate!: THREE.Group;
  private jar!: THREE.Group; private jarMat!: THREE.MeshStandardMaterial; private jarLift = 1;
  private vaultLamp!: THREE.MeshStandardMaterial; private dial!: THREE.Group; private hatch!: THREE.Mesh; private tubePath!: THREE.CatmullRomCurve3;
  private env!: THREE.Group; private envSign!: THREE.Mesh; private envK = 0; private envPlaying = false; private envShown = 0;
  private sheet!: THREE.Mesh; private sheetStart = new V3(); private sheetEnd = new V3(11.55, 1.45, 0.95); private sheetParent!: THREE.Group; private paperK = 0; private paperPlaying = false;
  private flag!: THREE.Group; private flagK = 0;
  private trolley!: THREE.Group; private lamp!: THREE.PointLight; private alert = 0;
  private slips: THREE.Mesh[] = []; private slipKey = ''; private lock!: THREE.Group; private discloseK = 0;
  private snowGeo!: THREE.BufferGeometry; private snowV!: Float32Array; private dustGeo!: THREE.BufferGeometry; private gust = 0;
  private parcels: THREE.Group[] = []; private golds: THREE.Group[] = []; private goldPop: number[] = [];
  private desk!: THREE.Group; private vault!: THREE.Group;
  private dropping = 0; private gateTarget = 0;
  private intro = 0; private introDone = false;
  private curPos = new V3(-6, 3.5, -1.2); private curTgt = new V3(-6, 3.3, -7); private viewOff = 0.16;
  private tv = new V3(); private tq = new THREE.Quaternion(); private tmpQ = new THREE.Quaternion();
  private kraft: THREE.Color; private grey: THREE.Color;

  constructor(C: Record<Tone, string>, reduced: boolean) {
    this.C = C; this.T = makeTextures(C);
    let seed = 7; this.rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    this.background = new THREE.Color(C.plaster);
    this.fog = new THREE.Fog(C.plaster, 40, 80);
    this.kraft = new THREE.Color(C.kraft); this.grey = new THREE.Color(C.grey);
    if (reduced) { this.intro = 1; this.introDone = true; }
    this.build();
  }

  // ---------- helpers ----------
  private mat(c: string, r = 0.85, m = 0) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }
  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.root) {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  }
  private boxM(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) { return this.mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent); }
  private pick(obj: THREE.Object3D, id: string) { obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.userData.pick = id; }); }
  private sign(lines: string[], w: number, h: number, o: Parameters<ReturnType<typeof makeTextures>['labelTex']>[1] = {}) {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: this.T.labelTex(lines, o) }));
  }

  // ---------- build ----------
  private build() {
    const C = this.C, rnd = this.rnd, root = this.root;
    // lights
    root.add(new THREE.HemisphereLight(C.snow, C.wood, 1.15));
    const sun = new THREE.DirectionalLight(C.paper, 2.3);
    sun.position.set(-8, 15, 11); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -10, near: 1, far: 50 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; root.add(sun);

    // floor
    const planks: number[][] = [];
    for (let z = -4.3; z < 18; z += 0.46) { let x = -24; while (x < 24) { const len = 1.6 + rnd() * 2.8; planks.push([x + len / 2, z + 0.23, len]); x += len + 0.03; } }
    const under = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), this.mat(C['wood-4'], 0.9)); under.rotation.x = -Math.PI / 2; under.position.set(0, -0.07, 20); under.receiveShadow = true; root.add(under);
    const plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.44), this.mat(C.snow, 0.78), planks.length);
    const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), col = new THREE.Color();
    const woods = [C.wood, C['wood-2'], C['wood-3'], C['wood-4']];
    planks.forEach((p, i) => { m4.compose(new V3(p[0], -0.04, p[1]), q0, new V3(p[2] - 0.03, 1, 1)); plankMesh.setMatrixAt(i, m4); plankMesh.setColorAt(i, col.set(woods[Math.floor(rnd() * 4)])); });
    plankMesh.receiveShadow = true; root.add(plankMesh);

    // walls + window
    const plaster = this.mat(C.plaster, 0.95), trim = this.mat(C['wood-3'], 0.7), WZ = -4.4;
    this.boxM(5, 8, 0.3, plaster, -11.5, 4, WZ); this.boxM(16, 8, 0.3, plaster, 5, 4, WZ);
    this.boxM(6, 1.2, 0.3, plaster, -6, 0.6, WZ); this.boxM(6, 2, 0.3, plaster, -6, 7, WZ);
    this.boxM(28, 1.0, 0.36, trim, 0, 0.5, WZ + 0.02);
    [[-9, 3.6, 0.16, 5], [-3, 3.6, 0.16, 5], [-6, 3.6, 0.1, 4.8]].forEach(([x, y, w, h]) => this.boxM(w, h, 0.34, trim, x, y, WZ + 0.04));
    [[-6, 1.2, 6.2, 0.18], [-6, 6, 6.2, 0.16], [-6, 3.6, 6, 0.1]].forEach(([x, y, w, h]) => this.boxM(w, h, 0.4, trim, x, y, WZ + 0.06));
    this.boxM(0.3, 8, 30, plaster, -24, 4, WZ + 15); this.boxM(0.3, 8, 30, plaster, 24, 4, WZ + 15); this.boxM(30, 8, 0.3, plaster, 24, 4, WZ); this.boxM(10, 8, 0.3, plaster, -19, 4, WZ);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.8), new THREE.MeshStandardMaterial({ color: C.snow, transparent: true, opacity: 0.07, roughness: 0.05 }));
    glass.position.set(-6, 3.6, WZ + 0.02); root.add(glass);

    // outside
    const skyTex = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, C['sky-2']); gr.addColorStop(1, C.snow); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), new THREE.MeshBasicMaterial({ map: skyTex, fog: false })); sky.position.set(-6, 4.5, -10); root.add(sky);
    const outGround = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), new THREE.MeshBasicMaterial({ color: C.snow })); outGround.rotation.x = -Math.PI / 2; outGround.position.set(-6, 0.02, -7.4); root.add(outGround);
    const pineM = new THREE.MeshBasicMaterial({ color: C.holly }), pineFar = new THREE.MeshBasicMaterial({ color: C.steel }), capM = new THREE.MeshBasicMaterial({ color: C.snow });
    for (let i = 0; i < 9; i++) {
      const x = -10.5 + i * 1.15 + rnd() * 0.5, z = -7.6 - rnd() * 1.8, s = 0.7 + rnd() * 0.9, far = z < -8.4;
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry((0.9 - k * 0.22) * s, 1.3 * s, 10), far ? pineFar : pineM); c.position.set(x, (0.7 + k * 0.62) * s, z); root.add(c);
        const cap = new THREE.Mesh(new THREE.ConeGeometry((0.42 - k * 0.1) * s, 0.42 * s, 10), capM); cap.position.set(x, (1.18 + k * 0.62) * s, z); root.add(cap);
      }
    }
    // snow behind glass
    const flake = this.T.flakeTex();
    const SN = 1700, snowPos = new Float32Array(SN * 3); this.snowV = new Float32Array(SN);
    for (let i = 0; i < SN; i++) { snowPos[i * 3] = -11 + rnd() * 10; snowPos[i * 3 + 1] = rnd() * 8; snowPos[i * 3 + 2] = -9.5 + rnd() * 4.9; this.snowV[i] = 0.45 + rnd() * 0.8; }
    this.snowGeo = new THREE.BufferGeometry(); this.snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    root.add(new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ size: 0.09, map: flake, transparent: true, depthWrite: false, color: C.snow, fog: false })));
    // light shafts + dust
    const shaftTex = canvasTex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,246,226,0.0)'); gr.addColorStop(0.25, 'rgba(255,246,226,0.55)'); gr.addColorStop(1, 'rgba(255,246,226,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    [-8, -6.1, -4.2].forEach((x, i) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + i * 0.2, 8), new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
      s.position.set(x + 0.6, 2.4, -1.6); s.rotation.set(-1.05, 0.15, 0.08); root.add(s);
    });
    const DN = 260, dustPos = new Float32Array(DN * 3);
    for (let i = 0; i < DN; i++) { dustPos[i * 3] = -9 + rnd() * 6.5; dustPos[i * 3 + 1] = 0.4 + rnd() * 4.6; dustPos[i * 3 + 2] = -4 + rnd() * 5; }
    this.dustGeo = new THREE.BufferGeometry(); this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    root.add(new THREE.Points(this.dustGeo, new THREE.PointsMaterial({ size: 0.035, map: flake, transparent: true, opacity: 0.75, depthWrite: false, color: C.paper })));

    // conveyor
    const BELT_Y = 0.9, BX0 = -7.6, BX1 = 2.9;
    const steel = this.mat(C.steel, 0.55, 0.35), brass = this.mat(C.brass, 0.38, 0.75), ink = this.mat(C.ink, 0.6);
    this.boxM(BX1 - BX0, 0.5, 1.5, steel, (BX0 + BX1) / 2, 0.55, 0);
    for (let x = BX0 + 0.4; x < BX1; x += 2.1) { this.boxM(0.12, 0.35, 0.12, ink, x, 0.17, 0.62); this.boxM(0.12, 0.35, 0.12, ink, x, 0.17, -0.62); }
    this.beltTex = canvasTex(256, 32, (g, w, h) => { g.fillStyle = C.rubber; g.fillRect(0, 0, w, h); g.fillStyle = C['ink-2']; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 6, h); });
    this.beltTex.wrapS = this.beltTex.wrapT = THREE.RepeatWrapping; this.beltTex.repeat.set(12, 1);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(BX1 - BX0, 1.3), new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.9 }));
    belt.rotation.x = -Math.PI / 2; belt.position.set((BX0 + BX1) / 2, BELT_Y + 0.002, 0); belt.receiveShadow = true; root.add(belt);
    this.rollers = [BX0, BX1].map((x) => { const r = this.mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.42, 18), brass, x, 0.62, 0); r.rotation.x = Math.PI / 2; return r; });
    const beltSign = this.sign(['Sorting line'], 1.8, 0.34, { w: 512, h: 96, size: 54, bg: C.brass, border: false }); beltSign.position.set(-5, 0.58, 0.76); root.add(beltSign);

    // intake chute (Scout)
    this.mesh(new THREE.CylinderGeometry(1.15, 0.82, 1.5, 24, 1, true), new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), -7, 3.35, 0);
    this.mesh(new THREE.TorusGeometry(1.15, 0.05, 8, 32), brass, -7, 4.1, 0).rotation.x = Math.PI / 2;
    [[-8.0, -0.55], [-6.0, -0.55]].forEach(([x, z]) => this.boxM(0.1, 4.0, 0.1, ink, x, 2.0, z));
    const chuteSign = this.sign(['Intake', 'Scout Elf'], 1.5, 0.5, { w: 512, h: 170, size: 66 }); chuteSign.position.set(-7, 4.6, 0.4); root.add(chuteSign);

    // xAI checker press
    const PX = -2.5;
    this.boxM(0.24, 3.6, 0.24, steel, PX - 0.95, 1.8, -0.75); this.boxM(0.24, 3.6, 0.24, steel, PX + 0.95, 1.8, -0.75);
    this.boxM(2.3, 0.4, 0.5, steel, PX, 3.55, -0.75); this.boxM(0.5, 0.3, 1.0, steel, PX, 3.55, -0.2);
    this.ram = new THREE.Group(); this.ram.position.set(PX, 2.95, 0); root.add(this.ram);
    this.boxM(0.16, 1.2, 0.16, brass, 0, 0.6, 0, this.ram); this.boxM(0.92, 0.42, 0.92, this.mat(C.ink, 0.5, 0.2), 0, 0, 0, this.ram); this.boxM(0.62, 0.05, 0.62, this.mat(C.red, 0.6), 0, -0.23, 0, this.ram);
    const pressSign = this.sign(['xAI checker'], 1.9, 0.36, { w: 512, h: 96, size: 56 }); pressSign.position.set(PX, 3.55, -0.49); root.add(pressSign);

    // sorting gate + bins (Match)
    this.gate = new THREE.Group(); this.gate.position.set(2.95, BELT_Y, 0); root.add(this.gate);
    const paddleGeo = new THREE.BoxGeometry(0.06, 0.5, 1.0); paddleGeo.translate(0, 0.25, 0.5);
    this.mesh(paddleGeo, brass, 0, 0, 0, this.gate); this.mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 12), ink, 0, 0.3, 0, this.gate);
    const BIN_Z = 2.6, binWood = this.mat(C['wood-4'], 0.8);
    ([{ x: 1.0, w: 2.5, label: 'Eligible', col: C.holly }, { x: 3.1, w: 1.3, label: 'Possibly', col: C.brass }, { x: 4.6, w: 1.3, label: 'Closed', col: C['ink-2'] }, { x: 6.1, w: 1.3, label: 'Not open yet', col: C.steel }]).forEach((b) => {
      const g = new THREE.Group(); g.position.set(b.x, 0, BIN_Z); root.add(g);
      const d = 1.3, h = 0.55, t = 0.06;
      this.boxM(b.w, 0.06, d, binWood, 0, 0.03, 0, g);
      this.boxM(b.w, h, t, binWood, 0, h / 2, -d / 2, g); this.boxM(b.w, h, t, binWood, 0, h / 2, d / 2, g);
      this.boxM(t, h, d, binWood, -b.w / 2, h / 2, 0, g); this.boxM(t, h, d, binWood, b.w / 2, h / 2, 0, g);
      const s = this.sign([b.label], Math.min(1.2, b.w - 0.1), 0.32, { w: 512, h: 136, size: 64, bg: b.col, fg: C.paper, border: false }); s.position.set(0, 0.3, d / 2 + 0.04); g.add(s);
    });

    // parent's locked drawer (withheld data)
    this.slips = [0, 1, 2].map(() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide })); s.visible = false; root.add(s); return s; });
    const desk = new THREE.Group(); desk.position.set(-1.3, 0, 3.9); root.add(desk); this.desk = desk;
    const deskWood = this.mat(C['wood-3'], 0.7);
    this.boxM(1.9, 0.08, 1.0, deskWood, 0, 0.86, 0, desk);
    [[-0.88, -0.44], [0.88, -0.44], [-0.88, 0.44], [0.88, 0.44]].forEach(([x, z]) => this.boxM(0.07, 0.84, 0.07, deskWood, x, 0.42, z, desk));
    this.boxM(1.2, 0.28, 0.9, this.mat(C['wood-2'], 0.75), 0, 0.66, 0.02, desk);
    const drawerLabel = this.sign(['Withheld', 'names, birthdates, documents, IDs, story'], 1.1, 0.24, { w: 768, h: 168, size: 58 }); drawerLabel.position.set(0, 0.66, 0.475); desk.add(drawerLabel);
    this.lock = new THREE.Group(); this.lock.position.set(0.72, 0.62, 0.5); desk.add(this.lock);
    this.boxM(0.16, 0.14, 0.06, brass, 0, 0, 0, this.lock); this.mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 16, Math.PI), brass, 0, 0.07, 0, this.lock);
    this.pick(desk, 'drawer');

    // elves
    const mk = (id: ElfId, coat: string, hat: string, x: number, y: number, z: number, ry: number, parent: THREE.Object3D = root, scale = 1) => {
      const g = new THREE.Group(); const felt = this.mat(coat, 0.95), skin = this.mat(C.skin, 0.8);
      [-0.1, 0.1].forEach((xx) => this.mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.36, 10), ink, xx, 0.18, 0, g));
      this.mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.56, 16), felt, 0, 0.64, 0, g);
      this.mesh(new THREE.CylinderGeometry(0.262, 0.272, 0.06, 16), this.mat(C.ink, 0.5), 0, 0.56, 0, g);
      this.mesh(new THREE.BoxGeometry(0.09, 0.07, 0.02), brass, 0, 0.56, 0.27, g);
      const head = new THREE.Group(); head.position.set(0, 1.08, 0); g.add(head);
      this.mesh(new THREE.SphereGeometry(0.19, 20, 16), skin, 0, 0, 0, head);
      [-1, 1].forEach((s) => { const e = this.mesh(new THREE.ConeGeometry(0.05, 0.16, 8), skin, s * 0.2, 0.02, 0, head); e.rotation.z = -s * 1.2; });
      const hatG = new THREE.Group(); hatG.position.set(0, 0.15, 0); hatG.rotation.z = 0.28; head.add(hatG);
      this.mesh(new THREE.ConeGeometry(0.2, 0.52, 16), this.mat(hat, 0.95), 0, 0.24, 0, hatG);
      this.mesh(new THREE.SphereGeometry(0.06, 12, 10), this.mat(C.snow, 0.9), 0, 0.52, 0, hatG);
      const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.25, 0.84, 0); g.add(a); this.mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.42, 10), felt, 0, -0.2, 0, a); this.mesh(new THREE.SphereGeometry(0.06, 10, 8), skin, 0, -0.42, 0, a); return a; });
      const lanternMat = new THREE.MeshStandardMaterial({ color: C.paper, emissive: C.brass, emissiveIntensity: 1.4 });
      const lantern = this.mesh(new THREE.SphereGeometry(0.075, 12, 10), lanternMat, 0, -0.5, 0.05, arms[1]); lantern.visible = false; lantern.castShadow = false;
      g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(scale); parent.add(g);
      this.pick(g, `elf:${id}`);
      this.elves[id] = { id, g, head, arms, lantern, lanternMat, baseRotY: ry, baseY: y, turn: 0 };
    };
    mk('scout', C.red, C.holly, -8.4, 0.12, 0.55, 0.5);
    this.boxM(0.8, 0.12, 0.6, deskWood, -8.4, 0.06, 0.55);
    mk('match', C.brass, C.red, 4.25, 0, -0.85, -0.9);
    mk('application', C.holly, C.red, 10.75, 0.46, 2.55, -Math.PI / 2);
    this.mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.44, 16), deskWood, 10.75, 0.22, 2.55);
    mk('secondchance', C['wood-3'], C.holly, -4.55, 0, 3.75, -Math.PI / 2 + 0.25);

    // crane (Follow-up)
    const RAIL_Y = 4.4;
    this.boxM(7.6, 0.18, 0.22, steel, 3.2, RAIL_Y, BIN_Z); this.boxM(0.18, RAIL_Y, 0.18, steel, -0.6, RAIL_Y / 2, BIN_Z - 0.9); this.boxM(0.18, RAIL_Y, 0.18, steel, 7.0, RAIL_Y / 2, BIN_Z - 0.9);
    this.boxM(0.18, 0.18, 1.0, steel, -0.6, RAIL_Y, BIN_Z - 0.45); this.boxM(0.18, 0.18, 1.0, steel, 7.0, RAIL_Y, BIN_Z - 0.45);
    this.trolley = new THREE.Group(); this.trolley.position.set(3.6, RAIL_Y, BIN_Z); root.add(this.trolley);
    this.boxM(0.7, 0.26, 0.7, this.mat(C.red, 0.6), 0, 0.22, 0, this.trolley);
    mk('followup', C.steel, C.brass, 0, 0.35, 0, 0, this.trolley, 0.8);
    this.mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.0, 4), ink, 0, -0.55, 0, this.trolley);
    this.mesh(new THREE.ConeGeometry(0.26, 0.24, 18, 1, true), new THREE.MeshStandardMaterial({ color: C.holly, roughness: 0.6, side: THREE.DoubleSide }), 0, -1.12, 0, this.trolley);
    const bulb = this.mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshStandardMaterial({ color: C.paper, emissive: C.brass, emissiveIntensity: 1.2 }), 0, -1.2, 0, this.trolley); bulb.castShadow = false;
    this.lamp = new THREE.PointLight(C.brass, 6, 5, 1.6); this.lamp.position.set(0, -1.3, 0); this.trolley.add(this.lamp);

    // bell jar over "not open yet"
    this.jarMat = new THREE.MeshStandardMaterial({ color: C.snow, transparent: true, opacity: 0.32, roughness: 0.15, depthWrite: false });
    this.jar = new THREE.Group(); root.add(this.jar);
    const jc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.05, 32, 1, true), this.jarMat); jc.position.y = 0.525; this.jar.add(jc);
    const jt = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.jarMat); jt.position.y = 1.05; this.jar.add(jt);
    this.mesh(new THREE.SphereGeometry(0.08, 12, 10), brass, 0, 1.72, 0, this.jar);
    this.jar.position.set(6.1, 2.7, BIN_Z); this.jar.visible = false;

    // 1Password vault, tube, Application desk, Bayview mailbox
    const vault = new THREE.Group(); vault.position.set(8.0, 0, -0.7); root.add(vault); this.vault = vault;
    this.mesh(new RoundedBoxGeometry(1.7, 2.0, 1.5, 4, 0.12), this.mat(C.steel, 0.42, 0.55), 0, 1.0, 0, vault);
    this.boxM(1.3, 1.6, 0.04, this.mat(C.steel, 0.5, 0.5), 0, 1.02, 0.76, vault);
    this.dial = new THREE.Group(); this.dial.position.set(0, 1.12, 0.8); vault.add(this.dial);
    this.mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 32), brass, 0, 0, 0, this.dial).rotation.x = Math.PI / 2;
    for (let k = 0; k < 4; k++) { const sp = this.boxM(0.05, 0.62, 0.04, brass, 0, 0, 0.06, this.dial); sp.rotation.z = (k * Math.PI) / 4; }
    this.boxM(0.04, 0.08, 0.04, this.mat(C.red, 0.5), 0, 0.3, 0.06, this.dial);
    this.vaultLamp = new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.8 });
    this.mesh(new THREE.SphereGeometry(0.05, 10, 8), this.vaultLamp, 0.48, 1.68, 0.78, vault);
    const vaultSign = this.sign(['1Password vault'], 1.2, 0.3, { w: 640, h: 160, size: 64 }); vaultSign.position.set(0, 2.25, 0.5); vault.add(vaultSign);
    this.hatch = this.mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16), brass, 0, 2.05, 0, vault);
    this.pick(vault, 'vault');
    this.tubePath = new THREE.CatmullRomCurve3([new V3(8.0, 2.05, -0.7), new V3(8.0, 3.4, -0.6), new V3(8.6, 3.9, 0.6), new V3(9.3, 3.3, 2.0), new V3(9.35, 1.35, 2.45)]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(this.tubePath, 80, 0.12, 12, false), new THREE.MeshStandardMaterial({ color: C.snow, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false })));
    [0.15, 0.45, 0.75].forEach((t) => { const p = this.tubePath.getPointAt(t); const r = this.mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 20), brass, p.x, p.y, p.z); r.lookAt(this.tubePath.getPointAt(t + 0.01)); });
    const hdesk = new THREE.Group(); hdesk.position.set(9.5, 0, 2.55); root.add(hdesk);
    this.boxM(1.6, 0.08, 1.0, deskWood, 0, 0.95, 0, hdesk);
    [[-0.74, -0.44], [0.74, -0.44], [-0.74, 0.44], [0.74, 0.44]].forEach(([x, z]) => this.boxM(0.07, 0.93, 0.07, deskWood, x, 0.46, z, hdesk));
    const tw = new THREE.Group(); tw.position.set(0.25, 0.99, 0); tw.rotation.y = -Math.PI / 2; hdesk.add(tw); this.sheetParent = tw;
    this.mesh(new RoundedBoxGeometry(0.72, 0.22, 0.52, 3, 0.04), this.mat(C.steel, 0.45, 0.4), 0, 0.11, 0, tw);
    this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 14), ink, 0, 0.27, -0.16, tw).rotation.z = Math.PI / 2;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) this.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8), this.mat(C.paper, 0.6), -0.27 + k * 0.09, 0.23, 0.06 + r * 0.06, tw);
    const sheetTex = canvasTex(256, 300, (g, w, h) => { g.fillStyle = C.snow; g.fillRect(0, 0, w, h); g.fillStyle = C.ink; g.font = '600 24px "Public Sans", sans-serif'; ['Bayview portal', 'Safe fields only', 'ZIP, household,', 'age bands', 'Docs: at pickup'].forEach((t, i) => g.fillText(t, 20, 46 + i * 46)); });
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), new THREE.MeshStandardMaterial({ map: sheetTex, side: THREE.DoubleSide }));
    this.sheet.position.set(0, 0.5, -0.2); this.sheet.rotation.x = -0.2; tw.add(this.sheet);
    this.env = new THREE.Group(); root.add(this.env); this.env.visible = false;
    this.boxM(0.46, 0.025, 0.3, this.mat(C.snow, 0.8), 0, 0, 0, this.env);
    this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 16), this.mat(C.red, 0.5), 0, 0.02, 0, this.env);
    this.envSign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.3), new THREE.MeshBasicMaterial({ map: this.T.labelTex(['Sealed login', 'password hidden from elf'], { w: 640, h: 170, size: 52, bg: C.snow }), transparent: true, opacity: 0 }));
    this.envSign.visible = false; root.add(this.envSign);
    const mbox = new THREE.Group(); mbox.position.set(11.6, 0, 0.9); root.add(mbox);
    this.boxM(0.1, 1.2, 0.1, ink, 0, 0.6, 0, mbox); this.boxM(0.42, 0.34, 0.66, this.mat(C.red, 0.6), 0, 1.37, 0, mbox);
    const mtop = this.mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.66, 16, 1, false, 0, Math.PI), this.mat(C.red, 0.6), 0, 1.54, 0, mbox); mtop.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    this.flag = new THREE.Group(); this.flag.position.set(0.23, 1.4, 0.1); mbox.add(this.flag);
    this.boxM(0.02, 0.36, 0.05, brass, 0, 0.18, 0, this.flag); this.boxM(0.02, 0.1, 0.16, brass, 0, 0.31, 0.08, this.flag);
    const mSign = this.sign(['Bayview portal', 'Demo site'], 1.0, 0.32, { w: 512, h: 164, size: 58 }); mSign.position.set(0, 0.95, 0.07); mbox.add(mSign);

    // Second-Chance gift bench under the window
    const bench = new THREE.Group(); bench.position.set(-6.4, 0, 3.6); root.add(bench);
    this.boxM(2.6, 0.08, 0.9, deskWood, 0, 0.78, 0, bench);
    [[-1.2, -0.38], [1.2, -0.38], [-1.2, 0.38], [1.2, 0.38]].forEach(([x, z]) => this.boxM(0.07, 0.76, 0.07, deskWood, x, 0.38, z, bench));
    const bSign = this.sign(['Second chance'], 1.2, 0.28, { w: 512, h: 120, size: 58 }); bSign.position.set(0, 0.6, 0.47); bench.add(bSign);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Group(); p.position.set(-1.05 + (i % 3) * 0.32, 0.94, -0.18 + Math.floor(i / 3) * 0.3); bench.add(p);
      this.mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), this.mat(C.kraft, 0.9), 0, 0, 0, p);
      this.boxM(0.05, 0.225, 0.245, this.mat(i % 2 ? C.red : C.holly, 0.6), 0, 0, 0, p);
      p.visible = false; this.parcels.push(p);
      const gg = new THREE.Group(); gg.position.set(0.35 + (i % 3) * 0.36, 0.95, -0.18 + Math.floor(i / 3) * 0.32); bench.add(gg);
      this.mesh(new RoundedBoxGeometry(0.28, 0.26, 0.28, 2, 0.03), this.mat(C.red, 0.7), 0, 0, 0, gg);
      this.boxM(0.06, 0.265, 0.285, this.mat(C.brass, 0.35, 0.7), 0, 0, 0, gg); this.boxM(0.285, 0.265, 0.06, this.mat(C.brass, 0.35, 0.7), 0, 0, 0, gg);
      gg.visible = false; this.golds.push(gg); this.goldPop.push(1);
    }
  }

  // ---------- boxes ----------
  private makeBox(p: ProgramRecord): BoxRec {
    const C = this.C, BW = 1.0, BH = 0.68, LH = 0.18, order = this.boxCount++;
    const g = new THREE.Group(); this.root.add(g);
    const bodyMat = this.mat(C.kraft, 0.92);
    this.mesh(new RoundedBoxGeometry(BW, BH, BW, 3, 0.05), bodyMat, 0, BH / 2, 0, g);
    const lid = new THREE.Group(); lid.position.set(0, BH, -BW / 2 - 0.03); g.add(lid);
    this.mesh(new RoundedBoxGeometry(BW + 0.06, LH, BW + 0.06, 3, 0.05), bodyMat, 0, LH / 2, BW / 2 + 0.03, lid);
    const ribMat = this.mat(order % 2 ? C.holly : C.red, 0.6);
    const ribbon = new THREE.Group(); g.add(ribbon);
    this.boxM(0.18, BH + 0.012, BW + 0.012, ribMat, 0, BH / 2, 0, ribbon);
    this.boxM(0.18, LH + 0.012, BW + 0.072, ribMat, 0, LH / 2, BW / 2 + 0.03, lid);
    [-1, 1].forEach((s) => { const t = this.mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 20), ribMat, 0, LH + 0.1, BW / 2 + 0.03 + s * 0.12, lid); t.rotation.y = Math.PI / 2; t.rotation.x = s * 0.5; });
    const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    stamp.rotation.set(-Math.PI / 2, 0, 0.22); stamp.position.set(-0.27, LH + 0.004, BW / 2 + 0.03 + 0.22); lid.add(stamp);
    const knot = this.mesh(new THREE.TorusKnotGeometry(0.1, 0.035, 64, 8, 2, 3), this.mat(C.red, 0.5), 0.27, BH + LH + 0.12, -0.24, g); knot.scale.setScalar(0.001);
    const tagPivot = new THREE.Group(); tagPivot.position.set(BW / 2 + 0.05, BH * 0.9, BW / 2 + 0.05); g.add(tagPivot);
    this.mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 4), this.mat(C.ink, 0.6), 0, -0.1, 0, tagPivot);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.28), new THREE.MeshStandardMaterial({ map: this.T.labelTex([shortName(p.name)], { w: 560, h: 214, size: 70 }), side: THREE.DoubleSide, roughness: 0.9 }));
    tag.position.set(0.24, -0.34, 0.02); tag.rotation.z = -0.12; tagPivot.add(tag);
    this.pick(g, `program:${p.id}`);
    const start = this.pilePos(order); g.position.copy(start);
    return { id: p.id, order, g, lid, ribbon, stamp, knot, bodyMat, tagPivot, tagQ0: tagPivot.quaternion.clone(), label: null, labelKey: '',
      s: 0, target: 0, bin: null, slot: new V3(), hopFrom: null, hopK: 1, queueOff: 0, lift: 0, stampKey: '', grey: 0, fall: 0, knotK: 0, seen: true };
  }
  private pilePos(i: number) { return new V3(-9.5 + (i % 2) * 1.08, 0.12 + (Math.floor(i / 2) % 3) * 0.88, 1.7 - (i % 2) * 0.2); }
  private binOf(p: ProgramRecord, snap: Snapshot | null): Bin | null {
    const v = snap ? snap.verdicts[p.id]?.verdict : p.eligibility_class;
    if (!v) return null;
    if (p.status === 'not_open_yet') return 'notyet';
    if (p.status === 'closed' || v === 'not_eligible') return 'closed';
    if (v === 'eligible') return 'eligible';
    return 'possibly';
  }
  private slotFor(bin: Bin, k: number) {
    const BIN_Z = 2.6;
    if (bin === 'eligible') return new V3(0.45 + (k % 2) * 1.1, 0.07 + Math.floor(k / 2) * 0.88, BIN_Z);
    const x = bin === 'possibly' ? 3.1 : bin === 'closed' ? 4.6 : 6.1;
    return new V3(x, 0.07 + k * 0.88, BIN_Z);
  }
  private journey(s: number, b: BoxRec, out: THREE.Vector3) {
    const BELT_Y = 0.9, PX = -2.5, top = new V3(-7, 4.6, 0);
    if (s <= 0.08) { const k = ease(s / 0.08); out.lerpVectors(this.pilePos(b.order), top, k); out.y += Math.sin(k * Math.PI) * 1.0; }
    else if (s <= 0.16) { const k = (s - 0.08) / 0.08; out.set(-7, lerp(4.6, BELT_Y, k * k), 0); }
    else if (s <= 0.45) out.set(lerp(-7, PX, (s - 0.16) / 0.29) + b.queueOff, BELT_Y, 0);
    else if (s <= 0.55) out.set(PX, BELT_Y, 0);
    else if (s <= 0.8) out.set(lerp(PX, 2.4, (s - 0.55) / 0.25) + b.queueOff, BELT_Y, 0);
    else { const k = ease((s - 0.8) / 0.2); out.lerpVectors(new V3(2.4, BELT_Y, 0), b.slot, k); out.y += Math.sin(k * Math.PI) * 1.3; }
    return out;
  }

  cue(c: Cue) {
    switch (c.kind) {
      case 'envelope': this.envK = 0; this.envPlaying = true; break;
      case 'submit': this.paperK = 0; this.paperPlaying = true; break;
      case 'late-open': this.alert = 3; break;
      case 'shake': this.gust = 1; break;
      case 'wish-box': { const i = this.golds.findIndex((g) => !g.visible); if (i >= 0) this.goldPop[i] = 0; break; }
      default: break; // stamp/sort are derived from state each frame
    }
  }

  // ---------- frame ----------
  update(dt: number, x: FrameCtx) {
    this.t += dt; const t = this.t, R = x.reduced, C = this.C, snap = x.snap;
    const programs = snap ? snap.programs : x.mode === 'landing' ? DEMO : [];
    const demoLoop = !snap && x.mode === 'landing';

    // sync boxes
    const live = new Set(programs.map((p) => p.id));
    for (const p of programs) if (!this.boxes.has(p.id)) this.boxes.set(p.id, this.makeBox(p));
    for (const [id, b] of this.boxes) if (!live.has(id)) { this.root.remove(b.g); this.boxes.delete(id); }

    // targets
    const binCounts: Record<Bin, number> = { eligible: 0, possibly: 0, closed: 0, notyet: 0 };
    const queues = { pre: 0, post: 0 };
    let anyInNotyet = false;
    const sorted = [...this.boxes.values()].sort((a, b) => a.order - b.order);
    for (const b of sorted) {
      const p = programs.find((q) => q.id === b.id)!;
      const checked = snap ? snap.checks[b.id] : null;
      const bin = this.binOf(p, snap);
      if (demoLoop) {
        const s = ((t * 0.11 + (b.order * 0.27)) % 1.3);
        b.target = Math.min(1, s); if (s < b.s - 0.5) b.s = 0; // wrap: back to pile
      } else if (bin && (checked || !snap)) b.target = 1;
      else if (checked) { b.target = 0.75; b.queueOff = damp(b.queueOff, -1.15 * queues.post++, 6, dt); }
      else { b.target = 0.42; b.queueOff = damp(b.queueOff, -1.15 * queues.pre++, 6, dt); }
      if (b.target === 1) b.queueOff = damp(b.queueOff, 0, 6, dt);
      if (bin) {
        const slot = this.slotFor(bin, binCounts[bin]++);
        if (b.bin && b.bin !== bin && b.s >= 0.999) { b.hopFrom = b.g.position.clone(); b.hopK = 0; }
        b.bin = bin; b.slot.copy(slot);
        if (bin === 'notyet' && b.s > 0.86) anyInNotyet = true;
      }
      const speed = 0.24;
      if (demoLoop || R || b.target < b.s) b.s = b.target; else b.s = Math.min(b.target, b.s + dt * speed);

      // stamp texture from the check result
      const ok = demoLoop ? true : checked?.ok;
      const key = demoLoop ? `d${ok}` : checked ? `${checked.ok}|${checked.source}|${checked.unquoted.length}` : '';
      if (key && key !== b.stampKey) {
        b.stampKey = key;
        const l2 = ok ? (demoLoop ? 'by xAI' : checked!.source === 'xai' ? 'by xAI' : 'rules only') : (demoLoop || checked!.unquoted.length ? 'no quote' : 'fields');
        (b.stamp.material as THREE.MeshBasicMaterial).map = this.T.stampTex(ok ? 'CHECKED' : 'MISSING', l2, ok ? C.holly : C.red);
        (b.stamp.material as THREE.MeshBasicMaterial).needsUpdate = true;
      }
      // pickup label
      const app: Application | undefined = snap?.applications.find((a) => a.programId === b.id);
      const showLabel = !!app && ['received', 'accepted', 'pickup_scheduled'].includes(app.status);
      if (showLabel && !b.label) {
        const pick = (app!.pickup || p.pickup || 'Pickup scheduled');
        b.label = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.52), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(256, 356, (g, w, h) => {
          g.fillStyle = C.snow; g.fillRect(0, 0, w, h); g.strokeStyle = C.ink; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
          g.fillStyle = C.red; g.fillRect(6, 6, w - 12, 50); g.fillStyle = C.snow; g.font = '700 30px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.fillText('Pickup', w / 2, 42);
          g.fillStyle = C.ink; g.font = '600 26px "Public Sans", sans-serif';
          const words = pick.split(' '); let line = '', y = 110; for (const wd of words) { const tst = line ? `${line} ${wd}` : wd; if (g.measureText(tst).width > w - 40) { g.fillText(line, w / 2, y); y += 38; line = wd; } else line = tst; } g.fillText(line, w / 2, y);
          g.font = '500 24px "Public Sans", sans-serif'; g.fillText('Bring photo ID', w / 2, 318);
        }) }));
        b.label.rotation.set(-Math.PI / 2, 0, -0.08); b.label.position.set(0.3, 0.18 + 0.004, 0.53 + 0.05); b.lid.add(b.label);
      }
      if (b.label) { const m = b.label.material as THREE.MeshBasicMaterial; m.opacity = R ? (showLabel ? 1 : 0) : damp(m.opacity, showLabel ? 1 : 0, 4, dt); }
    }

    // apply box transforms
    let ramDown = 0; this.dropping = 0; this.gateTarget = 0; const bw = new V3();
    const discloseBox = sorted.find((b) => b.bin === 'eligible' && b.s >= 0.999) || null;
    for (const b of sorted) {
      const s = b.s;
      this.journey(s, b, bw);
      if (b.hopFrom && b.hopK < 1) { b.hopK = R ? 1 : Math.min(1, b.hopK + dt / 1.4); const k = ease(b.hopK); bw.lerpVectors(b.hopFrom, b.slot, k); bw.y += Math.sin(k * Math.PI) * 1.6; if (b.hopK >= 1) b.hopFrom = null; }
      const hovered = x.hover === `program:${b.id}`;
      b.lift = R ? (hovered ? 0.18 : 0) : damp(b.lift, hovered ? 0.18 : 0, 12, dt);
      b.g.position.copy(bw); b.g.position.y += b.lift;
      b.g.rotation.z = s > 0.8 && s < 1 ? -Math.sin(((s - 0.8) / 0.2) * Math.PI) * 0.3 : 0;
      ramDown = Math.max(ramDown, Math.max(0, 1 - Math.abs(s - 0.5) / 0.035));
      if (s > 0.001 && s < 0.09) this.dropping = 1;
      if (s > 0.7 && s < 0.92 && b.bin) this.gateTarget = Math.atan2(b.slot.x - 2.95, b.slot.z);
      const sv = b.stampKey ? clamp((s - 0.5) / 0.02) : 0;
      (b.stamp.material as THREE.MeshBasicMaterial).opacity = sv; b.stamp.scale.setScalar(1.25 - 0.25 * sv);
      const p = programs.find((q) => q.id === b.id)!;
      const conflict = b.bin === 'possibly' && !!p.duplicate_rule && s > 0.95;
      b.knotK = R ? (conflict ? 1 : 0) : damp(b.knotK, conflict ? 1 : 0, 6, dt); b.knot.scale.setScalar(Math.max(0.001, b.knotK));
      const closed = b.bin === 'closed' && s > 0.85;
      b.grey = R ? (closed ? 1 : 0) : damp(b.grey, closed ? 1 : 0, 3, dt); b.bodyMat.color.lerpColors(this.kraft, this.grey, b.grey);
      b.fall = R ? (closed ? 1 : 0) : damp(b.fall, closed ? 1 : 0, 3, dt); const rk = ease(b.fall);
      b.ribbon.position.set(rk * 0.15, -rk * 0.05, -rk * 1.2); b.ribbon.rotation.z = (rk * Math.PI) / 2;
      // disclosure: lid of the first eligible box opens
      const open = x.step === 'disclose' && b === discloseBox ? 1 : 0;
      b.lid.rotation.x = R ? -open * 1.85 : damp(b.lid.rotation.x, -open * 1.85, 4, dt);
      // tag turns to camera on hover
      this.tmpQ.copy(b.tagPivot.quaternion); b.tagPivot.lookAt(x.camera.position); this.tq.copy(b.tagPivot.quaternion);
      b.tagPivot.quaternion.copy(this.tmpQ).slerp(hovered ? this.tq : b.tagQ0, R ? 1 : 1 - Math.exp(-dt * 10));
    }
    this.ram.position.y = lerp(2.95, 0.9 + 0.68 + 0.18 + 0.23, ramDown);
    this.gate.rotation.y = R ? this.gateTarget : damp(this.gate.rotation.y, this.gateTarget, 6, dt);
    const moving = sorted.some((b) => Math.abs(b.target - b.s) > 0.001) || demoLoop;
    this.beltTex.offset.x -= moving && !R ? dt * 0.5 : 0;
    this.rollers.forEach((r) => { r.rotation.y = -this.beltTex.offset.x * 4; });

    // bell jar
    const jarWant = anyInNotyet ? 0 : 1;
    this.jarLift = R ? jarWant : damp(this.jarLift, jarWant, 3, dt);
    this.jar.visible = this.jarLift < 0.98; this.jar.position.y = 0.07 + this.jarLift * 2.6; this.jarMat.opacity = 0.32 * (1 - this.jarLift);

    // disclosure slips + drawer lock
    const dOpen = x.step === 'disclose' && discloseBox ? 1 : 0;
    this.discloseK = R ? dOpen : damp(this.discloseK, dOpen, 4, dt);
    if (snap) {
      const h = snap.household; const key = `${h.zip}|${h.ageBands.join(',')}`;
      if (key !== this.slipKey) {
        this.slipKey = key;
        const lines = [[`ZIP ${h.zip || '—'}`], [`${h.ageBands.length} ${h.ageBands.length === 1 ? 'child' : 'children'}`], [`Ages ${h.ageBands.join(', ') || '—'}`]];
        this.slips.forEach((s, i) => { (s.material as THREE.MeshBasicMaterial).map = this.T.labelTex(lines[i], { w: 512, h: 170, size: 60, bg: C.snow }); (s.material as THREE.MeshBasicMaterial).needsUpdate = true; });
      }
    } else if (!this.slipKey) {
      this.slipKey = 'demo';
      [['ZIP only'], ['Household size'], ['Age bands']].forEach((l, i) => { (this.slips[i].material as THREE.MeshBasicMaterial).map = this.T.labelTex(l, { w: 512, h: 170, size: 60, bg: C.snow }); });
    }
    if (discloseBox) {
      const bp = discloseBox.g.position;
      this.slips.forEach((s, i) => {
        (s.material as THREE.MeshBasicMaterial).opacity = clamp(this.discloseK * 1.4 - i * 0.1);
        s.position.set(bp.x + (i - 1) * 0.32, bp.y + 0.86 + 0.25 + this.discloseK * (0.35 + i * 0.36), bp.z + 0.1);
        s.quaternion.copy(x.camera.quaternion); s.visible = this.discloseK > 0.01;
      });
    } else this.slips.forEach((s) => { s.visible = false; });
    this.lock.rotation.z = this.discloseK > 0.05 && !R ? Math.sin(t * 14) * 0.14 * this.discloseK : 0;

    // vault: red = locked/idle, amber = sign-in pending approval, green = approved
    const approvals = snap?.approvals ?? [];
    const pending = approvals.some((a) => a.kind === 'sign_in' && a.status === 'pending');
    const approved = approvals.some((a) => a.kind === 'sign_in' && a.status === 'approved');
    const lampCol = pending ? C.brass : approved ? C.holly : C.red;
    this.vaultLamp.color.set(lampCol); this.vaultLamp.emissive.set(lampCol);
    this.vaultLamp.emissiveIntensity = pending && !R ? 0.8 + Math.max(0, Math.sin(t * 5)) * 1.2 : 0.8;
    if (this.envPlaying) { this.envK = R ? 1 : Math.min(1, this.envK + dt / 2.6); if (this.envK >= 1) { this.envPlaying = false; this.envShown = 8; } }
    this.dial.rotation.z = -(this.envPlaying ? ease(clamp(this.envK / 0.3)) * Math.PI * 2 : 0);
    this.hatch.position.y = 2.05 + (this.envPlaying ? Math.sin(clamp(this.envK / 0.2) * Math.PI) * 0.16 : 0);
    const envVisible = this.envPlaying || this.envShown > 0 || approved;
    this.env.visible = envVisible && (this.envPlaying ? this.envK > 0.05 : true);
    if (this.env.visible) {
      const ek = this.envPlaying ? this.envK : 1;
      if (ek < 0.85) { this.env.position.copy(this.tubePath.getPointAt(clamp(ek / 0.85))); this.env.rotation.set(0, 0, (Math.PI / 2) * (1 - ek)); }
      else { const k = (ek - 0.85) / 0.15; this.env.position.lerpVectors(this.tubePath.getPointAt(1), new V3(9.0, 1.01, 2.85), k); this.env.rotation.set(0, 0.3 * k, 0); }
    }
    this.envShown = Math.max(0, this.envShown - dt);
    const signOn = (this.envPlaying && this.envK > 0.9) || this.envShown > 0 || (approved && x.step === 'approve');
    const em = this.envSign.material as THREE.MeshBasicMaterial; em.opacity = R ? (signOn ? 1 : 0) : damp(em.opacity, signOn ? 1 : 0, 5, dt);
    this.envSign.visible = em.opacity > 0.01; this.envSign.position.set(9.0, 1.55, 2.95); this.envSign.quaternion.copy(x.camera.quaternion);

    // submit: sheet flies into the mailbox, flag up
    if (!this.sheetStart.lengthSq()) this.sheet.getWorldPosition(this.sheetStart);
    if (this.paperPlaying) {
      this.paperK = R ? 1 : Math.min(1, this.paperK + dt / 1.6);
      if (this.sheet.parent !== this.root) this.root.attach(this.sheet);
      this.sheet.position.lerpVectors(this.sheetStart, this.sheetEnd, ease(this.paperK)); this.sheet.position.y += Math.sin(this.paperK * Math.PI) * 0.9;
      this.sheet.rotation.set((-Math.PI / 2) * this.paperK, this.paperK * 1.2, 0); this.sheet.scale.setScalar(1 - this.paperK * 0.5);
      this.sheet.visible = this.paperK < 0.98;
      if (this.paperK >= 1) { this.paperPlaying = false; this.sheetParent.attach(this.sheet); this.sheet.position.set(0, 0.5, -0.2); this.sheet.rotation.set(-0.2, 0, 0); this.sheet.scale.setScalar(1); this.sheet.visible = true; }
    }
    const submitted = (snap?.applications ?? []).some((a) => ['submitted', 'received', 'accepted', 'waitlisted', 'pickup_scheduled'].includes(a.status));
    this.flagK = R ? (submitted ? 1 : 0) : damp(this.flagK, submitted ? 1 : 0, 4, dt); this.flag.rotation.x = (-this.flagK * Math.PI) / 2;

    // Second-Chance bench: lead parcels + adopted wish gifts
    const leadN = Math.min(6, snap?.leads.length ?? (demoLoop ? 2 : 0));
    this.parcels.forEach((p, i) => { p.visible = i < leadN; });
    const goldN = Math.min(6, (snap?.wishes ?? []).filter((w) => w.status === 'adopted' || w.status === 'fulfilled').length);
    this.golds.forEach((g, i) => {
      const vis = i < goldN; if (vis && !g.visible) this.goldPop[i] = R ? 1 : Math.min(this.goldPop[i], 0);
      g.visible = vis; this.goldPop[i] = Math.min(1, this.goldPop[i] + dt / 0.6);
      const k = ease(this.goldPop[i]); g.scale.setScalar(0.95 + 0.05 * k); g.position.y = 0.95 + (1 - k) * 0.4; g.rotation.y = vis && !R ? Math.sin(t * 0.8 + i) * 0.15 : 0;
    });

    // elves
    const states = snap?.elves;
    const elfState = (id: ElfId): ElfState => (states ? states[id]?.state ?? 'idle' : demoLoop ? (['scout', 'match', 'followup'].includes(id) ? 'working' : 'idle') : 'idle');
    for (const id of Object.keys(this.elves) as ElfId[]) {
      const e = this.elves[id], st = elfState(id);
      const active = !R && (st === 'searching' || st === 'working');
      const speed = st === 'working' ? 10 : 3;
      e.arms.forEach((a, k) => {
        let want = -0.15;
        if (id === 'scout' && this.dropping && !R) want = -2.5;
        else if (id === 'application' && active) want = -1.1 + Math.sin(t * 14 + k * Math.PI) * 0.12;
        else if (active) want = -0.4 + Math.sin(t * speed + k * Math.PI) * 0.35;
        else if (st === 'waiting' && k === 1) want = -2.2;
        else if (st === 'done' && k === 1 && !R) want = -2.6 + Math.sin(t * 3) * 0.15;
        a.rotation.x = R ? want : damp(a.rotation.x, want, 8, dt);
      });
      e.g.position.y = e.baseY + (active ? Math.abs(Math.sin(t * 2.2)) * 0.03 : 0);
      e.head.rotation.y = !R && (st === 'searching' || st === 'watching') ? Math.sin(t * (st === 'watching' ? 0.9 : 1.6)) * 0.6 : damp(e.head.rotation.y, 0, 4, dt);
      // waiting: turn toward the viewer with a lantern up
      const faceCam = st === 'waiting' ? 1 : 0; e.turn = R ? faceCam : damp(e.turn, faceCam, 4, dt);
      if (id !== 'followup') { e.g.getWorldPosition(this.tv); const toCam = Math.atan2(x.camera.position.x - this.tv.x, x.camera.position.z - this.tv.z); e.g.rotation.y = lerp(e.baseRotY, toCam, e.turn); }
      e.lantern.visible = st === 'waiting' || st === 'error';
      e.lanternMat.emissive.set(st === 'error' ? C.red : C.brass);
      e.lanternMat.emissiveIntensity = st === 'waiting' && !R ? 1.1 + Math.max(0, Math.sin(t * 4)) * 0.8 : 1.2;
    }
    // crane: watching/working sweeps the bins; late-open alert rolls to "not open yet" and pulses
    const fu = elfState('followup');
    this.alert = Math.max(0, this.alert - dt);
    const tx = this.alert > 0 ? 6.1 : !R && (fu === 'watching' || fu === 'working' || fu === 'searching') ? 3.4 + 2.7 * Math.sin(t * 0.32) : 3.6;
    this.trolley.position.x = R ? tx : damp(this.trolley.position.x, tx, 2.5, dt);
    this.lamp.intensity = (fu === 'idle' ? 2 : 6) + (this.alert > 0 && !R ? Math.max(0, Math.sin(t * 6)) * 6 : 0);

    // snow + dust (frozen under reduced motion)
    if (!R) {
      this.gust = Math.max(0, this.gust - dt * 0.6);
      const sp = this.snowGeo.attributes.position.array as Float32Array, wind = Math.sin(t * 0.3) * 0.25 + 0.15 + this.gust * 2.5;
      for (let i = 0; i < sp.length / 3; i++) { sp[i * 3 + 1] -= this.snowV[i] * dt * 0.85; sp[i * 3] += (Math.sin(t * 0.7 + i) * 0.12 + wind) * dt; if (sp[i * 3 + 1] < 0 || sp[i * 3] > -0.5) { sp[i * 3 + 1] = 8; sp[i * 3] = -11 + this.rnd() * 10; } }
      this.snowGeo.attributes.position.needsUpdate = true;
      const dp = this.dustGeo.attributes.position.array as Float32Array, boost = 1 + this.gust * 12;
      for (let i = 0; i < dp.length / 3; i++) { dp[i * 3 + 1] += Math.sin(t * 0.4 + i) * dt * 0.05 * boost; dp[i * 3] += Math.cos(t * 0.3 + i * 1.7) * dt * 0.04 * boost; }
      this.dustGeo.attributes.position.needsUpdate = true;
    }

    this.updateCamera(dt, x);
  }

  private focusTarget(f: Focus, outPos: THREE.Vector3, outTgt: THREE.Vector3) {
    if (!f) return false;
    let o: THREE.Object3D | null = null;
    if (f.kind === 'program') { const b = this.boxes.get(f.id); if (b) { const wp = b.g.position; outTgt.set(wp.x, wp.y + 0.5, wp.z); outPos.set(wp.x + 1.2, wp.y + 2.4, wp.z + 4.6); return true; } return false; }
    if (f.kind === 'elf') o = this.elves[f.id]?.g ?? null;
    if (f.kind === 'vault') o = this.vault;
    if (f.kind === 'drawer') o = this.desk;
    if (!o) return false;
    o.getWorldPosition(this.tv); outTgt.set(this.tv.x, this.tv.y + 0.8, this.tv.z); outPos.set(this.tv.x + 1.4, this.tv.y + 2.6, this.tv.z + 5.4); return true;
  }

  private updateCamera(dt: number, x: FrameCtx) {
    const cam = x.camera, R = x.reduced;
    const dPos = new V3(), dTgt = new V3();
    if (!this.focusTarget(x.focus, dPos, dTgt)) { const v = STEP_VIEWS[x.step] ?? STEP_VIEWS.hero; dPos.set(v[0][0], v[0][1], v[0][2]); dTgt.set(v[1][0], v[1][1], v[1][2]); }
    if (!this.introDone) {
      this.intro = Math.min(1, this.intro + dt / 3.2); const k = ease(this.intro);
      this.curPos.lerpVectors(new V3(-6, 3.5, -1.2), dPos, k); this.curTgt.lerpVectors(new V3(-6, 3.3, -7), dTgt, k);
      if (this.intro >= 1) this.introDone = true;
    } else if (R) { this.curPos.copy(dPos); this.curTgt.copy(dTgt); }
    else {
      this.curPos.set(damp(this.curPos.x, dPos.x, 3.2, dt), damp(this.curPos.y, dPos.y, 3.2, dt), damp(this.curPos.z, dPos.z, 3.2, dt));
      this.curTgt.set(damp(this.curTgt.x, dTgt.x, 3.6, dt), damp(this.curTgt.y, dTgt.y, 3.6, dt), damp(this.curTgt.z, dTgt.z, 3.6, dt));
    }
    cam.position.copy(this.curPos); cam.lookAt(this.curTgt);
    // keep the machine clear of the left-hand text plates; shift left when the right-hand drawer is open
    const w = x.width, h = x.height;
    const want = w > 900 ? (x.focus ? -0.13 : 0.16) : 0;
    this.viewOff = R ? want : damp(this.viewOff, want, 4, dt);
    if (w > 900 || Math.abs(this.viewOff) > 0.001) cam.setViewOffset(w, h, -w * this.viewOff, 0, w, h); else cam.clearViewOffset();
  }

  /** Called once after the camera exists so the first frame starts in the right place. */
  skipIntro() { this.intro = 1; this.introDone = true; }
}
