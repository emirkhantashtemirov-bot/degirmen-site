// Superhero: тело героя из MakeHuman (MPFB, CC0) с разметкой 23 групп мышц.
// Разметка берётся с анатомической модели Écorché (ближайшая мышца), между мышцами - лёгкие бороздки,
// голова, кисти и стопы - гладкие «как у манекена». Запуск: node mh_build.mjs male|female
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, meshopt as meshoptFn } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
// настройки головы статуи по умолчанию (лицо - гладкий купол на настоящем черепе)
for (const [k, v] of Object.entries({ HEADP: '2', HCUT: '1', FR: '0.1', FZ0: '0.5', FZ1: '0.66', FY0: '0.74', FY1: '0.84', FX0: '0.4', FX1: '0.5', HTI: '300' })) if (process.env[k] == null) process.env[k] = v;
const SEX = process.argv[2] || 'male', DIR = process.env.DIR || './';
const ARM = +(process.env.ARM || 24), OUT = process.env.OUT || `./hero-${SEX[0]}.glb`;
const obj = f => { const V = [], F = []; for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (l[0] == 'v' && l[1] == ' ') { const a = l.split(' '); V.push(+a[1], +a[2], +a[3]); } else if (l[0] == 'f') F.push(l.slice(2).trim().split(' ').map(x => +x - 1)); } return { V: new Float64Array(V), F }; };
const { V: V0, F } = obj(DIR + `mh_${SEX}.obj`), J = JSON.parse(fs.readFileSync(DIR + `mh_${SEX}_groups.json`)), JM = JSON.parse(fs.readFileSync(DIR + 'mh_male_groups.json'));
// голова статуи (HEADP=2): полости век, рта и ноздрей (всё, что спрятано глубже наружной поверхности лица) вырезаем -
// получившиеся отверстия ниже закрываются «веером», и лицо потом натягивается гладким куполом без складок
if (process.env.HEADP == '2' && process.env.HCUT == '1') {
  const HB = /^(head|jaw|oris|levator|orbicularis|oculi|risorius|eye|ear|tongue|temporalis|mandible|nose|cheek)/, hv = []; for (let i = 0; i < V0.length / 3; i++) if (HB.test(JM.bone[i] || '')) hv.push(i);
  const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const v of hv) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], V0[v * 3 + k]); bb[k + 3] = Math.max(bb[k + 3], V0[v * 3 + k]); }
  const hc = [(bb[0] + bb[3]) / 2, bb[1] + (bb[4] - bb[1]) * 0.5, bb[2] + (bb[5] - bb[2]) * 0.42], NT2 = 90, NP2 = 180, R2 = new Float64Array(NT2 * NP2);
  const A = v => { const x = V0[v * 3] - hc[0], y = V0[v * 3 + 1] - hc[1], z = V0[v * 3 + 2] - hc[2], r = Math.hypot(x, y, z); return [Math.min(NT2 - 1, Math.acos(y / r) / Math.PI * NT2 | 0), Math.min(NP2 - 1, (Math.atan2(z, x) + Math.PI) / (2 * Math.PI) * NP2 | 0), r]; };
  for (const v of hv) { const [t, q, r] = A(v); R2[t * NP2 + q] = Math.max(R2[t * NP2 + q], r); }
  const cav = new Set(); for (const v of hv) { if (V0[v * 3 + 2] < hc[2] + 0.01) continue; const [t, q, r] = A(v); let m = 0; m = R2[t * NP2 + q]; if (r < m - +(process.env.CAV || 0.008)) cav.add(v); }
  const n0 = F.length; for (let i = F.length - 1; i >= 0; i--) if (F[i].some(v => cav.has(v))) F.splice(i, 1);
  // от вырезания могут остаться оторванные островки (глазные яблоки, язык) - их тоже убираем
  const nb = new Map(); for (const f of F) for (let i = 0; i < f.length; i++) { const a2 = f[i], b2 = f[(i + 1) % f.length]; if (!nb.has(a2)) nb.set(a2, []); nb.get(a2).push(b2); }
  const comp = new Map(); let best = -1, bn = 0, ci = 0; for (const st of nb.keys()) { if (comp.has(st)) continue; const S2 = [st]; comp.set(st, ci); let n = 0; while (S2.length) { const v = S2.pop(); n++; for (const u of nb.get(v) || []) if (!comp.has(u)) { comp.set(u, ci); S2.push(u); } } if (n > bn) { bn = n; best = ci; } ci++; }
  for (let i = F.length - 1; i >= 0; i--) if (comp.get(F[i][0]) != best) F.splice(i, 1);
  console.log('face cavities cut', cav.size, 'verts', n0 - F.length, 'faces, pieces', ci);
}
// дыры глаз и рта закрываем «веером» к центру дыры - голова манекена получается цельной
const V = (() => {
  const NV0 = V0.length / 3, ec = new Map();
  for (const f of F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a; ec.set(k, (ec.get(k) || 0) + 1); }
  const nxt = new Map(); for (const f of F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a; if (ec.get(k) == 1) nxt.set(b, a); }
  const seen = new Set(), add = []; let id = NV0;
  for (const st of nxt.keys()) { if (seen.has(st)) continue; const loop = []; let v = st; while (v != null && !seen.has(v)) { seen.add(v); loop.push(v); v = nxt.get(v); }
    if (loop.length < 3 || !loop.every(u => /^(head|jaw|oris|levator|orbicularis|oculi|risorius|eye|ear|tongue|temporalis|mandible|nose|cheek)/.test(JM.bone[u] || ''))) continue;
    let c = [0, 0, 0]; for (const u of loop) for (let k = 0; k < 3; k++) c[k] += V0[u * 3 + k]; c = c.map(x => x / loop.length);
    // заплатка кольцами к центру (а не одним «веером») - сетка такой же плотности, лицо потом гладкое без гребней
    const K = Math.max(0, Math.min(10, Math.round(loop.length / 7))); let prev = loop;
    for (let j = 1; j <= K; j++) { const ring = loop.map(u => { const t = j / (K + 1); for (let k = 0; k < 3; k++) add.push(V0[u * 3 + k] + (c[k] - V0[u * 3 + k]) * t); JM.bone.push('head'); J.bone.push('head'); J.armw.push([0, 0]); return id++; });
      for (let i = 0; i < loop.length; i++) F.push([prev[i], prev[(i + 1) % loop.length], ring[(i + 1) % loop.length], ring[i]]); prev = ring; }
    add.push(...c); for (let i = 0; i < loop.length; i++) F.push([prev[i], prev[(i + 1) % loop.length], id]); JM.bone.push('head'); J.bone.push('head'); J.armw.push([0, 0]); id++; }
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
// телосложение: полная и худая версии того же тела (та же сетка) - потом станут «морфами» модели
const VB0 = Float64Array.from(V), VAR = ['fat', 'slim'].map(n => { const a = new Float64Array(V.length); a.set(obj(DIR + `mh_${SEX}_${n}.obj`).V); pose(a, J, ARM); return a; });
const GDV = new Float64Array(V.length);   // сколько бороздки «вдавили» поверхность - у полного тела они заплывают
// мужская сетка в той же позе - для разметки (у женщины та же топология, метки переносим по номеру вершины)
const MV = SEX == 'male' ? V : (() => { const m = obj(DIR + 'mh_male.obj').V; pose(m, JM, +(process.env.ARMM || 30)); return m; })();

// 2) разметка по ближайшей ОТДЕЛЬНОЙ мышце Écorché (части: пучки трапеций, ромбовидные, круглые, головки трицепса...).
// Каждая часть входит в одну из 23 групп учёта. Глубоким мышцам (ромбовидные, разгибатели спины) даём фору по расстоянию,
// иначе их закрывают трапеции и широчайшие.
const EP = JSON.parse(fs.readFileSync(process.env.ECO || './eco_parts.json'));
const PARTS = EP.parts, PID = new Map(PARTS.map((p, k) => [p.id, k]));
const GRP = l => l == 'skin' ? 'skin' : PARTS[PID.get(l)].g;
let hM = 0; for (let i = 1; i < MV.length; i += 3) hM = Math.max(hM, MV[i]);
const s = hM / 1.714, dz = +(process.env.DZ || 0.040);
const cell = 0.02, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
// Подгонка по срезам: в каждом срезе по высоте ширину и толщину туловища (и каждой ноги отдельно) у Écorché
// приводим к размерам тела MakeHuman - мышцы ложатся на свои места, а не «съезжают» вперёд или назад.
const ARMG = new Set(['delt_f', 'delt_m', 'delt_r', 'biceps', 'triceps', 'forearm']), LEGG = new Set(['quads', 'adductors', 'hams', 'calves', 'tibialis']);
const regE = k => { const p = PARTS[k]; if (ARMG.has(p.g)) return 'arm'; if (LEGG.has(p.g) || (p.g == 'skin' && p.p == 'tendon')) return 'leg' + p.side; return 'torso'; };
const regM = i => { const b = JM.bone[i] || ''; if (/^(upperarm|lowerarm|wrist|finger|metacarpal)/.test(b)) return 'arm'; if (/^(upperleg|lowerleg|foot|toe)/.test(b)) return 'leg' + (b.endsWith('.L') ? 'L' : 'R'); if (/^(head|jaw|neck)/.test(b)) return 'head'; return 'torso'; };
const SL = 0.02, stat = () => ({}), SM = stat(), SE = stat();
const acc = (S, r, y, x, z) => { const k = r + ':' + Math.floor(y / SL); const o = S[k] || (S[k] = [1e9, -1e9, 1e9, -1e9, 0]); o[0] = Math.min(o[0], x); o[1] = Math.max(o[1], x); o[2] = Math.min(o[2], z); o[3] = Math.max(o[3], z); o[4]++; };
for (let i = 0; i < MV.length / 3; i++) { const r = regM(i); if (r == 'arm' || r == 'head') continue; acc(SM, r, MV[i * 3 + 1], MV[i * 3], MV[i * 3 + 2]); }
const EPX = new Float64Array(EP.pts.length);
for (let i = 0; i < EP.pts.length; i += 4) { EPX[i] = EP.pts[i] * s; EPX[i + 1] = EP.pts[i + 1] * s; EPX[i + 2] = EP.pts[i + 2] * s + dz; EPX[i + 3] = EP.pts[i + 3]; const r = regE(EP.pts[i + 3]); if (r != 'arm') acc(SE, r, EPX[i + 1], EPX[i], EPX[i + 2]); }
const sliceMap = (r, y) => { // средние по 5 соседним срезам
  const b = Math.floor(y / SL); let m = [0, 0, 0, 0], e = [0, 0, 0, 0], n = 0;
  for (let d = -2; d <= 2; d++) { const a = SM[r + ':' + (b + d)], c = SE[r + ':' + (b + d)]; if (!a || !c || a[4] < 8 || c[4] < 8) continue; for (let k = 0; k < 4; k++) { m[k] += a[k]; e[k] += c[k]; } n++; }
  if (!n) return null; for (let k = 0; k < 4; k++) { m[k] /= n; e[k] /= n; } return [m, e]; };
if (!process.env.NOSLICE) for (let i = 0; i < EPX.length; i += 4) { const r = regE(EPX[i + 3]); if (r == 'arm') continue; const M = sliceMap(r, EPX[i + 1]); if (!M) continue; const [m, e] = M;
  EPX[i] = m[0] + (EPX[i] - e[0]) * (m[1] - m[0]) / Math.max(0.01, e[1] - e[0]); EPX[i + 2] = m[2] + (EPX[i + 2] - e[2]) * (m[3] - m[2]) / Math.max(0.01, e[3] - e[2]); }
for (let i = 0; i < EPX.length; i += 4) { const x = EPX[i], y = EPX[i + 1], z = EPX[i + 2], k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(x, y, z, EPX[i + 3]); }
const HEADB = /^(head|jaw|oris|levator|orbicularis|oculi|risorius|eye|ear|tongue|temporalis|mandible|nose|cheek)/, HANDB = /^(finger|metacarpal|wrist)/, FOOTB = /^(foot|toe)/;
const lab = new Array(NV);
for (let i = 0; i < NV; i++) {
  const b = JM.bone[i] || '';
  if (HEADB.test(b) || HANDB.test(b) || FOOTB.test(b) || i * 3 >= MV.length) { lab[i] = 'skin'; continue; }
  const x = MV[i * 3], y = MV[i * 3 + 1], z = MV[i * 3 + 2]; let best = y / hM < 0.55 ? 0.2 : 0.07, bp = -1;   // на ногах ищем мышцу дальше - сбоку бедра не остаётся пустых полос
  // фора глубоким мышцам только там, где их принято показывать: ромбовидные - между лопатками, разгибатели - вдоль позвоночника на пояснице
  const yh = y / hM, ax = Math.abs(x), back = z < 0.0, ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, bR = back ? (1 - ss(0.05, 0.09, ax)) * ss(0.69, 0.72, yh) * (1 - ss(0.78, 0.81, yh)) : 0, bE = back ? (1 - ss(0.025 + 0.02 * ss(0.62, 0.52, yh), 0.07, ax)) * ss(0.5, 0.55, yh) * (1 - ss(0.62, 0.68, yh)) : 0, bA = !back && ax < 0.075 && yh > 0.53 && yh < 0.73 ? 1 : 0;
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
  for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let d = -4; d <= 4; d++) { const L = grid.get(`${cx + a},${cy + c},${cz + d}`); if (!L) continue;
    for (let j = 0; j < L.length; j += 4) { if (yh < +(process.env.TFLY || 0.5) && PARTS[L[j + 3]].p == 'tfl') continue; if (PARTS[L[j + 3]].p == 'tendon' && yh > 0.31 && yh < 0.56) continue; /* широкая фасция сбоку бедра - часть соседних мышц */ const e = Math.hypot(L[j] - x, L[j + 1] - y, L[j + 2] - z) - PARTS[L[j + 3]].bonus * (PARTS[L[j + 3]].p == 'rhomboid' ? bR * +(process.env.RHB || 1.7) : PARTS[L[j + 3]].p == 'erector' ? bE : PARTS[L[j + 3]].p == 'rectus' ? bA * 0.03 / (PARTS[L[j + 3]].bonus || 0.03) : 0) * +(process.env.BON || 1); if (e < best) { best = e; bp = L[j + 3]; } } }
  lab[i] = bp < 0 ? 'skin' : PARTS[bp].id;
}
if (process.env.DBG) { const c = {}; lab.forEach(l => c[l] = (c[l] || 0) + 1); console.log(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x.join(':')).join(' ')); }
// середина спины: ромбовидные и нижние трапеции входят в средние трапеции - одна цельная зона с каждой стороны, без внутренних «разделов»
if (process.env.MBMERGE != '0') for (let i = 0; i < NV; i++) { const m = /^(rhomboid|trap_low)\.(L|R)$/.exec(lab[i]); if (m) lab[i] = 'trap_mid.' + m[2]; }
// пах (лобок и промежность) - без мышц: чистый мрамор, край зоны даёт мягкую V-линию
{ let H0 = 0; for (let i = 1; i < V.length; i += 3) H0 = Math.max(H0, V[i]);
  for (let i = 0; i < NV; i++) { const x = Math.abs(V[i * 3]), y = V[i * 3 + 1] / H0, z = V[i * 3 + 2]; if (y < 0.40 || y > 0.515) continue;
    const hw = 0.014 + (y - 0.44) * (0.036 / 0.07); if ((z > -0.035 && x < Math.max(0.014, hw) && y > 0.43) || (y <= 0.46 && x < 0.022 && z > -0.07)) lab[i] = 'skin'; } }
// у женщины грудь (форма BSHAPE) лежит на большой грудной: косые, зубчатые и широчайшие на неё не заходят
if (SEX == 'female' && process.env.BSHAPE != '0') { let H0 = 0; for (let i = 1; i < V.length; i += 3) H0 = Math.max(H0, V[i]); const sc = H0 / 1.599, E = k => +process.env[k];
  const C0 = [(E('BCX') || 0.086) * sc, (E('BCY') || 1.168) * sc, (E('BCZ') || 0.078) * sc], R = [(E('BRX') || 0.062) * sc, (E('BRY') || 0.064) * sc, (E('BRZ') || 0.084) * sc], TL = E('BTILT') || 0.22, KX = +(process.env.BPEC || 1.35);
  // какая метка большой грудной стоит на каждой стороне (по большинству вершин)
  const cnt = { 1: {}, '-1': {} }; for (let i = 0; i < NV; i++) if (/^pec_stern\./.test(lab[i])) { const sg = V[i * 3] > 0 ? 1 : -1; cnt[sg][lab[i]] = (cnt[sg][lab[i]] || 0) + 1; }
  const pecOf = sg => Object.entries(cnt[sg]).sort((a2, b2) => b2[1] - a2[1])[0]?.[0];
  let nb = 0; for (let i = 0; i < NV; i++) { if (!/^(oblique|serratus|lat|pec_abd)\./.test(lab[i])) continue; const sg = V[i * 3] > 0 ? 1 : -1, c = [C0[0] * sg, C0[1], C0[2]], ct = Math.cos(TL * sg), st = Math.sin(TL * sg);
    const d = [V[i * 3] - c[0], V[i * 3 + 1] - c[1], V[i * 3 + 2] - c[2]]; if (d[2] < -0.03 * sc) continue; const lx = d[0] * ct - d[2] * st, lz = d[0] * st + d[2] * ct;
    if ((lx / (R[0] * KX)) ** 2 + (d[1] / (R[1] * KX)) ** 2 + (lz / (R[2] * KX)) ** 2 < 1 && pecOf(sg)) { lab[i] = pecOf(sg); nb++; } }
  if (process.env.DBG) console.log('breast relabeled to pec', nb); }
// убираем островки: у каждой части оставляем крупные куски, мелкие отдаём соседям
for (let pass = 0; pass < 3; pass++) {
  const comp = new Int32Array(NV).fill(-1), sizes = [], clab = []; let nc = 0;
  for (let i = 0; i < NV; i++) { if (comp[i] >= 0) continue; const st = [i]; comp[i] = nc; let n = 0; while (st.length) { const v = st.pop(); n++; for (const u of N1[v]) if (comp[u] < 0 && lab[u] == lab[i]) { comp[u] = nc; st.push(u); } } sizes.push(n); clab.push(lab[i]); nc++; }
  const big = {}; clab.forEach((l, c) => { big[l] = Math.max(big[l] || 0, sizes[c]); });
  const small = c => clab[c] != 'skin' && sizes[c] < Math.min(+(process.env.ISL || 400), big[clab[c]] * 0.5);
  let changed = 0;
  for (let it = 0; it < 60; it++) { let ch = 0; for (let i = 0; i < NV; i++) { if (comp[i] < 0 || !small(comp[i])) continue; const c = {}; for (const u of N1[i]) if (lab[u] != lab[i] && !(comp[u] >= 0 && small(comp[u]))) c[lab[u]] = (c[lab[u]] || 0) + 1; const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (best) { lab[i] = best[0]; comp[i] = -1; ch++; } } changed += ch; if (!ch) break; }
  if (!changed) break;
}
{ let n = 0; for (let i = 0; i < V.length; i++) if (!isFinite(V[i])) n++; console.log('NaN before soft', n, lab.filter(l => l === undefined).length, 'rectus', lab.filter(l => /^rectus/.test(l)).length); }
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
  const ids = [...set].filter(v => N1[v].length), T = new Float64Array(ids.length * 3);
  for (let it = 0; it < iters * 2; it++) { const k = it % 2 ? mu : lam;
    ids.forEach((v, n) => { const L = N1[v]; let x = 0, y = 0, z = 0; for (const u of L) { x += V[u * 3]; y += V[u * 3 + 1]; z += V[u * 3 + 2]; } x /= L.length; y /= L.length; z /= L.length; T[n * 3] = V[v * 3] + k * (x - V[v * 3]); T[n * 3 + 1] = V[v * 3 + 1] + k * (y - V[v * 3 + 1]); T[n * 3 + 2] = V[v * 3 + 2] + k * (z - V[v * 3 + 2]); });
    ids.forEach((v, n) => { V[v * 3] = T[n * 3]; V[v * 3 + 1] = T[n * 3 + 1]; V[v * 3 + 2] = T[n * 3 + 2]; }); }
}
const grow = (set, n) => { let S = new Set(set); for (let k = 0; k < n; k++) { const A = new Set(S); for (const v of S) for (const u of N1[v]) A.add(u); S = A; } return S; };
const head = new Set(); for (let i = 0; i < NV; i++) if (HEADB.test(JM.bone[i] || '')) head.add(i);
const HEAD0 = []; for (const v of head) HEAD0.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]);
// внутренняя часть головы гладится сильнее, край у шеи - мягко
// голова статуи (HEADP=2): исходная анатомическая голова, мелкие детали лица (глаза, губы, ноздри) убираются фильтром Таубина -
// он гасит мелкие неровности, но сохраняет крупную форму: череп, скулы, челюсть, подбородок
if (process.env.HEADP == '2') {
  const ids = [...head].filter(v => N1[v].length), depth = new Map(); let fr = ids.filter(v => N1[v].some(u => !head.has(u))); fr.forEach(v => depth.set(v, 0)); for (let d = 1; fr.length; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (head.has(u) && !depth.has(u)) { depth.set(u, d); nx.push(u); } fr = nx; }
  const core = new Set(ids.filter(v => (depth.get(v) || 0) >= 2));
  // зона лица (между надбровьем и подбородком спереди) натягивается гладкой мембраной на её край: лоб, скулы, линия челюсти, подбородок
  const hb = [0, 1, 2].map(k => Math.min(...HEAD0.filter((_, i) => i % 3 == k))).concat([0, 1, 2].map(k => Math.max(...HEAD0.filter((_, i) => i % 3 == k)))), Hh = hb[4] - hb[1], Dh = hb[5] - hb[2], Wh = hb[3] - hb[0], ss = (a2, b2, v) => { const t = Math.max(0, Math.min(1, (v - a2) / (b2 - a2))); return t * t * (3 - 2 * t); };
  const FW = new Float64Array(NV); for (const v of ids) { const x = Math.abs(V[v * 3] - (hb[0] + hb[3]) / 2) / Wh, y = (V[v * 3 + 1] - hb[1]) / Hh, z = (V[v * 3 + 2] - hb[2]) / Dh;
    FW[v] = ss(+(process.env.FZ0 || 0.55), +(process.env.FZ1 || 0.72), z) * ss(0.10, 0.2, y) * (1 - ss(+(process.env.FY0 || 0.64), +(process.env.FY1 || 0.74), y)) * (1 - ss(+(process.env.FX0 || 0.38), +(process.env.FX1 || 0.48), x)); }
  // заплатки на месте вырезанных полостей сглаживаются целиком (даже вне зоны лица), с мягким переходом к соседям
  for (const v of ids) if (v >= V0.length / 3) FW[v] = 1;
  for (let it = 0; it < +(process.env.FDIL || 3); it++) { const o = Float64Array.from(FW); for (const v of ids) for (const u of N1[v]) o[v] = Math.max(o[v], FW[u] * 0.6); FW.set(o); }
  // мембрана «с давлением изнутри»: в равновесии - гладкий выпуклый купол радиуса FR (как лицо манекена), без провала внутрь
  const hc = [(hb[0] + hb[3]) / 2, hb[1] + Hh * 0.45, hb[2] + Dh * 0.42], FR = +(process.env.FR || 0.085);
  if (process.env.HFACE != 'mem') {
  // лицо манекена: расстояние поверхности от центра головы на сетке углов; там, где лицо (глаза, нос, рот, полости), оно неизвестно и
  // достраивается бигармонически по форме вокруг - лоб, скулы, челюсть, подбородок. Выходит гладкое цельное лицо без «пластины» и гребней
  const GU = +(process.env.HGU || 0.022), NU = 150, NW = 130, U0 = -NU * GU / 2, W0 = -NW * GU / 2;
  const ang = v => { const x = V[v * 3] - hc[0], y = V[v * 3 + 1] - hc[1], z = V[v * 3 + 2] - hc[2], r = Math.hypot(x, y, z) || 1e-9; return [Math.atan2(x, z), Math.asin(Math.max(-1, Math.min(1, y / r))), r]; };
  const R = new Float64Array(NU * NW), C = new Uint8Array(NU * NW), M = new Uint8Array(NU * NW);
  const cell = (u, w) => { const i = Math.floor((u - U0) / GU), j = Math.floor((w - W0) / GU); return i < 0 || j < 0 || i >= NU || j >= NW ? -1 : j * NU + i; };
  for (const v of ids) { const [u, w, r] = ang(v); const c = cell(u, w); if (c < 0) continue; if (FW[v] > 0.02) M[c] = 1; else { R[c] = Math.max(R[c], r); C[c] = 1; } }
  const unk = []; let mean = 0, nk = 0; for (let c = 0; c < R.length; c++) { if (M[c] || !C[c]) unk.push(c); else { mean += R[c]; nk++; } } mean /= nk; for (const c of unk) R[c] = mean;
  const at = (i, j) => R[Math.max(0, Math.min(NW - 1, j)) * NU + Math.max(0, Math.min(NU - 1, i))];
  for (let it = 0; it < 600; it++) for (const c of unk) { const i = c % NU, j = (c / NU) | 0; R[c] = (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 4; }
  for (let it = 0; it < +(process.env.HBI || 4000); it++) for (const c of unk) { const i = c % NU, j = (c / NU) | 0;
    R[c] = (8 * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) - 2 * (at(i - 1, j - 1) + at(i + 1, j - 1) + at(i - 1, j + 1) + at(i + 1, j + 1)) - (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2))) / 20; }
  const samp = (u, w) => { const fi = (u - U0) / GU - 0.5, fj = (w - W0) / GU - 0.5, i = Math.floor(fi), j = Math.floor(fj), a2 = fi - i, b2 = fj - j; return at(i, j) * (1 - a2) * (1 - b2) + at(i + 1, j) * a2 * (1 - b2) + at(i, j + 1) * (1 - a2) * b2 + at(i + 1, j + 1) * a2 * b2; };
  for (const v of ids) { if (FW[v] <= 0) continue; const [u, w, r] = ang(v), rn = samp(u, w), k = (r + (rn - r) * Math.min(1, FW[v] * 1.3)) / r; for (let q = 0; q < 3; q++) V[v * 3 + q] = hc[q] + (V[v * 3 + q] - hc[q]) * k; }
  // выравниваем сетку лица по самой поверхности: сглаживание + возврат на поверхность - перехлёсты треугольников (дуги у глаз и рта) уходят
  const FS = ids.filter(v => FW[v] > 0.5 && N1[v].length);
  for (let it = 0; it < +(process.env.HREL || 60); it++) { const T = new Float64Array(FS.length * 3); FS.forEach((v, n) => { const L = N1[v]; for (let q = 0; q < 3; q++) { let m = 0; for (const u of L) m += V[u * 3 + q]; T[n * 3 + q] = V[v * 3 + q] + 0.7 * (m / L.length - V[v * 3 + q]); } });
    FS.forEach((v, n) => { for (let q = 0; q < 3; q++) V[v * 3 + q] = T[n * 3 + q]; const [u, w, r] = ang(v), rn = samp(u, w), k = (r + (rn - r) * Math.min(1, FW[v] * 1.3)) / r; for (let q = 0; q < 3; q++) V[v * 3 + q] = hc[q] + (V[v * 3 + q] - hc[q]) * k; }); }
  // распутываем: вывернутые треугольники лица (смотрят внутрь головы) расправляем, пока не останется ни одного
  { const FSet = new Set(ids.filter(v => FW[v] > 0.3)), FF = F.filter(f => f.every(v => FSet.has(v)));
    let nflip = -1, it2 = 0;
    for (; it2 < 300; it2++) { const bad = new Set(); nflip = 0;
      for (const f of FF) for (let t = 1; t + 1 < f.length; t++) { const a2 = f[0], b2 = f[t], c2 = f[t + 1];
        const ux = V[b2 * 3] - V[a2 * 3], uy = V[b2 * 3 + 1] - V[a2 * 3 + 1], uz = V[b2 * 3 + 2] - V[a2 * 3 + 2], wx = V[c2 * 3] - V[a2 * 3], wy = V[c2 * 3 + 1] - V[a2 * 3 + 1], wz = V[c2 * 3 + 2] - V[a2 * 3 + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (nx * (V[a2 * 3] - hc[0]) + ny * (V[a2 * 3 + 1] - hc[1]) + nz * (V[a2 * 3 + 2] - hc[2]) < 0) { nflip++; for (const v of [a2, b2, c2]) { bad.add(v); for (const u of N1[v]) if (FSet.has(u)) bad.add(u); } } }
      if (!nflip) break;
      for (const v of bad) { const L = N1[v]; for (let q = 0; q < 3; q++) { let m = 0; for (const u of L) m += V[u * 3 + q]; V[v * 3 + q] = m / L.length; } const [u, w, r] = ang(v), rn = samp(u, w), k = (r + (rn - r) * Math.min(1, FW[v] * 1.3)) / r; for (let q = 0; q < 3; q++) V[v * 3 + q] = hc[q] + (V[v * 3 + q] - hc[q]) * k; } }
    console.log('face flipped left', nflip, 'after', it2); }
  // ещё раз выравниваем после распутывания - тонкие складки-«чёрточки» расходятся
  for (let it = 0; it < +(process.env.HREL2 || 80); it++) { const T = new Float64Array(FS.length * 3); FS.forEach((v, n) => { const L = N1[v]; for (let q = 0; q < 3; q++) { let m = 0; for (const u of L) m += V[u * 3 + q]; T[n * 3 + q] = V[v * 3 + q] + 0.5 * (m / L.length - V[v * 3 + q]); } });
    FS.forEach((v, n) => { for (let q = 0; q < 3; q++) V[v * 3 + q] = T[n * 3 + q]; const [u, w, r] = ang(v), rn = samp(u, w), k = (r + (rn - r) * Math.min(1, FW[v] * 1.3)) / r; for (let q = 0; q < 3; q++) V[v * 3 + q] = hc[q] + (V[v * 3 + q] - hc[q]) * k; }); }
  if (process.env.DBG) console.log('face grid unknown', unk.length, 'known', nk);
  } else {
  const EL = new Float64Array(NV); for (const v of ids) { let e = 0; for (const u of N1[v]) e += (V[u * 3] - V[v * 3]) ** 2 + (V[u * 3 + 1] - V[v * 3 + 1]) ** 2 + (V[u * 3 + 2] - V[v * 3 + 2]) ** 2; EL[v] = e / N1[v].length; }
  { const es = ids.map(v => EL[v]).sort((x, y) => x - y), md = es[es.length >> 1]; for (const v of ids) EL[v] = Math.min(EL[v], md * 1.5); }   // заплатки крупные - давление по обычному шагу сетки, без «пузыря»
  // полости рта и ноздрей (туннели внутрь головы) вытягиваем на поверхность купола - дырок не остаётся
  const snap = () => { const NT2 = 60, NP2 = 120, R2 = new Float64Array(NT2 * NP2), A = v => { const x = V[v * 3] - hc[0], y = V[v * 3 + 1] - hc[1], z = V[v * 3 + 2] - hc[2], r = Math.hypot(x, y, z); return [Math.min(NT2 - 1, Math.acos(y / r) / Math.PI * NT2 | 0), Math.min(NP2 - 1, (Math.atan2(z, x) + Math.PI) / (2 * Math.PI) * NP2 | 0), r]; };
    for (const v of ids) { const [t, q, r] = A(v); R2[t * NP2 + q] = Math.max(R2[t * NP2 + q], r); }
    let n2 = 0; for (const v of ids) { if (FW[v] < 0.05) continue; const [t, q, r] = A(v); let m = 0; for (let a2 = -1; a2 <= 1; a2++) for (let b2 = -1; b2 <= 1; b2++) m = Math.max(m, R2[Math.max(0, Math.min(NT2 - 1, t + a2)) * NP2 + (q + b2 + NP2) % NP2]);
      if (r < m - 0.003) { const k = (m - 0.002) / r; for (let c2 = 0; c2 < 3; c2++) V[v * 3 + c2] = hc[c2] + (V[v * 3 + c2] - hc[c2]) * k; n2++; } } return n2; };
  console.log('face cavity snapped', snap());
  for (let it = 0; it < +(process.env.FIT || 2500); it++) { const T = new Float64Array(ids.length * 3); ids.forEach((v, n) => { if (FW[v] < 1e-3) return; const L = N1[v]; let x = 0, y = 0, z = 0; for (const u of L) { x += V[u * 3]; y += V[u * 3 + 1]; z += V[u * 3 + 2]; } const w = FW[v] * 0.6;
      const rx = V[v * 3] - hc[0], ry = V[v * 3 + 1] - hc[1], rz = V[v * 3 + 2] - hc[2], rl = Math.hypot(rx, ry, rz) || 1, pr = EL[v] / (2 * FR) * +(process.env.FP || 1);
      T[n * 3] = V[v * 3] + w * (x / L.length - V[v * 3] + pr * rx / rl); T[n * 3 + 1] = V[v * 3 + 1] + w * (y / L.length - V[v * 3 + 1] + pr * ry / rl); T[n * 3 + 2] = V[v * 3 + 2] + w * (z / L.length - V[v * 3 + 2] + pr * rz / rl); });
    ids.forEach((v, n) => { if (FW[v] < 1e-3) return; V[v * 3] = T[n * 3]; V[v * 3 + 1] = T[n * 3 + 1]; V[v * 3 + 2] = T[n * 3 + 2]; }); if (it % 150 == 149 && it < 2300) snap(); }
  }
  globalThis.HFW = FW;
  smoothSet(new Set(ids.filter(v => FW[v] > 0.15)), +(process.env.FLAP || 60), 0.5, 0);   // доглаживаем складки после вытягивания полостей
  smoothSet(core, +(process.env.HTI || 150), 0.5, -0.53);
  // тонкие «шипы» (остатки век и слёзных уголков) - вершину, торчащую из соседей, ставим в их середину
  for (let pass = 0; pass < 8; pass++) { let n3 = 0; for (const v of ids) { const L = N1[v]; let x = 0, y = 0, z = 0, e = 0; for (const u of L) { x += V[u * 3]; y += V[u * 3 + 1]; z += V[u * 3 + 2]; } x /= L.length; y /= L.length; z /= L.length;
      for (const u of L) e += Math.hypot(V[u * 3] - x, V[u * 3 + 1] - y, V[u * 3 + 2] - z); e /= L.length; const d = Math.hypot(V[v * 3] - x, V[v * 3 + 1] - y, V[v * 3 + 2] - z);
      if (d > Math.max(0.0012, e * 0.5)) { V[v * 3] = x; V[v * 3 + 1] = y; V[v * 3 + 2] = z; n3++; } } if (!n3) break; }
  smoothSet(grow(head, 2), 6);
} else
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
const nip = new Set([...(J.groups.nipple || []), ...(J.groups.nippleTip || [])]);
// разметка «сосок» в исходных файлах бывает смещена - добавляем настоящий кончик: самую выступающую вперёд точку каждой груди и всё в радиусе NIPD
{ const NIPD = +(process.env.NIPD || (SEX == 'female' ? 0.026 : 0.018)); let H0 = 0; for (let i = 1; i < V.length; i += 3) H0 = Math.max(H0, V[i]);
  for (const sg of [1, -1]) { let bz = -1e9, bi = -1; for (let i = 0; i < NV; i++) { const x = V[i * 3] * sg, y = V[i * 3 + 1] / H0, z = V[i * 3 + 2]; if (x > 0.02 && x < 0.17 && y > 0.6 && y < 0.78 && z > bz && !/^(upperarm|lowerarm|hand|finger)/.test(JM.bone[i] || '')) { bz = z; bi = i; } }
    if (bi < 0) continue; for (let i = 0; i < NV; i++) if (Math.hypot(V[i * 3] - V[bi * 3], V[i * 3 + 1] - V[bi * 3 + 1], V[i * 3 + 2] - V[bi * 3 + 2]) < NIPD) nip.add(i); } } // соски убираем: зона соска и ареолы натягивается гладким выпуклым куполом (мембрана с давлением по нормали) - грудь круглая, без кончика и без провала
{ const NR = [...grow(nip, +(process.env.NIPR || 4))].filter(v => N1[v].length), inR = new Set(NR), ring = new Map(); let fr = NR.filter(v => N1[v].some(u => !inR.has(u))); fr.forEach(v => ring.set(v, 0));
  for (let d = 1; fr.length; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (inR.has(u) && !ring.has(u)) { ring.set(u, d); nx.push(u); } fr = nx; }
  const NN = new Float64Array(NV * 3); for (const f of F) for (let i = 0; i < f.length; i++) { const a2 = f[i], b2 = f[(i + 1) % f.length], c2 = f[(i + 2) % f.length]; const ux = V[b2 * 3] - V[a2 * 3], uy = V[b2 * 3 + 1] - V[a2 * 3 + 1], uz = V[b2 * 3 + 2] - V[a2 * 3 + 2], wx = V[c2 * 3] - V[a2 * 3], wy = V[c2 * 3 + 1] - V[a2 * 3 + 1], wz = V[c2 * 3 + 2] - V[a2 * 3 + 2]; NN[a2 * 3] += uy * wz - uz * wy; NN[a2 * 3 + 1] += uz * wx - ux * wz; NN[a2 * 3 + 2] += ux * wy - uy * wx; }
  // нормаль сглаживаем по зоне, чтобы давление шло ровно «из груди», а не от бывшего соска
  for (let it = 0; it < 30; it++) { const o = Float64Array.from(NN); for (const v of NR) for (const u of N1[v]) for (let k = 0; k < 3; k++) o[v * 3 + k] += NN[u * 3 + k] / N1[v].length; NN.set(o); }
  const EL = new Map(); for (const v of NR) { let e = 0; for (const u of N1[v]) e += (V[u * 3] - V[v * 3]) ** 2 + (V[u * 3 + 1] - V[v * 3 + 1]) ** 2 + (V[u * 3 + 2] - V[v * 3 + 2]) ** 2; EL.set(v, e / N1[v].length); }
  const NRR = +(process.env.NIPRAD || (SEX == 'female' ? 0.06 : 0.12));
  for (let it = 0; it < +(process.env.NIPIT || 1500); it++) { const T = new Map(); for (const v of NR) { const d = ring.get(v) || 0; if (d < 1) continue; const w = 0.6 * Math.min(1, d / 2), L = N1[v]; const l = Math.hypot(NN[v * 3], NN[v * 3 + 1], NN[v * 3 + 2]) || 1, pr = EL.get(v) / (2 * NRR); const t = [0, 0, 0];
      for (let k = 0; k < 3; k++) { let m = 0; for (const u of L) m += V[u * 3 + k]; t[k] = V[v * 3 + k] + w * (m / L.length - V[v * 3 + k] + pr * NN[v * 3 + k] / l); } T.set(v, t); }
    for (const [v, t] of T) { V[v * 3] = t[0]; V[v * 3 + 1] = t[1]; V[v * 3 + 2] = t[2]; } } }
// пах под тканью делаем гладким (как у статуи в шортах)
// гладкий пах как у манекена: зона между бёдрами и низом живота натягивается плавной «мембраной» (выпуклость уходит целиком),
// вес плавно спадает к краю зоны - без ступеньки
{ let H0 = 0; for (let i = 1; i < V.length; i += 3) H0 = Math.max(H0, V[i]); const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const GW = new Float64Array(NV), G = [];
  for (let i = 0; i < NV; i++) { const x = Math.abs(V[i * 3]), y = V[i * 3 + 1] / H0, z = V[i * 3 + 2]; if (y < 0.40 || y > 0.54 || z < -0.07) continue;
    const w = (1 - ss(+(process.env.GX0 || 0.035), +(process.env.GX1 || 0.06), x)) * ss(0.415, 0.44, y) * (1 - ss(0.5, 0.525, y)) * ss(-0.07, -0.045, z); if (w > 0.001) { GW[i] = w; G.push(i); } }
  for (let it = 0; it < +(process.env.GIT || 300); it++) { const T = new Float64Array(G.length * 3); G.forEach((v, n) => { const L = N1[v]; if (!L.length) return; for (let k = 0; k < 3; k++) { let m = 0; for (const u of L) m += V[u * 3 + k]; T[n * 3 + k] = V[v * 3 + k] + 0.6 * GW[v] * (m / L.length - V[v * 3 + k]); } });
    G.forEach((v, n) => { if (N1[v].length) for (let k = 0; k < 3; k++) V[v * 3 + k] = T[n * 3 + k]; }); }
  smoothSet(grow(new Set(G), 2), 8); }
// грудь у женской модели - мягкая гладкая форма под спортивной тканью
const BR = new Set(); if (SEX == 'female') { J.bone.forEach((b, i) => { if (/^breast/.test(b)) BR.add(i); });
  // грудь: сглаженную копию области смешиваем с исходной по плавному весу (без складки на краю)
  const RR = +(process.env.BRR || 6), R = [...grow(BR, RR)], ring = new Map(); { let fr = [...BR]; fr.forEach(v => ring.set(v, 0)); for (let d = 1; d <= RR; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (!ring.has(u)) { ring.set(u, d); nx.push(u); } fr = nx; } }
  const V0 = Float64Array.from(V); smoothSet(new Set(R), +(process.env.BRIT || 300), 0.5, -0.53); const VS = Float64Array.from(V); V.set(V0);
  if (process.env.DBG2) console.log('R', R.length, 'z0', V0[8456 * 3 + 2].toFixed(3), 'zs', VS[8456 * 3 + 2].toFixed(3), 'nb', N1[8456].length, 'inR', R.includes(8456));
  for (const v of R) { const d = ring.get(v) || 0, t = Math.min(1, d / RR), w = (1 - t * t * (3 - 2 * t)) * +(process.env.BRF || 0.92); for (let k = 0; k < 3; k++) V[v * 3 + k] = V0[v * 3 + k] + (VS[v * 3 + k] - V0[v * 3 + k]) * w; } }
// грудь у женщины: своя форма примерно 3-го размера - круглая, приподнятая, чуть развёрнута наружу. Для каждой груди - эллипсоид,
// тело вокруг него «надувается» до его поверхности по лучам из центра с плавным сращением (smooth max), сосков нет.
if (SEX == 'female' && process.env.BSHAPE != '0') { let H0 = 0; for (let i = 1; i < V.length; i += 3) H0 = Math.max(H0, V[i]); const sc = H0 / 1.599, E = k => +process.env[k];
  const C0 = [(E('BCX') || 0.086) * sc, (E('BCY') || 1.168) * sc, (E('BCZ') || 0.078) * sc], R = [(E('BRX') || 0.062) * sc, (E('BRY') || 0.064) * sc, (E('BRZ') || 0.084) * sc], TL = E('BTILT') || 0.22, K = (E('BK') || 0.024) * sc;
  const smax = (a, b) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / K)); return a * h + b * (1 - h) + K * h * (1 - h); }, moved = new Set();
  for (const sg of [1, -1]) { const c = [C0[0] * sg, C0[1], C0[2]], ct = Math.cos(TL * sg), st = Math.sin(TL * sg);
    for (let i = 0; i < NV; i++) { if (/^(upperarm|lowerarm|hand|finger|clavicle|shoulder|neck|head)/.test(JM.bone[i] || '') || !N1[i].length) continue;
      const d = [V[i * 3] - c[0], V[i * 3 + 1] - c[1], V[i * 3 + 2] - c[2]], rb = Math.hypot(...d); if (rb < 1e-5 || d[2] < -0.02 * sc || d[0] * sg < -0.06 * sc) continue;
      // направление в системе груди (повёрнута наружу вокруг вертикали)
      const lx = d[0] * ct - d[2] * st, lz = d[0] * st + d[2] * ct, ly = d[1], u = [lx / rb, ly / rb, lz / rb], re = 1 / Math.hypot(u[0] / R[0], u[1] / R[1], u[2] / R[2]);
      if (rb > re + 3 * K) continue; const rn = smax(rb, re); if (rn - rb < 1e-6) continue; const k = rn / rb; for (let q = 0; q < 3; q++) V[i * 3 + q] = c[q] + d[q] * k; moved.add(i); } }
  smoothSet(grow(moved, 2), +(process.env.BSM2 || 12), 0.5, -0.53); for (const v of moved) BR.add(v);
  if (process.env.DBG) console.log('breast shaped', moved.size); }
const BRG = grow(BR, SEX == 'female' ? 16 : 0);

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
  const HCL = +(process.env.HCL || 2); let G2 = filt(filt(Rg, HCL, 'max'), HCL, 'min');
  // голова статуи: впадины (глаза, рот) заполнены, выступы (нос, губы, уши) срезаны - остаются форма черепа, скулы, челюсть и подбородок
  const HOP = +(process.env.HOP || 0); if (HOP) G2 = filt(filt(G2, HOP, 'min'), HOP, 'max');
  for (let it = 0; it < +(process.env.HBL || 2); it++) { const o = new Float32Array(G2.length); for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) { const k = Math.max(1, Math.round(1 / Math.max(0.2, Math.sin((t + 0.5) / NT * Math.PI)))); let s = 0, n = 0; for (let a = -1; a <= 1; a++) for (let c = -k; c <= k; c++) { const tt = Math.max(0, Math.min(NT - 1, t + a)); s += G2[tt * NP + ((p + c) % NP + NP) % NP]; n++; } o[t * NP + p] = s / n; } G2 = o; }
  const samp = (th, ph) => { const ft = th / Math.PI * NT - 0.5, fp = ph / (2 * Math.PI) * NP - 0.5, t0 = Math.floor(ft), p0 = Math.floor(fp), a = ft - t0, c = fp - p0, g = (t, p) => G2[Math.max(0, Math.min(NT - 1, t)) * NP + ((p % NP) + NP) % NP]; return (g(t0, p0) * (1 - c) + g(t0, p0 + 1) * c) * (1 - a) + (g(t0 + 1, p0) * (1 - c) + g(t0 + 1, p0 + 1) * c) * a; };
  const ST = 120, SP = 240, V = [], I = [];
  for (let t = 0; t <= ST; t++) for (let p = 0; p < SP; p++) { const th = t / ST * Math.PI, ph = p / SP * 2 * Math.PI, r = (samp(th, ph) + 0.002) * (1 - 0.2 * Math.min(1, Math.max(0, (th / Math.PI - 0.62) / 0.33)) ** 2); V.push(C[0] + r * Math.sin(th) * Math.cos(ph - Math.PI), C[1] + r * Math.cos(th), C[2] + r * Math.sin(th) * Math.sin(ph - Math.PI)); }
  for (let t = 0; t < ST; t++) for (let p = 0; p < SP; p++) { const a = t * SP + p, b2 = t * SP + (p + 1) % SP, c = (t + 1) * SP + p, d = (t + 1) * SP + (p + 1) % SP; I.push(a, b2, c, b2, d, c); }
  return { pos: V, idx: I };
}

// голова статуи «скульптурой»: из плавно слитых форм (череп, лицевая часть, челюсть с углами, подбородок, скулы, надбровье, шея),
// подогнанных под размеры исходной головы. Лица нет, но форма чёткая - как у мраморной статуи-манекена.
function headSculpt(P) {
  const b = bbox(P), W = b[3] - b[0], Hh = b[4] - b[1], Dd = (b[5] - 0.012) - b[2];
  const sx = W / 0.150, sy = Hh / 0.243, sz = Dd / 0.200, F = SEX == 'female'; console.log('head fit', sx.toFixed(2), sy.toFixed(2), sz.toFixed(2));
  const C = [(b[0] + b[3]) / 2, b[1] + 0.118 * sy, b[2] + 0.108 * sz];
  const E = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]); return k0 * (k0 - 1) / (k1 || 1e-9); };
  const smin = (a, c, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (c - a) / k)); return c * (1 - h) + a * h - k * h * (1 - h); };
  const cap = (p, a, c, r) => { const ba = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], pa = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], h = Math.max(0, Math.min(1, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2))); return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - r; };
  const jw = F ? 0.88 : 1, ch = F ? 0.85 : 1;
  const sdf = p => {
    let d = E(p, [0, 0.032, -0.012], [0.075, 0.09, 0.097]);                                     // череп
    d = smin(d, E(p, [0, -0.024, 0.022], [0.061, 0.084, 0.068]), 0.035);                        // лицевая часть
    d = smin(d, E(p, [0, -0.072, 0.018], [0.053 * jw, 0.036, 0.062]), 0.03);                     // нижняя челюсть - чёткая линия
    for (const sg of [1, -1]) d = smin(d, E(p, [sg * 0.041, -0.004, 0.03], [0.026, 0.021, 0.038]), 0.03);   // скулы
    d = smin(d, E(p, [0, -0.088, 0.05], [0.025 * ch, 0.026, 0.026]), 0.026);                    // подбородок
    d = smin(d, E(p, [0, 0.024, 0.042], [0.058, 0.022, 0.042]), 0.03);                            // лоб и надбровье
    d = smin(d, cap(p, [0, -0.05, -0.018], [0, -0.22, -0.03], F ? 0.041 : 0.047), 0.035);        // шея (уходит внутрь тела)
    return d; };
  // сетка: лучи из центра головы, точка поверхности - бисекцией (форма звёздная, лучи пересекают её один раз)
  const ST = 140, SP = 280, V = [], I = [];
  for (let t = 0; t <= ST; t++) for (let pp = 0; pp < SP; pp++) {
    const th = t / ST * Math.PI, ph = pp / SP * 2 * Math.PI, dir = [Math.sin(th) * Math.cos(ph - Math.PI), Math.cos(th), Math.sin(th) * Math.sin(ph - Math.PI)];
    let lo = 0.0, hi = 0.17; const at = r => sdf([dir[0] * r, dir[1] * r, dir[2] * r]);
    if (at(hi) < 0) lo = hi; else for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (at(m) < 0) lo = m; else hi = m; }
    V.push(C[0] + dir[0] * lo * sx, C[1] + dir[1] * lo * sy, C[2] + dir[2] * lo * sz); }
  for (let t = 0; t < ST; t++) for (let pp = 0; pp < SP; pp++) { const a = t * SP + pp, b2 = t * SP + (pp + 1) % SP, c = (t + 1) * SP + pp, d = (t + 1) * SP + (pp + 1) % SP; I.push(a, b2, c, b2, d, c); }
  return { pos: V, idx: I };
}
// голову целиком заменяем гладкой оболочкой (у сетки MakeHuman есть отверстия глаз и рта); старая голова, кроме кольца у шеи, удаляется
const HEADSHELL = process.env.HEADP == '2' ? null : (() => {
  const m = process.env.HEADP == '0' ? headShell(HEAD0) : headSculpt(HEAD0);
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
const headDrop = new Set(); { let fr = [...head].filter(v => N1[v].some(u => !head.has(u))); const dd = new Map(fr.map(v => [v, 0])); for (let d = 1; fr.length; d++) { const nx = []; for (const v of fr) for (const u of N1[v]) if (head.has(u) && !dd.has(u)) { dd.set(u, d); nx.push(u); } fr = nx; } if (process.env.HEADP != '2') for (const [v, d] of dd) if (d >= +(process.env.HDROP || 5)) headDrop.add(v); }
// голова статуи: оторванные мелкие куски сетки (глаза, зубы, язык, брови, ресницы) не показываем - остаётся одна цельная поверхность
if (process.env.HEADP == '2') { const comp = new Int32Array(NV).fill(-1), sz = []; for (let i = 0; i < NV; i++) { if (comp[i] >= 0) continue; const st = [i]; comp[i] = sz.length; let n = 0; while (st.length) { const v = st.pop(); n++; for (const u of N1[v]) if (comp[u] < 0) { comp[u] = sz.length; st.push(u); } } sz.push(n); }
  const main = sz.indexOf(Math.max(...sz)); let n4 = 0; for (let i = 0; i < NV; i++) if (comp[i] != main) { headDrop.add(i); n4++; } console.log('head loose parts dropped', n4, 'of', sz.length - 1, 'pieces'); }

{ let n = 0; for (let i = 0; i < V.length; i++) if (!isFinite(V[i])) n++; console.log('NaN after head', n); }
if (process.env.DBG2) { let best = -1, bi = -1; for (let i = 0; i < NV; i++) { const x = V[i * 3], y = V[i * 3 + 1]; if (x > 0.04 && x < 0.16 && y > 1.0 && y < 1.4 && V[i * 3 + 2] > best) { best = V[i * 3 + 2]; bi = i; } } console.log('peak', bi, [...V.slice(bi * 3, bi * 3 + 3)].map(v => v.toFixed(3)).join(' '), 'inNip', nip.has(bi), 'inBR', BR.has(bi), 'bone', J.bone[bi], 'lab', lab[bi]); }
// 4) нормали
function normals() { const N = new Float64Array(V.length);
  for (const f of F) for (let t = 1; t < f.length - 1; t++) { const a = f[0], b = f[t], c = f[t + 1];
    const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2], wx = V[c * 3] - V[a * 3], wy = V[c * 3 + 1] - V[a * 3 + 1], wz = V[c * 3 + 2] - V[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; } }
  for (let i = 0; i < NV; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; } return N; }
// на лице статуи нормали сглажены по округе - свет ложится ровно, мелкие складки сетки не видны (силуэт тот же)
function blurHeadN(N) { if (!globalThis.HFW) return N; const W = globalThis.HFW, ids = [...head].filter(v => N1[v].length); let M = Float64Array.from(N);
  for (let it = 0; it < +(process.env.NBL || 14); it++) { const o = Float64Array.from(M); for (const v of ids) { const w = Math.min(1, W[v] * 1.5 + 0.15); let x = M[v * 3] * 2, y = M[v * 3 + 1] * 2, z = M[v * 3 + 2] * 2; for (const u of N1[v]) { x += M[u * 3]; y += M[u * 3 + 1]; z += M[u * 3 + 2]; } const l = Math.hypot(x, y, z) || 1;
      o[v * 3] = M[v * 3] + w * (x / l - M[v * 3]); o[v * 3 + 1] = M[v * 3 + 1] + w * (y / l - M[v * 3 + 1]); o[v * 3 + 2] = M[v * 3 + 2] + w * (z / l - M[v * 3 + 2]); } M = o; }
  for (const v of ids) { const l = Math.hypot(M[v * 3], M[v * 3 + 1], M[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[v * 3 + k] = M[v * 3 + k] / l; } return N; }
let N = normals();

// 5) расстояние до границы групп (по рёбрам) -> бороздки и вес роста
const D = new Float64Array(NV).fill(1e9), heap = [];
const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m == i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
// начало отсчёта - точка на ребре, где плавная граница пересекает его (а не сама вершина) - бороздка идёт ровно
for (let v = 0; v < NV; v++) for (const u of N1[v]) { if (lab[u] == lab[v]) continue; const fv = Math.max(1e-6, fdiff(v, lab[v], lab[u])), fu = Math.max(1e-6, fdiff(u, lab[u], lab[v])), t = fv / (fv + fu);
  const d = t * Math.hypot(V[u * 3] - V[v * 3], V[u * 3 + 1] - V[v * 3 + 1], V[u * 3 + 2] - V[v * 3 + 2]); if (d < D[v]) { D[v] = d; push(d, v); } }
while (heap.length) { const [d, v] = pop(); if (d > D[v]) continue; for (const u of N1[v]) { const e = d + Math.hypot(V[u * 3] - V[v * 3], V[u * 3 + 1] - V[v * 3 + 1], V[u * 3 + 2] - V[v * 3 + 2]); if (e < D[u]) { D[u] = e; push(e, u); } } }
// ткань: у мужчины шорты до середины бедра, у женщины закрытый спортивный костюм (до шеи, запястий и щиколоток)
let Hb = 0; for (let i = 1; i < V.length; i += 3) Hb = Math.max(Hb, V[i]);
const CL = new Float32Array(NV), ARMC = /^(upperarm|lowerarm|wrist|finger|metacarpal)/;
// значение плавно растёт по высоте (линейно в полосе 3 см) - край ткани получается ровной линией, без зубцов
const ramp = d => Math.max(0, Math.min(1, 0.5 + d / 0.03));
let wristY = 0, wn = 0; for (let i = 0; i < NV; i++) if (/^wrist/.test(JM.bone[i] || '')) { wristY += V[i * 3 + 1]; wn++; } wristY = wristY / Math.max(1, wn) + 0.03;
for (let i = 0; i < NV; i++) { const b = JM.bone[i] || '', y = V[i * 3 + 1];
  if (HEADB.test(b) || HANDB.test(b) || FOOTB.test(b)) continue;
  if (SEX == 'male') { if (process.env.MSHORTS == '1' && !ARMC.test(b)) CL[i] = Math.min(ramp(Hb * +(process.env.SH_TOP || 0.575) - y), ramp(y - Hb * +(process.env.SH_BOT || 0.40))); }
  else if (process.env.FSUIT == '1') CL[i] = ARMC.test(b) ? Math.min(ramp(Hb * 0.815 - y), ramp(y - wristY)) : Math.min(ramp(Hb * 0.815 - y), ramp(y - Hb * 0.055)); }
// настоящий объём «атлет-герой»: каждая мышца выпирает наружу по нормали - максимум в середине (дальше всего от края),
// величина зависит от размера мышцы и её вида (дельты, бицепс, икры - круглее, широчайшие и косые - площе).
// Под тканью выпуклости почти убраны (шорты и костюм ложатся гладко). У полного тела выпуклости заплывают (морф fat).
const BLG = new Float64Array(V.length);
const isEnd = i => { const b = JM.bone[i] || ''; return HEADB.test(b) || HANDB.test(b) || FOOTB.test(b); };
{
  const BM = { pec_clav: 1.0, pec_stern: 1.15, pec_abd: 0.6, delt_ant: 1.3, delt_lat: 1.35, delt_post: 1.2, infraspinatus: 0.9, teres_minor: 0.9, teres_major: 1.0,
    trap_up: 1.05, levator: 0.5, trap_mid: 0.7, trap_low: 0.7, rhomboid: 1.0, lat: 0.75, erector: 1.45, rectus: 0.75, oblique: 0.65, serratus: 0.8,
    bic_long: 1.35, bic_short: 1.35, brachialis: 0.9, coracobr: 0.5, tri_long: 1.15, tri_lat: 1.2, tri_med: 0.9, anconeus: 0.5,
    brachiorad: 1.0, ecr: 0.8, ext_dig: 0.7, ecu: 0.7, fcr: 0.8, fcu: 0.8, pron: 0.7, fds: 0.7, thumb_ext: 0.5,
    glute_max: 1.05, glute_med: 0.85, tfl: 0.7, rect_fem: 1.05, vast_lat: 1.15, vast_med: 1.4, sartorius: 0.45, add_long: 0.7, add_mag: 0.6, gracilis: 0.5,
    bf: 0.95, semiten: 0.95, semimem: 0.85, gastro_med: 1.4, gastro_lat: 1.3, soleus: 0.85, tib_ant: 0.85, edl: 0.6, fibularis: 0.6, scm: 0.85, splenius: 0.6 };
  // размер мышцы - 95-й процентиль расстояния до края внутри неё
  const byL = {}; for (let i = 0; i < NV; i++) { if (lab[i] == 'skin' || isEnd(i)) continue; (byL[lab[i]] = byL[lab[i]] || []).push(D[i]); }
  const DM = {}; for (const [l, a] of Object.entries(byL)) { a.sort((x, y) => x - y); DM[l] = Math.max(0.006, a[Math.floor(a.length * 0.95)] || 0.006); }
  const AMP = +(process.env.AMP || (SEX == 'male' ? 0.22 : 0.16)), AMX = +(process.env.AMX || (SEX == 'male' ? 0.0145 : 0.010));
  const CLB = SEX == 'male' ? 0.18 : 0.38;   // сколько выпуклости остаётся под тканью (у женщины костюм компрессионный - форма мышц видна)
  let B = new Float64Array(NV);
  for (let i = 0; i < NV; i++) { const l = lab[i]; if (l == 'skin' || isEnd(i)) continue; const dm = DM[l], p = PARTS[PID.get(l)].p, t = Math.min(1, D[i] / dm);
    const prof = 1 - Math.pow(1 - t, 2.3), A = Math.max(0.0022, Math.min(AMX, AMP * dm)) * (BM[p] ?? 0.9);
    B[i] = A * prof * (1 - CL[i] * (1 - CLB)) * (BRG.has(i) ? 0.15 : 1); }
  // сглаживаем только внутри своей мышцы - гребень по середине (от расстояния до края) становится круглым, бороздки не заплывают
  for (let it = 0; it < +(process.env.BSM || 10); it++) { const o = Float64Array.from(B); for (let i = 0; i < NV; i++) { if (lab[i] == 'skin' || !B[i]) continue; let s2 = B[i] * 2, n = 2; for (const u of N1[i]) if (lab[u] == lab[i]) { s2 += B[u]; n++; } o[i] = s2 / n; } B = o; }
  for (let i = 0; i < NV; i++) for (let c = 0; c < 3; c++) { const d = N[i * 3 + c] * B[i]; BLG[i * 3 + c] = d; V[i * 3 + c] += d; }
  if (process.env.DBG) console.log('bulge max', Math.max(...B).toFixed(4), 'parts', Object.keys(DM).length);
}
// объём «как у статуи»: каждая мышца - подушка, к краю уходит в бороздку (под тканью почти гладко)
const DEP = +(process.env.DEP || (SEX == 'male' ? 0.0055 : 0.0038)), WID = +(process.env.WID || 0.010), CLG = SEX == 'male' ? 0.88 : 0.75;
for (let i = 0; i < NV; i++) { if (isEnd(i)) continue;
  const t = Math.min(1, D[i] / WID), k = DEP * (1 - CL[i] * CLG) * (BRG.has(i) ? 0.12 : 1) * (1 - t * t * (3 - 2 * t)) ** 1.6; for (let c = 0; c < 3; c++) GDV[i * 3 + c] += N[i * 3 + c] * k; V[i * 3] -= N[i * 3] * k; V[i * 3 + 1] -= N[i * 3 + 1] * k; V[i * 3 + 2] -= N[i * 3 + 2] * k; }
// борозда позвоночника: между двумя столбами разгибателей глубокая, выше - мягче (как у античных статуй)
{ for (let i = 0; i < NV; i++) { if (isEnd(i)) continue; const x = V[i * 3], yh = V[i * 3 + 1] / Hb, z = V[i * 3 + 2]; if (z > -0.02 || Math.abs(x) > 0.03) continue;
    const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const along = ss(0.50, 0.55, yh) * (1 - ss(0.80, 0.84, yh)), lum = 1 - ss(0.62, 0.70, yh), k = (0.0035 + 0.0045 * lum) * along * Math.exp(-((x / (0.007 + 0.004 * lum)) ** 2)) * (1 - CL[i] * CLG);
    for (let c = 0; c < 3; c++) { GDV[i * 3 + c] += N[i * 3 + c] * k; V[i * 3 + c] -= N[i * 3 + c] * k; } } }
// ткань чуть отходит от тела (не «нарисована» на коже), у шорт - пояс-резинка сверху
{ const top = Hb * +(process.env.SH_TOP || 0.575);
  for (let i = 0; i < NV; i++) { if (!CL[i]) continue; let d = (SEX == 'male' ? 0.0028 : 0.0014) * CL[i];
    if (SEX == 'male') { const y = V[i * 3 + 1], band = Math.max(0, Math.min(1, (y - (top - 0.042)) / 0.006)) * CL[i]; d += 0.0016 * band; }
    for (let c = 0; c < 3; c++) V[i * 3 + c] += N[i * 3 + c] * d; } }
// пресс «кубиками»: белая линия по центру и три поперечные перемычки (глубже у мужчин)
{
  const aL = SOFT.idx.get('rectus.L'), aR = SOFT.idx.get('rectus.R'); let y0 = 1e9, y1 = -1e9, hw = 0;
  for (let i = 0; i < NV; i++) if (GRP(lab[i]) == 'abs') { y0 = Math.min(y0, V[i * 3 + 1]); y1 = Math.max(y1, V[i * 3 + 1]); hw = Math.max(hw, Math.abs(V[i * 3])); }
  const DA = +(process.env.DABS || (SEX == 'male' ? 0.0042 : 0.0)), H = y1 - y0;
  for (let i = 0; i < NV; i++) { const m = SOFT.A[i * SOFT.K + aL] + SOFT.A[i * SOFT.K + aR]; if (m < 0.05) continue; const x = V[i * 3], y = V[i * 3 + 1];
    let k = 0;
    for (const f of [0.5, 0.68, 0.85]) { const yl = y0 + H * f + 0.012 * (x / hw) ** 2; k = Math.max(k, 0.8 * Math.exp(-(((y - yl) / 0.0055) ** 2)) * Math.max(0, 1 - (Math.abs(x) / hw) ** 4)); }
    const d = DA * k * Math.min(1, m * 1.6) * (1 - CL[i] * 0.5); for (let c = 0; c < 3; c++) GDV[i * 3 + c] += N[i * 3 + c] * d; V[i * 3] -= N[i * 3] * d; V[i * 3 + 1] -= N[i * 3 + 1] * d; V[i * 3 + 2] -= N[i * 3 + 2] * d; }
}
N = blurHeadN(normals());
const GW = new Float32Array(NV); for (let i = 0; i < NV; i++) { const t = Math.min(1, Math.max(0, (D[i] - 0.002) / 0.02)); GW[i] = GRP(lab[i]) == 'skin' ? 0 : t * t * (3 - 2 * t); }

{ let n = 0; for (let i = 0; i < V.length; i++) if (!isFinite(V[i])) n++; let d = 0; for (let i = 0; i < NV; i++) if (!isFinite(D[i])) d++; console.log('NaN before scale', n, 'D', d); }
if (process.env.DBG2) { let best = 0, bi = -1; for (let i = 0; i < NV; i++) { const x = V[i * 3], y = V[i * 3 + 1]; if (Math.abs(x) > 0.03 && Math.abs(x) < 0.18 && y > 1.0 && y < 1.4 && V[i * 3 + 2] > 0) { let ax = 0, ay = 0, az = 0; for (const u of N1[i]) { ax += V[u * 3]; ay += V[u * 3 + 1]; az += V[u * 3 + 2]; } const n = N1[i].length, d = Math.hypot(V[i * 3] - ax / n, V[i * 3 + 1] - ay / n, V[i * 3 + 2] - az / n); if (d > best) { best = d; bi = i; } } } console.log('sharp', bi, best.toFixed(4), [...V.slice(bi * 3, bi * 3 + 3)].map(v => v.toFixed(3)).join(' '), 'nb', N1[bi].length, 'nip', nip.has(bi), 'lab', lab[bi], 'bone', J.bone[bi]); }
// направление волокон: главная ось каждой мышцы (по разбросу её вершин) - в шейдере тонкая штриховка вдоль неё
const FIB = new Float32Array(NV * 3);
{ const acc = {}; for (let i = 0; i < NV; i++) { const l = lab[i]; if (l == 'skin') continue; const a = acc[l] || (acc[l] = { n: 0, s: [0, 0, 0], q: [0, 0, 0, 0, 0, 0] }); const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2]; a.n++; a.s[0] += x; a.s[1] += y; a.s[2] += z; a.q[0] += x * x; a.q[1] += y * y; a.q[2] += z * z; a.q[3] += x * y; a.q[4] += x * z; a.q[5] += y * z; }
  const ax = {}; for (const [l, a] of Object.entries(acc)) { const m = a.s.map(v => v / a.n), c = [a.q[0] / a.n - m[0] * m[0], a.q[1] / a.n - m[1] * m[1], a.q[2] / a.n - m[2] * m[2], a.q[3] / a.n - m[0] * m[1], a.q[4] / a.n - m[0] * m[2], a.q[5] / a.n - m[1] * m[2]];
    let v = [0.3, 1, 0.2]; for (let it = 0; it < 40; it++) { const w = [c[0] * v[0] + c[3] * v[1] + c[4] * v[2], c[3] * v[0] + c[1] * v[1] + c[5] * v[2], c[4] * v[0] + c[5] * v[1] + c[2] * v[2]], L = Math.hypot(...w) || 1; v = w.map(x => x / L); } ax[l] = v; }
  for (let i = 0; i < NV; i++) { const v = ax[lab[i]]; if (v) { FIB[i * 3] = v[0]; FIB[i * 3 + 1] = v[1]; FIB[i * 3 + 2] = v[2]; } } }
// 6) рост приводим к высоте прежней модели (1,717 м), чтобы камера и подписи не менялись
let h = 0; for (let i = 1; i < V.length; i += 3) h = Math.max(h, V[i]); const SC = 1.717 / h;
// морфы: разница полной/худой версии с базовой; голова не меняется, у полного тела бороздки заплывают, у худого - глубже
function normalsOf(A) { const NN = new Float64Array(A.length);
  for (const f of F) for (let t = 1; t < f.length - 1; t++) { const a = f[0], b = f[t], c = f[t + 1];
    const ux = A[b * 3] - A[a * 3], uy = A[b * 3 + 1] - A[a * 3 + 1], uz = A[b * 3 + 2] - A[a * 3 + 2], wx = A[c * 3] - A[a * 3], wy = A[c * 3 + 1] - A[a * 3 + 1], wz = A[c * 3 + 2] - A[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const v of [a, b, c]) { NN[v * 3] += nx; NN[v * 3 + 1] += ny; NN[v * 3 + 2] += nz; } }
  for (let i = 0; i < NN.length / 3; i++) { const l = Math.hypot(NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2]) || 1; NN[i * 3] /= l; NN[i * 3 + 1] /= l; NN[i * 3 + 2] /= l; } return NN; }
const MD = new Float32Array(NV * 12);
VAR.forEach((A, k) => {
  const Dl = new Float64Array(V.length);
  for (let i = 0; i < NV; i++) { const hd = head.has(i) ? 0 : 1, br = BRG.has(i) && SEX == 'female' ? 0.35 : 1;
    for (let c = 0; c < 3; c++) Dl[i * 3 + c] = ((A[i * 3 + c] - VB0[i * 3 + c]) * br + (k == 0 ? 0.85 : -0.35) * GDV[i * 3 + c] + (k == 0 ? -0.65 : 0.12) * BLG[i * 3 + c]) * hd; }
  // у полного/худого тела соски не должны возвращаться: сдвиг морфа в зоне груди сглаживаем
  { const NZ = [...grow(nip, SEX == 'female' ? 12 : 6)].filter(v => N1[v].length); for (let it = 0; it < 120; it++) { const o = Float64Array.from(Dl); for (const v of NZ) for (let c = 0; c < 3; c++) { let m = 0; for (const u of N1[v]) m += Dl[u * 3 + c]; o[v * 3 + c] = m / N1[v].length; } Dl.set(o); } }
  const VV = new Float64Array(V.length); for (let i = 0; i < V.length; i++) VV[i] = V[i] + Dl[i]; const NV2 = normalsOf(VV);
  for (let i = 0; i < NV; i++) for (let c = 0; c < 3; c++) { MD[i * 12 + k * 3 + c] = Dl[i * 3 + c] * SC; MD[i * 12 + 6 + k * 3 + c] = head.has(i) ? 0 : NV2[i * 3 + c] - N[i * 3 + c]; }
});
for (let i = 0; i < V.length; i++) V[i] *= SC;

// 7) раскладываем на группы учёта. Треугольник на границе двух частей режем по плавной линии (без «лесенки»).
const XP = [], XN = [], XW = [], XC = [], XM = [], XF = [], xkey = new Map(), ED = Float32Array.from(D, d => Math.min(d * SC, 0.05));
const gp = (id, k) => id < NV ? V[id * 3 + k] : XP[(id - NV) * 3 + k], gn = (id, k) => id < NV ? N[id * 3 + k] : XN[(id - NV) * 3 + k], gw = id => id < NV ? GW[id] : XW[id - NV];
const gf = (id, k) => id < NV ? FIB[id * 3 + k] : XF[(id - NV) * 3 + k], gc = id => id < NV ? CL[id] : XC[id - NV], ge = id => id < NV ? ED[id] : 0, gm = (id, k) => id < NV ? MD[id * 12 + k] : XM[(id - NV) * 12 + k];
const cut = (a, b, t) => { const k = a < b ? a + ',' + b : b + ',' + a; if (xkey.has(k)) return xkey.get(k); const tt = a < b ? t : 1 - t, [p, q] = a < b ? [a, b] : [b, a];
  const id = NV + XW.length; for (let c = 0; c < 3; c++) XP.push(gp(p, c) + (gp(q, c) - gp(p, c)) * tt);
  let nx = gn(p, 0) + (gn(q, 0) - gn(p, 0)) * tt, ny = gn(p, 1) + (gn(q, 1) - gn(p, 1)) * tt, nz = gn(p, 2) + (gn(q, 2) - gn(p, 2)) * tt; const l = Math.hypot(nx, ny, nz) || 1; XN.push(nx / l, ny / l, nz / l);
  XW.push(0); for (let c = 0; c < 3; c++) XF.push(gf(p, c)); XC.push(gc(p) + (gc(q) - gc(p)) * tt); for (let c = 0; c < 12; c++) XM.push(gm(p, c) + (gm(q, c) - gm(p, c)) * tt); xkey.set(k, id); return id; };
const parts = {}; const addT = (l, a, b, c) => (parts[l] = parts[l] || []).push([a, b, c]);
// складки-«карманы» на лице (вывернутые внутрь треугольники после вытягивания полостей) не выводим - от них оставались тонкие черточки
const HCF = (() => { let c = [0, 0, 0], n = 0; for (const v of head) { if (!N1[v].length) continue; for (let k = 0; k < 3; k++) c[k] += V[v * 3 + k]; n++; } return c.map(x => x / Math.max(1, n)); })();
const pleat = f => { if (process.env.HEADP != '2' || process.env.HPLEAT != '1' || !f.every(v => head.has(v))) return false; const [a, b, c] = f; let cz = 0; for (const v of f) cz += V[v * 3 + 2] / f.length; if (cz < HCF[2]) return false;
  const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2], wx = V[c * 3] - V[a * 3], wy = V[c * 3 + 1] - V[a * 3 + 1], wz = V[c * 3 + 2] - V[a * 3 + 2];
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, rx = V[a * 3] - HCF[0], ry = V[a * 3 + 1] - HCF[1], rz = V[a * 3 + 2] - HCF[2];
  return nx * rx + ny * ry + nz * rz < -0.3 * Math.hypot(nx, ny, nz) * Math.hypot(rx, ry, rz); };
let nPleat = 0;
for (const f of F) { if (f.every(v => headDrop.has(v))) continue; if (pleat(f)) { nPleat++; continue; }
  for (let t = 1; t < f.length - 1; t++) { const T = [f[0], f[t], f[t + 1]], L = T.map(v => lab[v]), U = [...new Set(L)];
    if (U.length == 1) { addT(U[0], ...T); continue; }
    if (U.length == 3) { // стык трёх мышц: точка в центре, каждой вершине - свой угол «Y»
      const c = NV + XW.length; for (let k = 0; k < 3; k++) XP.push((gp(T[0], k) + gp(T[1], k) + gp(T[2], k)) / 3);
      { let nx = 0, ny = 0, nz = 0; for (const v of T) { nx += gn(v, 0); ny += gn(v, 1); nz += gn(v, 2); } const l = Math.hypot(nx, ny, nz) || 1; XN.push(nx / l, ny / l, nz / l); }
      XW.push(0); for (let c = 0; c < 3; c++) XF.push(gf(T[0], c)); XC.push((gc(T[0]) + gc(T[1]) + gc(T[2])) / 3); for (let c = 0; c < 12; c++) XM.push((gm(T[0], c) + gm(T[1], c) + gm(T[2], c)) / 3);
      const m01 = cut(T[0], T[1], 0.5), m12 = cut(T[1], T[2], 0.5), m20 = cut(T[2], T[0], 0.5);
      addT(L[0], T[0], m01, c); addT(L[0], T[0], c, m20); addT(L[1], T[1], m12, c); addT(L[1], T[1], c, m01); addT(L[2], T[2], m20, c); addT(L[2], T[2], c, m12); continue; }
    const [ga, gb] = U, fv = T.map(v => fdiff(v, ga, gb));
    for (const [g, sg] of [[ga, 1], [gb, -1]]) { const poly = [];
      for (let k = 0; k < 3; k++) { const p = T[k], q = T[(k + 1) % 3], fp = fv[k] * sg, fq = fv[(k + 1) % 3] * sg;
        if (fp >= 0) poly.push(p); if ((fp >= 0) != (fq >= 0)) poly.push(cut(p, q, fv[k] / (fv[k] - fv[(k + 1) % 3]))); }
      for (let k = 1; k < poly.length - 1; k++) addT(g, poly[0], poly[k], poly[k + 1]); } } }

if (process.env.HEADP == '2') console.log('face pleats hidden', nPleat);
// сборка: каждая часть упрощается отдельно (её граница не трогается - линии между мышцами остаются точными)
// ---------- волосы (у женщины): wolf cut до плеч с чёлкой ----------
// Каждая прядь - сплюснутая трубка: растёт от макушки, падает под тяжестью, огибает голову, уши и плечи (проверка столкновений
// с сеткой тела), концы рваные и чуть подкручены наружу. Верхние слои короче (до скул и челюсти), нижние - до плеч; спереди
// чёлка до бровей и пряди вдоль лица. Под прядями - «шапочка» того же цвета, чтобы между прядями не просвечивал мрамор.
function makeHair(NL, SIDES) {
  let seed = 9173; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hv = [...head].filter(v => N1[v].length), bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const v of hv) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], V[v * 3 + k]); bb[k + 3] = Math.max(bb[k + 3], V[v * 3 + k]); }
  const Hh = bb[4] - bb[1], cx = (bb[0] + bb[3]) / 2, cz = bb[2] + (bb[5] - bb[2]) * 0.45, hc = [cx, bb[1] + Hh * 0.55, cz];
  const ss = (a2, b2, v) => { const t = Math.max(0, Math.min(1, (v - a2) / (b2 - a2))); return t * t * (3 - 2 * t); };
  // радиус головы по направлениям
  const NT = 90, NP = 180, RH = new Float64Array(NT * NP);
  const bin = (x, y, z) => { const r = Math.hypot(x, y, z) || 1e-9; return Math.min(NT - 1, Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NT | 0) * NP + Math.min(NP - 1, (Math.atan2(x, z) + Math.PI) / (2 * Math.PI) * NP | 0); };
  for (const v of hv) { const x = V[v * 3] - hc[0], y = V[v * 3 + 1] - hc[1], z = V[v * 3 + 2] - hc[2], b = bin(x, y, z); RH[b] = Math.max(RH[b], Math.hypot(x, y, z)); }
  for (let it = 0; it < 6; it++) { const o = Float64Array.from(RH); for (let t = 0; t < NT; t++) for (let q = 0; q < NP; q++) { let m = RH[t * NP + q]; for (let a2 = -1; a2 <= 1; a2++) for (let b2 = -1; b2 <= 1; b2++) { const tt = Math.max(0, Math.min(NT - 1, t + a2)); m = Math.max(m, RH[tt * NP + (q + b2 + NP) % NP]); } o[t * NP + q] = RH[t * NP + q] || m; } RH.set(o); }
  const rHead = (x, y, z) => RH[bin(x, y, z)];
  // «оболочка» тела под головой: радиус от оси шеи по высоте (1 см) и углу (10°)
  const NY = 40, NA = 36, y0 = bb[1] - 0.25, RB = new Float64Array(NY * NA);
  for (let i = 0; i < NV; i++) { if (head.has(i) || !N1[i].length) continue; const x = V[i * 3] - cx, y = V[i * 3 + 1], z = V[i * 3 + 2] - cz; if (y < y0 || y > bb[1] + 0.06 || Math.abs(x) > 0.26) continue;
    const j = Math.min(NY - 1, (y - y0) / 0.01 | 0), a2 = Math.min(NA - 1, (Math.atan2(x, z) + Math.PI) / (2 * Math.PI) * NA | 0); RB[j * NA + a2] = Math.max(RB[j * NA + a2], Math.hypot(x, z)); }
  const rBody = (y, ang) => { const j = Math.max(0, Math.min(NY - 1, (y - y0) / 0.01 | 0)), a2 = Math.min(NA - 1, (ang + Math.PI) / (2 * Math.PI) * NA | 0); let m = 0; for (let d = -1; d <= 1; d++) m = Math.max(m, RB[j * NA + (a2 + d + NA) % NA], RB[Math.max(0, j - 1) * NA + (a2 + d + NA) % NA]); return m; };
  // плечи: первая высота сверху вниз, где тело резко шире шеи
  let yS = bb[1] - 0.11; { const neck = rBody(bb[1] - 0.03, Math.PI / 2); for (let y = bb[1] - 0.04; y > y0; y -= 0.005) if (rBody(y, Math.PI / 2) > neck + 0.07) { yS = y; break; } }
  const yChin = bb[1], yBrow = bb[1] + Hh * +(process.env.HBROW || 0.7), neckR = rBody(bb[1] - 0.03, Math.PI / 2);
  // линия роста волос: спереди высоко (лоб), у ушей выше уха, сзади низко (затылок)
  const hairline = ph => { const a2 = Math.abs(ph); return a2 < 1.0 ? bb[1] + Hh * (+(process.env.HLF || 0.68) - 0.03 * ss(0.5, 1.0, a2)) : bb[1] + Hh * (0.72 - 0.36 * ss(1.2, 2.6, a2)); };
  const crown = [hc[0], bb[4], hc[2] - (bb[5] - bb[2]) * 0.12];
  const P = [], N = [], I = [];
  const collide = p => { const dx = p[0] - hc[0], dy = p[1] - hc[1], dz = p[2] - hc[2], r = Math.hypot(dx, dy, dz);
    if (p[1] > yChin - 0.02) { const rh = rHead(dx, dy, dz) + p[3]; if (r < rh) { const k = rh / r; p[0] = hc[0] + dx * k; p[1] = hc[1] + dy * k; p[2] = hc[2] + dz * k; } }
    const ax = p[0] - cx, az = p[2] - cz, rr = Math.hypot(ax, az), rb = rBody(p[1], Math.atan2(ax, az)) + p[3]; if (p[1] < yChin + 0.01 && rb > p[3] && rr < rb) { if (rb - p[3] > neckR + 0.012 || p[1] < yS + 0.03) return true; const k = rb / (rr || 1e-6); p[0] = cx + ax * k; p[2] = cz + az * k; p[4] = 1; } return false; };
  // кольцо сечения пряди
  const tube = (pts, w0, t0, flick) => { const n = pts.length; if (n < 3) return; const base = P.length / 3;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)]; let d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; const dl = Math.hypot(...d) || 1; d = d.map(x => x / dl);
      let no = [p[0] - hc[0], p[1] < yChin ? 0 : p[1] - hc[1], p[2] - hc[2]]; const nl = Math.hypot(...no) || 1; no = no.map(x => x / nl);
      let w = [d[1] * no[2] - d[2] * no[1], d[2] * no[0] - d[0] * no[2], d[0] * no[1] - d[1] * no[0]]; const wl = Math.hypot(...w) || 1; w = w.map(x => x / wl);
      const tt = [w[1] * d[2] - w[2] * d[1], w[2] * d[0] - w[0] * d[2], w[0] * d[1] - w[1] * d[0]], s = i / (n - 1), taper = Math.pow(1 - s, 0.7) * 0.92 + 0.08 * (1 - s), ww = w0 * taper, th = t0 * (0.35 + 0.65 * (1 - s));
      for (let k = 0; k < SIDES; k++) { const a2 = k / SIDES * Math.PI * 2, ca = Math.cos(a2), sa = Math.sin(a2);
        for (let c = 0; c < 3; c++) { P.push(p[c] + w[c] * ca * ww + tt[c] * sa * th); } const nn = [w[0] * ca * th + tt[0] * sa * ww, w[1] * ca * th + tt[1] * sa * ww, w[2] * ca * th + tt[2] * sa * ww], l2 = Math.hypot(...nn) || 1; N.push(nn[0] / l2, nn[1] / l2, nn[2] / l2); } }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < SIDES; k++) { const a2 = base + i * SIDES + k, b2 = base + i * SIDES + (k + 1) % SIDES, c2 = a2 + SIDES, d2 = b2 + SIDES; I.push(a2, c2, b2, b2, c2, d2); } };
  // пряди
  let made = 0;
  for (let tries = 0; made < NL && tries < NL * 30; tries++) {
    const u = rnd() * 2 - 1, ph = (rnd() * 2 - 1) * Math.PI, sy = Math.sqrt(1 - u * u), dir = [Math.sin(ph) * sy * 0, 0, 0];
    const dx = Math.sin(ph) * Math.sqrt(1 - u * u), dy = u, dz = Math.cos(ph) * Math.sqrt(1 - u * u); if (dy < -0.2) continue;
    const r0 = rHead(dx, dy, dz); if (!r0) continue; const root = [hc[0] + dx * r0, hc[1] + dy * r0, hc[2] + dz * r0]; if (root[1] < hairline(ph)) continue;
    const front = Math.abs(ph) < 1.0, temple = !front && Math.abs(ph) < 1.5, upper = ss(0.25, 0.9, dy);
    const layer = rnd(), t0 = (front ? 0.0032 : 0.0042) + rnd() * 0.0016; const off = t0 + 0.0012 + layer * (front ? 0.003 : 0.0065) * (0.6 + 0.4 * upper);   // прядь лежит на голове, слои плотно
    let yEnd = front ? yBrow - 0.004 - (yBrow - yChin - Hh * 0.18) * ss(0.25, 1.0, Math.abs(ph)) + rnd() * 0.01 : temple ? yChin + Hh * 0.12 - rnd() * 0.05 : Math.max(yS + 0.018, yS + 0.02 + (yChin - yS) * upper * 0.7 * rnd() - rnd() * 0.01);
    // направление: от макушки по поверхности, дальше вниз под тяжестью
    let d = [root[0] - crown[0], Math.min(0, root[1] - crown[1]) - 0.035, root[2] - crown[2]]; { const nl = Math.hypot(...d) || 1; d = d.map(x => x / nl); }
    if (front) { const sx = Math.sign(dx || 1) * (+(process.env.HSX || 0.08) + 0.3 * ss(0, 0.6, Math.abs(ph))); d = [d[0] + sx, d[1], d[2]]; const nl = Math.hypot(...d) || 1; d = d.map(x => x / nl); }
    const p = [root[0], root[1], root[2], off]; collide(p); const pts = [[p[0], p[1], p[2]]], step = 0.0085, side = rnd() * 2 - 1, ph0 = rnd() * 6.28;
    for (let i = 0; i < 90; i++) { const g = front ? +(process.env.HGF || 0.3) : 0.24; d = [d[0] * (1 - g), d[1] * (1 - g) - g, d[2] * (1 - g)]; const nl = Math.hypot(...d) || 1; d = d.map(x => x / nl);
      const prev = [p[0], p[1], p[2]]; p[0] += d[0] * step; p[1] += d[1] * step; p[2] += d[2] * step; p[3] = off * (1 + 0.6 * ss(yChin, yS, p[1])); if (collide(p)) { p[0] = prev[0]; p[1] = prev[1]; p[2] = prev[2]; break; }
      // лицо ниже бровей открыто: прядь, попавшую туда, отводим в сторону (поворот вокруг вертикали головы)
      { const ax = p[0] - hc[0], az = p[2] - hc[2], an = Math.atan2(ax, az), FA = +(process.env.HFACEA || 0.95); if (p[1] < yBrow - 0.004 && Math.abs(an) < FA) { if (front) break; const r = Math.hypot(ax, az), na = Math.sign(an || side) * FA; p[0] = hc[0] + Math.sin(na) * r; p[2] = hc[2] + Math.cos(na) * r; } }
      // волна wolf cut
      const wv = 0.0009 * Math.sin(i * 0.32 + ph0) * ss(0, 14, i); p[0] += Math.cos(ph) * wv * side; p[2] -= Math.sin(ph) * wv * side;
      d = [p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]]; { const l2 = Math.hypot(...d) || 1; d = d.map(x => x / l2); } if (p[4]) { d = [d[0] * 0.15, -1, d[2] * 0.15]; const l3 = Math.hypot(...d); d = d.map(x => x / l3); p[4] = 0; }
      pts.push([p[0], p[1], p[2]]); if (p[1] < yEnd) break; }
    for (let it = 0; it < 4; it++) for (let i = 1; i < pts.length - 1; i++) for (let c = 0; c < 3; c++) pts[i][c] = pts[i][c] * 0.5 + (pts[i - 1][c] + pts[i + 1][c]) * 0.25;
    for (let i = pts.length - 2; i > 0; i--) if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]) < step * 0.45) pts.splice(i, 1);
    if (pts.length < (front ? 4 : 10)) continue;   // короткие «огрызки» у затылка (сразу упёрлись в шею) не рисуем
    // концы: подкрутка наружу (рваные края)
    const n = pts.length, fl = (front ? 0.0015 : 0.006) * (0.5 + rnd());
    for (let i = Math.floor(n * 0.6); i < n; i++) { const t = (i - n * 0.6) / (n * 0.4), q = pts[i]; let o = [q[0] - hc[0], 0, q[2] - hc[2]]; const ol = Math.hypot(...o) || 1; q[0] += o[0] / ol * fl * t * t; q[2] += o[2] / ol * fl * t * t; }
    const w0 = (front ? 0.016 : 0.022) + rnd() * (front ? 0.008 : 0.012); tube(pts, w0, t0, fl); made++; }
  // шапочка под прядями
  { const base = P.length / 3, map = new Map(); const id = v => { if (!map.has(v)) { map.set(v, P.length / 3); for (let k = 0; k < 3; k++) P.push(V[v * 3 + k] + (V[v * 3 + k] - hc[k]) * 0.012); const nn = [V[v * 3] - hc[0], V[v * 3 + 1] - hc[1], V[v * 3 + 2] - hc[2]], l2 = Math.hypot(...nn); N.push(nn[0] / l2, nn[1] / l2, nn[2] / l2); } return map.get(v); };
    const inCap = v => V[v * 3 + 1] > hairline(Math.atan2(V[v * 3] - hc[0], V[v * 3 + 2] - hc[2])) - 0.004;
    for (const f of F) { if (!f.every(v => head.has(v) && inCap(v))) continue; for (let t = 1; t + 1 < f.length; t++) I.push(id(f[0]), id(f[t]), id(f[t + 1])); } }
  console.log('hair locks', made, 'tris', I.length / 3, 'shoulders y', yS.toFixed(3));
  return { P, N, I };
}
const HAIR = SEX == 'female' && process.env.HAIR != '0' ? [makeHair(+(process.env.HAIRN || 300), 6), makeHair(+(process.env.HAIRN_LO || 150), 4)] : null;
async function writeGLB(OUTF, RATIO) {
const doc = new Document(), buf = doc.createBuffer(), sc = doc.createScene('hero'); let tot = 0; const rep = {};
const byG = {}; for (const l of Object.keys(parts)) (byG[GRP(l)] = byG[GRP(l)] || []).push(l);
for (const [g, LS] of Object.entries(byG)) {
  const P2 = [], N2 = [], W2 = [], C2 = [], E2 = [], M2 = [], F2 = [], I2 = [];
  const pushMesh = (P, NN, W, C, E, I, ratio, M, FF) => {
    const pos = new Float32Array(P), idx = new Uint32Array(I), tgt = Math.max(3, Math.floor(idx.length * ratio / 3) * 3);
    const [si] = ratio < 1 ? MeshoptSimplifier.simplify(idx, pos, 3, tgt, 0.004, ['LockBorder']) : [idx];
    const m2 = new Int32Array(P.length / 3).fill(-1);
    for (let i = 0; i < si.length; i++) { const v = si[i]; if (m2[v] < 0) { m2[v] = P2.length / 3; P2.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); N2.push(NN[v * 3], NN[v * 3 + 1], NN[v * 3 + 2]); W2.push(W[v]); C2.push(C[v]); E2.push(E[v]); for (let c = 0; c < 3; c++) F2.push(FF ? FF[v * 3 + c] : 0); for (let c = 0; c < 12; c++) M2.push(M ? M[v * 12 + c] : 0); } I2.push(m2[v]); }
  };
  for (const l of LS) { const map = new Map(), P = [], NN = [], W = [], C = [], E = [], I = [];
    const M = [], FF = []; const id = v => { if (!map.has(v)) { map.set(v, P.length / 3); P.push(gp(v, 0), gp(v, 1), gp(v, 2)); FF.push(gf(v, 0), gf(v, 1), gf(v, 2)); NN.push(gn(v, 0), gn(v, 1), gn(v, 2)); W.push(gw(v)); C.push(gc(v)); E.push(ge(v)); for (let c = 0; c < 12; c++) M.push(gm(v, c)); } return map.get(v); };
    for (const [a, b, c] of parts[l]) I.push(id(a), id(b), id(c));
    pushMesh(P, NN, W, C, E, I, l == 'skin' ? RATIO * 0.8 : RATIO, M, FF); }
  if (g == 'skin' && process.env.HEADP != '2') { const P = [], NN = [], W = [], C = [], E = []; for (let i = 0; i < HEADSHELL.pos.length; i++) { P.push(HEADSHELL.pos[i] * SC); NN.push(HEADSHELL.nrm[i]); } for (let i = 0; i < HEADSHELL.pos.length / 3; i++) { W.push(0); C.push(0); E.push(0.05); } pushMesh(P, NN, W, C, E, [...HEADSHELL.idx], Math.min(1, RATIO * 1.2)); }
  const vc = P2.length / 3;
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P2)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N2)).setBuffer(buf))
    .setAttribute('_EDGE', doc.createAccessor().setType('SCALAR').setArray(new Float32Array(E2)).setBuffer(buf))
    .setAttribute('_CLOTH', doc.createAccessor().setType('SCALAR').setArray(new Float32Array(C2)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(vc < 65536 ? new Uint16Array(I2) : new Uint32Array(I2)).setBuffer(buf));
  if (g != 'skin') prim.setAttribute('_FIB', doc.createAccessor().setType('VEC3').setArray(new Float32Array(F2)).setBuffer(buf));
  if (g != 'skin') prim.setAttribute('_GROW', doc.createAccessor().setType('SCALAR').setArray(new Float32Array(W2)).setBuffer(buf));
  const acc = (k0, n) => { const a = new Float32Array(vc * 3); for (let i = 0; i < vc; i++) for (let c = 0; c < 3; c++) a[i * 3 + c] = M2[i * 12 + k0 + c]; return doc.createAccessor().setType('VEC3').setArray(a).setBuffer(buf); };
  for (let k = 0; k < 2; k++) prim.addTarget(doc.createPrimitiveTarget(['fat', 'slim'][k]).setAttribute('POSITION', acc(k * 3)).setAttribute('NORMAL', acc(6 + k * 3)));
  const mesh = doc.createMesh(g).addPrimitive(prim).setWeights([0, 0]).setExtras({ targetNames: ['fat', 'slim'] });
  sc.addChild(doc.createNode(g).setMesh(mesh));
  rep[g] = I2.length / 3; tot += I2.length / 3;
}
if (HAIR) { const H = HAIR[RATIO < 0.5 ? 1 : 0], vc = H.P.length / 3;
  const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(H.P)).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(H.N)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(vc < 65536 ? new Uint16Array(H.I) : new Uint32Array(H.I)).setBuffer(buf));
  sc.addChild(doc.createNode('hair').setMesh(doc.createMesh('hair').addPrimitive(prim))); rep.hair = H.I.length / 3; tot += H.I.length / 3; }
doc.getRoot().getAsset().copyright = 'Superhero hero body: MakeHuman/MPFB base mesh (CC0). Muscle group layout derived from Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0, based on BodyParts3D (CC BY 4.0) and Z-Anatomy (CC BY-SA 4.0).';
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await doc.transform(quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 14, quantizeNormal: 10 }), meshoptFn({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(OUTF, doc);
console.log(SEX, OUTF, 'tris', tot, 'groups', Object.keys(rep).length, 'bytes', fs.statSync(OUTF).size, 'scale', SC.toFixed(3));
}
await writeGLB(OUT, +(process.env.RATIO || 0.62));
await writeGLB(OUT.replace('.glb', '-lo.glb'), +(process.env.RATIO_LO || 0.24));
