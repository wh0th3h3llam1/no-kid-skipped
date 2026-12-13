// @ts-nocheck
// The snow globe: scene geometry ported from mockups/01-snow-globe, now driven by live program data.
// Each house is one program: lit and open, dark and boarded, scaffolded (not open yet), or tied shut (doesn't fit, or the Privacy Guardian stopped it).
import * as THREE from 'three';

const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = (n) => new THREE.Color(tok(n));
const SLOTS = [[0.8, 0.6], [-0.95, 0.4], [-0.35, -0.95], [0.95, -0.5], [-0.12, 1.08], [0.42, -1.05], [-1.0, -0.42], [1.14, 0.06]];
const ROOFS = ['--cranberry', '--pine', '--walnut'];
const DECOR = [['', 'open'], ['', 'closed'], ['', 'tied'], ['', 'soon']];
const deg = Math.PI / 180;
// Camera per story step. x shifts the globe away from the text plate on wide screens.
const POSES = {
  hero: { az: 28, y: 5.0, d: 13.2, t: [0, 2.3, 0] }, find: { az: -18, y: 3.9, d: 8.6, t: [0, 1.7, 0] }, check: { az: 62, y: 7.2, d: 8.2, t: [0, 1.4, 0] },
  match: { az: 20, y: 3.6, d: 7.6, t: [0, 1.6, 0] }, disclose: { az: 160, y: 3.6, d: 9.4, t: [0, 2.2, 0] }, approve: { az: 0, y: -0.1, d: 6, t: [0, -0.45, 0] },
  watch: { az: -48, y: 3.5, d: 6.6, t: [0, 2.0, 0] }, second: { az: 90, y: 5.5, d: 13, t: [0, 2.3, 0] }, pickup: { az: 53, y: 2.4, d: 6, t: [0.4, 1.5, 0.3] },
};
const RIGHT_PLATE = new Set(['find', 'disclose', 'watch']);

export function houseState(s, p) {
  const v = s.verdicts[p.id]?.verdict;
  if (p.guard?.level === 'blocked') return 'tied';
  if (p.status === 'closed') return 'closed';
  if (p.status === 'not_open_yet') return 'soon';
  if (v === 'not_eligible') return 'tied';
  return v === 'eligible' ? 'open' : 'maybe';
}

export function createGlobe(renderer, reducedAtStart) {
  const scene = new THREE.Group();
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { top: { value: C('--night') }, warm: { value: C('--candle') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 warm; varying vec3 vP; void main(){ float h = vP.y; vec3 c = top * 0.6 + warm * 0.10 * smoothstep(0.1, -0.4, h); gl_FragColor = vec4(c, 1.0); }'
  })));
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.35), new THREE.MeshBasicMaterial({ color: 0xffe6c2 }));
  strip.position.set(0, 3.2, -9); strip.lookAt(0, 0, 0); envScene.add(strip);
  const candle = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
  candle.position.set(-6, 1.5, 5); envScene.add(candle);
  const pm = new THREE.PMREMGenerator(renderer); const envTex = pm.fromScene(envScene, 0.02).texture; pm.dispose();
  /* lights */
  scene.add(new THREE.HemisphereLight(0x8fa6bf, 0x1a120c, 0.55));
  const moon = new THREE.DirectionalLight(0xc4d4e8, 1.5);
  moon.position.set(-6, 12, 7); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -5, right: 5, top: 7, bottom: -3, near: 1, far: 30 });
  moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.02;
  scene.add(moon);
  const fire = new THREE.PointLight(C('--candle'), 60, 30, 2); fire.position.set(6, 0.5, 7); scene.add(fire);

  /* shared materials */
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  const snowMat = M(C('--snow'), { roughness: 0.95 });
  const brassMat = M(C('--brass'), { metalness: 1, roughness: 0.32 });
  const pineMat = M(C('--pine'), { roughness: 0.9 });
  const ribbonMat = M(C('--cranberry'), { roughness: 0.35 });
  const timberMat = M(0x8a6a45, { roughness: 0.85 });
  const darkMat = M(0x1b1510, { roughness: 0.7 });

  /* sprite for snow and bokeh */
  const spr = document.createElement('canvas'); spr.width = spr.height = 64;
  const sg = spr.getContext('2d'); const grad = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = grad; sg.fillRect(0, 0, 64, 64);
  const sprite = new THREE.CanvasTexture(spr);

  /* table */
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M(C('--table'), { roughness: 0.55 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -1.4; table.receiveShadow = true; scene.add(table);

  /* the globe */
  const world = new THREE.Group(); scene.add(world);
  const base = new THREE.Mesh(
    new THREE.LatheGeometry([[0, -1.4], [2.5, -1.4], [2.56, -1.33], [2.5, -1.24], [2.24, -0.95], [2.3, -0.62], [2.36, -0.52], [2.12, -0.22], [1.97, 0.3], [1.9, 0.6], [0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), 128),
    new THREE.MeshPhysicalMaterial({ color: C('--walnut'), roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 }));
  base.castShadow = true; base.receiveShadow = true; world.add(base);
  [[-0.54, 2.34, 0.05], [0.6, 1.88, 0.045], [-1.3, 2.53, 0.03]].forEach(([y, r, t]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 12, 128), brassMat); ring.rotation.x = Math.PI / 2; ring.position.y = y; world.add(ring);
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(3, 96, 64, 0, Math.PI * 2, 0, 2.5),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.25, roughness: 0.03, ior: 1.3, metalness: 0, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false }));
  glass.position.y = 3; world.add(glass);

  /* hill */
  const HR = 1.78, HH = 0.85;
  const hillY = (x, z) => 0.6 + HH * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (HR * HR)));
  const hill = new THREE.Mesh(new THREE.SphereGeometry(HR, 72, 28, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
  hill.scale.y = HH / HR; hill.position.y = 0.6; hill.receiveShadow = true; world.add(hill);

  /* pine trees */
  [[0.4, 1.5], [1.2, 1.38], [1.7, 1.5], [2.35, 1.42], [2.9, 1.55], [3.5, 1.4], [4.1, 1.52], [4.6, 1.36], [5.25, 1.5], [5.8, 1.42]].forEach(([a, r], i) => {
    const x = Math.sin(a) * r, z = Math.cos(a) * r, y = hillY(x, z);
    const s = 0.8 + (i % 3) * 0.18;
    const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.11 * s, 0.32 * s, 8), pineMat); t1.position.set(x, y + 0.14 * s, z);
    const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.075 * s, 0.22 * s, 8), pineMat); t2.position.set(x, y + 0.3 * s, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.04 * s, 0.07 * s, 8), snowMat); cap.position.set(x, y + 0.39 * s, z);
    [t1, t2, cap].forEach((m) => { m.castShadow = true; world.add(m); });
  });

  /* houses, rebuilt only when a program's state changes */
  const winGeo = new THREE.PlaneGeometry(0.07, 0.085);
  const houses = new Map(); // id -> { key, h }
  function house(id, slot, state) {
    const [x, z] = SLOTS[slot]; const g = new THREE.Group(); g.userData.pick = id ? `program:${id}` : null;
    const w = 0.42, d = 0.36, h = 0.31 + (slot % 3) * 0.035, lit = state === 'open' ? 1.8 : state === 'maybe' ? 0.7 : state === 'tied' ? 0.35 : 0;
    const wallMat = M(state === 'closed' ? 0x9aa3ab : state === 'soon' ? 0xc7b394 : 0xe9dcc4, { roughness: 0.85, emissive: C('--candle'), emissiveIntensity: 0 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h + 0.2, d), wallMat); body.position.y = (h - 0.2) / 2;
    const rr = (w / Math.SQRT2) * 1.18, rh = h * 0.78;
    const rg = new THREE.ConeGeometry(rr, rh, 4); rg.rotateY(Math.PI / 4);
    const roofM = new THREE.Mesh(rg, M(state === 'closed' ? 0x3a4651 : C(ROOFS[slot % 3]), { roughness: 0.7 })); roofM.scale.set(1, 1, d / w); roofM.position.y = h + rh / 2;
    const sgeo = new THREE.ConeGeometry(rr * 0.78, rh * 0.78, 4); sgeo.rotateY(Math.PI / 4);
    const cap = new THREE.Mesh(sgeo, snowMat); cap.scale.set(1.04, 1, (d / w) * 1.04); cap.position.y = h + rh - (rh * 0.78) / 2 + 0.012;
    const winMat = new THREE.MeshStandardMaterial({ color: 0x241a12, emissive: C('--candle'), emissiveIntensity: lit, roughness: 0.4 });
    for (const px of [-w * 0.29, w * 0.29]) { const wn = new THREE.Mesh(winGeo, winMat); wn.position.set(px, h * 0.56, d / 2 + 0.002); g.add(wn); }
    for (const sx of [-1, 1]) { const wn = new THREE.Mesh(winGeo, winMat); wn.position.set(sx * (w / 2 + 0.002), h * 0.56, 0); wn.rotation.y = sx * Math.PI / 2; g.add(wn); }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.16), new THREE.MeshStandardMaterial({ color: 0x241a12, emissive: C('--candle'), emissiveIntensity: lit * 0.8 })); glow.position.set(0, 0.08, d / 2 + 0.001);
    const pivot = new THREE.Group(); pivot.position.set(-0.05, 0.08, d / 2 + 0.008); if (state === 'open') pivot.rotation.y = -1.15;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.014), M(0x5a2a1c, { roughness: 0.6 })); door.position.x = 0.05; pivot.add(door);
    [body, roofM, cap, door].forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
    g.add(body, roofM, cap, glow, pivot);
    const front = d / 2 + 0.02;
    if (state === 'open') {
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 8, 24), pineMat); wreath.position.set(0, h * 0.86, front); g.add(wreath);
      const light = new THREE.PointLight(C('--candle'), 0.9, 1.6, 2); light.position.set(0, 0.12, d / 2 + 0.16); g.add(light);
    } else if (state === 'closed') {
      for (const r of [0.6, -0.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.012), timberMat); b.position.set(0, 0.08, front); b.rotation.z = r; g.add(b); }
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), snowMat); pile.scale.set(1.3, 0.42, 0.8); pile.position.set(0.02, 0, d / 2 + 0.06); g.add(pile);
    } else if (state === 'tied') {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.055, h + 0.21, d + 0.012), ribbonMat), b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, h + 0.21, 0.055), ribbonMat); a.position.y = b.position.y = (h - 0.2) / 2 + 0.005;
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 24), M(C('--cranberry-deep'), { roughness: 0.3 })); seal.rotation.x = Math.PI / 2; seal.position.set(0, 0.22, front); g.add(a, b, seal);
    } else if (state === 'soon') {
      const sw = w / 2 + 0.05, sd = d / 2 + 0.05, bar = (sx, sy, sz, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), timberMat); b.position.set(px, py, pz); b.castShadow = true; g.add(b); };
      for (const px of [-sw, sw]) for (const pz of [-sd, sd]) bar(0.018, 0.62, 0.018, px, 0.18, pz);
      for (const py of [0.12, 0.3]) { for (const pz of [-sd, sd]) bar(sw * 2, 0.016, 0.016, 0, py, pz); for (const px of [-sw, sw]) bar(0.016, 0.016, sd * 2, px, py, 0); }
      bar(sw * 2, 0.012, 0.07, 0, 0.31, sd);
    }
    g.position.set(x, hillY(x, z) - 0.03, z); g.rotation.y = Math.atan2(x, z); reflect(g); world.add(g);
    const dir = new THREE.Vector3(x, 0, z).normalize();
    return { g, wallMat, dir, door: new THREE.Vector3(x, 0, z).addScaledVector(dir, d / 2 + 0.15) };
  }
  const drop = (g) => { world.remove(g); g.traverse((o) => { if (o.geometry && o.geometry !== winGeo) o.geometry.dispose(); if (o.material && ![snowMat, pineMat, ribbonMat, timberMat].includes(o.material)) o.material.dispose(); }); };
  function reflect(root) { root.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial) { o.material.envMap = envTex; if (o !== glass) o.material.envMapIntensity = o.material.metalness > 0.5 ? 0.9 : 0.22; } }); }
  function syncHouses(snap) {
    const list = snap?.programs?.length ? [...snap.programs].sort((a, b) => Number(b.id === 'bayview') - Number(a.id === 'bayview')).slice(0, SLOTS.length) : null;
    const want = list ? list.map((p, i) => [p.id, i, houseState(snap, p)]) : DECOR.map(([, st], i) => [`~${i}`, i, st]);
    const ids = new Set(want.map((w) => w[0]));
    for (const [id, e] of houses) if (!ids.has(id)) { drop(e.h.g); houses.delete(id); }
    for (const [id, slot, st] of want) { const key = `${slot}:${st}`, cur = houses.get(id); if (cur?.key === key) continue; if (cur) drop(cur.h.g); houses.set(id, { key, h: house(id[0] === '~' ? null : id, slot, st) }); }
  }

  /* clock tower in the middle */
  const tower = new THREE.Group(); const ty = hillY(0, 0) - 0.05; tower.position.set(0, ty, 0); world.add(tower);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.8, 0.24), M(0xcdbfa6)); tb.position.y = 0.4; tb.castShadow = true;
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.34), M(0x6b5236)); plat.position.y = 0.82; plat.castShadow = true;
  const cc = document.createElement('canvas'); cc.width = cc.height = 256; const cx = cc.getContext('2d');
  cx.fillStyle = tok('--snow'); cx.beginPath(); cx.arc(128, 128, 120, 0, 7); cx.fill();
  cx.strokeStyle = tok('--ink'); cx.lineWidth = 10; cx.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cx.lineWidth = 8; cx.beginPath(); cx.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); cx.lineTo(128 + Math.sin(a) * 108, 128 - Math.cos(a) * 108); cx.stroke(); }
  cx.lineWidth = 12; cx.beginPath(); cx.moveTo(128, 128); cx.lineTo(128, 52); cx.stroke(); cx.beginPath(); cx.moveTo(128, 128); cx.lineTo(186, 150); cx.stroke();
  const clockTex = new THREE.CanvasTexture(cc); clockTex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.6, emissive: C('--candle'), emissiveIntensity: 0.12, emissiveMap: clockTex });
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), faceMat); const a = (i * Math.PI) / 2; f.position.set(Math.sin(a) * 0.122, 0.6, Math.cos(a) * 0.122); f.rotation.y = a; tower.add(f); }
  tower.add(tb, plat);

  const skin = M(0xe3bf9b, { roughness: 0.7 });
  function makeElf(color) {
    const e = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.07, 4, 12), M(color, { roughness: 0.75 })); body.position.y = 0.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), skin); head.position.y = 0.175;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 14), M(color, { roughness: 0.75 })); hat.position.set(0, 0.24, -0.008); hat.rotation.x = -0.25;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), snowMat); pom.position.set(0, 0.288, -0.021);
    [body, head, hat, pom].forEach((m) => { m.castShadow = true; e.add(m); });
    e.scale.setScalar(0.72); world.add(e); return e;
  }
  const scout = makeElf(C('--pine-ink')), match = makeElf(C('--brass')), form = makeElf(C('--cranberry')), watcher = makeElf(C('--elf-blue')), keeper = makeElf(C('--walnut'));
  for (const [e, id] of [[scout, 'scout'], [match, 'match'], [form, 'application'], [watcher, 'followup'], [keeper, 'secondchance']]) e.userData.pick = `elf:${id}`;
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0x2a2116, emissive: C('--candle'), emissiveIntensity: 2.2 });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), lanternMat); lantern.position.set(0.07, 0.11, 0.04); scout.add(lantern);
  const lanternLight = new THREE.PointLight(C('--candle'), 0.35, 0.9, 2); lantern.add(lanternLight);
  const scoutSpot = new THREE.SpotLight(C('--candle'), 3, 3.2, 0.32, 0.7, 2); world.add(scoutSpot, scoutSpot.target);
  const ring = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const r = 0.55 + Math.sin(i * 2.3) * 0.05; ring.push(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r)); }
  const scoutPath = new THREE.CatmullRomCurve3(ring, true);
  const stand = (e, x, z) => { e.position.set(x, hillY(x, z), z); e.rotation.y = Math.atan2(x, z); };
  stand(match, 0.28, 0.42); stand(keeper, 0.5, 1.32);
  watcher.position.set(0, ty + 0.84, 0); watcher.scale.setScalar(0.8);
  /* watch beam */
  const beam = new THREE.Group(); beam.position.set(0, ty + 0.98, 0); world.add(beam);
  const cone = new THREE.ConeGeometry(0.26, 1.5, 32, 1, true); cone.rotateX(-Math.PI / 2); cone.translate(0, 0, 0.75);

  // Volumetric-looking beam: bright at the lamp, fades along its length and toward its silhouette.
  function makeBeamMat(color, opacity) {
    const m = new THREE.RawShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: `precision highp float;
        uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform mat3 normalMatrix;
        attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
        varying float vAlong; varying float vRim;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 n = normalize(normalMatrix * normal); vec3 v = normalize(-mv.xyz);
          vAlong = uv.y; vRim = abs(dot(n, v)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `precision highp float;
        uniform vec3 uColor; uniform float uOpacity; varying float vAlong; varying float vRim;
        void main(){ float a = pow(vAlong, 1.6) * pow(vRim, 1.8) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`
    });
    Object.defineProperty(m, 'opacity', { get: () => m.uniforms.uOpacity.value, set: (v) => { if (m.uniforms) m.uniforms.uOpacity.value = v; } });
    return m;
  }
  const beamMat = makeBeamMat(C('--candle'), 0.55);
  const beamMesh = new THREE.Mesh(cone, beamMat); beamMesh.rotation.x = 0.42; beam.add(beamMesh);
  const watchSpot = new THREE.SpotLight(C('--candle'), 2.2, 2.4, 0.2, 0.6, 2); watchSpot.position.set(0, 0, 0); beam.add(watchSpot);
  const wst = new THREE.Object3D(); wst.position.set(0, -0.62, 1.4); beam.add(wst); watchSpot.target = wst;
  /* vault lockbox in the base */
  const vault = new THREE.Group(); vault.position.set(0, -0.78, 2.2); world.add(vault);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.5, 0.16), brassMat); box.castShadow = true; vault.add(box);
  const inset = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.38, 0.02), M(0x6e5226, { metalness: 0.9, roughness: 0.45 })); inset.position.z = 0.08; vault.add(inset);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.016, 0.01), darkMat); slot.position.set(0, 0.12, 0.092); vault.add(slot);
  const kh = new THREE.Shape(); kh.absarc(0, 0.012, 0.022, 0, Math.PI * 2, false);
  const kh2 = new THREE.Shape(); kh2.moveTo(-0.012, 0); kh2.lineTo(0.012, 0); kh2.lineTo(0.02, -0.05); kh2.lineTo(-0.02, -0.05); kh2.closePath();
  const keyholeMat = new THREE.MeshStandardMaterial({ color: 0x140e06, emissive: C('--candle'), emissiveIntensity: 0.7 });
  const keyhole = new THREE.Mesh(new THREE.ShapeGeometry([kh, kh2]), keyholeMat); keyhole.position.set(0, -0.04, 0.0915); vault.add(keyhole);
  const key = new THREE.Group(); key.position.set(0, -0.03, 0.092); vault.add(key);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 10), brassMat); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.04;
  const keyBow = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 10, 24), brassMat); keyBow.rotation.y = Math.PI / 2; keyBow.position.z = 0.1;
  key.add(shaft, keyBow);
  /* the login card */
  const kc = document.createElement('canvas'); kc.width = 512; kc.height = 320; const k2 = kc.getContext('2d');
  k2.fillStyle = tok('--snow'); k2.fillRect(0, 0, 512, 320);
  k2.fillStyle = tok('--cranberry'); k2.fillRect(0, 0, 512, 18);
  k2.fillStyle = tok('--ink'); k2.font = '600 44px "Hanken Grotesk", sans-serif'; k2.fillText('Bayview portal', 32, 92);
  k2.font = '500 32px "Hanken Grotesk", sans-serif'; k2.fillStyle = tok('--ink-soft');
  k2.fillText('Login filled by 1Password', 32, 150); k2.fillText('Password: hidden', 32, 206); k2.fillText('One-time code: hidden', 32, 258);
  const cardTex = new THREE.CanvasTexture(kc); cardTex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.21, 0.006), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.6 }));
  const CARD_HOME = new THREE.Vector3(0, -0.66, 2.17); card.position.copy(CARD_HOME); card.visible = false; world.add(card);
  vault.userData.pick = 'vault'; tower.userData.pick = 'elf:followup';
  /* snow inside the globe */
  const IN = 900, GC = new THREE.Vector3(0, 3, 0);
  const inPos = new Float32Array(IN * 3), inVel = new Float32Array(IN * 3), inFall = new Float32Array(IN);
  const respawn = (i, top) => {
    let x, y, z;
    do { x = (Math.random() * 2 - 1) * 2.7; y = top ? 3 + Math.random() * 2.6 : 0.6 + Math.random() * 5.2; z = (Math.random() * 2 - 1) * 2.7; }
    while ((x * x + (y - 3) ** 2 + z * z) > 2.72 * 2.72 || y < hillY(x, z) + 0.02);
    inPos[i * 3] = x; inPos[i * 3 + 1] = y; inPos[i * 3 + 2] = z;
  };
  for (let i = 0; i < IN; i++) { respawn(i, false); inFall[i] = 0.08 + Math.random() * 0.16; }
  const inGeo = new THREE.BufferGeometry(); inGeo.setAttribute('position', new THREE.BufferAttribute(inPos, 3));
  const inSnow = new THREE.Points(inGeo, new THREE.PointsMaterial({ color: C('--snow'), size: 0.055, map: sprite, transparent: true, depthWrite: false, fog: false }));
  world.add(inSnow);
  let swirl = 0;

  /* snow in the room + distant window bokeh */
  const OUT = 2600; const outPos = new Float32Array(OUT * 3), outSp = new Float32Array(OUT), outPh = new Float32Array(OUT);
  for (let i = 0; i < OUT; i++) { outPos[i * 3] = (Math.random() * 2 - 1) * 28; outPos[i * 3 + 1] = -1.4 + Math.random() * 22; outPos[i * 3 + 2] = -30 + Math.random() * 44; outSp[i] = 0.4 + Math.random() * 0.9; outPh[i] = Math.random() * 6.28; }
  const outGeo = new THREE.BufferGeometry(); outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  const outSnow = new THREE.Points(outGeo, new THREE.PointsMaterial({ color: 0xdfe6ee, size: 0.09, map: sprite, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(outSnow);
  const BK = 70, bkPos = new Float32Array(BK * 3);
  for (let i = 0; i < BK; i++) { bkPos[i * 3] = (Math.random() * 2 - 1) * 34; bkPos[i * 3 + 1] = -0.5 + Math.random() * 9; bkPos[i * 3 + 2] = -42 + Math.random() * 16; }
  const bkGeo = new THREE.BufferGeometry(); bkGeo.setAttribute('position', new THREE.BufferAttribute(bkPos, 3));
  scene.add(new THREE.Points(bkGeo, new THREE.PointsMaterial({ color: C('--candle'), size: 1.5, map: sprite, transparent: true, opacity: 0.22, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));

  reflect(scene);

  /* interaction */
  let rot = 0, rotTarget = 0, time = 0, view = -0.17, hero = reducedAtStart ? 1 : 0, cardT = -1, lastSnap = 0, beamAim = null, beamHold = 0;
  const camPos = new THREE.Vector3(0, 22, 12), look = new THREE.Vector3(0, 1.6, 0), want = new THREE.Vector3(), tgt = new THREE.Vector3(), v3 = new THREE.Vector3();
  const UP = THREE.Object3D.DEFAULT_UP;
  let first = true;

  return {
    root: scene, background: C('--night'), fog: new THREE.FogExp2(C('--night'), 0.028),
    drag(dx) { rotTarget += dx * 0.006; },
    shake() { swirl = 1; },
    cue(c) {
      if (c.kind === 'shake') swirl = 1;
      if (c.kind === 'stamp') swirl = Math.max(swirl, 0.25);
      if (c.kind === 'envelope' || c.kind === 'submit') cardT = 0;
      if (c.kind === 'late-open') { const h = houses.get('bayview-late')?.h; if (h) { beamAim = Math.atan2(h.dir.x, h.dir.z); beamHold = 5; } }
    },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } }); envTex.dispose(); },
    update(dt, { snap, step, focus, reduced, hover, camera, mode, width, height }) {
      time += dt; const still = reduced;
      if (snap !== lastSnap) { lastSnap = snap; syncHouses(snap); }
      rot += (rotTarget - rot) * (still ? 1 : 1 - Math.exp(-dt * 7)); world.rotation.y = rot;

      /* camera */
      const pose = POSES[step] ?? POSES.hero; const fh = focus?.kind === 'program' ? houses.get(focus.id)?.h : null;
      if (fh) {
        tgt.copy(fh.g.position); tgt.y += 0.22; want.copy(tgt).addScaledVector(fh.dir, 3.4); want.y += 1.1; tgt.applyAxisAngle(UP, rot); want.applyAxisAngle(UP, rot);
      } else {
        const p = focus?.kind === 'vault' ? POSES.approve : pose; const far = width < 900 ? 1.35 : 1;
        tgt.set(...p.t); const a = p.az * deg; want.set(tgt.x + Math.sin(a) * p.d * far, p.y, tgt.z + Math.cos(a) * p.d * far);
      }
      const speed = hero < 1 ? 1.6 : 4; hero = Math.min(1, hero + dt / 3); const k = still ? 1 : 1 - Math.exp(-dt * speed);
      camPos.lerp(want, k); look.lerp(tgt, k); camera.position.copy(camPos); camera.lookAt(look);
      const wide = width >= 980; const wx = !wide ? 0 : focus ? 0.16 : mode === 'landing' ? (RIGHT_PLATE.has(step) ? 0.17 : -0.17) : -0.085;
      view = first || still ? wx : view + (wx - view) * (1 - Math.exp(-dt * 4)); first = false;
      camera.fov = 32; camera.setViewOffset(width, height, view * width, !wide && mode === 'landing' && step === 'hero' ? height * 0.22 : 0, width, height);

      /* elves */
      const home = houses.get('bayview')?.h ?? [...houses.values()][0]?.h;
      if (home) { form.position.set(home.door.x, hillY(home.door.x, home.door.z), home.door.z); form.rotation.y = Math.atan2(home.dir.x, home.dir.z) + Math.PI; }
      const st = still ? 0.12 : (time * 0.035) % 1, p = scoutPath.getPointAt(st), q = scoutPath.getPointAt((st + 0.01) % 1);
      scout.position.set(p.x, hillY(p.x, p.z) + (still ? 0 : Math.abs(Math.sin(time * 9)) * 0.006), p.z); scout.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
      lantern.getWorldPosition(v3); world.worldToLocal(v3); scoutSpot.position.copy(v3);
      let best = null, bd = 9; for (const { h } of houses.values()) { const dd = h.g.position.distanceToSquared(scout.position); if (dd < bd) { bd = dd; best = h; } }
      if (best) scoutSpot.target.position.copy(best.g.position).setY(best.g.position.y + 0.15);
      scoutSpot.intensity = snap?.elves?.scout?.state === 'searching' || step === 'find' ? 5 : 2.6;
      if (beamHold > 0) { beamHold -= dt; if (beamHold <= 0) beamAim = null; }
      if (!still) beam.rotation.y += beamAim === null ? dt * 0.45 : Math.atan2(Math.sin(beamAim - beam.rotation.y), Math.cos(beamAim - beam.rotation.y)) * (1 - Math.exp(-dt * 2.5));
      else if (beamAim !== null) beam.rotation.y = beamAim;
      watcher.rotation.y = beam.rotation.y; beamMat.opacity = step === 'watch' ? 0.95 : 0.5;

      /* hover */
      for (const [id, { h }] of houses) { const on = hover === `program:${id}`; h.wallMat.emissiveIntensity = on ? 0.16 : 0; const s = h.g.scale.x + ((on ? 1.07 : 1) - h.g.scale.x) * (still ? 1 : 1 - Math.exp(-dt * 12)); h.g.scale.setScalar(s); }

      /* the 1Password login card leaves the lockbox when the form is approved */
      if (cardT >= 0) {
        cardT += dt; const t = still ? 3 : cardT, up = Math.min(1, t / 0.9), e = 1 - Math.pow(1 - up, 3);
        card.visible = cardT < 4; card.position.set(0, -0.66 + e * 0.85, 2.17 + e * 0.35); keyholeMat.emissiveIntensity = cardT < 4 ? 3 : 0.7; key.rotation.z = cardT < 4 ? -Math.PI / 2 * e : 0; if (cardT >= 4) cardT = -1;
      }
    /* inner snow: settles, swirls when shaken */
    if (!still) {
      swirl *= Math.exp(-dt * 0.55);
      for (let i = 0; i < IN; i++) {
        const ix = i * 3; let x = inPos[ix], y = inPos[ix + 1], z = inPos[ix + 2];
        const rx = x, rz = z, rr = Math.hypot(rx, rz) + 0.001;
        const tx = (-rz / rr) * swirl * 2.2 + Math.sin(time * 0.7 + i) * 0.04;
        const tz = (rx / rr) * swirl * 2.2 + Math.cos(time * 0.6 + i * 1.3) * 0.04;
        const ty2 = -inFall[i] + swirl * (Math.sin(i * 12.9898 + time * 2) * 1.6 + 0.4);
        const e = 1 - Math.exp(-dt * 2.4);
        inVel[ix] += (tx - inVel[ix]) * e; inVel[ix + 1] += (ty2 - inVel[ix + 1]) * e; inVel[ix + 2] += (tz - inVel[ix + 2]) * e;
        x += inVel[ix] * dt; y += inVel[ix + 1] * dt; z += inVel[ix + 2] * dt;
        const dx = x, dy = y - 3, dz = z, dist = Math.hypot(dx, dy, dz);
        if (dist > 2.78) { const s = 2.76 / dist; x = dx * s; y = 3 + dy * s; z = dz * s; inVel[ix] *= -0.3; inVel[ix + 2] *= -0.3; }
        const floor = hillY(x, z) + 0.015;
        if (y < floor || y < 0.62) { if (swirl < 0.08) { respawn(i, true); continue; } y = Math.max(floor, 0.62); inVel[ix + 1] = Math.abs(inVel[ix + 1]) * 0.4; }
        inPos[ix] = x; inPos[ix + 1] = y; inPos[ix + 2] = z;
      }
      inGeo.attributes.position.needsUpdate = true;
      for (let i = 0; i < OUT; i++) {
        const ix = i * 3;
        outPos[ix + 1] -= outSp[i] * dt; outPos[ix] += (Math.sin(time * 0.4 + outPh[i]) * 0.25 + 0.18) * dt;
        if (outPos[ix + 1] < -1.4) { outPos[ix + 1] = 20; outPos[ix] = (Math.random() * 2 - 1) * 28; }
        if (outPos[ix] > 28) outPos[ix] = -28;
      }
      outGeo.attributes.position.needsUpdate = true;
    }

    },
  };
}
