// Superhero: тело героя из MakeHuman (MPFB, CC0) с разметкой 23 групп мышц.
// Разметка берётся с анатомической модели Écorché (ближайшая мышца), между мышцами - лёгкие бороздки,
// голова, кисти и стопы - гладкие «как у манекена». Запуск: node mh_build.mjs male|female
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, meshopt as meshoptFn } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const SEX = process.argv[2] || 'male', DIR = process.env.DIR || './';
const ARM = +(process.env.ARM || 24), OUT = process.env.OUT || `./hero-${SEX[0]}.glb`;
const obj = f => { const V = [], F = []; for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (l[0] == 'v' && l[1] == ' ') { const a = l.split(' '); V.push(+a[1], +a[2], +a[3]); } else if (l[0] == 'f') F.push(l.slice(2).trim().split(' ').map(x => +x - 1)); } return { V: new Float64Array(V), F }; };
const { V: V0, F } = obj(DIR + `mh_${SEX}.obj`), J = JSON.parse(fs.readFileSync(DIR + `mh_${SEX}_groups.json`)), JM = JSON.parse(fs.readFileSync(DIR + 'mh_male_groups.json'));
// дыры глаз и рта закрываем «веером» к центру дыры - голова манекена получается цельной
const V = (() => {
  const NV0 = V0.length / 3, ec = new Map();
  for (const f of F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a; ec.set(k, (ec.get(k) || 0) + 1); }
  const nxt = new Map(); for (const f of F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a; if (ec.get(k) == 1) nxt.set(b, a); }
  const seen = new Set(), add = []; let id = NV0;
  for (const st of nxt.keys()) { if (seen.has(st)) continue; const loop = []; let v = st; while (v != null && !seen.has(v)) { seen.add(v); loop.push(v); v = nxt.get(v); }
    if (loop.length < 3 || !loop.every(u => /^(head|jaw|oris|levator|orbicularis|oculi|risorius|eye|ear|tongue|temporalis|mandible|nose|cheek)/.test(JM.bone[u] || ''))) continue;
    let c = [0, 0, 0]; for (const u of loop) for (let k = 0; k < 3; k++) c[k] += V0[u * 3 + k]; c = c.map(x => x / loop.length);
    add.push(...c); for (let i = 0; i < loop.length; i++) F.push([loop[i], loop[(i + 1) % loop.length], id]); JM.bone.push('head'); J.bone.push('head'); J.armw.push([0, 0]); id++; }
  console.log('holes filled', id - NV0);
  const out = new Float64Array(V0.length + add.length); out.set(V0); out.set(add, V0.length); return out;
})();
const NV = V.length / 3;
// соседи
const NB = Array.from({ length: NV }, () => new Set());
for (const f of F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; NB[a].add(b); NB[b].add(a); }
const N1 = NB.map(s => [...s]);

// 1) опускаем руки ближе к телу: поворот вокруг оси вперёд-назад через плечевой сустав.
// Вес считаем сами (по кости и по расстоянию вдоль руки) и сглаживаем - без разрывов у плеча.
function pose(P, J, ang) {
  const ARMB = /^(upperarm|lowerarm|wrist|finger|metacarpal)/, SHB = /^(shoulder|clavicle)/;
  for (const [side, sg] of [['L', 1], ['R', -1]]) {
    // плечевой сустав: на оси руки (от середины плеча к запястью), на 6 см выше середины плеча
    const cen = name => { let x = 0, y = 0, z = 0, n = 0; J.bone.forEach((b, i) => { if (b == name) { x += P[i * 3]; y += P[i * 3 + 1]; z += P[i * 3 + 2]; n++; } }); return [x / n, y / n, z / n]; };
    const up = cen('upperarm01.' + side), wr = cen('wrist.' + side);
    let dx = wr[0] - up[0], dy = wr[1] - up[1]; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
    const c = [up[0] - dx * 0.06, up[1] - dy * 0.06, up[2]];
    let w = new Float64Array(NV);
    J.bone.forEach((b, i) => { if (!b.endsWith('.' + side)) return; const t = (P[i * 3] - c[0]) * dx + (P[i * 3 + 1] - c[1]) * dy, sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
      if (ARMB.test(b)) w[i] = sm((t + 0.03) / 0.09); else if (SHB.test(b)) w[i] = 0.5 * sm((t + 0.01) / 0.08); });
    for (let it = 0; it < 8; it++) { const o = new Float64Array(NV); for (let i = 0; i < NV; i++) { if (w[i] == 1 && N1[i].every(u => w[u] == 1)) { o[i] = 1; continue; } let s2 = w[i]; for (const u of N1[i]) s2 += w[u]; o[i] = s2 / (N1[i].length + 1); } w = o; }
    const a = -sg * ang * Math.PI / 180;
    for (let i = 0; i < NV; i++) { if (w[i] <= 1e-4) continue; const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], aa = a * w[i], c2 = Math.cos(aa), s2 = Math.sin(aa);
      P[i * 3] = c[0] + x * c2 - y * s2; P[i * 3 + 1] = c[1] + x * s2 + y * c2; }
  }
}
pose(V, J, ARM);
// мужская сетка в той же позе - для разметки (у женщины та же топология, метки переносим по номеру вершины)
const MV = SEX == 'male' ? V : (() => { const m = obj(DIR + 'mh_male.obj').V; pose(m, JM, +(process.env.ARMM || 30)); return m; })();

// 2) разметка по ближайшей мышце Écorché
const E = JSON.parse(fs.readFileSync('./eco_pts.json'));
let hM = 0; for (let i = 1; i < MV.length; i += 3) hM = Math.max(hM, MV[i]);
const s = hM / 1.714, dz = +(process.env.DZ || 0.040);
const cell = 0.02, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
for (const [g, P] of Object.entries(E)) if (g !== 'bone' && g !== 'tract') for (let i = 0; i < P.length; i += 3) { const x = P[i] * s, y = P[i + 1] * s, z = P[i + 2] * s + dz, k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(x, y, z, g); }
const HEADB = /^(head|jaw|oris|levator|orbicularis|oculi|risorius|eye|ear|tongue|temporalis|mandible|nose|cheek)/, HANDB = /^(finger|metacarpal|wrist)/, FOOTB = /^(foot|toe)/;
const lab = new Array(NV);
for (let i = 0; i < NV; i++) {
  const b = JM.bone[i] || '';
  if (HEADB.test(b) || HANDB.test(b) || FOOTB.test(b)) { lab[i] = 'skin'; continue; }
  if (i * 3 >= MV.length) { lab[i] = 'skin'; continue; }
  const x = MV[i * 3], y = MV[i * 3 + 1], z = MV[i * 3 + 2]; let best = 0.07, bg = 'skin';
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
  for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let d = -4; d <= 4; d++) { const L = grid.get(`${cx + a},${cy + c},${cz + d}`); if (!L) continue;
    for (let j = 0; j < L.length; j += 4) { const e = Math.hypot(L[j] - x, L[j + 1] - y, L[j + 2] - z); if (e < best) { best = e; bg = L[j + 3]; } } }
  lab[i] = bg === 'bone' || bg === 'tract' ? 'skin' : bg;
}
// у женской модели - спортивный топ (ткань), грудь не показываем
if (SEX == 'female') {
  const br = []; J.bone.forEach((b, i) => { if (/^breast/.test(b)) br.push(i); });
  let y0 = 1e9, y1 = -1e9; for (const v of br) { y0 = Math.min(y0, V[v * 3 + 1]); y1 = Math.max(y1, V[v * 3 + 1]); }
  const ARMB2 = /^(upperarm|lowerarm|wrist|finger|metacarpal|shoulder)/;
  for (let i = 0; i < NV; i++) { const y = V[i * 3 + 1], b = J.bone[i] || ''; if (y > y0 - 0.025 && y < y1 + 0.012 && !ARMB2.test(b) && !HEADB.test(b)) lab[i] = 'top'; }
  for (const v of br) lab[v] = 'top';
}
// сглаживание меток: размываем принадлежность каждой группе по сетке и берём максимум - границы получаются плавными
{
  const names = [...new Set(lab)], idx = new Map(names.map((n, k) => [n, k])), K = names.length;
  let A = new Float32Array(NV * K); for (let i = 0; i < NV; i++) A[i * K + idx.get(lab[i])] = 1;
  for (let it = 0; it < +(process.env.LSM || 14); it++) { const B = new Float32Array(NV * K); for (let i = 0; i < NV; i++) { const L = N1[i]; for (let k = 0; k < K; k++) { let s2 = A[i * K + k] * 2; for (const u of L) s2 += A[u * K + k]; B[i * K + k] = s2 / (L.length + 2); } } A = B; }
  for (let i = 0; i < NV; i++) { if (lab[i] == 'skin' && (HEADB.test(JM.bone[i] || '') || HANDB.test(JM.bone[i] || '') || FOOTB.test(JM.bone[i] || ''))) { for (let k = 0; k < K; k++) A[i * K + k] = 0; A[i * K + idx.get('skin')] = 1; continue; } let bk = 0; for (let k = 1; k < K; k++) if (A[i * K + k] > A[i * K + bk]) bk = k; lab[i] = names[bk]; }
  globalThis.SOFT = { idx, K, A };
}
// разница принадлежности двум группам в вершине: > 0 - ближе к первой
const fdiff = (v, a, b) => SOFT.A[v * SOFT.K + SOFT.idx.get(a)] - SOFT.A[v * SOFT.K + SOFT.idx.get(b)];

// 3) манекен: гладкая голова, без сосков, гладкие ногти
function smoothSet(set, iters, lam = 0.5, mu = -0.53) {
  const ids = [...set], T = new Float64Array(ids.length * 3);
  for (let it = 0; it < iters * 2; it++) { const k = it % 2 ? mu : lam;
    ids.forEach((v, n) => { const L = N1[v]; let x = 0, y = 0, z = 0; for (const u of L) { x += V[u * 3]; y += V[u * 3 + 1]; z += V[u * 3 + 2]; } x /= L.length; y /= L.length; z /= L.length; T[n * 3] = V[v * 3] + k * (x - V[v * 3]); T[n * 3 + 1] = V[v * 3 + 1] + k * (y - V[v * 3 + 1]); T[n * 3 + 2] = V[v * 3 + 2] + k * (z - V[v * 3 + 2]); });
    ids.forEach((v, n) => { V[v * 3] = T[n * 3]; V[v * 3 + 1] = T[n * 3 + 1]; V[v * 3 + 2] = T[n * 3 + 2]; }); }
}
const grow = (set, n) => { let S = new Set(set); for (let k = 0; k < n; k++) { const A = new Set(S); for (const v of S) for (const u of N1[v]) A.add(u); S = A; } return S; };
const head = new Set(); for (let i = 0; i < NV; i++) if (HEADB.test(JM.bone[i] || '')) head.add(i);
// внутренняя часть головы гладится сильнее, край у шеи - мягко
// голова манекена: каждую вершину головы двигаем по лучу из центра на сглаженную «оболочку» (глаза, рот, нос уходят)
{
  const ids = [...head]; let c = [0, 0, 0], ymin = 1e9, ymax = -1e9;
  for (const v of ids) { c[0] += V[v * 3]; c[1] += V[v * 3 + 1]; c[2] += V[v * 3 + 2]; ymin = Math.min(ymin, V[v * 3 + 1]); ymax = Math.max(ymax, V[v * 3 + 1]); }
  c = c.map(x => x / ids.length); c[1] = ymin + (ymax - ymin) * 0.55; c[2] -= 0.005;
  const NT = 72, NP = 144, R = new Float64Array(NT * NP).fill(-1);
  const ang = v => { const x = V[v * 3] - c[0], y = V[v * 3 + 1] - c[1], z = V[v * 3 + 2] - c[2], r = Math.hypot(x, y, z); return [Math.acos(Math.max(-1, Math.min(1, y / r))), Math.atan2(z, x) + Math.PI, r]; };
  for (const v of ids) { const [t, p, r] = ang(v), ti = Math.min(NT - 1, t / Math.PI * NT | 0), pi = Math.min(NP - 1, p / (2 * Math.PI) * NP | 0), q = ti * NP + pi; if (r > R[q]) R[q] = r; }
  const at = (t, p) => R[Math.max(0, Math.min(NT - 1, t)) * NP + ((p % NP) + NP) % NP];
  for (let pass = 0; pass < 40; pass++) { let left = 0; for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { if (R[t * NP + p] >= 0) continue; let s = 0, n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = at(t + a, p + b); if (v >= 0) { s += v; n++; } } if (n) R[t * NP + p] = s / n; else left++; } if (!left) break; }
  const filt = (src, rad, f) => { const o = new Float64Array(src.length); for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { let v = f == 'max' ? -1e9 : 1e9; const k = Math.max(1, Math.round(rad / Math.max(0.15, Math.sin((t + 0.5) / NT * Math.PI)))); for (let a = -rad; a <= rad; a++) for (let b = -k; b <= k; b++) { const w = src[Math.max(0, Math.min(NT - 1, t + a)) * NP + ((p + b) % NP + NP) % NP]; v = f == 'max' ? Math.max(v, w) : Math.min(v, w); } o[t * NP + p] = v; } return o; };
  let G2 = filt(filt(R, 3, 'max'), 3, 'min');
  for (let it = 0; it < 5; it++) { const o = new Float64Array(G2.length); for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { let s = 0, n = 0; const k = Math.max(1, Math.round(1 / Math.max(0.2, Math.sin((t + 0.5) / NT * Math.PI)))); for (let a = -1; a <= 1; a++) for (let b = -k; b <= k; b++) { s += G2[Math.max(0, Math.min(NT - 1, t + a)) * NP + ((p + b) % NP + NP) % NP]; n++; } o[t * NP + p] = s / n; } G2 = o; }
  const samp = (th, ph) => { const ft = th / Math.PI * NT - 0.5, fp = ph / (2 * Math.PI) * NP - 0.5, t0 = Math.floor(ft), p0 = Math.floor(fp), a = ft - t0, b = fp - p0, g = (t, p) => G2[Math.max(0, Math.min(NT - 1, t)) * NP + ((p % NP) + NP) % NP]; return (g(t0, p0) * (1 - b) + g(t0, p0 + 1) * b) * (1 - a) + (g(t0 + 1, p0) * (1 - b) + g(t0 + 1, p0 + 1) * b) * a; };
  // у шеи переход мягкий: вес по расстоянию (в рёбрах) от края головы
  const depth = new Map(); let fr = ids.filter(v => N1[v].some(u => !head.has(u))); fr.forEach(v => depth.set(v, 0)); for (let d = 1; fr.length; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (head.has(u) && !depth.has(u)) { depth.set(u, d); nx.push(u); } fr = nx; }
  for (const v of ids) { const [t, p, r] = ang(v), w = Math.min(1, (depth.get(v) || 0) / 10), nr = samp(t, p); const k = r > 1e-6 ? 1 + w * (nr / r - 1) : 1; V[v * 3] = c[0] + (V[v * 3] - c[0]) * k; V[v * 3 + 1] = c[1] + (V[v * 3 + 1] - c[1]) * k; V[v * 3 + 2] = c[2] + (V[v * 3 + 2] - c[2]) * k; }
  // доглаживаем: внутренние края глаз и рта (Лаплас), потом мягкий переход к шее
  const core = new Set(ids.filter(v => (depth.get(v) || 0) >= 4));
  smoothSet(core, +(process.env.HEADIT || 40), 0.5, 0);
  smoothSet(grow(head, 3), 8);
}
const nip = new Set([...(J.groups.nipple || []), ...(J.groups.nippleTip || [])]); { let z = -1; for (const v of (J.groups.nippleTip || [])) z = Math.max(z, V[v * 3 + 2]); console.log('nip z before', z.toFixed(4), nip.size); } if (SEX == 'female') { smoothSet(grow(nip, 7), 70, 0.5, 0); smoothSet(grow(nip, 10), 20, 0.5, -0.52); } else smoothSet(grow(nip, 2), 6, 0.5, -0.52);
{ let z = -1; for (const v of (J.groups.nippleTip || [])) z = Math.max(z, V[v * 3 + 2]); console.log('nip z after', z.toFixed(4)); }
smoothSet(new Set([...(J.groups.fingernails || []), ...(J.groups.toenails || [])]), 4);
smoothSet(grow(new Set(J.groups.ears || []), 1), 30, 0.6, -0.4);

const bbox = P => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i + k]); b[k + 3] = Math.max(b[k + 3], P[i + k]); } return b; };
function headShell(P) {
  const b = bbox(P), C = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2 + 0.005, (b[2] + b[5]) / 2 - 0.004];
  const NT = 90, NP = 180, Rg = new Float32Array(NT * NP).fill(-1);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] - C[0], y = P[i + 1] - C[1], z = P[i + 2] - C[2], r = Math.hypot(x, y, z); if (r < 1e-4) continue;
    const th = Math.acos(Math.max(-1, Math.min(1, y / r))), ph = Math.atan2(z, x) + Math.PI;
    const ti = Math.min(NT - 1, th / Math.PI * NT | 0), pi = Math.min(NP - 1, ph / (2 * Math.PI) * NP | 0), q = ti * NP + pi; if (r > Rg[q]) Rg[q] = r;
  }
  const at = (t, p) => Rg[Math.max(0, Math.min(NT - 1, t)) * NP + ((p % NP) + NP) % NP];
  // пустые клетки - от соседей
  for (let pass = 0; pass < 20; pass++) { let left = 0; for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { if (Rg[t * NP + p] >= 0) continue; let s = 0, n = 0; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = at(t + a, p + c); if (v >= 0) { s += v; n++; } } if (n) Rg[t * NP + p] = s / n; else left++; } if (!left) break; }
  // закрытие (максимум, потом минимум) и размытие по сфере
  const filt = (src, rad, f) => { const o = new Float32Array(src.length); for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { let v = f == 'max' ? -1e9 : 1e9; const k = Math.max(1, Math.round(rad / Math.max(0.15, Math.sin((t + 0.5) / NT * Math.PI)))); for (let a = -rad; a <= rad; a++) for (let c = -k; c <= k; c++) { const tt = Math.max(0, Math.min(NT - 1, t + a)), w = src[tt * NP + ((p + c) % NP + NP) % NP]; v = f == 'max' ? Math.max(v, w) : Math.min(v, w); } o[t * NP + p] = v; } return o; };
  let G2 = filt(filt(Rg, 3, 'max'), 3, 'min');
  for (let it = 0; it < 6; it++) { const o = new Float32Array(G2.length); for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { const k = Math.max(1, Math.round(1 / Math.max(0.2, Math.sin((t + 0.5) / NT * Math.PI)))); let s = 0, n = 0; for (let a = -1; a <= 1; a++) for (let c = -k; c <= k; c++) { const tt = Math.max(0, Math.min(NT - 1, t + a)); s += G2[tt * NP + ((p + c) % NP + NP) % NP]; n++; } o[t * NP + p] = s / n; } G2 = o; }
  const samp = (th, ph) => { const ft = th / Math.PI * NT - 0.5, fp = ph / (2 * Math.PI) * NP - 0.5, t0 = Math.floor(ft), p0 = Math.floor(fp), a = ft - t0, c = fp - p0, g = (t, p) => G2[Math.max(0, Math.min(NT - 1, t)) * NP + ((p % NP) + NP) % NP]; return (g(t0, p0) * (1 - c) + g(t0, p0 + 1) * c) * (1 - a) + (g(t0 + 1, p0) * (1 - c) + g(t0 + 1, p0 + 1) * c) * a; };
  const ST = 120, SP = 240, V = [], I = [];
  for (let t = 0; t <= ST; t++) for (let p = 0; p < SP; p++) { const th = t / ST * Math.PI, ph = p / SP * 2 * Math.PI, r = (samp(th, ph) + 0.002) * (1 - 0.2 * Math.min(1, Math.max(0, (th / Math.PI - 0.62) / 0.33)) ** 2); V.push(C[0] + r * Math.sin(th) * Math.cos(ph - Math.PI), C[1] + r * Math.cos(th), C[2] + r * Math.sin(th) * Math.sin(ph - Math.PI)); }
  for (let t = 0; t < ST; t++) for (let p = 0; p < SP; p++) { const a = t * SP + p, b2 = t * SP + (p + 1) % SP, c = (t + 1) * SP + p, d = (t + 1) * SP + (p + 1) % SP; I.push(a, b2, c, b2, d, c); }
  return { pos: V, idx: I };
}

// голову целиком заменяем гладкой оболочкой (у сетки MakeHuman есть отверстия глаз и рта); старая голова, кроме кольца у шеи, удаляется
const HEADSHELL = (() => {
  const P = []; for (const v of head) P.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]);
  const m = headShell(P);
  // нормали оболочки
  const NN = new Float64Array(m.pos.length);
  for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2], A2 = m.pos;
    const ux = A2[b * 3] - A2[a * 3], uy = A2[b * 3 + 1] - A2[a * 3 + 1], uz = A2[b * 3 + 2] - A2[a * 3 + 2], wx = A2[c * 3] - A2[a * 3], wy = A2[c * 3 + 1] - A2[a * 3 + 1], wz = A2[c * 3 + 2] - A2[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const v of [a, b, c]) { NN[v * 3] += nx; NN[v * 3 + 1] += ny; NN[v * 3 + 2] += nz; } }
  for (let i = 0; i < NN.length; i += 3) { const l = Math.hypot(NN[i], NN[i + 1], NN[i + 2]) || 1; NN[i] /= l; NN[i + 1] /= l; NN[i + 2] /= l; }
  // наружу: если нормаль смотрит к центру, переворачиваем
  const c = [0, 0, 0]; for (let i = 0; i < m.pos.length; i += 3) { c[0] += m.pos[i]; c[1] += m.pos[i + 1]; c[2] += m.pos[i + 2]; } c.forEach((x, k) => c[k] = x / (m.pos.length / 3));
  let dot = 0; for (let i = 0; i < m.pos.length; i += 3) dot += (m.pos[i] - c[0]) * NN[i] + (m.pos[i + 1] - c[1]) * NN[i + 1] + (m.pos[i + 2] - c[2]) * NN[i + 2];
  if (dot < 0) { for (let i = 0; i < NN.length; i++) NN[i] = -NN[i]; for (let t = 0; t < m.idx.length; t += 3) { const x = m.idx[t + 1]; m.idx[t + 1] = m.idx[t + 2]; m.idx[t + 2] = x; } }
  return { pos: m.pos, nrm: NN, idx: m.idx };
})();
const headDrop = new Set(); { let fr = [...head].filter(v => N1[v].some(u => !head.has(u))); const dd = new Map(fr.map(v => [v, 0])); for (let d = 1; fr.length; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (head.has(u) && !dd.has(u)) { dd.set(u, d); nx.push(u); } fr = nx; } for (const [v, d] of dd) if (d >= +(process.env.HDROP || 5)) headDrop.add(v); }

// 4) нормали
function normals() { const N = new Float64Array(V.length);
  for (const f of F) for (let t = 1; t < f.length - 1; t++) { const a = f[0], b = f[t], c = f[t + 1];
    const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2], wx = V[c * 3] - V[a * 3], wy = V[c * 3 + 1] - V[a * 3 + 1], wz = V[c * 3 + 2] - V[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; } }
  for (let i = 0; i < NV; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; } return N; }
let N = normals();

// 5) расстояние до границы групп (по рёбрам) -> бороздки и вес роста
const D = new Float64Array(NV).fill(1e9), heap = [];
const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m == i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
// начало отсчёта - точка на ребре, где плавная граница пересекает его (а не сама вершина) - бороздка идёт ровно
for (let v = 0; v < NV; v++) for (const u of N1[v]) { if (lab[u] == lab[v]) continue; const fv = Math.max(1e-6, fdiff(v, lab[v], lab[u])), fu = Math.max(1e-6, fdiff(u, lab[u], lab[v])), t = fv / (fv + fu);
  const d = t * Math.hypot(V[u * 3] - V[v * 3], V[u * 3 + 1] - V[v * 3 + 1], V[u * 3 + 2] - V[v * 3 + 2]); if (d < D[v]) { D[v] = d; push(d, v); } }
while (heap.length) { const [d, v] = pop(); if (d > D[v]) continue; for (const u of N1[v]) { const e = d + Math.hypot(V[u * 3] - V[v * 3], V[u * 3 + 1] - V[v * 3 + 1], V[u * 3 + 2] - V[v * 3 + 2]); if (e < D[u]) { D[u] = e; push(e, u); } } }
const DEP = +(process.env.DEP || (SEX == 'male' ? 0.0018 : 0.0012)), WID = +(process.env.WID || 0.007);
for (let i = 0; i < NV; i++) { if (HEADB.test(JM.bone[i] || '') || HANDB.test(JM.bone[i] || '') || FOOTB.test(JM.bone[i] || '')) continue; const k = DEP * Math.exp(-((D[i] / WID) ** 2)); V[i * 3] -= N[i * 3] * k; V[i * 3 + 1] -= N[i * 3 + 1] * k; V[i * 3 + 2] -= N[i * 3 + 2] * k; }
// пресс «кубиками»: белая линия по центру и три поперечные перемычки (глубже у мужчин)
{
  const ai = SOFT.idx.get('abs'); let y0 = 1e9, y1 = -1e9, hw = 0;
  for (let i = 0; i < NV; i++) if (lab[i] == 'abs') { y0 = Math.min(y0, V[i * 3 + 1]); y1 = Math.max(y1, V[i * 3 + 1]); hw = Math.max(hw, Math.abs(V[i * 3])); }
  const DA = +(process.env.DABS || (SEX == 'male' ? 0.0042 : 0.0)), H = y1 - y0;
  for (let i = 0; i < NV; i++) { const m = SOFT.A[i * SOFT.K + ai]; if (m < 0.05) continue; const x = V[i * 3], y = V[i * 3 + 1];
    let k = Math.exp(-((x / 0.0055) ** 2)) * (y > y0 + H * 0.12 ? 1 : 0.4);
    for (const f of [0.5, 0.68, 0.85]) { const yl = y0 + H * f + 0.012 * (x / hw) ** 2; k = Math.max(k, 0.8 * Math.exp(-(((y - yl) / 0.0055) ** 2)) * Math.max(0, 1 - (Math.abs(x) / hw) ** 4)); }
    const d = DA * k * Math.min(1, m * 1.6); V[i * 3] -= N[i * 3] * d; V[i * 3 + 1] -= N[i * 3 + 1] * d; V[i * 3 + 2] -= N[i * 3 + 2] * d; }
}
if (SEX == 'female') { const T = new Set(); for (let i = 0; i < NV; i++) if (lab[i] == 'top') T.add(i); smoothSet(T, +(process.env.TOPIT || 45), 0.5, 0); smoothSet(grow(T, 2), 6); N = normals(); }
if (SEX == 'female') for (let i = 0; i < NV; i++) if (lab[i] == 'top') { const k = 0.0015; V[i * 3] += N[i * 3] * k; V[i * 3 + 1] += N[i * 3 + 1] * k; V[i * 3 + 2] += N[i * 3 + 2] * k; }
N = normals();
const GW = new Float32Array(NV); for (let i = 0; i < NV; i++) { const t = Math.min(1, Math.max(0, (D[i] - 0.002) / 0.02)); GW[i] = lab[i] == 'skin' || lab[i] == 'top' ? 0 : t * t * (3 - 2 * t); }

// 6) рост приводим к высоте прежней модели (1,717 м), чтобы камера и подписи не менялись
let h = 0; for (let i = 1; i < V.length; i += 3) h = Math.max(h, V[i]); const SC = 1.717 / h;
for (let i = 0; i < V.length; i++) V[i] *= SC;

// 7) раскладываем на группы. Треугольник на границе двух групп режем по плавной линии (без «лесенки»).
const XP = [], XN = [], XW = [], xkey = new Map();
const gp = (id, k) => id < NV ? V[id * 3 + k] : XP[(id - NV) * 3 + k], gn = (id, k) => id < NV ? N[id * 3 + k] : XN[(id - NV) * 3 + k], gw = id => id < NV ? GW[id] : XW[id - NV];
const cut = (a, b, t) => { const k = a < b ? a + ',' + b : b + ',' + a; if (xkey.has(k)) return xkey.get(k); const tt = a < b ? t : 1 - t, [p, q] = a < b ? [a, b] : [b, a];
  const id = NV + XW.length; for (let c = 0; c < 3; c++) XP.push(gp(p, c) + (gp(q, c) - gp(p, c)) * tt);
  let nx = gn(p, 0) + (gn(q, 0) - gn(p, 0)) * tt, ny = gn(p, 1) + (gn(q, 1) - gn(p, 1)) * tt, nz = gn(p, 2) + (gn(q, 2) - gn(p, 2)) * tt; const l = Math.hypot(nx, ny, nz) || 1; XN.push(nx / l, ny / l, nz / l);
  XW.push(0); xkey.set(k, id); return id; };
const groups = {}; const addT = (g, a, b, c) => (groups[g] = groups[g] || []).push([a, b, c]);
for (const f of F) { if (f.every(v => headDrop.has(v))) continue;
  for (let t = 1; t < f.length - 1; t++) { const T = [f[0], f[t], f[t + 1]], L = T.map(v => lab[v]), U = [...new Set(L)];
    if (U.length == 1) { addT(U[0], ...T); continue; }
    if (U.length == 3) { const g = L.find(x => x != 'skin') || L[0]; addT(g, ...T); continue; }
    // две группы: многоугольник каждой по знаку f = принадлежность(a) - принадлежность(b)
    const [ga, gb] = U, fv = T.map(v => fdiff(v, ga, gb));
    for (const [g, sg] of [[ga, 1], [gb, -1]]) { const poly = [];
      for (let k = 0; k < 3; k++) { const p = T[k], q = T[(k + 1) % 3], fp = fv[k] * sg, fq = fv[(k + 1) % 3] * sg;
        if (fp >= 0) poly.push(p); if ((fp >= 0) != (fq >= 0)) poly.push(cut(p, q, fv[k] / (fv[k] - fv[(k + 1) % 3]))); }
      for (let k = 1; k < poly.length - 1; k++) addT(g, poly[0], poly[k], poly[k + 1]); } } }
const doc = new Document(), buf = doc.createBuffer(), sc = doc.createScene('hero'); let tot = 0; const rep = {};
const RATIO = +(process.env.RATIO || 0.5);
for (const [g, FS] of Object.entries(groups)) {
  const map = new Map(), P = [], NN = [], W = [], I = [];
  const id = v => { if (!map.has(v)) { map.set(v, P.length / 3); P.push(gp(v, 0), gp(v, 1), gp(v, 2)); NN.push(gn(v, 0), gn(v, 1), gn(v, 2)); W.push(gw(v)); } return map.get(v); };
  for (const [a, b, c] of FS) I.push(id(a), id(b), id(c));
  if (g == 'skin') { const b0 = P.length / 3; for (let i = 0; i < HEADSHELL.pos.length; i++) { P.push(HEADSHELL.pos[i] * SC); NN.push(HEADSHELL.nrm[i]); } for (let i = 0; i < HEADSHELL.pos.length / 3; i++) W.push(0); for (const v of HEADSHELL.idx) I.push(v + b0); }
  const pos = new Float32Array(P), idx = new Uint32Array(I);
  const tgt = Math.floor(idx.length * (g == 'skin' ? RATIO * 0.8 : RATIO) / 3) * 3;
  const [si] = MeshoptSimplifier.simplify(idx, pos, 3, tgt, 0.004, ['LockBorder']);
  const m2 = new Int32Array(P.length / 3).fill(-1), P2 = [], N2 = [], W2 = [], I2 = new Uint32Array(si.length);
  for (let i = 0; i < si.length; i++) { const v = si[i]; if (m2[v] < 0) { m2[v] = P2.length / 3; P2.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); N2.push(NN[v * 3], NN[v * 3 + 1], NN[v * 3 + 2]); W2.push(W[v]); } I2[i] = m2[v]; }
  const vc = P2.length / 3;
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P2)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N2)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(vc < 65536 ? new Uint16Array(I2) : I2).setBuffer(buf));
  if (g != 'skin' && g != 'top') prim.setAttribute('_GROW', doc.createAccessor().setType('SCALAR').setArray(new Float32Array(W2)).setBuffer(buf));
  sc.addChild(doc.createNode(g).setMesh(doc.createMesh(g).addPrimitive(prim)));
  rep[g] = I2.length / 3; tot += I2.length / 3;
}
doc.getRoot().getAsset().copyright = 'Superhero hero body: MakeHuman/MPFB base mesh (CC0). Muscle group layout derived from Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0, based on BodyParts3D (CC BY 4.0) and Z-Anatomy (CC BY-SA 4.0).';
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await doc.transform(quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 14, quantizeNormal: 10 }), meshoptFn({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(OUT, doc);
console.log(SEX, 'tris', tot, 'groups', Object.keys(rep).length, JSON.stringify(rep), 'bytes', fs.statSync(OUT).size, 'scale', SC.toFixed(3));
