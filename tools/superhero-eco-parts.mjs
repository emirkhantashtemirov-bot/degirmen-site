// Точки отдельных мышц Écorché (поверхностные + выбранные глубокие) для подробной разметки тела героя.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { vec3 } from 'gl-matrix';
import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(process.argv[2] || './ecorche.glb');
// [регулярка, часть (вид), группа учёта, бонус к близости в метрах для глубоких мышц]
const MAP = [
  [/clavicular part of .* pectoralis/i, 'pec_clav', 'chest_up'], [/sternocostal part of .* pectoralis/i, 'pec_stern', 'chest'], [/abdominal part of .* pectoralis/i, 'pec_abd', 'chest'],
  [/clavicular part of .* deltoid/i, 'delt_ant', 'delt_f'], [/acromial part of .* deltoid/i, 'delt_lat', 'delt_m'], [/spinal part of .* deltoid/i, 'delt_post', 'delt_r'],
  [/infraspinatus/i, 'infraspinatus', 'delt_r'], [/teres minor/i, 'teres_minor', 'delt_r'],
  [/descending part of .* trapezius/i, 'trap_up', 'traps'], [/levator scapulae/i, 'levator', 'traps'],
  [/transverse part of .* trapezius/i, 'trap_mid', 'midback'], [/ascending part of .* trapezius/i, 'trap_low', 'midback'], [/rhomboid/i, 'rhomboid', 'midback', 0.016],
  [/latissimus/i, 'lat', 'lats'], [/teres major/i, 'teres_major', 'lats'],
  [/iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis/i, 'erector', 'lowback', 0.03],
  [/rectus abdominis/i, 'rectus', 'abs', 0.03], [/external oblique/i, 'oblique', 'obliques'], [/serratus anterior/i, 'serratus', 'serratus'],
  [/long head of .* biceps brachii/i, 'bic_long', 'biceps'], [/short head of .* biceps brachii/i, 'bic_short', 'biceps'], [/brachialis/i, 'brachialis', 'biceps'], [/coracobrachialis/i, 'coracobr', 'biceps'],
  [/long head of .* triceps/i, 'tri_long', 'triceps'], [/lateral head of .* triceps/i, 'tri_lat', 'triceps'], [/medial head of .* triceps/i, 'tri_med', 'triceps'], [/anconeus/i, 'anconeus', 'triceps'],
  [/brachioradialis/i, 'brachiorad', 'forearm'], [/extensor carpi radialis/i, 'ecr', 'forearm'], [/extensor digitorum$|extensor digitorum(?! longus|.*brevis)|extensor digiti minimi/i, 'ext_dig', 'forearm'], [/extensor carpi ulnaris/i, 'ecu', 'forearm'],
  [/flexor carpi radialis|palmaris longus/i, 'fcr', 'forearm'], [/flexor carpi ulnaris/i, 'fcu', 'forearm'], [/pronator teres/i, 'pron', 'forearm'], [/flexor digitorum superficialis/i, 'fds', 'forearm'],
  [/abductor pollicis longus|extensor pollicis/i, 'thumb_ext', 'forearm'],
  [/gluteus maximus/i, 'glute_max', 'glutes'], [/gluteus medius/i, 'glute_med', 'glute_med'], [/tensor fasciae latae/i, 'tfl', 'glute_med'],
  [/rectus femoris/i, 'rect_fem', 'quads'], [/vastus lateralis/i, 'vast_lat', 'quads'], [/vastus medialis/i, 'vast_med', 'quads'], [/sartorius/i, 'sartorius', 'quads'],
  [/adductor longus/i, 'add_long', 'adductors'], [/adductor magnus/i, 'add_mag', 'adductors'], [/gracilis/i, 'gracilis', 'adductors'], [/pectineus/i, 'add_long', 'adductors'],
  [/long head of .* biceps femoris/i, 'bf', 'hams'], [/semitendinosus/i, 'semiten', 'hams'], [/semimembranosus/i, 'semimem', 'hams'],
  [/medial head of .* gastrocnemius/i, 'gastro_med', 'calves'], [/lateral head of .* gastrocnemius/i, 'gastro_lat', 'calves'], [/soleus/i, 'soleus', 'calves'],
  [/tibialis anterior/i, 'tib_ant', 'tibialis'], [/extensor digitorum longus|extensor hallucis longus/i, 'edl', 'tibialis'], [/fibularis (longus|brevis)/i, 'fibularis', 'tibialis'],
  [/sternocleidomastoid/i, 'scm', 'neck'], [/splenius capitis/i, 'splenius', 'neck'], 
  [/iliotibial tract|calcaneal tendon/i, 'tendon', 'skin'],
];
const DEEP_OK = /rhomboid|iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis/i;
const parts = [], pidx = new Map(), P = [];
function partOf(name) { for (const [re, p, g, bonus] of MAP) if (re.test(name)) { const side = /\bleft\b/i.test(name) ? 'L' : /\bright\b/i.test(name) ? 'R' : 'M', k = p + '.' + side; if (!pidx.has(k)) { pidx.set(k, parts.length); parts.push({ id: k, p, g, side, bonus: bonus || 0 }); } return pidx.get(k); } return -1; }
function walk(n, layer) {
  const m = n.getMesh();
  if (m && (layer == 'Superficial muscles' || (layer == 'Deep muscles' && DEEP_OK.test(n.getName())))) {
    const k = partOf(n.getName());
    if (k >= 0) { const W = n.getWorldMatrix(), e = [0, 0, 0], v = vec3.create();
      for (const pr of m.listPrimitives()) { const A = pr.getAttribute('POSITION'), I = pr.getIndices(), Q = []; for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); vec3.transformMat4(v, e, W); Q.push(v[0], v[1], v[2]); }
        const seen = new Set(); const add = (x, y, z) => { const h = `${Math.round(x / 0.003)},${Math.round(y / 0.003)},${Math.round(z / 0.003)}`; if (seen.has(h)) return; seen.add(h); P.push(+x.toFixed(4), +y.toFixed(4), +z.toFixed(4), k); };
        for (let i = 0; i < Q.length; i += 3) add(Q[i], Q[i + 1], Q[i + 2]);
        if (I) for (let t = 0; t < I.getCount(); t += 3) { const a = I.getScalar(t) * 3, b = I.getScalar(t + 1) * 3, c = I.getScalar(t + 2) * 3; for (const [u, w] of [[1 / 3, 1 / 3], [0.5, 0], [0, 0.5], [0.5, 0.5]]) { const r = 1 - u - w; add(Q[a] * r + Q[b] * u + Q[c] * w, Q[a + 1] * r + Q[b + 1] * u + Q[c + 1] * w, Q[a + 2] * r + Q[b + 2] * u + Q[c + 2] * w); } } } }
  }
  for (const c of n.listChildren()) walk(c, layer || (['Skeleton', 'Deep muscles', 'Superficial muscles'].includes(c.getName()) ? c.getName() : null));
}
for (const c of d.getRoot().listScenes()[0].listChildren()) walk(c, null);
fs.writeFileSync(process.argv[3] || 'eco_parts.json', JSON.stringify({ parts, pts: P }));
console.log('parts', parts.length, 'pts', P.length / 4);
const miss = new Set(parts.map(p => p.p)); console.log([...miss].join(' '));
