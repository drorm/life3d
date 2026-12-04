// Reads three cryo-EM structures of bovine mitochondrial ATP synthase (Zhou et al. 2015, eLife),
// one per rotary state of γ: 5ARA (state 1a), 5ARH (state 2a) and 5FIK (state 3a). Download:
//   https://files.rcsb.org/download/5ARA.cif.gz (likewise 5ARH, 5FIK), gunzipped into data/.
// Writes src/data/5ara.json: one point per amino acid (the Cα atom), in nm, grouped into the
// parts the demo animates, from 5ARA. Each β chain also gets its pose in the open, loose and
// tight states, taken from the state in which that chain has that shape.
// Frame: rotor axis = +y with the F1 head on top (matrix side), membrane centre at y = 0,
// subunit a on the +x side of the c-ring.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const STATE_FILES = ['5ara', '5arh', '5fik'];

// Minimal mmCIF loop reader: column names, then whitespace-separated rows (quotes respected).
function readLoop(cif, prefix) {
  const lines = cif.split('\n');
  const start = lines.findIndex((l, i) => l.startsWith(prefix + '.') && lines[i - 1].startsWith('loop_'));
  const cols = [];
  let i = start;
  while (lines[i].startsWith(prefix + '.')) cols.push(lines[i++].trim().slice(prefix.length + 1));
  const rows = [];
  for (; i < lines.length && !lines[i].startsWith('#'); i++) {
    const tok = lines[i].match(/'[^']*'|"[^"]*"|\S+/g);
    if (tok) rows.push(Object.fromEntries(cols.map((c, j) => [c, tok[j]?.replace(/^['"]|['"]$/g, '')])));
  }
  return rows;
}

// Entity 11 is labelled "subunit beta" in the file, but its size (residues 10-226, 23.7 kDa)
// and its place in the membrane beside the c-ring match subunit a (ATP6); see the check below.
const PART_OF_ENTITY = {
  1: 'alpha', 2: 'beta', 3: 'gamma', 4: 'delta', 5: 'epsilon', 6: 'c',
  7: 'oscp', 8: 'b', 9: 'd', 10: 'f6', 11: 'a',
};

// Cα atoms of model 1, per chain, keyed by residue number.
function readStructure(id) {
  const cif = readFileSync(new URL(`../data/${id}.cif`, import.meta.url), 'utf8');
  const chains = new Map();
  for (const r of readLoop(cif, '_atom_site')) {
    if (r.label_atom_id !== 'CA' || r.pdbx_PDB_model_num !== '1') continue;
    const id = r.auth_asym_id;
    if (!chains.has(id)) chains.set(id, { id, part: PART_OF_ENTITY[r.label_entity_id], res: new Map() });
    chains.get(id).res.set(Number(r.auth_seq_id), [Number(r.Cartn_x) / 10, Number(r.Cartn_y) / 10, Number(r.Cartn_z) / 10]);
  }
  return chains;
}
const states = STATE_FILES.map(readStructure);
const ref = states[0];
const all = [...ref.values()].map((c) => ({ ...c, pts: [...c.res.values()] }));
const of = (part) => all.filter((c) => c.part === part);

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / Math.hypot(...a));
const centroid = (pts) => scale(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
const rms = (A, B) => Math.sqrt(A.reduce((s, p, i) => s + dot(sub(p, B[i]), sub(p, B[i])), 0) / A.length);

// Eigenvector of the largest eigenvalue of a symmetric 4x4 matrix (cyclic Jacobi).
function topEigenvector(M) {
  const a = M.map((r) => [...r]);
  const v = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 50; sweep++) {
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 4; k++) {
        const akp = a[k][p], akq = a[k][q];
        a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 4; k++) {
        const apk = a[p][k], aqk = a[q][k];
        a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 4; k++) {
        const vkp = v[k][p], vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const best = [0, 1, 2, 3].reduce((b, i) => (a[i][i] > a[b][b] ? i : b), 0);
  return v.map((r) => r[best]);
}

// Least-squares rigid superposition (Horn's quaternion method): returns p => R p + t mapping A onto B.
function superpose(A, B) {
  const ca = centroid(A), cb = centroid(B);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  A.forEach((p, n) => {
    const d = sub(p, ca), e = sub(B[n], cb);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += d[i] * e[j];
  });
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const [w, x, y, z] = topEigenvector([
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]);
  const R = [
    [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z],
  ];
  const rot = (p) => R.map((r) => dot(r, p));
  const t = sub(cb, rot(ca));
  return (p) => add(rot(p), t);
}

// Rotor axis: normal of the plane through the 8 c-subunit centroids (they sit on a circle).
const cCentres = of('c').map((c) => centroid(c.pts));
const ringCentre = centroid(cCentres);
let axis = [0, 0, 0];
for (let i = 0; i < cCentres.length; i++) {
  const a = sub(cCentres[i], ringCentre);
  const b = sub(cCentres[(i + 1) % cCentres.length], ringCentre);
  const n = cross(a, b);
  axis = add(axis, dot(n, axis) < 0 ? scale(n, -1) : n);
}
axis = norm(axis);
const headCentre = centroid([...of('alpha'), ...of('beta')].flatMap((c) => c.pts));
if (dot(sub(headCentre, ringCentre), axis) < 0) axis = scale(axis, -1);

// x axis: toward subunit a, perpendicular to the rotor axis.
const aCentre = centroid(of('a').flatMap((c) => c.pts));
const toA = sub(aCentre, ringCentre);
const xAxis = norm(sub(toA, scale(axis, dot(toA, axis))));
const zAxis = cross(xAxis, axis);

// Membrane centre: middle of the c-ring's height range.
const ringHeights = of('c').flatMap((c) => c.pts.map((p) => dot(sub(p, ringCentre), axis))).sort((a, b) => a - b);
const yMid = (ringHeights[Math.floor(ringHeights.length * 0.05)] + ringHeights[Math.floor(ringHeights.length * 0.95)]) / 2;

const toLocal = (p) => {
  const d = sub(p, ringCentre);
  return [dot(d, xAxis), dot(d, axis) - yMid, dot(d, zAxis)];
};

// ---------- β hinge motion from the three rotary states ----------
// Superpose each state onto 5ARA on the crown (residues 1-84 of α and β), which stays put
// while γ turns; every other chain is then in 5ARA's frame.
const headIds = [...of('alpha'), ...of('beta')].map((c) => c.id);
const toRef = states.map((st) => {
  const A = [], B = [];
  for (const id of headIds) for (const [n, p] of st.get(id).res) if (n < 85 && ref.get(id).res.has(n)) { A.push(p); B.push(ref.get(id).res.get(n)); }
  const f = superpose(A, B);
  console.log(`crown superposition rms ${(rms(A.map(f), B) * 10).toFixed(1)} Å`);
  return f;
});

// How far γ has turned in each state, about the rotor axis, seen from the F1 head (+y).
const gammaId = of('gamma')[0].id;
const gammaTurn = states.map((st, k) => {
  let sin = 0, cos = 0;
  for (const [n, p] of st.get(gammaId).res) {
    const q = ref.get(gammaId).res.get(n);
    if (!q) continue;
    const a = toLocal(toRef[k](p)), b = toLocal(q);
    // angle in the frame's (x, -z) plane, matching the demo's angleOf
    sin += b[0] * -a[2] - -b[2] * a[0];
    cos += b[0] * a[0] + b[2] * a[2];
  }
  return Math.atan2(sin, cos) * 180 / Math.PI;
});
console.log('γ turn per state (deg, + = demo rotation)', gammaTurn.map((a) => a.toFixed(0)).join(' '));
// The demo turns γ toward increasing angle. Order the states so each is a third of a turn on.
const sectorOfState = gammaTurn.map((a) => ((Math.round(a / 120) % 3) + 3) % 3);
if (new Set(sectorOfState).size !== 3) throw new Error(`states do not cover three sectors: ${sectorOfState}`);

// Open β: its C-terminal domain (residues 364-474) swings furthest from the axis.
const betaIds = of('beta').map((c) => c.id);
const betaRes = new Map(betaIds.map((id) => [id, [...ref.get(id).res.keys()].filter((n) => states.every((st) => st.get(id).res.has(n)))]));
const poseOf = (id, k) => betaRes.get(id).map((n) => toLocal(toRef[k](states[k].get(id).res.get(n))));
const opening = (id, pts) => {
  const c = centroid(pts.filter((_, i) => betaRes.get(id)[i] >= 364 && betaRes.get(id)[i] <= 474));
  return Math.hypot(c[0], c[2]);
};
// Per β: its shape at sectors 0, 1, 2. After open comes loose, then tight (synthesis order).
const NEXT = { O: 'L', L: 'T', T: 'O' };
const betaPoses = new Map();
for (const id of betaIds) {
  const bySector = [];
  states.forEach((_, k) => { bySector[sectorOfState[k]] = poseOf(id, k); });
  const openAt = bySector.map((p) => opening(id, p)).reduce((b, r, i, a) => (r > a[b] ? i : b), 0);
  const label = [];
  for (let i = 0, s = 'O'; i < 3; i++, s = NEXT[s]) label[(openAt + i) % 3] = s;
  betaPoses.set(id, { atZero: label[0], poses: Object.fromEntries(label.map((s, k) => [s, bySector[k]])) });
  console.log(`β ${id}: sectors 0,1,2 = ${label.join(' ')}; C-domain radius ${bySector.map((p) => opening(id, p).toFixed(2)).join(' ')} nm`);
}
// The same state should be the same shape on every chain.
for (const s of ['O', 'L', 'T']) {
  const [a, ...others] = betaIds.map((id) => betaPoses.get(id).poses[s]);
  const worst = Math.max(...others.map((b) => rms(b.map(superpose(b, a)), a)));
  console.log(`state ${s}: worst rms between chains ${(worst * 10).toFixed(1)} Å`);
}
if (new Set(betaIds.map((id) => betaPoses.get(id).atZero)).size !== 3) throw new Error('βs at sector 0 are not in three different states');

const round = (pts) => pts.flat().map((v) => Math.round(v * 100) / 100);
const out = { source: 'PDB 5ARA, 5ARH, 5FIK (Zhou et al. 2015, eLife), Cα atoms, nm', chains: [] };
for (const c of all) {
  const b = betaPoses.get(c.id);
  if (!b) { out.chains.push({ id: c.id, part: c.part, pts: round(c.pts.map(toLocal)) }); continue; }
  const poses = Object.fromEntries(Object.entries(b.poses).map(([s, p]) => [s, round(p)]));
  out.chains.push({ id: c.id, part: c.part, pts: poses[b.atZero], state: b.atZero, poses });
}

// Report geometry so the simulation constants can be checked against it.
const stats = {};
for (const c of out.chains) {
  const s = (stats[c.part] ??= { chains: 0, residues: 0, yMin: Infinity, yMax: -Infinity, rMax: 0, sum: [0, 0, 0] });
  s.chains++;
  for (let i = 0; i < c.pts.length; i += 3) {
    const [x, y, z] = c.pts.slice(i, i + 3);
    s.residues++;
    s.yMin = Math.min(s.yMin, y);
    s.yMax = Math.max(s.yMax, y);
    s.rMax = Math.max(s.rMax, Math.hypot(x, z));
    s.sum = add(s.sum, [x, y, z]);
  }
}
for (const [part, s] of Object.entries(stats)) {
  const [cx, cy, cz] = scale(s.sum, 1 / s.residues).map((v) => v.toFixed(1));
  console.log(`${part.padEnd(8)} chains ${s.chains}  residues ${String(s.residues).padStart(5)}  y ${s.yMin.toFixed(1)}..${s.yMax.toFixed(1)}  rMax ${s.rMax.toFixed(1)}  centre (${cx}, ${cy}, ${cz})`);
}

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/5ara.json', import.meta.url), JSON.stringify(out));
console.log('residues', out.chains.reduce((n, c) => n + c.pts.length / 3, 0));
