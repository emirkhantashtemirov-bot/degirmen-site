// Superhero - 3D-тело героя. Своя модель, собранная кодом: каждая мышца из пучков волокон.
// API: createBody(el, {onPick}) -> {paint(map), select(code), flash(code), view(side), dispose()}
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const MUSCLES = ['neck','chest_up','chest','delt_f','delt_m','delt_r','biceps','triceps','forearm','abs','obliques','serratus','traps','midback','lats','lowback','glutes','glute_med','quads','adductors','hams','calves','tibialis'];

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;

// ---------- каркас: сечения торса (y, полуширина, полуглубина, сдвиг по z) ----------
const TP = [
  [0.84, 0.148, 0.100, 0.000], [0.90, 0.158, 0.106, 0.000], [0.96, 0.152, 0.101, 0.000],
  [1.02, 0.134, 0.093, 0.002], [1.08, 0.134, 0.094, 0.004], [1.15, 0.146, 0.103, 0.006],
  [1.22, 0.160, 0.112, 0.006], [1.29, 0.170, 0.118, 0.004], [1.35, 0.172, 0.116, 0.000],
  [1.40, 0.165, 0.104, -0.004], [1.445, 0.140, 0.084, -0.008], [1.48, 0.080, 0.066, -0.010], [1.51, 0.056, 0.056, -0.010]
];
function prof(y) {
  if (y <= TP[0][0]) return TP[0];
  for (let i = 1; i < TP.length; i++) if (y <= TP[i][0]) {
    const a = TP[i - 1], b = TP[i], k = (y - a[0]) / (b[0] - a[0]);
    return [y, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
  }
  return TP[TP.length - 1];
}
// точка на поверхности торса: угол 0 - спереди, 90 - бок, 180 - спина
function tor(y, ang, lift = 0) {
  const [, a, b, zc] = prof(y), th = ang * RAD;
  const n = V(Math.sin(th) / a, 0, Math.cos(th) / b).normalize();
  return { p: V(a * Math.sin(th), y, zc + b * Math.cos(th)).addScaledVector(n, lift), n };
}
// кости конечностей (правая сторона, левая - зеркало)
const B = {
  uarm: { a: V(0.198, 1.415, -0.004), b: V(0.262, 1.13, -0.012), r0: 0.05, r1: 0.037 },
  farm: { a: V(0.262, 1.13, -0.012), b: V(0.302, 0.9, 0.024), r0: 0.04, r1: 0.026 },
  thigh: { a: V(0.088, 0.93, 0.0), b: V(0.104, 0.505, 0.012), r0: 0.084, r1: 0.054 },
  shin: { a: V(0.104, 0.505, 0.012), b: V(0.114, 0.085, -0.012), r0: 0.052, r1: 0.031 }
};
for (const k in B) {
  const b = B[k]; b.D = b.b.clone().sub(b.a).normalize();
  b.F = V(0, 0, 1).addScaledVector(b.D, -b.D.z).normalize();
  b.L = b.F.clone().cross(b.D).normalize(); // наружу (+x)
}
function limb(k, t, ang, lift = 0) {
  const b = B[k], th = ang * RAD, r = b.r0 + (b.r1 - b.r0) * t;
  const n = b.F.clone().multiplyScalar(Math.cos(th)).addScaledVector(b.L, Math.sin(th)).normalize();
  return { p: b.a.clone().lerp(b.b, t).addScaledVector(n, r + lift), n };
}
const pt = (x, y, z, nx, ny, nz) => ({ p: V(x, y, z), n: V(nx, ny, nz).normalize() });

// ---------- пути пучков ----------
const TS = (y0, a0, y1, a1, l0 = 0, l1 = 0) => t => tor(y0 + (y1 - y0) * t, a0 + (a1 - a0) * t, l0 + (l1 - l0) * t);
const LS = (k, t0, a0, t1, a1, l = 0) => t => limb(k, t0 + (t1 - t0) * t, a0 + (a1 - a0) * t, l);
const MX = (A, Bp, bulge = 0.02) => t => {
  const n = A.n.clone().lerp(Bp.n, t).normalize();
  return { p: A.p.clone().lerp(Bp.p, t).addScaledVector(n, bulge * Math.sin(Math.PI * t)), n };
};

// веретено мышцы вдоль пути: w - полуширина, d - полутолщина
function spindle(path, w, d, o = {}) {
  const seg = o.seg || 26, rad = o.rad || 14, peak = o.peak ?? 0.5, pw = o.pw ?? 0.75, tend = o.tend ?? 0.14;
  const pos = [], nor = [], uv = [], idx = [];
  const e = 0.004;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, P = path(t);
    const T = path(Math.min(1, t + e)).p.sub(path(Math.max(0, t - e)).p).normalize();
    let S = T.clone().cross(P.n).normalize();
    const N = S.clone().cross(T).normalize();
    if (N.dot(P.n) < 0) { N.negate(); S.negate(); }
    const s = t < peak ? 0.5 * t / peak : 0.5 + 0.5 * (t - peak) / (1 - peak);
    const pr = Math.max(tend, Math.pow(Math.sin(Math.PI * s), pw));
    const c = P.p.clone().addScaledVector(N, d * pr * 0.2);
    for (let j = 0; j <= rad; j++) {
      const th = (j / rad) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      const k = sn < 0 ? 0.35 : 1;
      pos.push(...c.clone().addScaledVector(S, w * pr * cs).addScaledVector(N, d * pr * sn * k).toArray());
      nor.push(...S.clone().multiplyScalar(cs / w).addScaledVector(N, sn / (d * k)).normalize().toArray());
      uv.push(j / rad, t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + rad + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// пластина мышцы на поверхности: F(u,v) -> {p,n}, u - вдоль волокон, v - поперёк
function patch(F, H, o = {}) {
  const nu = o.nu || 22, nv = o.nv || 16, eu = o.eu ?? 0.6, ev = o.ev ?? 0.6, pk = o.pk ?? 0.5, base = o.base ?? 0.0015;
  const pos = [], uv = [], idx = [];
  const bump = (x, e, p) => { const s = x < p ? 0.5 * x / p : 0.5 + 0.5 * (x - p) / (1 - p); return Math.pow(Math.max(0, Math.sin(Math.PI * s)), e); };
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, P = F(u, v);
    const h = H * bump(u, eu, pk) * bump(v, ev, o.pv ?? 0.5) + base;
    pos.push(...P.p.addScaledVector(P.n, h).toArray()); uv.push(v * (o.rep || 1), u);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const bl = (c, u, v) => [0, 1].map(k => (1 - u) * (1 - v) * c[0][k] + u * (1 - v) * c[1][k] + (1 - u) * v * c[2][k] + u * v * c[3][k]);
// торс: углы [y, угол] в порядке (u0v0, u1v0, u0v1, u1v1)
const TQ = c => (u, v) => { const [y, a] = bl(c, u, v); return tor(y, a); };
// конечность: [t, угол]
const LQ = (k, t0, t1, a0, a1) => (u, v) => limb(k, t0 + (t1 - t0) * u, a0 + (a1 - a0) * v);
// свободная пластина между четырьмя точками {p, n}
const PQ = c => (u, v) => {
  const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  const p = V(0, 0, 0), n = V(0, 0, 0);
  c.forEach((q, i) => { p.addScaledVector(q.p, w[i]); n.addScaledVector(q.n, w[i]); });
  return { p, n: n.normalize() };
};

function anatomy() {
  const M = {};
  const P = (m, F, H, o) => (M[m] = M[m] || []).push(patch(F, H, o));
  // грудь
  P('chest', TQ([[1.395, 2], [1.375, 62], [1.19, 3], [1.3, 76]]), 0.032, { eu: 0.45, ev: 0.55, pv: 0.55, rep: 3 });
  P('chest_up', TQ([[1.447, 3], [1.442, 50], [1.395, 2], [1.375, 62]]), 0.018, { eu: 0.5, ev: 0.7, rep: 2 });
  // пресс: кубики по 2 в ряд (правая колонка, левая - зеркало)
  [[1.225, 1.17], [1.158, 1.104], [1.092, 1.04], [1.028, 0.935]].forEach(([y0, y1]) =>
    P('abs', TQ([[y0, 3], [y1, 3], [y0, 27], [y1, 27]]), 0.016, { eu: 0.3, ev: 0.3, nu: 12, nv: 10 }));
  P('obliques', TQ([[1.23, 96], [0.97, 100], [1.19, 33], [0.95, 30]]), 0.016, { eu: 0.6, ev: 0.6, rep: 2 });
  [[1.31, 1.29], [1.275, 1.255], [1.24, 1.22]].forEach(([y0, y1]) =>
    P('serratus', TQ([[y0, 60], [y0 + 0.03, 88], [y1 - 0.02, 62], [y1 + 0.01, 90]]), 0.009, { eu: 0.5, ev: 0.6, nu: 10, nv: 8 }));
  // спина
  P('traps', PQ([pt(0.012, 1.615, -0.04, 0.1, 0.4, -1), pt(0.185, 1.478, -0.005, 0.2, 1, 0), pt(0.012, 1.47, -0.088, 0, 0.3, -1), pt(0.152, 1.452, -0.062, 0.25, 0.7, -0.75)]), 0.024, { eu: 0.5, ev: 0.5, pk: 0.4, rep: 2 });
  P('midback', TQ([[1.45, 179], [1.44, 136], [1.19, 179], [1.33, 150]]), 0.016, { eu: 0.6, ev: 0.6, rep: 2 });
  P('lats', TQ([[1.3, 177], [1.335, 103], [0.99, 168], [1.24, 94]]), 0.022, { eu: 0.5, ev: 0.6, pk: 0.62, rep: 3 });
  P('lowback', TQ([[1.25, 164], [0.95, 164], [1.25, 179], [0.95, 179]]), 0.022, { eu: 0.5, ev: 0.5, pk: 0.62, nv: 10 });
  P('glutes', TQ([[1.005, 178], [0.8, 178], [0.99, 118], [0.82, 128]]), 0.055, { eu: 0.6, ev: 0.6, pk: 0.55, rep: 2 });
  P('glute_med', TQ([[1.02, 92], [0.92, 98], [1.02, 124], [0.93, 122]]), 0.02, { eu: 0.6, ev: 0.6 });
  // плечо: три головки дельты
  P('delt_f', LQ('uarm', -0.1, 0.52, -58, 30), 0.032, { pk: 0.35, eu: 0.6, ev: 0.6 });
  P('delt_m', LQ('uarm', -0.14, 0.52, 30, 118), 0.036, { pk: 0.35, eu: 0.6, ev: 0.6 });
  P('delt_r', LQ('uarm', -0.1, 0.5, 118, 205), 0.03, { pk: 0.35, eu: 0.6, ev: 0.6 });
  // руки
  P('biceps', LQ('uarm', 0.16, 0.93, -58, 62), 0.032, { pk: 0.58, eu: 0.8, ev: 0.75 });
  P('triceps', LQ('uarm', 0.1, 0.9, 110, 262), 0.03, { pk: 0.4, eu: 0.75, ev: 0.7, rep: 2 });
  P('forearm', LQ('farm', -0.05, 0.86, -130, 42), 0.02, { pk: 0.25, eu: 0.6, ev: 0.6, rep: 2 });
  P('forearm', LQ('farm', -0.05, 0.86, 30, 200), 0.022, { pk: 0.25, eu: 0.6, ev: 0.6, rep: 2 });
  // ноги
  P('quads', LQ('thigh', 0.03, 0.93, -18, 42), 0.032, { pk: 0.5, eu: 0.75, ev: 0.7 });
  P('quads', LQ('thigh', 0.06, 0.9, 42, 108), 0.034, { pk: 0.45, eu: 0.75, ev: 0.7 });
  P('quads', LQ('thigh', 0.45, 0.97, -78, -18), 0.032, { pk: 0.72, eu: 0.75, ev: 0.7 });
  P('adductors', LQ('thigh', -0.02, 0.62, -140, -78), 0.026, { pk: 0.3, eu: 0.75, ev: 0.7, rep: 2 });
  P('hams', LQ('thigh', 0.12, 0.93, 112, 182), 0.03, { pk: 0.5, eu: 0.75, ev: 0.7 });
  P('hams', LQ('thigh', 0.12, 0.93, 182, 226), 0.028, { pk: 0.5, eu: 0.75, ev: 0.7 });
  P('calves', LQ('shin', 0.02, 0.6, 108, 182), 0.034, { pk: 0.35, eu: 0.75, ev: 0.7 });
  P('calves', LQ('shin', 0.02, 0.62, 182, 262), 0.036, { pk: 0.35, eu: 0.75, ev: 0.7 });
  P('tibialis', LQ('shin', 0.05, 0.84, -28, 96), 0.016, { pk: 0.35, eu: 0.75, ev: 0.7 });
  // шея: грудино-ключично-сосцевидная
  (M.neck = M.neck || []).push(spindle(MX(pt(0.05, 1.59, -0.012, 0.9, 0, 0.3), pt(0.017, 1.468, 0.066, 0.25, 0.1, 1), 0.004), 0.015, 0.016, { pw: 0.5, tend: 0.3 }));
  return M;
}

// ---------- кожа-основа (тёмная) ----------
function loftTorso() {
  const seg = 40, pos = [], idx = [];
  const ys = []; for (let y = 0.84; y <= 1.515; y += 0.015) ys.push(y);
  ys.forEach(y => { for (let j = 0; j <= seg; j++) pos.push(...tor(y, (j / seg) * 360, -0.004).p.toArray()); });
  for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function tube(a, b, r0, r1, seg = 24) {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), seg, 6, false);
  g.translate(0, a.distanceTo(b) / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z);
  return g;
}
function blob(c, sx, sy, sz, seg = 24) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  g.scale(sx, sy, sz); g.translate(c.x, c.y, c.z); return g;
}
function skinGeoms() {
  const L = [], R = [];
  L.push(loftTorso());
  L.push(tube(V(0, 1.47, -0.01), V(0, 1.62, -0.012), 0.056, 0.05));      // шея
  L.push(blob(V(0, 1.724, -0.006), 0.08, 0.094, 0.092, 32));               // свод черепа
  L.push(blob(V(0, 1.668, 0.02), 0.062, 0.07, 0.07, 28));                  // лицо и челюсть
  L.push(blob(V(0, 1.626, 0.046), 0.03, 0.026, 0.03, 20));                 // подбородок
  L.push(blob(V(0, 0.87, 0.0), 0.15, 0.07, 0.1));                          // таз низ
  const sh = [[B.uarm, 0.997], [B.farm, 1], [B.thigh, 1], [B.shin, 1]];
  sh.forEach(([b, k]) => R.push(tube(b.a, b.b, b.r0 * 0.93 * k, b.r1 * 0.93)));
  R.push(blob(B.uarm.a.clone().add(V(-0.006, 0.004, 0)), 0.05, 0.052, 0.05));        // плечевой сустав
  R.push(blob(B.uarm.b, 0.034, 0.036, 0.034));                                         // локоть
  R.push(blob(B.thigh.b, 0.049, 0.05, 0.05));                                          // колено
  R.push(blob(V(0.307, 0.84, 0.03), 0.024, 0.062, 0.042));                             // кисть
  R.push(blob(V(0.116, 0.07, -0.006), 0.03, 0.035, 0.032));                            // лодыжка
  R.push(blob(V(0.12, 0.03, 0.045), 0.042, 0.03, 0.11));                               // стопа
  R.push(blob(V(0.09, 0.89, 0.0), 0.085, 0.09, 0.09));                                 // верх бедра
  R.push(blob(V(0.044, 1.648, 0.008), 0.024, 0.034, 0.042));                            // угол челюсти
  R.push(blob(V(0.083, 1.69, -0.008), 0.011, 0.027, 0.019));                           // ухо
  R.push(tube(V(0.02, 1.445, 0.06), V(0.17, 1.46, 0.0), 0.012, 0.012, 10));            // ключица
  const clean = a => a.map(g => { g.deleteAttribute('uv'); return g; });
  return { center: mergeGeometries(clean(L)), side: mergeGeometries(clean(R)) };
}

// ---------- текстура волокон (карта нормалей) ----------
function fiberMap() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), h = new Float32Array(W);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < W; i++) h[i] = 0.5 + 0.5 * Math.sin(i * 0.9 + rnd() * 2) * (0.6 + rnd() * 0.4);
  const img = x.createImageData(W, H);
  for (let yy = 0; yy < H; yy++) for (let i = 0; i < W; i++) {
    const wob = Math.sin(yy * 0.05 + i * 0.3) * 0.15;
    const dx = (h[(i + 1) % W] - h[(i - 1 + W) % W]) * 1.6 + wob;
    const o = (yy * W + i) * 4;
    img.data[o] = 128 + Math.max(-127, Math.min(127, dx * 90));
    img.data[o + 1] = 128; img.data[o + 2] = 255; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

// свечение по краю (френель) - для высоких уровней и выбора
function glowMat() {
  return new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(1, 0.6, 0.2) }, k: { value: 0 }, t: { value: 0 }, wave: { value: 0 }, scan: { value: -1 }, grow: { value: 0 }, off: { value: 0.004 } },
    vertexShader: `uniform float grow; uniform float off; varying vec3 vN; varying vec3 vV; varying float vY;
#include <common>
#include <morphtarget_pars_vertex>
#ifdef HASW
attribute float _grow;
#define GW _grow
#else
#define GW 1.0
#endif
void main(){ vec3 transformed = vec3(position);
#include <morphtarget_vertex>
 vec4 w = modelMatrix * vec4(transformed + normal*(off + grow*GW), 1.0); vY = w.y; vec4 mv = viewMatrix * w; vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 col; uniform float k; uniform float t; uniform float wave; uniform float scan; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float band = wave * pow(max(0.0, sin(vY*9.0 - t*3.2)), 6.0);
        float sc = scan > -0.5 ? smoothstep(0.09, 0.0, abs(vY - scan)) * 1.6 : 0.0;
        float a = (f*1.6 + 0.12 + band*1.4) * k + sc;
        gl_FragColor = vec4(col * a, 1.0);
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    // тот же сдвиг глубины, что у мышц, иначе свечение прячется под мышцу и рябит
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6
  });
}

// рост мышцы: униформа uGrow сдвигает поверхность наружу по нормали
// hw: у сетки есть вес роста по вершинам (_grow) - у краёв мышцы рост гаснет, швов между группами нет
// «Статуя»: мрамор (лёгкие прожилки), ткань шорт/костюма (_cloth) и тонкие линии по краям мышц (_edge, метры до края).
// U - рост мышцы (или null), hw - есть вес роста по вершинам, sc - масштаб узла (для шума в метрах), mk - доля мрамора
const NOISE = `float h3(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return 0.55*vn(p)+0.3*vn(p*2.07)+0.15*vn(p*4.13);}`;
function statue(mat, U, hw, sc, mk, o = {}) {
  const UM = { value: mk }, US = { value: sc || 1 }, UC = { value: 1 }, UB = o.base || { value: new THREE.Color(0xefe6d6) }, UT = { value: o.tint ?? 0 }, UR = o.breath || { value: 0 }, UL = { value: o.line ?? 0 }, UF = { value: o.fib ?? 0 }, USL = o.sel || { value: 0 };
  mat.userData.uMarble = UM; mat.userData.uCloth = UC;
  const hf = !!o.hasFib;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uGrow: U || { value: 0 }, uMarble: UM, uS: US, uCloth: UC, uBase: UB, uTint: UT, uBr: UR, uLine: UL, uFib: UF, uSel: USL });
    sh.vertexShader = 'uniform float uGrow;\nuniform float uBr;\nuniform float uS;\nattribute float _edge;\nattribute float _cloth;\n' + (hw ? 'attribute float _grow;\n' : '') + (hf ? 'attribute vec3 _fib;\n' : '') + 'varying float vE;\nvarying float vC;\nvarying vec3 vOP;\nvarying vec3 vOF;\nvarying vec3 vON;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normal * (uGrow + uBr)' + (hw ? ' * _grow' : '') + ';\nvE = _edge; vC = _cloth; vOP = position * uS; vON = normal; vOF = ' + (hf ? '_fib' : 'vec3(0.0)') + ';');
    sh.fragmentShader = 'uniform float uSel;\nuniform float uMarble;\nuniform float uCloth;\nuniform vec3 uBase;\nuniform float uTint;\nuniform float uLine;\nuniform float uFib;\nvarying float vE;\nvarying float vC;\nvarying vec3 vOP;\nvarying vec3 vOF;\nvarying vec3 vON;\n' + NOISE + '\n'
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  vec3 stc = diffuseColor.rgb;                                   // цвет состояния мышцы
  diffuseColor.rgb = mix(uBase, stc, uTint);                     // мрамор с цветным оттенком
  float nz = fbm(vOP * 9.0);
  float vein = 1.0 - smoothstep(0.0, 0.05, abs(sin((vOP.x * 2.3 + vOP.y * 4.1 + vOP.z * 1.7) * 7.0 + nz * 7.0)));
  diffuseColor.rgb *= mix(1.0, 0.9 + 0.1 * nz, uMarble);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.8, vein * uMarble * 0.45);
  float cl = smoothstep(0.44, 0.56, vC) * uCloth;
  // волокна: тонкая штриховка вдоль мышцы, видна вблизи (вдали гаснет - без ряби)
  if (uFib > 0.0 && dot(vOF, vOF) > 0.1) { vec3 ac = normalize(cross(normalize(vON), vOF)); float ph = dot(vOP, ac) * 2100.0 + vn(vOP * vec3(60.0) + vOF * 40.0) * 5.0; float aa = 1.0 - smoothstep(0.25, 0.7, fwidth(ph) / 6.283);
    float fb = (0.5 + 0.5 * sin(ph)) * (0.55 + 0.45 * vn(vOP * 120.0)); diffuseColor.rgb *= 1.0 - uFib * fb * aa * (1.0 - cl); }
  // ткань: плотный непрозрачный графит, цвет мышцы не просвечивает
  float wv = 0.5 + 0.5 * sin(vOP.x * 1400.0) * sin(vOP.y * 1400.0 + vOP.z * 900.0);
  vec3 fab = vec3(0.0105, 0.0100, 0.0095) * (0.92 + 0.16 * wv) * (0.9 + 0.2 * nz);
  diffuseColor.rgb = mix(diffuseColor.rgb, fab, cl);
  float ln = 1.0 - smoothstep(0.0005, 0.0016, vE);
  float fw = fwidth(vC), hem = fw > 0.0005 && uCloth > 0.5 ? 1.0 - smoothstep(fw * 0.6, fw * 1.8, abs(vC - 0.5)) : 0.0;
  diffuseColor.rgb *= 1.0 - max(ln * 0.55 * (1.0 - cl), hem * 0.7);
  // на ткани контур мышцы светится цветом её состояния + лёгкая подсветка всей мышцы
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.42, 0.12), clamp(uSel, 0.0, 1.0) * 0.8);   // выбранная мышца - тёплый оранжевый
  float lnc = (1.0 - smoothstep(0.0006, 0.0028, vE)) * cl;
  vec3 clGlow = stc * (lnc * 1.4 + cl * 0.018) * uLine;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - cl) + clGlow + vec3(1.0, 0.5, 0.18) * uSel * (0.22 + 1.6 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.82, smoothstep(0.44, 0.56, vC) * uCloth);')
            .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - smoothstep(0.44, 0.56, vC) * uCloth;\n#endif');
  };
  mat.customProgramCacheKey = () => 'statue' + (hw ? 'w' : '') + (hf ? 'f' : '');
  return mat;
}
function growify(mat, U, hw) {
  mat.onBeforeCompile = sh => { sh.uniforms.uGrow = U; sh.vertexShader = 'uniform float uGrow;\n' + (hw ? 'attribute float _grow;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normal * uGrow' + (hw ? ' * _grow' : '') + ';'); };
  mat.customProgramCacheKey = () => 'grow' + (hw ? 'w' : '');
  return mat;
}
// мягкая точка для искр
function sparkTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
// скины героя: цвет костей, свечение вокруг, искры
export const SKINS = {
  atlas: { bone: 0xefe6d6, metal: 0, rough: 0.72, rim: 0xffe2c2, aura: null },
  bronze: { bone: 0xb57d4c, metal: 0.65, rough: 0.38, rim: 0xffb070, aura: 0xd98a3a, ak: 0.35 },
  steel: { bone: 0x9fb0c4, metal: 0.8, rough: 0.3, rim: 0x8fb8ff, aura: 0x6aa0ff, ak: 0.45 },
  gold: { bone: 0xe0b85a, metal: 0.85, rough: 0.28, rim: 0xffd27a, aura: 0xffc24a, ak: 0.6 },
  obsidian: { bone: 0x1c1a1e, metal: 0.3, rough: 0.18, rim: 0xff5a3a, aura: 0xff3b1f, ak: 0.6, sparks: 0xff6a2a },
  flame: { bone: 0xf0dcc0, metal: 0, rough: 0.6, rim: 0xff8a3a, aura: 0xff6a1a, ak: 0.75, sparks: 0xffa040 },
  champion: { bone: 0xe8e2ff, metal: 0.4, rough: 0.3, rim: 0xb89cff, aura: 0x9a6cff, ak: 0.7, sparks: 0xd8c8ff },
  legend: { bone: 0xf3d98a, metal: 0.9, rough: 0.22, rim: 0xfff1c8, aura: 0xffe29a, ak: 0.9, sparks: 0xfff0c0 }
};

// ---------- сцена ----------
// сила дыхания по группам (метры): грудь и широчайшие расширяются, пресс на вдохе слегка подтягивается
const BREATH = { chest: 0.0019, chest_up: 0.0016, serratus: 0.0012, lats: 0.0013, midback: 0.0009, traps: 0.0007, obliques: 0.0006, abs: -0.0006, delt_f: 0.0004, delt_m: 0.0003, delt_r: 0.0004 };
export function createBody(el, opt = {}) {
  const ST = opt.style || '';
  const REAL = !!opt.model;                      // настоящая анатомическая модель (glTF)
  const FLAT = !REAL && (ST === 'comic' || ST === 'atlas');
  const W = () => el.clientWidth || 300, H = () => el.clientHeight || 400;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', precision: 'highp' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(W(), H());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = FLAT ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = REAL ? 1.0 : 1.1;
  if (REAL && !opt.lite) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, W() / H(), 0.5, 9);
  const DIST = opt.dist || 4.6;
  cam.position.set(0, 1.0, DIST);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.target.set(0, 0.97, 0); ctl.enablePan = !!opt.pan; ctl.enableDamping = true; ctl.dampingFactor = 0.08;
  ctl.minDistance = 1.4; ctl.maxDistance = opt.pan ? 12 : 5; ctl.minPolarAngle = 1.05; ctl.maxPolarAngle = 1.95;
  ctl.rotateSpeed = 0.7; ctl.autoRotate = opt.autoRotate !== false; ctl.autoRotateSpeed = 0.8;
  if (opt.yaw) { cam.position.set(Math.sin(opt.yaw)*DIST, 1.0, Math.cos(opt.yaw)*DIST); }
  if (opt.ty) ctl.target.y = opt.ty;

  const L = {};
  if (REAL) {
    // кинематографичный свет: мягкая комната для отражений, тёплый ключ с тенью, холодный контур сзади, подсветка снизу
    try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } catch (e) { }
    scene.add(L.hemi = new THREE.HemisphereLight(0xfff4e6, 0x3a2a20, 0.55));
    L.key = new THREE.DirectionalLight(0xfff0dc, 2.6); L.key.position.set(0.9, 4.2, 2.2);
    if (renderer.shadowMap.enabled) { L.key.castShadow = true; L.key.shadow.mapSize.set(1024, 1024); const c = L.key.shadow.camera; c.left = -0.8; c.right = 0.8; c.top = 1.9; c.bottom = -0.1; c.near = 0.5; c.far = 7; L.key.shadow.bias = -0.0004; L.key.shadow.normalBias = 0.02; L.key.shadow.radius = 4; }
    scene.add(L.key);
    L.rim1 = new THREE.DirectionalLight(0xffe2c2, 3.3); L.rim1.position.set(-2.6, 2.2, -2.4); scene.add(L.rim1);
    L.rim2 = new THREE.DirectionalLight(0xffe2c2, 2.1); L.rim2.position.set(2.8, 1.4, -2.2); scene.add(L.rim2);
    L.fill = new THREE.DirectionalLight(0xffc89a, 0.35); L.fill.position.set(0, -0.6, 2.4); scene.add(L.fill);
    { const hc = document.createElement('canvas'); hc.width = hc.height = 128; const hx = hc.getContext('2d'), hg = hx.createRadialGradient(64, 64, 0, 64, 64, 64); hg.addColorStop(0, 'rgba(255,214,170,0.55)'); hg.addColorStop(0.45, 'rgba(255,170,110,0.16)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); hx.fillStyle = hg; hx.fillRect(0, 0, 128, 128);
      L.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); L.halo.scale.set(1.5, 2.3, 1); L.halo.renderOrder = -1; scene.add(L.halo); }
    if (renderer.shadowMap.enabled) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.28 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl); }
  }
  else if (FLAT) { scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, ST==='atlas'?1.6:1.2)); const k2 = new THREE.DirectionalLight(0xffffff, ST==='atlas'?1.4:2.4); k2.position.set(1.8, 3, 3); scene.add(k2); }
  else {
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x12141c, 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 3, 3); scene.add(key);
  const rim1 = new THREE.DirectionalLight(0x5b8cff, 2.6); rim1.position.set(-3, 2, -2.5); scene.add(rim1);
  const rim2 = new THREE.DirectionalLight(0x8fa6ff, 1.2); rim2.position.set(3, 1.2, -2.5); scene.add(rim2);
  const fill = new THREE.DirectionalLight(0xffd7a8, 0.5); fill.position.set(0, -1, 2); scene.add(fill);
  }

  // подиум
  const pc = document.createElement('canvas'); pc.width = pc.height = 256;
  const px = pc.getContext('2d'), gr = px.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,190,90,0.35)'); gr.addColorStop(0.55, 'rgba(255,160,60,0.08)'); gr.addColorStop(0.92, 'rgba(255,176,32,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  px.fillStyle = gr; px.fillRect(0, 0, 256, 256);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.002; if (!FLAT && !opt.noDisc) scene.add(disc);
  if (FLAT && !opt.noDisc) { const sc2 = document.createElement('canvas'); sc2.width = sc2.height = 128; const sx2 = sc2.getContext('2d'), g2 = sx2.createRadialGradient(64, 64, 4, 64, 64, 64); g2.addColorStop(0, 'rgba(0,0,0,0.55)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); sx2.fillStyle = g2; sx2.fillRect(0, 0, 128, 128);
    const sh2 = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc2), transparent: true, depthWrite: false })); sh2.rotation.x = -Math.PI / 2; sh2.scale.set(1, 0.55, 1); sh2.position.y = 0.001; scene.add(sh2); }
  const tc = document.createElement('canvas'); tc.width = 4; tc.height = 1; const tx = tc.getContext('2d'); ['#7a7a7a','#b8b8b8','#ffffff','#ffffff'].forEach((c,i)=>{tx.fillStyle=c;tx.fillRect(i,0,1,1);}); const grad = new THREE.CanvasTexture(tc); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.colorSpace = THREE.NoColorSpace;
  const outlines = [];
  const olMat = new THREE.ShaderMaterial({ uniforms:{ w:{value: ST==='atlas'?0.0035:0.009}, c:{value:new THREE.Color(opt.ol || (ST==='atlas'?0x3a2a1e:0x0b0b0f))} }, side: THREE.BackSide,
    vertexShader:`uniform float w; void main(){ vec3 p = position + normal * w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
    fragmentShader:`uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.0);
#include <colorspace_fragment>
 }` });
  const addOl = (mesh) => { if (!FLAT || opt.ol === false) return; const o = new THREE.Mesh(mesh.geometry, olMat); o.scale.copy(mesh.scale); hero.add(o); };

  const hero = new THREE.Group(); scene.add(hero);
  const skinMat = new THREE.ShaderMaterial({ uniforms:{},
    vertexShader:`varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vY=w.y; vec4 mv=viewMatrix*w; vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float d=abs(dot(normalize(vN),normalize(vV))); float f=pow(1.0-d,2.6); vec3 base=vec3(0.0015,0.0018,0.003); vec3 rim=vec3(0.10,0.13,0.24)*f; gl_FragColor=vec4(base+rim,1.0);
#include <colorspace_fragment>
 }` });
  const mats = {}, glows = {}, meshes = [], anc = {}, grow = {};
  const fiber = fiberMap(); fiber.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); fiber.minFilter = THREE.LinearMipmapLinearFilter;
  if (!REAL) {
  const skinFlat = ST==='comic' ? new THREE.MeshToonMaterial({ color: 0xf3ead9, gradientMap: grad }) : ST==='atlas' ? new THREE.MeshLambertMaterial({ color: opt.skin || 0xf1e7d4 }) : null;
  const sk = skinGeoms();
  const sm = skinFlat || skinMat; const sC = new THREE.Mesh(sk.center, sm); hero.add(sC);
  const sR = new THREE.Mesh(sk.side, sm), sL = sR.clone(); sL.scale.x = -1; hero.add(sR, sL); addOl(sC); addOl(sR); addOl(sL);

  const geo = anatomy();
  for (const m of MUSCLES) {
    if (!geo[m]) continue;
    const g = mergeGeometries(geo[m]);
    mats[m] = ST==='comic' ? new THREE.MeshToonMaterial({ color: 0xffffff, emissive: 0x000000, gradientMap: grad, side: THREE.DoubleSide }) : ST==='atlas' ? new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x000000, roughness: 0.85, normalMap: fiber, normalScale: new THREE.Vector2(0.6,0.6), side: THREE.DoubleSide }) : new THREE.MeshPhysicalMaterial({ color: 0x6b7286, emissive: 0x000000, roughness: 0.6, metalness: 0.0, clearcoat: 0.15, clearcoatRoughness: 0.6, normalMap: fiber, normalScale: new THREE.Vector2(0.45, 0.45), side: THREE.DoubleSide });
    // мышцы лежат прямо на коже: сдвиг глубины, чтобы они не спорили с ней за пиксели и не мерцали
    mats[m].polygonOffset = true; mats[m].polygonOffsetFactor = -2; mats[m].polygonOffsetUnits = -4;
    grow[m] = { value: 0 }; growify(mats[m], grow[m]);
    glows[m] = glowMat(); glows[m].uniforms.grow = grow[m];
    for (const sx of [1, -1]) {
      const mesh = new THREE.Mesh(g, mats[m]); mesh.scale.x = sx; mesh.userData.m = m;
      const gl = new THREE.Mesh(g, glows[m]); gl.scale.x = sx; gl.visible = false; gl.renderOrder = 2;
      hero.add(mesh, gl); meshes.push(mesh); mesh.userData.glow = gl;
    }
    g.computeBoundingBox(); const ctr = new THREE.Vector3(); g.boundingBox.getCenter(ctr);
    const na = g.attributes.normal, nn = new THREE.Vector3(); for (let i = 0; i < na.count; i++) nn.x += na.getX(i), nn.y += na.getY(i), nn.z += na.getZ(i);
    // у части мышц (грудь, косые) нормали в модели смотрят внутрь: разворачиваем наружу от оси тела,
    // иначе подпись думает, что мышца отвёрнута, и не показывает её
    nn.normalize(); if (['chest', 'chest_up', 'obliques', 'serratus', 'neck'].includes(m) && nn.z < 0) nn.negate();
    anc[m] = { c: ctr, n: nn };
  }
  }
  // ---------- настоящая модель: грузим glTF, каждая группа мышц - одна сетка ----------
  const boneMats = [], UBASE = { value: new THREE.Color((SKINS[opt.skinId] || SKINS.atlas).bone) };
  let ready = Promise.resolve();
  if (REAL) ready = new Promise(res => {
    const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder);
    ld.load(opt.model, g => {
      const sk = SKINS[S.skin] || SKINS.atlas, root = g.scene; S.root = root; if (!S.hk && opt.shape && opt.shape.h) S.hk = Math.max(0.93, Math.min(1.07, opt.shape.h / (opt.shape.f ? 165 : 178))); root.scale.setScalar((opt.scale || 1.06) * (S.hk || 1)); hero.add(root); hero.updateMatrixWorld(true);
      const pts = [], tv = V(0, 0, 0), tn = V(0, 0, 0);
      const mk = col => new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.55, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.45, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd0c0), envMapIntensity: 0.55, side: THREE.DoubleSide });
      root.traverse(o => {
        if (!o.isMesh) return;
        const m = o.name; o.castShadow = true; o.receiveShadow = false;
        const ST = !!o.geometry.attributes._edge, ws0 = new THREE.Vector3(); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), ws0);
        if (m === 'bone' || m === 'skin') { o.material = new THREE.MeshStandardMaterial({ color: sk.bone, roughness: sk.rough, metalness: sk.metal, envMapIntensity: 0.7, side: m === 'skin' ? THREE.FrontSide : THREE.DoubleSide }); if (ST) statue(o.material, null, false, ws0.x / (opt.scale || 1.06), 1, { tint: 1 }); boneMats.push(o.material); return; }
        // волосы (женская модель): тёмный каштан с мягким блеском прядей, не выбираются пальцем
        if (m === 'hair') { o.material = new THREE.MeshPhysicalMaterial({ color: 0x3a281e, roughness: 0.55, metalness: 0, sheen: 0.55, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x8a6650), clearcoat: 0.25, clearcoatRoughness: 0.55, envMapIntensity: 0.6, side: THREE.DoubleSide }); o.castShadow = true; return; }
        if (m === 'top') { o.material = new THREE.MeshPhysicalMaterial({ color: 0x24201d, roughness: 0.78, metalness: 0, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x6a5a4a), envMapIntensity: 0.5 }); return; }
        if (!MUSCLES.includes(m)) { o.material = mk(m === 'tract' ? 0xe9dfcf : 0xb8705f); if (m === 'tract') o.material.clearcoat = 0.1; return; }
        // сетки сжаты (KHR_mesh_quantization): у узла свой масштаб, рост задаём в метрах мира
        const ws = new THREE.Vector3(); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), ws);
        const hw = !!o.geometry.attributes._grow;
        mats[m] = mk(0xc0503f); grow[m] = { value: 0, k: 1 / (ws.x || 1) }; if (ST) { mats[m].roughness = 0.5; mats[m].sheen = 0.15; mats[m].sheenColor.set(0xffffff); mats[m].clearcoat = 0.2; S.br[m] = { value: 0 }; S.su[m] = { value: 0 }; statue(mats[m], grow[m], hw, ws.x / (opt.scale || 1.06), 0.85, { sel: S.su[m], base: UBASE, tint: 0.5, breath: S.br[m], line: 1, fib: 0.1, hasFib: !!o.geometry.attributes._fib }); } else growify(mats[m], grow[m], hw); o.material = mats[m]; o.userData.m = m; meshes.push(o);
        glows[m] = glowMat(); if (hw) { glows[m].defines = { HASW: 1 }; glows[m].needsUpdate = true; } glows[m].uniforms.grow = grow[m]; glows[m].uniforms.off.value = 0.0045 * grow[m].k;
        const gl = new THREE.Mesh(o.geometry, glows[m]); gl.visible = false; gl.renderOrder = 2; o.add(gl); o.userData.glow = gl;
        // якорь подписи: центр и средняя нормаль правой половины (x > 0)
        const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, c = V(0, 0, 0), n = V(0, 0, 0); let k = 0;
        for (let i = 0; i < P.count; i++) {
          tv.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
          if (i % 23 == 0) pts.push(tv.x, tv.y, tv.z);
          if (tv.x <= 0.004) continue;
          tn.fromBufferAttribute(N, i).transformDirection(o.matrixWorld);
          c.add(tv); n.add(tn); k++;
        }
        if (k) { c.multiplyScalar(1 / k); n.normalize(); if (['chest', 'chest_up', 'abs', 'obliques', 'serratus', 'neck', 'quads', 'biceps', 'tibialis', 'adductors', 'delt_f'].includes(m) && n.z < 0) n.negate(); anc[m] = { c, n }; }
      });
      S.src = pts;   // точки на мышцах - отсюда вылетают искры
      if (S.lastPaint) api.paint(S.lastPaint);
      if (S.lastShape) api.shape(S.lastShape);
      api.skin(S.skin);
      S.t0 = performance.now(); S.loaded = true; res(true);
      opt.onReady && opt.onReady();
    }, undefined, e => { res(false); opt.onError && opt.onError(e); });
  });

  // ---------- искры: награды и скины ----------
  const NP = 600, pg = new THREE.BufferGeometry(), pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pMax = new Float32Array(NP), pBase = new Float32Array(NP * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const parts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.035, map: sparkTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  parts.frustumCulled = false; scene.add(parts);
  let pNext = 0;
  function emit(n, col, speed = 1, spread = 1) {
    const C = new THREE.Color(col), src = S.src;
    for (let k = 0; k < n; k++) {
      const i = pNext; pNext = (pNext + 1) % NP;
      if (src && src.length) { const j = (Math.random() * src.length / 3 | 0) * 3; pPos[i * 3] = src[j]; pPos[i * 3 + 1] = src[j + 1]; pPos[i * 3 + 2] = src[j + 2]; }
      else { pPos[i * 3] = (Math.random() - 0.5) * 0.5; pPos[i * 3 + 1] = Math.random() * 1.7; pPos[i * 3 + 2] = (Math.random() - 0.5) * 0.25; }
      const a = Math.random() * Math.PI * 2;
      pVel[i * 3] = Math.cos(a) * 0.25 * spread * speed; pVel[i * 3 + 1] = (0.25 + Math.random() * 0.7) * speed; pVel[i * 3 + 2] = Math.sin(a) * 0.25 * spread * speed;
      pMax[i] = pLife[i] = 0.9 + Math.random() * 1.3; pBase[i * 3] = C.r; pBase[i * 3 + 1] = C.g; pBase[i * 3 + 2] = C.b;
    }
  }
  function stepParts(dt) {
    let any = false;
    for (let i = 0; i < NP; i++) {
      if (pLife[i] <= 0) { pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
      any = true; pLife[i] -= dt;
      pVel[i * 3 + 1] += 0.12 * dt; pVel[i * 3] *= 0.985; pVel[i * 3 + 2] *= 0.985;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      const f = Math.max(0, pLife[i] / pMax[i]), a = Math.min(1, (1 - f) * 6) * f;
      pCol[i * 3] = pBase[i * 3] * a; pCol[i * 3 + 1] = pBase[i * 3 + 1] * a; pCol[i * 3 + 2] = pBase[i * 3 + 2] * a;
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true; parts.visible = any;
  }
  // ореол за спиной героя (цвет скина)
  const auraMat = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(0xffc24a) }, k: { value: 0 }, t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 col; uniform float k; uniform float t; varying vec2 vU; void main(){ vec2 p = (vU - vec2(0.5, 0.5)) * vec2(2.0, 1.4); float d = length(p); float a = smoothstep(1.0, 0.15, d) * (0.85 + 0.15 * sin(t * 1.7 + p.y * 4.0)); gl_FragColor = vec4(col * a * k, 1.0); }' });
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4), auraMat); aura.position.set(0, 0.95, -0.3); aura.renderOrder = -1; aura.visible = false; scene.add(aura);

  function emitAnchors() {
    hero.updateMatrixWorld(); const out = [], w = W(), h = H(), cp = cam.position, p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
    for (const m in anc) {
      const two = [];
      for (const sx of [1, -1]) {
        p.set(anc[m].c.x * sx, anc[m].c.y, anc[m].c.z).applyMatrix4(hero.matrixWorld);
        n.set(anc[m].n.x * sx, anc[m].n.y, anc[m].n.z).transformDirection(hero.matrixWorld);
        const f = n.dot(d.copy(cp).sub(p).normalize()), v = p.clone().project(cam);
        two.push({ f, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h });
      }
      two.sort((a, b) => b.f - a.f);
      out.push({ m, x: two[0].x, y: two[0].y, f: two[0].f, alt: two[1] });
    }
    // угол камеры и движется ли модель: подписи прячутся на время вращения
    const az = Math.atan2(cp.x - ctl.target.x, cp.z - ctl.target.z), lp = S.lastCam;
    const nowT = performance.now(), dt = Math.max(1, nowT - (S.lastT || 0)) / 1000;
    // скорость сглаживаем, иначе на неровной частоте кадров она прыгает через порог и подписи мигают
    S.spd = lp ? (S.spd || 0) * 0.7 + lp.distanceTo(cp) / dt * 0.3 : 1;
    const moving = ctl.autoRotate || !lp || S.spd > 0.12;
    S.lastCam = cp.clone(); S.lastT = nowT;
    opt.onFrame(out, { az, moving });
  }

  // нажатие на мышцу
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  const cv = renderer.domElement;
  cv.style.touchAction = 'none';
  const onDown = e => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; ctl.autoRotate = false; clearTimeout(S.idle); };
  const onUp = e => {
    const d0 = down; down = null;
    S.idle = setTimeout(() => { ctl.autoRotate = opt.autoRotate !== false; }, 6000);
    if (!d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || Date.now() - d0.t > 600) return;
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(meshes, false)[0];
    const pt = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (hit) { api.select(hit.object.userData.m); opt.onPick && opt.onPick(hit.object.userData.m, pt); }
    else { api.select(null); opt.onPick && opt.onPick(null, pt); }
  };
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', () => { down = null; });

  const S = { br: {}, su: {}, flex: 0, sel: null, flash: {}, glow: {}, raf: 0, vis: true, idle: 0, tc: {}, te: {}, pulse: {}, wave: {}, t0: performance.now(), growT: {}, skin: opt.skinId || 'atlas' };
  const clock = new THREE.Clock();
  function frame() {
    S.raf = requestAnimationFrame(frame);
    if (!S.vis) return;
    const t = clock.getElapsedTime(), since = (performance.now() - S.t0) / 1000;
    // появление: камера подъезжает, по телу снизу вверх проходит луч сканера
    if (since < 1.6 && !opt.noIntro) { const e = 1 - Math.pow(1 - Math.min(1, since / 1.4), 3); const d = DIST + 2.1 - 2.1 * e; const dir = cam.position.clone().sub(ctl.target).normalize(); cam.position.copy(ctl.target).addScaledVector(dir, d); }
    const scan = since < 2.2 ? -0.1 + since * 1.0 : -1;
    const dt = Math.min(0.05, t - (S.lt || t)); S.lt = t;
    // удар камеры при награде
    if (S.punch) { const a = (performance.now() - S.punch) / 900; if (a > 1) S.punch = 0; else { const d0 = cam.position.distanceTo(ctl.target), dir = cam.position.clone().sub(ctl.target).normalize(); cam.position.copy(ctl.target).addScaledVector(dir, d0 - Math.sin(a * Math.PI) * 0.035); } }
    if (S.spinUntil && performance.now() > S.spinUntil) { S.spinUntil = 0; ctl.autoRotateSpeed = 0.8; ctl.autoRotate = opt.autoRotate !== false; }
    ctl.update();
    for (const m in grow) { const tg = (S.growT[m] || 0) * (grow[m].k || 1); grow[m].value += (tg - grow[m].value) * 0.06; }
    // дыхание: медленный вдох-выдох (грудь и спина поднимаются, пресс чуть подтягивается); при новом уровне все мышцы на секунду напрягаются
    if (S.loaded && S.br) { const bp = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 0.21), fa = S.flex ? Math.min(1, (performance.now() - S.flex) / 1500) : 1; if (fa >= 1) S.flex = 0;
      const fl = S.flex ? Math.sin(Math.PI * Math.min(1, fa * 1.25)) ** 0.6 : 0;
      for (const m in S.br) S.br[m].value = ((BREATH[m] || 0) * bp + 0.0042 * fl * (BREATH[m] != null && BREATH[m] < 0 ? 0.5 : 1)) * (grow[m].k || 1); }
    // контровой свет всегда за спиной героя относительно камеры - силуэт, а не заливка
    if (L.rim1) { const az = Math.atan2(cam.position.x - ctl.target.x, cam.position.z - ctl.target.z); L.rim1.position.set(-Math.sin(az + 0.8) * 3, 2.2, -Math.cos(az + 0.8) * 3); L.rim2.position.set(-Math.sin(az - 0.9) * 3, 1.4, -Math.cos(az - 0.9) * 3); L.key.position.set(Math.sin(az + 0.35) * 2.4, 4.2, Math.cos(az + 0.35) * 2.4); if (L.halo) L.halo.position.set(-Math.sin(az) * 0.45, 1.08, -Math.cos(az) * 0.45); }
    if (S.sparks && S.loaded && Math.random() < dt * 14) emit(1, S.sparks, 0.35, 0.6);
    stepParts(dt);
    if (aura.visible) { auraMat.uniforms.t.value = t; aura.lookAt(cam.position.x, aura.position.y, cam.position.z); }
    // качество под телефон: если кадр дольше 30 мс - меньше пикселей и без теней
    if (S.loaded && !S.tuned) { (S.ft = S.ft || []).push(dt); if (S.ft.length > 90) { S.tuned = true; const md = S.ft.sort((a, b) => a - b)[45]; if (md > 0.03) { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25)); if (L.key) L.key.castShadow = false; opt.onSlow && opt.onSlow(md); } } }
    for (const m in mats) {
      // плавный переход цвета при смене режима
      if (S.tc[m]) { mats[m].color.lerp(S.tc[m], 0.09); mats[m].emissive.lerp(S.te[m], 0.09); }
      const p = S.pulse[m];
      if (p) { const ph = (Math.sin(t * p.f * Math.PI * 2 + m.length * 0.7) + 1) / 2, sh = p.beat ? Math.pow(ph, 6) : ph; mats[m].emissiveIntensity = 1 + p.a * sh; }
      else mats[m].emissiveIntensity = 1; // без «дыхания»: на телефоне оно выглядело как мерцание
      let k = Math.max(S.glow[m] || 0, S.sat && S.sat[m] ? 0.22 : 0);
      if (p && p.g) k = Math.max(k, p.g * (p.beat ? Math.pow((Math.sin(t * p.f * Math.PI * 2 + m.length * 0.7) + 1) / 2, 6) : (Math.sin(t * p.f * Math.PI * 2 + m.length * 0.7) + 1) / 2));
      const isSel = S.sel === m || (S.sel === 'chest' && m === 'chest_up');
      if (S.su[m]) S.su[m].value += ((isSel ? 0.62 + 0.3 * Math.sin(t * 4.2) : 0) - S.su[m].value) * 0.25;   // выбранная мышца целиком светится и пульсирует
      const f = S.flash[m]; if (f) { const a = (performance.now() - f) / 1400; if (a > 1) delete S.flash[m]; else if (a >= 0) k = Math.max(k, 1.6 * (1 - a)); }
      if (k > 0 && S.glow[m] >= 0.7) k *= 0.85 + 0.15 * Math.sin(t * 2.4 + m.length);
      const g = glows[m].uniforms; g.k.value = k; g.t.value = t; g.wave.value = S.wave[m] || 0; g.scan.value = scan;
    }
    for (const ms of meshes) { const g = glows[ms.userData.m].uniforms; ms.userData.glow.visible = !opt.noGlow && (g.k.value > 0.01 || (!FLAT && g.scan.value > -0.5)); }
    if (opt.onFrame) emitAnchors();
    disc.material.opacity = 0.85 + 0.15 * Math.sin(t * 1.5);
    if (REAL && !S.loaded) { renderer.render(scene, cam); return; }
    renderer.render(scene, cam);
  }
  frame();
  // пауза, когда не видно (экономия батареи)
  const io = new IntersectionObserver(es => { S.vis = es[0].isIntersecting && !document.hidden; }, { threshold: 0.01 });
  io.observe(el);
  const onVis = () => { S.vis = !document.hidden; };
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); });
  ro.observe(el);

  const api = {
    // map: {code: {color:'#hex', glow:0..1, glowColor:'#hex'}}
    // map: {code: {color, emit, glow, glowColor, pulse:{f:Гц, a:сила, g:свечение, beat:удар сердца}, wave:0..1}}
    paint(map) {
      S.lastPaint = map;
      const first = !Object.keys(S.tc).length && Object.keys(mats).length > 0;
      for (const m in mats) {
        const o = map[m] || (m === 'chest_up' && map.chest) || {}, c = new THREE.Color(o.color || '#5d6478');
        S.tc[m] = c; if (FLAT || REAL) { S.te[m] = c.clone().multiplyScalar(o.emit || 0); } else { const hs={}; c.getHSL(hs); S.te[m] = c.clone().multiplyScalar(hs.s > 0.5 ? Math.max(o.emit ?? 0.12, 0.32) : 0.02); S.sat = S.sat || {}; S.sat[m] = hs.s > 0.5; if (hs.s <= 0.5) c.multiplyScalar(0.35); }
        if (first) { mats[m].color.copy(c); mats[m].emissive.copy(S.te[m]); }
        S.glow[m] = o.glow || 0; S.pulse[m] = o.pulse || null; S.wave[m] = o.wave || 0;
        glows[m].uniforms.col.value.set(o.glowColor || o.color || '#ffffff');
      }
    },
    select(m) { S.sel = m; },
    flash(m) { S.flash[m] = performance.now(); if (m === 'chest') S.flash.chest_up = S.flash[m]; },
    view(side) {
      ctl.autoRotate = false; clearTimeout(S.idle);
      const d = cam.position.distanceTo(ctl.target), a = side === 'back' ? Math.PI : 0;
      const from = Math.atan2(cam.position.x - ctl.target.x, cam.position.z - ctl.target.z);
      let delta = a - from; while (delta > Math.PI) delta -= 2 * Math.PI; while (delta < -Math.PI) delta += 2 * Math.PI;
      const t0 = performance.now(), y = cam.position.y;
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 600), e = 1 - Math.pow(1 - k, 3), an = from + delta * e;
        cam.position.set(ctl.target.x + Math.sin(an) * d, y, ctl.target.z + Math.cos(an) * d);
        if (k < 1) requestAnimationFrame(step);
      };
      step();
      S.idle = setTimeout(() => { ctl.autoRotate = opt.autoRotate !== false; }, 8000);
    },
    spin(on) { ctl.autoRotate = on; },
    ready,
    // рост тела: lv - уровни мышц, bf - процент жира (рельеф пресса)
    shape(o) {
      S.lastShape = o; if (!o) return;
      // фигура: полнее/худее по проценту жира (у модели есть морфы fat и slim), рост - общий масштаб
      if (o.bf != null && REAL) { const base = o.f ? 22 : 13, fat = Math.max(0, Math.min(1, (o.bf - base) / 16)), slim = Math.max(0, Math.min(1, (base - o.bf) / 7));
        hero.traverse(x => { if (x.isMesh && x.morphTargetDictionary && x.morphTargetInfluences) { const D = x.morphTargetDictionary; if (D.fat != null) x.morphTargetInfluences[D.fat] = fat; if (D.slim != null) x.morphTargetInfluences[D.slim] = slim; } }); }
      if (o.h && REAL) { S.hk = Math.max(0.93, Math.min(1.07, o.h / (o.f ? 165 : 178))); if (S.root) S.root.scale.setScalar((opt.scale || 1.06) * S.hk); }
      for (const m in grow) {
        const lv = (o.lv && o.lv[m]) || 1, big = ['chest', 'lats', 'quads', 'glutes', 'hams', 'delt_m', 'traps'].includes(m) ? 1 : 0.7;
        let g = Math.min(1, Math.max(0, (lv - 1) / 29)) * 0.0065 * big;
        if (o.bf != null && ['abs', 'obliques', 'lowback'].includes(m)) g += Math.max(-0.0015, Math.min(0.004, (o.bf - 16) * 0.0004));
        S.growT[m] = g;
      }
      // чем меньше жира, тем чётче рельеф: глянец и контраст мышц
      if (o.bf != null) for (const m in mats) { const def = Math.max(0, Math.min(1, (25 - o.bf) / 15)); if (mats[m].clearcoat != null) { mats[m].clearcoat = 0.15 + 0.35 * def; mats[m].roughness = 0.62 - 0.17 * def; } }
    },
    // награда: искры, вспышка всех мышц, удар камеры, быстрый оборот
    celebrate(kind = 'level') {
      const col = { level: 0xffd27a, pr: 0xff7a4a, duel: 0xb89cff, skin: 0xfff1c8 }[kind] || 0xffd27a;
      emit(kind === 'level' ? 420 : 260, col, 1.3, 1.2);
      const now = performance.now(); for (const m in mats) S.flash[m] = now + Math.random() * 300;
      S.punch = now; S.flex = now; ctl.autoRotate = true; ctl.autoRotateSpeed = 9; S.spinUntil = now + 1600;
    },
    skin(id) {
      S.skin = id && SKINS[id] ? id : 'atlas'; const sk = SKINS[S.skin];
      for (const b of boneMats) { b.color.set(sk.bone); b.metalness = sk.metal; b.roughness = sk.rough; }
      UBASE.value.set(sk.bone);
      if (L.rim1) { L.rim1.color.set(sk.rim); L.rim2.color.set(sk.rim); L.rim1.intensity = sk.aura ? 3.7 : 3.3; }
      aura.visible = !!sk.aura && !opt.noAura; if (sk.aura) { auraMat.uniforms.col.value.set(sk.aura); auraMat.uniforms.k.value = (sk.ak || 0.5) * 0.45; }
      S.sparks = sk.sparks || 0;
    },
    shot() { renderer.render(scene, cam); return renderer.domElement.toDataURL('image/png'); },
    dispose() {
      cancelAnimationFrame(S.raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      renderer.dispose(); el.removeChild(cv);
    }
  };
  return api;
}
