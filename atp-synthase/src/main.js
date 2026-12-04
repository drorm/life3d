import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import structure from './data/5ara.json';

// Building the scene below blocks for a few seconds. Let the browser paint the loading
// overlay from index.html first: rAF runs just before a paint, the timeout just after it.
await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

// Units: 1 scene unit ≈ 1 nm. Matrix is above the membrane (y > 0), intermembrane space below.
// Angles around the vertical axis use the direction (cos a, 0, -sin a), which matches
// how Object3D.rotation.y turns things, so a point at angle a on the rotor sits at a + rotor angle.

const C_SUBUNITS = 8; // c-ring size in mammals: 8 protons per turn, 3 ATP per turn
const STEP = (Math.PI * 2) / C_SUBUNITS;
const THIRD = (Math.PI * 2) / 3;
const MAX_STEP_RATE = 8; // rotor steps per second at full gradient (1 turn/s)
const MAX_PROTONS = 120;
const N_NUCLEOTIDES = 24;
const ATP_LIFETIME = 5; // seconds before a released ATP is "spent" elsewhere and becomes ADP + Pi

const COLORS = {
  heads: 0xe6d3b3, tails: 0xb89a6a,
  ring: 0x4f9fd8, gamma: 0xe9e4da, alpha: 0x5fa89a, stator: 0xd0975f,
  beta: { O: new THREE.Color(0xc8d3df), L: new THREE.Color(0xb49ae8), T: new THREE.Color(0xc2408f) },
  proton: 0xff3d3d, adenosine: 0x4f86f7, phosphate: 0xffb020,
};

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.className = 'labels';
document.body.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020);
scene.fog = new THREE.Fog(0x0b1020, 40, 85);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(12, 8, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 6, 0);
controls.enableDamping = true;
controls.maxDistance = 70;
controls.minDistance = 8;

scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2238, 1.4));
const sun = new THREE.DirectionalLight(0xfff4e6, 1.8);
sun.position.set(10, 25, 15);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x7fb0ff, 1.2); // back light gives the soft glowing edges
rim.position.set(-15, 5, -25);
scene.add(rim);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const proteinMat = (color) => new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.75 });
const dirAt = (a) => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Seeded random numbers, so the molecules look the same on every load.
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Simple sum-of-sines "thermal" wobble, so nothing ever sits perfectly still.
function wobble(seed, t, amp) {
  return v3(
    Math.sin(t * 2.3 + seed * 1.7) + 0.5 * Math.sin(t * 5.1 + seed * 3.1),
    Math.sin(t * 1.9 + seed * 2.3) + 0.5 * Math.sin(t * 4.3 + seed * 1.3),
    Math.sin(t * 2.7 + seed * 0.7) + 0.5 * Math.sin(t * 3.7 + seed * 2.9),
  ).multiplyScalar(amp);
}

// ---------- proteins from real atom positions ----------
// PDB 5ARA: one sphere per amino acid at its Cα atom (see tools/extract-5ara.mjs). Spheres
// are big enough to fuse into a surface. Vertices crowded by nearby atoms from any chain are
// shaded darker (cheap ambient occlusion), and triangles buried inside a neighbour are dropped.
// Each β chain also carries its open, loose and tight poses (from 5ARA, 5ARH and 5FIK): its
// mesh gets one morph target per pose, and the demo blends between them.
const ATOM_R = 0.46;
const UNIT = new THREE.IcosahedronGeometry(1, 1);
const UNIT_POS = UNIT.attributes.position.array;
const UNIT_N = UNIT_POS.length / 3;

const toAtoms = (pts) => {
  const atoms = [];
  for (let i = 0; i < pts.length; i += 3) atoms.push(v3(pts[i], pts[i + 1], pts[i + 2]));
  return atoms;
};
const chains = structure.chains.map((c) => {
  const atoms = toAtoms(c.pts);
  const poses = c.poses && Object.fromEntries(Object.entries(c.poses).map(([s, pts]) => [s, toAtoms(pts)]));
  return { ...c, atoms, poses, centre: atoms.reduce((s, p) => s.add(p), v3(0, 0, 0)).divideScalar(atoms.length) };
});
const owner = new Map(); // atom -> [chain, index], to look an atom up in a chain's other poses
for (const c of chains) c.atoms.forEach((p, i) => owner.set(p, [c, i]));
const chainsOf = (...parts) => chains.filter((c) => parts.includes(c.part));

// Spatial hash over every atom, for occlusion and burial tests across chain boundaries.
const CELL = 1.2;
const grid = new Map();
const cellKey = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
for (const c of chains) for (const p of c.atoms) {
  const k = cellKey(p.x, p.y, p.z);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(p);
}
function forNear(q, fn) {
  const cx = Math.floor(q.x / CELL), cy = Math.floor(q.y / CELL), cz = Math.floor(q.z / CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const list = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
    if (list) for (const p of list) fn(p);
  }
}

// With `poses` (state names), one morph target per pose. A moving chain only drops a triangle
// when it is buried inside an atom of its own chain in every pose, so no hole opens as it moves.
function chainsGeometry(list, rand, tint = () => 1, poses = []) {
  const pos = [];
  const nrm = [];
  const col = [];
  const morph = poses.map(() => []);
  const q = new THREE.Vector3();
  const tri = [];
  let buried = 0;
  const insideInEveryPose = (c, v, i, j) => poses.every((s) => {
    const a = c.poses[s][i];
    return v.clone().multiplyScalar(ATOM_R).add(a).distanceTo(c.poses[s][j]) < ATOM_R - 0.02;
  });
  list.forEach((c, ci) => {
    const t = tint(c, ci);
    c.atoms.forEach((a, i) => {
      const base = (0.92 + rand() * 0.12) * t;
      for (let v = 0; v < UNIT_N; v++) {
        const u = v * 3;
        const n = v3(UNIT_POS[u], UNIT_POS[u + 1], UNIT_POS[u + 2]);
        q.copy(n).multiplyScalar(ATOM_R).add(a);
        let crowd = 0;
        let inside = false;
        forNear(q, (p) => {
          if (p === a) return;
          const d = q.distanceTo(p);
          if (d < 1.1) crowd++;
          if (d >= ATOM_R - 0.02 || inside) return;
          if (!poses.length) inside = true;
          else {
            const [pc, j] = owner.get(p);
            inside = pc === c && insideInEveryPose(c, n, i, j);
          }
        });
        tri.push([q.x, q.y, q.z, n.x, n.y, n.z, base * THREE.MathUtils.clamp(1.25 - crowd * 0.07, 0.35, 1), i]);
        if (inside) buried++;
        if (tri.length === 3) {
          if (buried < 3) {
            for (const [x, y, z, nx, ny, nz, sh, ai] of tri) {
              pos.push(x, y, z);
              nrm.push(nx, ny, nz);
              col.push(sh, sh, sh);
              poses.forEach((st, k) => {
                const p = c.poses[st][ai];
                morph[k].push(p.x + nx * ATOM_R, p.y + ny * ATOM_R, p.z + nz * ATOM_R);
              });
            }
          }
          tri.length = 0;
          buried = 0;
        }
      }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (poses.length) g.morphAttributes.position = morph.map((m) => new THREE.Float32BufferAttribute(m, 3));
  return g;
}

const angleOf = (p) => Math.atan2(-p.z, p.x); // inverse of dirAt
const radial = (p) => Math.hypot(p.x, p.z);

// Geometry the simulation needs, read off the structure.
const cChains = chainsOf('c').sort((a, b) => angleOf(a.centre) - angleOf(b.centre));
const C_ANGLES = cChains.map((c) => angleOf(c.centre));
const RING_R = Math.max(...cChains.flatMap((c) => c.atoms.map(radial)));
const SITE_R = RING_R + 0.55; // where a carried proton sits on the c-ring
// Turn the rotor at start so one c subunit faces subunit a (at angle 0) exactly.
const ROTOR_OFFSET = -C_ANGLES.reduce((best, a) => (Math.abs(Math.sin(a / 2)) < Math.abs(Math.sin(best / 2)) ? a : best));
const A_X = chainsOf('a')[0].centre.x;
const headAtoms = chainsOf('alpha', 'beta').flatMap((c) => c.atoms);
const HEAD = {
  yMin: Math.min(...headAtoms.map((p) => p.y)),
  yMax: Math.max(...headAtoms.map((p) => p.y)) + 1.5, // OSCP sits on top
  r: Math.max(...headAtoms.map(radial)) + 0.4,
};
const STALK = { yMin: 2.6, r: Math.max(...chainsOf('gamma', 'delta', 'epsilon').flatMap((c) => c.atoms.map(radial))) + 0.4 };

// ---------- membrane: individual lipids, back half only (textbook cutaway) ----------
const jiggleTime = { value: 0 };
function addJiggle(material, amp) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = jiggleTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float seed;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += vec3(sin(uTime * 2.1 + seed * 6.3), 0.4 * sin(uTime * 2.9 + seed * 4.1),
                            cos(uTime * 1.7 + seed * 5.3)) * ${amp.toFixed(3)};`);
  };
  return material;
}
{
  const half = 13;
  const rand = rng(7);
  // Protein footprint in the membrane: lipids are left out wherever protein crosses it.
  const footprint = chains.flatMap((c) => c.atoms.filter((p) => Math.abs(p.y) < 2.8));
  const clear = (x, z) => footprint.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > 0.85 ** 2);
  const lipids = [];
  for (let x = -half + 0.4; x < half; x += 0.8) {
    for (let z = -half + 0.4; z < -0.3; z += 0.8) {
      const px = x + (rand() - 0.5) * 0.3;
      const pz = z + (rand() - 0.5) * 0.3;
      if (!clear(px, pz)) continue;
      lipids.push([px, pz, 1], [px + (rand() - 0.5) * 0.3, pz + (rand() - 0.5) * 0.3, -1]);
    }
  }
  const headGeo = new THREE.IcosahedronGeometry(0.4, 1);
  const tailGeo = new THREE.CylinderGeometry(0.1, 0.07, 1.9, 5, 1, true);
  const heads = new THREE.InstancedMesh(headGeo, addJiggle(mat(0xffffff, { roughness: 0.8 }), 0.12), lipids.length);
  const tails = new THREE.InstancedMesh(tailGeo, addJiggle(mat(COLORS.tails, { roughness: 0.9 }), 0.12), lipids.length * 2);
  const headSeed = new Float32Array(lipids.length);
  const tailSeed = new Float32Array(lipids.length * 2);
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  lipids.forEach(([x, z, side], i) => {
    const seed = rand() * 100;
    headSeed[i] = tailSeed[i * 2] = tailSeed[i * 2 + 1] = seed;
    heads.setMatrixAt(i, m.makeTranslation(x, side * 2.4, z));
    heads.setColorAt(i, c.set(COLORS.heads).offsetHSL((rand() - 0.5) * 0.06, 0, (rand() - 0.5) * 0.12));
    const spin = rand() * Math.PI;
    for (let t = 0; t < 2; t++) {
      const off = (t ? 0.17 : -0.17);
      e.set((rand() - 0.5) * 0.35, spin, (rand() - 0.5) * 0.35);
      m.makeRotationFromEuler(e).setPosition(x + Math.cos(spin) * off, side * 1.2, z - Math.sin(spin) * off);
      tails.setMatrixAt(i * 2 + t, m);
    }
  });
  headGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(headSeed, 1));
  tailGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(tailSeed, 1));
  scene.add(heads, tails);
}

// ---------- rotor: c-ring + γ, δ, ε, turns as one piece ----------
const rotor = new THREE.Group();
rotor.rotation.y = ROTOR_OFFSET;
scene.add(rotor);
{
  const rand = rng(11);
  rotor.add(new THREE.Mesh(chainsGeometry(cChains, rand, (c, i) => (i % 2 ? 0.8 : 1)), proteinMat(COLORS.ring)));
  rotor.add(new THREE.Mesh(chainsGeometry(chainsOf('gamma', 'delta', 'epsilon'), rand, (c) => (c.part === 'gamma' ? 1 : 0.85)), proteinMat(COLORS.gamma)));
}

// ---------- stator: subunit a, peripheral stalk (b, d, F6), OSCP ----------
scene.add(new THREE.Mesh(chainsGeometry(chainsOf('a', 'b', 'd', 'f6', 'oscp'), rng(23), (c) => (c.part === 'a' ? 0.85 : 1)), proteinMat(COLORS.stator)));

// ---------- F1 head: α3β3, held still by the stator ----------
// Each β takes the states open → loose → tight in turn, one step for every third of a turn of γ.
// Its state at sector 0 and its shape in each state come from the structures (see the extractor).
const STATES = ['O', 'L', 'T'];
const stateAt = (start, sector) => STATES[(STATES.indexOf(start) + sector) % 3];
const betas = [];
const alphas = [];
{
  chainsOf('alpha').forEach((c, j) => {
    const m = new THREE.Mesh(chainsGeometry([c], rng(100 + j)), proteinMat(COLORS.alpha));
    scene.add(m);
    alphas.push({ mesh: m, seed: j * 2 });
  });
  chainsOf('beta').forEach((c, j) => {
    const m = new THREE.Mesh(chainsGeometry([c], rng(200 + j), undefined, STATES), proteinMat(COLORS.beta[c.state].clone()));
    m.morphTargetInfluences = STATES.map((s) => (s === c.state ? 1 : 0));
    scene.add(m);
    const dir = dirAt(angleOf(c.centre));
    betas.push({
      mesh: m, dir, start: c.state, state: c.state, flash: 0, seed: j * 2 + 1,
      site: c.centre.clone().addScaledVector(dir, 2.4).setY(c.centre.y - 1),
      adp: null, pi: null, atp: null,
    });
  });
}

// ---------- labels ----------
const labelsOn = { value: true };
function addLabel(text, pos, cls = 'label') {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  const obj = new CSS2DObject(el);
  obj.position.copy(pos);
  scene.add(obj);
}
addLabel('Matrix (few H⁺)', new THREE.Vector3(-10, 19, 0), 'label region');
addLabel('Intermembrane space (many H⁺)', new THREE.Vector3(-9, -9, 0), 'label region');
addLabel('Inner mitochondrial membrane', new THREE.Vector3(-9, 3.4, -3), 'label region');
addLabel('F₁ head (α₃β₃): makes ATP', new THREE.Vector3(-7, 15, 0));
addLabel('γδε stalk: turns with the rotor', new THREE.Vector3(-4, 5, 0));
addLabel('c-ring rotor (F₀)', new THREE.Vector3(-3.2, -3.4, 0));
addLabel('a subunit: proton channels', new THREE.Vector3(A_X + 2.5, -3.6, 0));
addLabel('stator: holds the head still', new THREE.Vector3(9, 9, 0));

// ---------- particles ----------
const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

const IMS = { yMin: -13, yMax: -3 };
const MATRIX = { yMin: 3.2, yMax: 21 };
const BOUND_XZ = 12;

function randomIn(region) {
  for (;;) {
    const p = new THREE.Vector3(
      (Math.random() * 2 - 1) * BOUND_XZ,
      region.yMin + Math.random() * (region.yMax - region.yMin),
      (Math.random() * 2 - 1) * BOUND_XZ,
    );
    if (!insideHead(p)) return p;
  }
}
// Rough keep-out shape for free molecules: a cylinder for the head, a thinner one for the stalk.
const keepOutR = (y) => (y > HEAD.yMin && y < HEAD.yMax ? HEAD.r : y > STALK.yMin && y <= HEAD.yMin ? STALK.r : 0);
function insideHead(p) {
  return radial(p) < keepOutR(p.y);
}

// Random walk with damping, kept inside its region and out of the protein.
function brownian(obj, region, dt, strength = 6) {
  obj.vel.x += randn() * strength * dt;
  obj.vel.y += randn() * strength * dt;
  obj.vel.z += randn() * strength * dt;
  obj.vel.multiplyScalar(Math.exp(-1.5 * dt));
  obj.pos.addScaledVector(obj.vel, dt);
  for (const axis of ['x', 'z']) {
    if (Math.abs(obj.pos[axis]) > BOUND_XZ) {
      obj.pos[axis] = Math.sign(obj.pos[axis]) * BOUND_XZ;
      obj.vel[axis] *= -1;
    }
  }
  if (obj.pos.y < region.yMin) { obj.pos.y = region.yMin; obj.vel.y = Math.abs(obj.vel.y); }
  if (obj.pos.y > region.yMax) { obj.pos.y = region.yMax; obj.vel.y = -Math.abs(obj.vel.y); }
  if (region === MATRIX && insideHead(obj.pos)) {
    const r = radial(obj.pos) || 1;
    const k = keepOutR(obj.pos.y) / r;
    obj.pos.x *= k;
    obj.pos.z *= k;
  }
}

// Move along a list of waypoints; returns true when the last one is reached.
function followPath(obj, dt, speed) {
  while (obj.path.length) {
    const target = obj.path[0];
    const d = obj.pos.distanceTo(target);
    const stepLen = speed * dt;
    if (d > stepLen) {
      obj.pos.addScaledVector(tmpV.subVectors(target, obj.pos), stepLen / d);
      return false;
    }
    obj.pos.copy(target);
    obj.path.shift();
  }
  return true;
}

// Protons. mode: ims (free below), entering, bound (riding the ring), exiting, matrix (free above)
const protons = [];
const protonMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.38, 10, 8),
  new THREE.MeshStandardMaterial({ color: COLORS.proton, emissive: 0x801010, roughness: 0.4 }),
  MAX_PROTONS * 2,
);
protonMesh.frustumCulled = false;
scene.add(protonMesh);

function spawnProton() {
  protons.push({ mode: 'ims', pos: randomIn(IMS), vel: new THREE.Vector3(), path: [], k: -1, age: 0, life: 0 });
}

// Nucleotides (ADP / ATP) and free phosphate (Pi).
const nucleotides = [];
const phosphates = [];
const adenosineMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 12, 8), mat(COLORS.adenosine), N_NUCLEOTIDES);
const phosphateMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), mat(COLORS.phosphate), N_NUCLEOTIDES * 4);
adenosineMesh.frustumCulled = false;
phosphateMesh.frustumCulled = false;
scene.add(adenosineMesh, phosphateMesh);
const P_SPACING = 0.44;

for (let i = 0; i < N_NUCLEOTIDES; i++) {
  nucleotides.push({
    kind: 'ADP', mode: 'free', pos: randomIn(MATRIX), vel: new THREE.Vector3(), path: [],
    dir: new THREE.Vector3().randomDirection(), life: 0,
  });
  phosphates.push({ mode: 'free', pos: randomIn(MATRIX), vel: new THREE.Vector3(), path: [] });
}

// ---------- simulation state ----------
const sim = {
  paused: false,
  gradient: 0.7,
  time: 0,
  steps: 0, // rotor steps taken = protons that entered
  visualAngle: 0,
  sector: 0,
  nextCapture: 0,
  ring: new Array(C_SUBUNITS).fill(null), // proton carried by each c subunit
  atpMade: 0,
  atpTimes: [],
  released: 0,
};

const ENTRY_MOUTH = new THREE.Vector3(A_X, -4.2, 1.2);
const EXIT_MOUTH = new THREE.Vector3(A_X, 4.2, -1.2);

function siteWorld(k, out) {
  return out.copy(dirAt(C_ANGLES[k] + ROTOR_OFFSET + sim.visualAngle)).multiplyScalar(SITE_R);
}

function scheduleCapture() {
  const rate = MAX_STEP_RATE * sim.gradient;
  sim.nextCapture = rate > 0 ? sim.time - Math.log(1 - Math.random()) / rate : Infinity;
}

function tryCapture() {
  if (protons.filter((p) => p.mode === 'entering').length >= 2) return;
  let best = null;
  let bestD = Infinity;
  for (const p of protons) {
    if (p.mode !== 'ims') continue;
    const d = p.pos.distanceToSquared(ENTRY_MOUTH);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return;
  best.mode = 'entering';
  best.path = [ENTRY_MOUTH.clone(), new THREE.Vector3(SITE_R + 0.3, -0.8, 0.4)];
}

// A proton reached the binding site facing the a subunit: the ring turns one step.
function onProtonArrived(p) {
  // The c subunit now facing subunit a (angle 0).
  const facing = (a) => Math.abs(Math.sin((a + ROTOR_OFFSET + sim.steps * STEP) / 2));
  const k = C_ANGLES.reduce((best, a, i) => (facing(a) < facing(C_ANGLES[best]) ? i : best), 0);
  const old = sim.ring[k];
  if (old) {
    // It has ridden a full turn; the exit half-channel lets it out into the matrix.
    old.mode = 'exiting';
    old.path = [EXIT_MOUTH.clone(), EXIT_MOUTH.clone().add(new THREE.Vector3(1.5, 2.5, -1))];
    sim.released++;
  }
  p.mode = 'bound';
  p.k = k;
  sim.ring[k] = p;
  sim.steps++;
}

// The γ stalk has turned another third: every β subunit moves on to its next state.
function enterSector(sector) {
  betas.forEach((b) => {
    const next = stateAt(b.start, sector);
    b.state = next;
    if (next === 'L') dockSubstrates(b);
    if (next === 'T') makeATP(b);
    if (next === 'O') releaseATP(b);
  });
}

function nearestFree(list, to, accept) {
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    if (o.mode !== 'free' || !accept(o)) continue;
    const d = o.pos.distanceToSquared(to);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

function dockSubstrates(b) {
  const adp = nearestFree(nucleotides, b.site, (n) => n.kind === 'ADP');
  const pi = nearestFree(phosphates, b.site, () => true);
  if (!adp || !pi) return; // nothing nearby: this site stays empty for a cycle
  const inward = new THREE.Vector3(0, b.site.y, 0).sub(b.site).normalize();
  adp.mode = 'docking';
  adp.dir.copy(inward);
  adp.path = [b.site.clone()];
  pi.mode = 'docking';
  pi.path = [b.site.clone().addScaledVector(inward, 0.55 + 2 * P_SPACING)];
  b.adp = adp;
  b.pi = pi;
}

function makeATP(b) {
  if (!b.adp) return;
  for (const o of [b.adp, b.pi]) { o.pos.copy(o.path.at(-1) ?? o.pos); o.path = []; }
  b.pi.mode = 'used';
  b.adp.kind = 'ATP';
  b.adp.mode = 'bound';
  b.atp = b.adp;
  b.adp = b.pi = null;
  b.flash = 1;
  sim.atpMade++;
  sim.atpTimes.push(sim.time);
}

function releaseATP(b) {
  if (!b.atp) return;
  const atp = b.atp;
  atp.mode = 'free';
  atp.life = ATP_LIFETIME;
  atp.vel.copy(b.dir).multiplyScalar(4).setY(1.5);
  b.atp = null;
}

// The cell spends ATP elsewhere: it comes back as ADP plus a free phosphate.
function spendATP(n) {
  n.kind = 'ADP';
  const pi = phosphates.find((p) => p.mode === 'used');
  if (pi) {
    pi.mode = 'free';
    pi.pos.copy(n.pos).addScaledVector(n.dir, 0.55 + 2 * P_SPACING);
    pi.vel.set(randn(), randn(), randn());
  }
}

enterSector(0);
for (let i = 0; i < MAX_PROTONS * sim.gradient; i++) spawnProton();
scheduleCapture();

// ---------- per-frame update ----------
function update(dt) {
  sim.time += dt;

  // The pump chain holds the intermembrane proton count at the gradient level.
  const target = Math.round(MAX_PROTONS * sim.gradient);
  let ims = protons.filter((p) => p.mode === 'ims');
  for (let i = ims.length; i < target; i++) spawnProton();
  for (let i = target; i < ims.length; i++) ims[i].mode = 'gone';

  if (sim.time >= sim.nextCapture) {
    tryCapture();
    scheduleCapture();
  }

  // Rotor eases toward its stepped target angle.
  const targetAngle = sim.steps * STEP;
  sim.visualAngle += (targetAngle - sim.visualAngle) * (1 - Math.exp(-dt / 0.12));
  rotor.rotation.y = ROTOR_OFFSET + sim.visualAngle;
  const sector = Math.floor((sim.visualAngle + 0.01) / THIRD);
  while (sim.sector < sector) enterSector(++sim.sector);

  for (const p of protons) {
    p.age += dt;
    if (p.mode === 'ims') brownian(p, IMS, dt);
    else if (p.mode === 'entering') { if (followPath(p, dt, 9)) onProtonArrived(p); }
    else if (p.mode === 'bound') siteWorld(p.k, p.pos);
    else if (p.mode === 'exiting') {
      if (p.k >= 0) { sim.ring[p.k] = sim.ring[p.k] === p ? null : sim.ring[p.k]; p.k = -1; }
      if (followPath(p, dt, 9)) { p.mode = 'matrix'; p.life = 4; }
    } else if (p.mode === 'matrix') {
      brownian(p, MATRIX, dt);
      p.life -= dt;
      if (p.life <= 0) p.mode = 'gone';
    }
  }
  for (let i = protons.length - 1; i >= 0; i--) if (protons[i].mode === 'gone') protons.splice(i, 1);

  for (const n of nucleotides) {
    if (n.mode === 'free') {
      brownian(n, MATRIX, dt, 3);
      if (n.kind === 'ATP' && (n.life -= dt) <= 0) spendATP(n);
    } else if (n.mode === 'docking') {
      if (followPath(n, dt, 7)) n.mode = 'bound';
    }
  }
  for (const pi of phosphates) {
    if (pi.mode === 'free') brownian(pi, MATRIX, dt, 4);
    else if (pi.mode === 'docking' && followPath(pi, dt, 7)) pi.mode = 'bound';
  }

  for (const b of betas) {
    // Hinge: blend the morph weights toward the current state's pose.
    const w = b.mesh.morphTargetInfluences;
    STATES.forEach((s, k) => { w[k] += ((s === b.state ? 1 : 0) - w[k]) * (1 - Math.exp(-dt / 0.25)); });
    b.mesh.position.copy(wobble(b.seed, sim.time, 0.06));
    b.flash = Math.max(0, b.flash - dt * 2);
    b.mesh.material.color.lerp(COLORS.beta[b.state], 1 - Math.exp(-dt / 0.1));
    b.mesh.material.emissive.setRGB(b.flash * 0.6, b.flash * 0.45, 0.1 * b.flash);
  }

  for (const a of alphas) a.mesh.position.copy(wobble(a.seed, sim.time, 0.06));
  jiggleTime.value = sim.time;

  while (sim.atpTimes.length && sim.atpTimes[0] < sim.time - 5) sim.atpTimes.shift();
}

function drawParticles() {
  let i = 0;
  for (const p of protons) {
    const s = Math.min(1, p.age * 3) * (p.mode === 'matrix' ? Math.min(1, p.life) : 1);
    tmpM.makeScale(s, s, s).setPosition(p.pos);
    protonMesh.setMatrixAt(i++, tmpM);
  }
  protonMesh.count = i;
  protonMesh.instanceMatrix.needsUpdate = true;

  let a = 0;
  let ph = 0;
  for (const n of nucleotides) {
    tmpM.makeTranslation(n.pos.x, n.pos.y, n.pos.z);
    adenosineMesh.setMatrixAt(a++, tmpM);
    const count = n.kind === 'ATP' ? 3 : 2;
    for (let j = 0; j < count; j++) {
      tmpV.copy(n.pos).addScaledVector(n.dir, 0.55 + j * P_SPACING);
      phosphateMesh.setMatrixAt(ph++, tmpM.makeTranslation(tmpV.x, tmpV.y, tmpV.z));
    }
  }
  for (const pi of phosphates) {
    if (pi.mode === 'used') continue;
    phosphateMesh.setMatrixAt(ph++, tmpM.makeTranslation(pi.pos.x, pi.pos.y, pi.pos.z));
  }
  adenosineMesh.count = a;
  phosphateMesh.count = ph;
  adenosineMesh.instanceMatrix.needsUpdate = true;
  phosphateMesh.instanceMatrix.needsUpdate = true;
}

// ---------- UI ----------
const gradInput = document.getElementById('grad');
const gradVal = document.getElementById('gradVal');
const statsEl = document.getElementById('stats');
const perfEl = document.getElementById('perf');
function readGradient() {
  sim.gradient = Number(gradInput.value) / 100;
  gradVal.textContent = `${gradInput.value}%`;
  scheduleCapture();
}
gradInput.addEventListener('input', readGradient);
readGradient();
document.getElementById('pause').addEventListener('click', (e) => {
  sim.paused = !sim.paused;
  e.target.textContent = sim.paused ? 'Resume' : 'Pause';
});
document.getElementById('labels').addEventListener('click', (e) => {
  labelsOn.value = !labelsOn.value;
  document.body.classList.toggle('hide-labels', !labelsOn.value);
  e.target.textContent = labelsOn.value ? 'Hide labels' : 'Show labels';
});

function drawStats() {
  const turns = sim.steps / C_SUBUNITS;
  const perAtp = sim.atpMade ? (sim.steps / sim.atpMade).toFixed(2) : '–';
  statsEl.textContent =
    `ATP made        ${sim.atpMade}\n` +
    `ATP / s (5 s)   ${(sim.atpTimes.length / Math.min(5, Math.max(sim.time, 0.001))).toFixed(1)}\n` +
    `H⁺ through      ${sim.steps}\n` +
    `H⁺ per ATP      ${perAtp}  (8 / 3 = 2.67)\n` +
    `rotor turns     ${turns.toFixed(2)}`;
}

let frames = 0;
let perfT = performance.now();
function drawPerf(now) {
  frames++;
  if (now - perfT < 500) return;
  const r = renderer.info.render;
  perfEl.textContent = `${Math.round((frames * 1000) / (now - perfT))} fps · ${r.calls} draws · ${r.triangles} tris`;
  frames = 0;
  perfT = now;
}

// ---------- loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!sim.paused) update(dt);
  drawParticles();
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  drawStats();
  drawPerf(performance.now());
  document.getElementById('loading')?.remove();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

window.__sim = { renderer, sim, camera, controls, scene, betas };
