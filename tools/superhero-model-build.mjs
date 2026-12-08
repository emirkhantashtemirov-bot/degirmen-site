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
const src = await io.read('/home/claude/charleeh/ecorche/model/ecorche.glb');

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
function walk(node, layer) {
  const m = node.getMesh();
  if (m) {
    const g = groupOf(node.getName(), layer);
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

// упрощение: кости сильнее, мышцы аккуратнее
const RATIO = { bone: 0.1, other: 0.12, tract: 0.4, forearm: 0.22, serratus: 0.2, neck: 0.25, obliques: 0.1, abs: 0.25, lats: 0.3 };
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
await io2.write('/home/claude/hmt/hero.glb', out);
console.log('triangles', Math.round(total), report);
console.log('unmapped (other):', [...unk].sort().join(' | '));
console.log('bytes', fs.statSync('/home/claude/hmt/hero.glb').size);
