// Готовит модель героя для Superhero из Écorché (github.com/Charleeh/ecorche, CC BY-SA 4.0):
// поверхностные мышцы раскладываются по 23 группам приложения, кости - одной группой,
// каждая группа - одна сетка (обе стороны), упрощение под телефоны, сжатие meshopt.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, meshopt as meshoptFn } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mat4, vec3 } from 'gl-matrix';
import fs from 'fs';

await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const src = await io.read('./ecorche.glb');

// имя структуры -> группа приложения
const R = [
  [/clavicular part of .* pectoralis/i, 'chest_up'], [/pectoralis major/i, 'chest'],
  [/clavicular part of .* deltoid/i, 'delt_f'], [/acromial part of .* deltoid/i, 'delt_m'], [/spinal part of .* deltoid/i, 'delt_r'],
  [/infraspinatus|teres minor/i, 'delt_r'],
  [/descending part of .* trapezius|levator scapulae/i, 'traps'], [/(transverse|ascending) part of .* trapezius/i, 'midback'],
  [/latissimus|teres major/i, 'lats'], [/thoracolumbar fascia/i, 'lowback'],
  [/rectus abdominis|linea alba/i, 'abs'], [/external oblique/i, 'obliques'], [/serratus anterior/i, 'serratus'],
  [/biceps brachii|brachialis|coracobrachialis/i, 'biceps'], [/triceps brachii|anconeus/i, 'triceps'],
  [/brachioradialis|carpi|pronator teres|palmaris longus|digitorum superficialis|extensor digitorum(?! longus)|extensor digiti minimi|pollicis longus|pollicis brevis(?=.*hand)?|abductor pollicis longus|flexor retinaculum/i, 'forearm'],
  [/gluteus maximus/i, 'glutes'], [/gluteus medius|tensor fasciae latae/i, 'glute_med'],
  [/rectus femoris|vastus|sartorius/i, 'quads'], [/adductor longus|adductor magnus|gracilis|pectineus/i, 'adductors'],
  [/biceps femoris|semitendinosus|semimembranosus/i, 'hams'], [/gastrocnemius|soleus|calcaneal tendon/i, 'calves'],
  [/tibialis anterior|extensor digitorum longus|extensor hallucis longus|fibularis/i, 'tibialis'],
  [/sternocleidomastoid|splenius capitis|omohyoid|sternohyoid|sternothyroid|thyrohyoid/i, 'neck'],
  [/iliotibial tract/i, 'tract'],
];
function groupOf(name, layer) {
  if (layer === 'Skeleton') return 'bone';
  if (layer === 'Deep muscles') return null;
  for (const [re, g] of R) if (re.test(name)) return g;
  return 'other';   // мимика, кисти, стопы - просто мышцы без уровня
}

const G = {};   // группа -> {pos:[], idx:[]}
const root = src.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
const unk = new Set();
// Голова, кисти и стопы у анатомической модели выглядят жутко (череп, глаза, зубы, кости пальцев).
// Их заменяем гладкой «скульптурной кожей»: облако точек этих частей -> поле расстояний -> поверхность -> сглаживание.
const HAND_BONE = /phalanx of .*(finger|thumb)|metacarpal|scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate|sesamoid.*hand/i;
const FOOT_BONE = /phalanx of .*toe|metatarsal|talus|calcaneus|navicular|cuboid|cuneiform|sesamoid.*foot/i;
function worldPts(node, dense) {
  const W = node.getWorldMatrix(), out = [], e = [0, 0, 0], v = vec3.create();
  for (const p of node.getMesh().listPrimitives()) {
    const A = p.getAttribute('POSITION'), I = p.getIndices(), Q = [];
    for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); vec3.transformMat4(v, e, W); Q.push(v[0], v[1], v[2]); out.push(v[0], v[1], v[2]); }
    if (!dense || !I) continue;
    // точки по поверхности треугольников, шаг ~0,8 мм - чтобы в поле расстояний не было дыр
    for (let t = 0; t < I.getCount(); t += 3) {
      const a = I.getScalar(t) * 3, b = I.getScalar(t + 1) * 3, c = I.getScalar(t + 2) * 3;
      const L = Math.max(Math.hypot(Q[a] - Q[b], Q[a + 1] - Q[b + 1], Q[a + 2] - Q[b + 2]), Math.hypot(Q[a] - Q[c], Q[a + 1] - Q[c + 1], Q[a + 2] - Q[c + 2]), Math.hypot(Q[b] - Q[c], Q[b + 1] - Q[c + 1], Q[b + 2] - Q[c + 2]));
      const n = Math.ceil(L / 0.0008); if (n < 2) continue;
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, w = j / n, r = 1 - u - w; out.push(Q[a] * r + Q[b] * u + Q[c] * w, Q[a + 1] * r + Q[b + 1] * u + Q[c + 1] * w, Q[a + 2] * r + Q[b + 2] * u + Q[c + 2] * w); }
    }
  }
  return out;
}
const bbox = P => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i + k]); b[k + 3] = Math.max(b[k + 3], P[i + k]); } return b; };
// первый проход: рамки кистей и стоп по костям
const BOX = {};
function scan(node, layer) {
  if (node.getMesh() && layer === 'Skeleton') {
    const n = node.getName(), side = /left/i.test(n) ? 'L' : 'R', kind = HAND_BONE.test(n) ? 'hand' : FOOT_BONE.test(n) ? 'foot' : null;
    if (kind) { const b = bbox(worldPts(node)), k = kind + side, o = BOX[k] = BOX[k] || [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < 3; i++) { o[i] = Math.min(o[i], b[i]); o[i + 3] = Math.max(o[i + 3], b[i + 3]); } }
  }
  for (const c of node.listChildren()) scan(c, layer || (['Skeleton', 'Deep muscles', 'Superficial muscles'].includes(c.getName()) ? c.getName() : null));
}
for (const c of scene.listChildren()) scan(c, null);
const SH = { head: [], handL: [], handR: [], footL: [], footR: [] };
function regionOf(node, layer, g) {
  const n = node.getName();
  if (layer === 'Deep muscles') return null;
  const P = worldPts(node, true), b = bbox(P), c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
  if (g !== 'neck' && b[1] > 1.495 && !/vertebra|disk|hyoid/i.test(n)) return ['head', P];
  for (const k of ['handL', 'handR', 'footL', 'footR']) { const B = BOX[k], m = 0.012; if (B && c[0] > B[0] - m && c[0] < B[3] + m && c[1] > B[1] - m && c[1] < B[4] + m && c[2] > B[2] - m && c[2] < B[5] + m) return [k, P]; }
  return null;
}
function walk(node, layer) {
  const m = node.getMesh();
  if (m) {
    let g = groupOf(node.getName(), layer);
    const rg = g && regionOf(node, layer, g);
    if (rg) { const A = SH[rg[0]]; for (const v of rg[1]) A.push(v); g = null; }
    if (g) {
      if (g === 'other' && layer !== 'Skeleton') unk.add(node.getName().replace(/^(Left|Right) /, ''));
      const W = node.getWorldMatrix(), o = (G[g] = G[g] || { pos: [], idx: [] });
      for (const p of m.listPrimitives()) {
        const A = p.getAttribute('POSITION'), I = p.getIndices(), base = o.pos.length / 3, e = [0, 0, 0], v = vec3.create();
        for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); vec3.transformMat4(v, e, W); o.pos.push(v[0], v[1], v[2]); }
        if (I) for (let i = 0; i < I.getCount(); i++) o.idx.push(I.getScalar(i) + base);
        else for (let i = 0; i < A.getCount(); i++) o.idx.push(base + i);
      }
    }
  }
  for (const c of node.listChildren()) walk(c, layer || (['Skeleton', 'Deep muscles', 'Superficial muscles'].includes(c.getName()) ? c.getName() : null));
}
for (const c of scene.listChildren()) walk(c, null);

// ---------- «кожа»: поле расстояний + surface nets + сглаживание Таубина ----------
function shell(P, R, h, iters) {
  const b = bbox(P), pad = R + 3 * h, o = [b[0] - pad, b[1] - pad, b[2] - pad];
  const nx = Math.ceil((b[3] - b[0] + 2 * pad) / h) + 1, ny = Math.ceil((b[4] - b[1] + 2 * pad) / h) + 1, nz = Math.ceil((b[5] - b[2] + 2 * pad) / h) + 1;
  const N = nx * ny * nz, F = new Float32Array(N).fill(R * 4), id = (i, j, k) => i + nx * (j + ny * k), rc = Math.ceil(R / h) + 1;
  for (let p = 0; p < P.length; p += 3) {
    const x = P[p], y = P[p + 1], z = P[p + 2], gi = Math.round((x - o[0]) / h), gj = Math.round((y - o[1]) / h), gk = Math.round((z - o[2]) / h);
    for (let k = Math.max(0, gk - rc); k <= Math.min(nz - 1, gk + rc); k++) for (let j = Math.max(0, gj - rc); j <= Math.min(ny - 1, gj + rc); j++) for (let i = Math.max(0, gi - rc); i <= Math.min(nx - 1, gi + rc); i++) {
      const dx = o[0] + i * h - x, dy = o[1] + j * h - y, dz = o[2] + k * h - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), q = id(i, j, k); if (d < F[q]) F[q] = d;
    }
  }
  // заливаем пустоты внутри (полость черепа): снаружи - всё, до чего дошли с края сетки
  const out = new Uint8Array(N), st = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i == 0 || j == 0 || k == 0 || i == nx - 1 || j == ny - 1 || k == nz - 1) { const q = id(i, j, k); out[q] = 1; st.push(q); }
  while (st.length) { const q = st.pop(), i = q % nx, j = (q / nx | 0) % ny, k = q / (nx * ny) | 0;
    for (const [a, b2, c2] of [[i + 1, j, k], [i - 1, j, k], [i, j + 1, k], [i, j - 1, k], [i, j, k + 1], [i, j, k - 1]]) { if (a < 0 || b2 < 0 || c2 < 0 || a >= nx || b2 >= ny || c2 >= nz) continue; const r = id(a, b2, c2); if (!out[r] && F[r] >= R) { out[r] = 1; st.push(r); } } }
  const S = new Float32Array(N); for (let q = 0; q < N; q++) S[q] = out[q] ? F[q] - R : Math.min(F[q] - R, -h * 0.5);
  // surface nets: вершина в каждой клетке, где знак меняется
  const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), V = [], cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [], pos = [];
    for (let t = 0; t < 8; t++) { const a = i + (t & 1), b2 = j + (t >> 1 & 1), c2 = k + (t >> 2 & 1); c.push(S[id(a, b2, c2)]); pos.push([a, b2, c2]); }
    let neg = 0; for (const v of c) if (v < 0) neg++; if (neg == 0 || neg == 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b2] of E) { if ((c[a] < 0) == (c[b2] < 0)) continue; const t = c[a] / (c[a] - c[b2]); sx += pos[a][0] + (pos[b2][0] - pos[a][0]) * t; sy += pos[a][1] + (pos[b2][1] - pos[a][1]) * t; sz += pos[a][2] + (pos[b2][2] - pos[a][2]) * t; n++; }
    vid[cid(i, j, k)] = V.length / 3; V.push(o[0] + sx / n * h, o[1] + sy / n * h, o[2] + sz / n * h);
  }
  const I = [], quad = (a, b2, c2, d, flip) => { if ([a, b2, c2, d].some(v => v < 0)) return; if (flip) I.push(a, c2, b2, a, d, c2); else I.push(a, b2, c2, a, c2, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = S[id(i, j, k)] < 0;
    if (i < nx - 1 && s0 != (S[id(i + 1, j, k)] < 0)) quad(vid[cid(i, j - 1, k - 1)], vid[cid(i, j, k - 1)], vid[cid(i, j, k)], vid[cid(i, j - 1, k)], !s0);
    if (j < ny - 1 && s0 != (S[id(i, j + 1, k)] < 0)) quad(vid[cid(i - 1, j, k - 1)], vid[cid(i - 1, j, k)], vid[cid(i, j, k)], vid[cid(i, j, k - 1)], !s0);
    if (k < nz - 1 && s0 != (S[id(i, j, k + 1)] < 0)) quad(vid[cid(i - 1, j - 1, k)], vid[cid(i, j - 1, k)], vid[cid(i, j, k)], vid[cid(i - 1, j, k)], !s0);
  }
  // сглаживание Таубина: убирает ступеньки и мелкие черты, но не сжимает форму
  const nv = V.length / 3, nb = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < I.length; t += 3) for (let a = 0; a < 3; a++) { nb[I[t + a]].add(I[t + (a + 1) % 3]); nb[I[t + a]].add(I[t + (a + 2) % 3]); }
  const NB = nb.map(s => [...s]), T = new Float64Array(V.length);
  for (let it = 0; it < iters * 2; it++) { const lam = it % 2 ? -0.53 : 0.5;
    for (let v = 0; v < nv; v++) { const L = NB[v]; if (!L.length) { T[v * 3] = V[v * 3]; T[v * 3 + 1] = V[v * 3 + 1]; T[v * 3 + 2] = V[v * 3 + 2]; continue; } let x = 0, y = 0, z = 0; for (const u of L) { x += V[u * 3]; y += V[u * 3 + 1]; z += V[u * 3 + 2]; } x /= L.length; y /= L.length; z /= L.length;
      T[v * 3] = V[v * 3] + lam * (x - V[v * 3]); T[v * 3 + 1] = V[v * 3 + 1] + lam * (y - V[v * 3 + 1]); T[v * 3 + 2] = V[v * 3 + 2] + lam * (z - V[v * 3 + 2]); }
    for (let q = 0; q < V.length; q++) V[q] = T[q]; }
  return { pos: V, idx: I };
}
// голова - гладкая «голова манекена»: по каждому направлению от центра берём самую дальнюю точку черепа
// (впадины глаз и рта заполняются), потом сильно сглаживаем. Остаются только форма черепа, челюсть и мягкий нос.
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
  for (let t = 0; t <= ST; t++) for (let p = 0; p < SP; p++) { const th = t / ST * Math.PI, ph = p / SP * 2 * Math.PI, r = samp(th, ph) + 0.002; V.push(C[0] + r * Math.sin(th) * Math.cos(ph - Math.PI), C[1] + r * Math.cos(th), C[2] + r * Math.sin(th) * Math.sin(ph - Math.PI)); }
  for (let t = 0; t < ST; t++) for (let p = 0; p < SP; p++) { const a = t * SP + p, b2 = t * SP + (p + 1) % SP, c = (t + 1) * SP + p, d = (t + 1) * SP + (p + 1) % SP; I.push(a, b2, c, b2, d, c); }
  return { pos: V, idx: I };
}
// сухожилия предплечья и голени, которые лезут на кисть и стопу поверх «кожи», обрезаем по рамкам кистей и стоп
for (const [g, o] of Object.entries(G)) {
  const inB = i => { const x = o.pos[i * 3], y = o.pos[i * 3 + 1], z = o.pos[i * 3 + 2]; for (const k of ['handL', 'handR', 'footL', 'footR']) { const B = BOX[k], m = k.startsWith('hand') ? 0.004 : 0.002; if (B && x > B[0] - m && x < B[3] + m && y > B[1] - m && y < B[4] + (k.startsWith('hand') ? -0.012 : -0.01) && z > B[2] - m && z < B[5] + m) return true; } return false; };
  const keep = []; let cut = 0;
  for (let t = 0; t < o.idx.length; t += 3) { if (inB(o.idx[t]) || inB(o.idx[t + 1]) || inB(o.idx[t + 2])) { cut++; continue; } keep.push(o.idx[t], o.idx[t + 1], o.idx[t + 2]); }
  if (cut) { o.idx = keep; console.log('cut', g, cut); }
}
if (process.env.DUMP) {
  const D = {};
  for (const [g, o] of Object.entries(G)) { if (g === 'skin') continue; const used = new Set(o.idx), P = []; let k = 0; for (const v of used) { if (k++ % 2) continue; P.push(+o.pos[v * 3].toFixed(4), +o.pos[v * 3 + 1].toFixed(4), +o.pos[v * 3 + 2].toFixed(4)); } D[g] = P; }
  fs.writeFileSync(process.env.DUMP, JSON.stringify(D)); console.log('dumped', Object.keys(D).length);
}
const SHP = { head: [10, 2, 140, 9000], handL: [3, 1.2, 6, 5000], handR: [3, 1.2, 6, 5000], footL: [4, 1.6, 8, 3500], footR: [4, 1.6, 8, 3500] };
G.skin = { pos: [], idx: [] };
for (const [k, P] of Object.entries(SH)) {
  if (!P.length) continue;
  const [R, h, it, tt] = SHP[k], t0 = Date.now(), m = k == 'head' ? headShell(P) : shell(P, R / 1000, h / 1000, it), base = G.skin.pos.length / 3;
  { const pos = new Float32Array(m.pos), idx = new Uint32Array(m.idx); const [si] = MeshoptSimplifier.simplify(idx, pos, 3, tt * 3, 0.02, []); m.idx = [...si]; }
  for (const v of m.pos) G.skin.pos.push(v); for (const v of m.idx) G.skin.idx.push(v + base);
  console.log('shell', k, 'pts', P.length / 3, 'verts', m.pos.length / 3, 'tris', m.idx.length / 3, Date.now() - t0, 'ms');
}

// упрощение: кости сильнее, мышцы аккуратнее
const RATIO = { skin: 1, bone: 0.1, other: 0.12, tract: 0.4, forearm: 0.22, serratus: 0.2, neck: 0.25, obliques: 0.1, abs: 0.25, lats: 0.3 };
const out = new Document(); const buf = out.createBuffer(); const sc = out.createScene('hero');
let total = 0; const report = {};
for (const [g, o] of Object.entries(G)) {
  const pos = new Float32Array(o.pos), idx = new Uint32Array(o.idx);
  // склеиваем одинаковые вершины, иначе упрощение не видит соседей
  const [remap, uniq] = MeshoptSimplifier.generateVertexRemap ? [null, 0] : [null, 0];
  const r = RATIO[g] ?? 0.45, target = Math.max(300, Math.floor(idx.length * r / 3) * 3);
  const [sidx] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.01, ['LockBorder']);
  // убираем неиспользуемые вершины
  const map = new Int32Array(pos.length / 3).fill(-1), P = [];
  const I2 = new Uint32Array(sidx.length);
  for (let i = 0; i < sidx.length; i++) { let v = sidx[i]; if (map[v] < 0) { map[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } I2[i] = map[v]; }
  // гладкие нормали (вершины в одной точке усредняются - без швов между частями мышцы)
  const N = new Float32Array(P.length), key = new Map(), kv = new Int32Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) { const k = Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4); if (!key.has(k)) key.set(k, key.size); kv[i] = key.get(k); }
  const acc = new Float32Array(key.size * 3);
  for (let t = 0; t < I2.length; t += 3) {
    const a = I2[t], b = I2[t + 1], c = I2[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const v of [a, b, c]) { const k = kv[v]; acc[k * 3] += nx; acc[k * 3 + 1] += ny; acc[k * 3 + 2] += nz; }
  }
  for (let i = 0; i < P.length / 3; i++) { const k = kv[i]; let x = acc[k * 3], y = acc[k * 3 + 1], z = acc[k * 3 + 2]; const l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; }
  const vc = P.length / 3;
  const pa = out.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf);
  const na = out.createAccessor().setType('VEC3').setArray(N).setBuffer(buf);
  const ia = out.createAccessor().setType('SCALAR').setArray(vc < 65536 ? new Uint16Array(I2) : I2).setBuffer(buf);
  const prim = out.createPrimitive().setAttribute('POSITION', pa).setAttribute('NORMAL', na).setIndices(ia);
  const mesh = out.createMesh(g).addPrimitive(prim);
  sc.addChild(out.createNode(g).setMesh(mesh));
  report[g] = Math.round(I2.length / 3); total += I2.length / 3;
}
out.getRoot().getAsset().copyright = 'Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D © The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0. Adapted for Superhero (simplified, grouped).';
out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await out.transform(quantize({ quantizePosition: 14, quantizeNormal: 10 }), meshoptFn({ encoder: MeshoptEncoder, level: 'medium' }));
const io2 = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await io2.write('./hero.glb', out);
console.log('triangles', Math.round(total), report);
console.log('unmapped (other):', [...unk].sort().join(' | '));
console.log('bytes', fs.statSync('./hero.glb').size);
