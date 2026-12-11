let S_PUSH;
// Superhero - фитнес-РПГ. Главный модуль: данные, экраны, логика тренировок, питания и ИИ-тренера.
import { createClient } from '@supabase/supabase-js';
import { createBody, MUSCLES as M3D, SKINS } from './body3d.js?v=18';
import { prayerTimes, CITIES, PRAYER_NAMES } from './prayer.js?v=1';
import { LANG, LANGS, t, MN_L, RANKS_L, METAL_L, MON_L, PN_L } from './i18n.js?v=1';
// грудь - одна мышца: «верх груди» в модели остаётся только кусочком геометрии, в данных и списках его нет
const MUSCLES = M3D.filter(m => m != 'chest_up');
const CH = m => m == 'chest_up' ? 'chest' : m;
// в упражнениях вес груди = больший из двух старых (жим лёжа: грудь 1, а не 1 + 0,5)
function foldEx(e) { const m = e.m || {}; if ('chest_up' in m) { m.chest = Math.max(m.chest || 0, m.chest_up); delete m.chest_up; } return e; }
// опыт с сервера: сервер пока считает две части отдельно; сумма / 1,5 примерно равна опыту одной мышцы
function foldStats() { const a = S.stats.chest, b = S.stats.chest_up; if (!b) return; const xp = Math.max(a?.xp || 0, b.xp || 0, ((a?.xp || 0) + (b.xp || 0)) / 1.5); S.stats.chest = { ...(a || b), muscle: 'chest', xp, level: lvlOf(xp) }; delete S.stats.chest_up; }

const SB_URL = 'https://nctmbakzbzzkygndaklr.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5jdG1iYWt6Ynp6a3lnbmRha2xyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTExMTAxNDQsImV4cCI6MjEwNjY4NjE0NH0.Bg8pBWWaVWsMhdiPBqIwoU2Rx_DkaWpYllj6SpHGnig';
const DEMO = new URLSearchParams(location.search).has('demo');
const sb = DEMO ? null : createClient(SB_URL, SB_KEY);

// ---------- справочники ----------
const MN = { neck: 'Шея', chest_up: 'Верх груди', chest: 'Грудь', delt_f: 'Передняя дельта', delt_m: 'Средняя дельта', delt_r: 'Задняя дельта', biceps: 'Бицепс', triceps: 'Трицепс', forearm: 'Предплечья', abs: 'Пресс', obliques: 'Косые', serratus: 'Зубчатая', traps: 'Трапеция', midback: 'Середина спины', lats: 'Широчайшие', lowback: 'Поясница', glutes: 'Ягодицы', glute_med: 'Средняя ягодичная', quads: 'Квадрицепс', adductors: 'Приводящие', hams: 'Бицепс бедра', calves: 'Икры', tibialis: 'Голень спереди' };
const SMALL = new Set(['neck', 'delt_f', 'delt_m', 'delt_r', 'biceps', 'triceps', 'forearm', 'abs', 'obliques', 'serratus', 'calves', 'tibialis', 'glute_med']);
const MINOR = new Set(['neck', 'serratus', 'tibialis', 'glute_med', 'forearm', 'obliques', 'adductors']); // не ругаем за малый объём
const RANKS = ['Новичок', 'Боец', 'Воин', 'Герой', 'Супергерой', 'Легенда'];
const STD = { bench: [0.5, 0.75, 1, 1.25, 1.5, 1.75], squat: [0.75, 1, 1.25, 1.5, 2, 2.25], deadlift: [1, 1.25, 1.5, 2, 2.5, 2.75], ohp: [0.35, 0.5, 0.65, 0.8, 1, 1.15], row: [0.4, 0.6, 0.8, 1, 1.2, 1.4], pullup: [1, 1.15, 1.3, 1.45, 1.65, 1.85] };
const CALIB = ['bench', 'squat', 'deadlift', 'ohp', 'row', 'pullup'];
const MEALS = [['br', 'Завтрак'], ['lu', 'Обед'], ['di', 'Ужин'], ['sn', 'Перекус']];
let EX = {}, EXL = [], FOODS = [];

const lvlOf = x => Math.max(1, Math.floor(Math.pow(Math.max(0, x) / 40, 1 / 1.6)));
const xpFor = n => 40 * Math.pow(n, 1.6);
const METAL = ['Камень', 'Бронза', 'Серебро', 'Золото', 'Платина', 'Легенда'];
const METAL_AT = [1, 10, 20, 30, 40, 50];
const metalIdx = l => l >= 50 ? 5 : l >= 40 ? 4 : l >= 30 ? 3 : l >= 20 ? 2 : l >= 10 ? 1 : 0;
const MTC = ['#bdb9b1', '#d9a06a', '#eef1f4', '#f6d77f', '#d4f0f6', '#f06a4a'];
const LVC = [[50, '#7a1414', MTC[5]], [40, '#a3231f', MTC[4]], [30, '#a3231f', MTC[3]], [20, '#c0473a', MTC[2]], [10, '#d9806c', MTC[1]], [0, '#ead1c0', MTC[0]]];
const lvColor = l => LVC.find(x => l >= x[0]);
const RARITY = l => METAL[metalIdx(l)];
if (LANG != 'ru') { Object.assign(MN, MN_L[LANG]); RANKS.splice(0, 6, ...RANKS_L[LANG]); METAL.splice(0, 6, ...METAL_L[LANG]); Object.assign(PRAYER_NAMES, PN_L[LANG]); document.documentElement.lang = LANG; }

// ---------- утилиты ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 0) => (Math.round((+n || 0) * 10 ** d) / 10 ** d).toLocaleString('ru-RU');
const r1 = n => Math.round(n * 10) / 10;
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c == 'x' ? r : (r & 3 | 8)).toString(16); });
const dkey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dkey(d); };
const ago = t => { const h = (Date.now() - new Date(t)) / 36e5; if (h < 1) return 'только что'; if (h < 24) return `${Math.round(h)} ч назад`; const d = Math.round(h / 24); return d == 1 ? 'вчера' : `${d} дн назад`; };
const fdate = t => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const LS = { get(k, d) { try { const v = localStorage.getItem('sh_' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sh_' + k, JSON.stringify(v)); } catch { } } };
const vib = p => { try { if (window.SHApp) SHApp.vibrate(Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p); else navigator.vibrate && navigator.vibrate(p); } catch { } };
const exName = id => EX[id]?.ru || id;
const e1rm = (w, r) => r > 0 && w > 0 ? w * (1 + Math.min(r, 15) / 30) : 0;

function toast(t, err) {
  const d = document.createElement('div'); d.className = 'toast pop' + (err ? ' e' : ''); d.textContent = t;
  document.body.appendChild(d); setTimeout(() => { d.style.opacity = 0; d.style.transition = '.3s'; }, 2300); setTimeout(() => d.remove(), 2700);
}
const IC = {
  skin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21 8 9l4-6 4 6z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
  bar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>',
  hero: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="2.5"/><path d="M5 9l7 1 7-1M12 10v5M9 22l3-7 3 7"/></svg>',
  dumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
  food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 2v20M4 2v6a3 3 0 0 0 6 0V2M17 22V2c-2 1-3 4-3 8h3"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/></svg>',
  ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  swap: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
  plate: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/></svg>',
  fire: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7z"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  fwd: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  cam: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="4" r="2"/><path d="M9 21l2.5-6 2.5 2v4M7 12l2.5-4 4 1 2.5 3.5 2.5 1"/><path d="M11.5 15l1-6"/></svg>',
  rot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5"/></svg>'
};

// ---------- состояние ----------
S_PUSH = LS.get('push', null);
const S = {
  user: null, prof: null, stats: {}, recs: {}, works: [], sets: [], progs: [], food: [], body: [],
  tab: 'hero', mode: 'lvl', fdate: dkey(), pushOn: !!S_PUSH, pushPrefs: S_PUSH, w: LS.get('w', null), rest: null, chat: LS.get('chat', []), q: LS.get('q', []), body3d: null
};
const P = () => S.prof?.data || {};
const bw = () => +P().weight || 75;

// ---------- данные: сервер ----------
const DB = {
  async load() {
    if (DEMO) return demoLoad();
    const since = new Date(Date.now() - 70 * 864e5).toISOString();
    const [p, ms, rc, ws, ss, pr, fd, bd] = await Promise.all([
      sb.from('fit_profiles').select('*').maybeSingle(),
      sb.from('fit_muscle_stats').select('muscle,xp,level,base'),
      sb.from('fit_records').select('*'),
      sb.from('fit_workouts').select('id,started_at,finished_at,name,xp,summary,note,program_id,day_idx').order('started_at', { ascending: false }).limit(80),
      sb.from('fit_sets').select('workout_id,ex,idx,w,reps,rir,kind,at,e1rm,xp,eff').gte('at', since).order('at').limit(5000),
      sb.from('fit_programs').select('*').eq('archived', false).order('created_at'),
      sb.from('fit_food_log').select('*').gte('d', addDays(dkey(), -40)).order('at'),
      sb.from('fit_body').select('*').order('d')
    ]);
    const err = [p, ms, rc, ws, ss, pr, fd, bd].find(x => x.error);
    if (err) throw err.error;
    S.prof = p.data || null;
    S.stats = Object.fromEntries((ms.data || []).map(x => [x.muscle, x])); foldStats();
    S.recs = Object.fromEntries((rc.data || []).map(x => [x.ex, x]));
    if (!S.merged && sameDayDup(ws.data || [])) {
      S.merged = 1;
      const m = await sb.rpc('fit_merge_me', { p_tzo: new Date().getTimezoneOffset() });
      if (!m.error && m.data > 0) return DB.load();
    }
    S.works = ws.data || []; S.sets = ss.data || []; S.progs = pr.data || []; S.food = fd.data || []; S.body = bd.data || [];
    const [mp, ia] = await Promise.all([sb.rpc('fit_my_pro'), sb.rpc('fit_is_admin')]);
    S.pro = mp.data || null; S.admin = ia.data === true;
    LS.set('cache', { pro: S.pro, prof: S.prof, stats: S.stats, recs: S.recs, works: S.works, sets: S.sets, progs: S.progs, food: S.food, body: S.body, at: Date.now() });
  },
  async saveProfile(data, nick) {
    if (DEMO) { S.prof.data = data; return; }
    const { error } = await sb.from('fit_profiles').upsert({ user_id: S.user.id, data, nick: nick ?? S.prof?.nick ?? null });
    if (error) throw error;
    const r = await sb.rpc('fit_recalc_me'); if (r.error) throw r.error;
    S.prof = r.data;
    await DB.load();
  },
  async saveWorkout(w) {
    if (DEMO) return demoSave(w);
    const { data, error } = await sb.rpc('fit_save_workout', { p: w });
    if (error) throw error;
    return data;
  },
  async delWorkout(id) { if (DEMO) { S.works = S.works.filter(x => x.id != id); return; } const { error } = await sb.rpc('fit_delete_workout', { p_id: id }); if (error) throw error; await DB.load(); },
  async addFood(rows) {
    rows = rows.map(r => ({ ...r, id: r.id || uuid(), d: r.d || S.fdate, at: new Date().toISOString() }));
    if (!DEMO) { const { error } = await sb.from('fit_food_log').insert(rows.map(r => ({ id: r.id, d: r.d, meal: r.meal, name: r.name, g: r.g, kcal: r.kcal, p: r.p, f: r.f, c: r.c, s: r.s || 0, gi: r.gi || 0, src: r.src, food_id: r.food_id }))); if (error) throw error; }
    S.food.push(...rows);
  },
  async delFood(id) { if (!DEMO) { const { error } = await sb.from('fit_food_log').delete().eq('id', id); if (error) throw error; } S.food = S.food.filter(x => x.id != id); },
  async saveBody(row) {
    if (!DEMO) { const { data, error } = await sb.from('fit_body').upsert({ ...row, user_id: S.user.id }, { onConflict: 'user_id,d' }).select().single(); if (error) throw error; row = data; }
    S.body = S.body.filter(x => x.d != row.d).concat(row).sort((a, b) => a.d < b.d ? -1 : 1);
  },
  async saveProg(pr) {
    if (DEMO) { pr.id = pr.id || uuid(); S.progs = S.progs.filter(x => x.id != pr.id).concat(pr); return; }
    const row = { name: pr.name, days: pr.days, archived: !!pr.archived };
    const r = pr.id ? await sb.from('fit_programs').update(row).eq('id', pr.id).select().single() : await sb.from('fit_programs').insert(row).select().single();
    if (r.error) throw r.error;
    S.progs = S.progs.filter(x => x.id != r.data.id); if (!r.data.archived) S.progs.push(r.data);
  },
  async ai(body) {
    if (DEMO) return { ok: true, text: 'Это демо-режим. Войди в аккаунт, и я отвечу по твоим реальным данным.', items: [] };
    const { data, error } = await sb.functions.invoke('fit-ai', { body });
    if (error) { let j = null; try { j = await error.context?.json(); } catch { } if (j?.error == 'limit') throw new Error('На сегодня лимит ИИ исчерпан (20 запросов). Завтра снова в строю.'); throw new Error('ИИ сейчас недоступен, попробуй позже'); }
    return data;
  },
  async kbju(body) {
    if (DEMO) { await new Promise(r => setTimeout(r, body.image ? 4200 : 800)); return { ok: true, food: true, title: 'Плов с салатом', descr: 'Плов с говядиной на плоской тарелке, рядом салат из огурцов и помидоров.', conf: 'mid', matched: 2, grams2: true, items: [{ name: 'Плов с говядиной', g: 340, kcal: 646, p: 23.8, f: 30.6, c: 68, s: 2, gi: 65, fid: 'plov_beef', db: 'Плов с говядиной' }, { name: 'Салат из огурцов и помидоров с маслом', g: 120, kcal: 84, p: 1.1, f: 7, c: 4.1, s: 3, gi: 15, fid: 'salat_ovoschnoy', db: 'Салат из огурцов и помидоров с маслом' }, { name: 'Лепёшка', g: 60, kcal: 156, p: 4.8, f: 1.2, c: 31, }], tot: { kcal: 886 } }; }
    const { data, error } = await sb.functions.invoke('kbju', { body: { ...body, lang: 'ru' } });
    if (error) { let j = null; try { j = await error.context?.json(); } catch { } throw new Error(j?.error == 'limit' ? 'Лимит распознаваний на сегодня исчерпан' : 'Не получилось распознать, попробуй ещё раз'); }
    return data;
  }
};

// очередь тренировок без интернета
async function flushQ() {
  if (DEMO || !S.q.length || !navigator.onLine) return;
  const left = [];
  for (const w of S.q) { try { await DB.saveWorkout(w); } catch (e) { if (!navigator.onLine) left.push(w); else console.warn(e); } }
  S.q = left; LS.set('q', left);
  if (!left.length) { await DB.load().catch(() => { }); toast('Тренировки без интернета отправлены'); render(); }
}
addEventListener('online', flushQ);

// ---------- расчёты ----------
function recentSets(days) { const t = Date.now() - days * 864e5; return S.sets.filter(s => new Date(s.at) >= t); }
function isEff(s) { return s.kind != 'warm' && s.reps >= 1 && s.reps <= 40 && (s.rir == null || s.rir <= 4); }
// подходы за неделю по мышцам (вспомогательные считаются частично)
function weekly() {
  const o = Object.fromEntries(MUSCLES.map(m => [m, 0]));
  for (const s of recentSets(7)) if (isEff(s)) { const m = EX[s.ex]?.m || {}; for (const k in m) o[k] = (o[k] || 0) + (m[k] >= 1 ? 1 : m[k]); }
  return o;
}
// ---------- восстановление 0..100 ----------
// 1) каждый подход весит по тяжести: до отказа и близко к рекорду - сильнее, лёгкий - слабее;
// 2) усталость тает с полураспадом 16 ч (мелкие мышцы) / 24 ч (крупные), поправленным:
//    на уровень мышцы, на личную скорость (по твоим тренировкам) и на питание (дефицит калорий и белка - медленнее).
const RIRF = [1.25, 1.12, 1, 0.88, 0.75];
function setLoad(s) {
  let f = s.kind == 'fail' ? 1.25 : s.kind == 'drop' ? 0.85 : 1;
  if (s.rir != null && s.rir !== '') f *= RIRF[Math.min(4, Math.max(0, +s.rir))];
  const rec = S.recs[s.ex]?.e1rm, e = +s.e1rm || e1rm((+s.w || 0) + (EX[s.ex]?.bw || 0) * bw(), +s.reps);
  if (rec > 0 && e > 0) { const rel = e / rec; f *= rel >= 0.9 ? 1.15 : rel >= 0.75 ? 1 : rel >= 0.6 ? 0.85 : 0.7; }
  return Math.max(0.5, Math.min(1.4, f));
}
// подходы последних дней + отмеченные в текущей тренировке (ещё не отправленные)
function liveSets(days) {
  const L = recentSets(days).slice(), ids = new Set();
  if (S.w) S.w.items.forEach(it => it.sets.forEach(st => { if (st.done) L.push({ ex: it.ex, w: +st.w || 0, reps: +st.reps || 0, kind: st.kind || 'work', at: st.at || new Date().toISOString(), live: 1 }); }));
  return L;
}
// личная скорость: вырос ли результат, когда мышцу снова качали через 1-3 дня
let SPD = { at: 0, v: {} };
function recSpeed() {
  if (Date.now() - SPD.at < 6e5 && SPD.n == S.sets.length) return SPD.v;
  const by = {};
  for (const s of S.sets) { if (!isEff(s) || !s.workout_id) continue; const k = s.ex + '|' + s.workout_id, e = +s.e1rm || e1rm((+s.w || 0) + (EX[s.ex]?.bw || 0) * bw(), +s.reps); if (!by[k] || e > by[k].e) by[k] = { ex: s.ex, e, t: new Date(s.at).getTime() }; }
  const per = {}; for (const x of Object.values(by)) (per[x.ex] = per[x.ex] || []).push(x);
  const smp = {};
  for (const [ex, L] of Object.entries(per)) {
    L.sort((a, b) => a.t - b.t);
    for (let i = 1; i < L.length; i++) {
      const h = (L[i].t - L[i - 1].t) / 36e5; if (h < 20 || h > 80 || !L[i - 1].e) continue;
      const ok = L[i].e >= L[i - 1].e * 0.98, m = EX[ex]?.m || {};
      for (const k in m) if (m[k] >= 1) (smp[k] = smp[k] || []).push(ok);
    }
  }
  const v = {}; for (const [m, L] of Object.entries(smp)) if (L.length >= 3) { const r = L.filter(Boolean).length / L.length; v[m] = { f: 1.2 - 0.4 * r, n: L.length, r }; }
  SPD = { at: Date.now(), n: S.sets.length, v }; return v;
}
// питание последних 3 дней: дефицит и мало белка замедляют восстановление
function nutriSlow() {
  const tg = targets0(), days = [1, 2, 3].map(i => dayFood(addDays(dkey(), -i)).t).filter(t => t.kcal > 300);
  if (days.length < 2) return { f: 1, why: [] };
  const kc = days.reduce((a, t) => a + t.kcal, 0) / days.length, pr = days.reduce((a, t) => a + t.p, 0) / days.length;
  let f = 1; const why = [];
  if (kc < tg.tdee * 0.85) { f *= 1.12; why.push('дефицит калорий'); }
  if (pr < bw() * 1.6) { f *= 1.08; why.push('мало белка'); }
  return { f, why, kc: Math.round(kc), pr: Math.round(pr) };
}
function halfLife(m) {
  const lv = S.stats[m]?.level || 1, sp = recSpeed()[m]?.f || 1, nu = nutriSlow().f;
  return (SMALL.has(m) ? 16 : 24) * (1 - Math.min(0.12, (lv - 1) * 0.008)) * sp * nu * sleepSlow().f;
}
function recovery() {
  const F = Object.fromEntries(MUSCLES.map(m => [m, 0])), now = Date.now(), last = {}, HL = Object.fromEntries(MUSCLES.map(m => [m, halfLife(m)]));
  for (const s of liveSets(8)) if (isEff(s)) {
    const m = EX[s.ex]?.m || {}, h = Math.max(0, (now - new Date(s.at)) / 36e5), ld = setLoad(s);
    for (const k in m) { if (!(k in F)) continue; F[k] += m[k] * ld * Math.pow(0.5, h / HL[k]); if (m[k] >= 0.5) last[k] = Math.max(last[k] || 0, new Date(s.at).getTime()); }
  }
  const R = {}; for (const m of MUSCLES) R[m] = Math.round(Math.max(0, 1 - F[m] / 6) * 100);
  return { R, last, HL };
}
// сигналы «на сегодня хватит»: падение повторений и потолок подходов за тренировку
const CAP = m => SMALL.has(m) ? 6 : 8;
function todaySets() { const d = wDay(Date.now()); return liveSets(1.2).filter(s => isEff(s) && wDay(s.at) == d); }
function stopTips(exs) {
  const T = todaySets(), out = [];
  for (const ex of [...new Set(exs)]) {
    const L = T.filter(s => s.ex == ex).sort((a, b) => new Date(a.at) - new Date(b.at));
    if (L.length >= 2) {
      // лучший результат раньше сегодня с тем же или большим весом
      const lst = L[L.length - 1], best = Math.max(0, ...L.slice(0, -1).filter(s => (+s.w || 0) >= (+lst.w || 0) - 0.01).map(s => +s.reps));
      if (best >= 4 && lst.reps <= best * 0.75) out.push(`Стоп: в «${exName(ex)}» повторения упали с ${best} до ${lst.reps} (на ${Math.round((1 - lst.reps / best) * 100)}%). На этом упражнении хватит.`);
    }
  }
  const vol = {}; for (const s of T) { const m = EX[s.ex]?.m || {}; for (const k in m) if (m[k] >= 1) vol[k] = (vol[k] || 0) + 1; }
  const hit = new Set(); for (const ex of exs) for (const [k, v] of Object.entries(EX[ex]?.m || {})) if (v >= 1) hit.add(k);
  for (const m of hit) if ((vol[m] || 0) >= CAP(m)) out.push(`${MN[m]}: уже ${vol[m]} тяжёлых подходов сегодня. Дальше рост почти не прибавится - переключайся на другую мышцу.`);
  return out.length ? '\n' + out.join('\n') : '';
}
function levels() { const o = {}; for (const m of MUSCLES) o[m] = S.stats[m]?.level || 1; return o; }
function heroLevel() { return lvlOf((S.prof?.xp || 0) / 14); }
function rankIdx() { return Math.max(0, Math.min(5, Math.floor(+S.prof?.rank || 0))); }
function stdRatio(ex, ratio) {
  const s = STD[ex]; if (!s || !ratio) return null;
  const f = P().sex == 'f' ? (['squat', 'deadlift'].includes(ex) ? 0.75 : ex == 'pullup' ? 0.85 : 0.6) : 1;
  if (ratio < s[0] * f) return 0;
  for (let i = 1; i < 6; i++) if (ratio < s[i] * f) return (i - 1) + (ratio - s[i - 1] * f) / ((s[i] - s[i - 1]) * f);
  return 5;
}
// отстающие мышцы
function lagging() {
  const wk = weekly(), lv = levels(), avg = MUSCLES.reduce((a, m) => a + lv[m], 0) / MUSCLES.length, out = [];
  const trained = S.works.length > 0;
  for (const m of MUSCLES) {
    if (MINOR.has(m)) continue;
    let sc = 0, why = '';
    if (trained && wk[m] < 6) { sc += (6 - wk[m]); why = `всего ${nf(wk[m], 1)} подх. за неделю`; }
    if (lv[m] < avg - 4) { sc += (avg - lv[m]) / 2; why = why || `уровень ${lv[m]} при среднем ${Math.round(avg)}`; }
    if (sc > 0) out.push({ m, sc, why });
  }
  // баланс жимов и тяг
  const push = wk.chest + wk.delt_f, pull = wk.lats + wk.midback + wk.delt_r;
  return { list: out.sort((a, b) => b.sc - a.sc), push, pull };
}
// история упражнения: последние тренировки
function exHistory(ex, n = 3) {
  const by = {};
  for (const s of S.sets) if (s.ex == ex && s.kind != 'warm') (by[s.workout_id] = by[s.workout_id] || []).push(s);
  return Object.values(by).sort((a, b) => new Date(b[0].at) - new Date(a[0].at)).slice(0, n);
}
const isCompound = ex => EX[ex]?.kind == 'compound';
const repRange = (ex, it) => it?.rmin ? [it.rmin, it.rmax] : isCompound(ex) ? [6, 10] : [10, 15];
// подсказка по весу (двойная прогрессия)
function suggest(ex, it) {
  const h = exHistory(ex, 2); if (!h.length) return null;
  const [lo, hi] = repRange(ex, it), last = h[0], step = EX[ex]?.step || 2.5;
  const topW = Math.max(...last.map(s => +s.w));
  const work = last.filter(s => +s.w >= topW - 0.01);
  if (work.length && work.every(s => s.reps >= hi) && step > 0) return { t: 'up', w: r1(topW + step), reps: lo, msg: `В прошлый раз все подходы по ${hi}+. Пора +${nf(step, 1)} кг: ${nf(topW + step, 1)} кг на ${lo}.` };
  if (h.length > 1) {
    const prevTop = Math.max(...h[1].map(s => +s.w));
    if (work.every(s => s.reps < lo) && h[1].filter(s => +s.w >= prevTop - 0.01).every(s => s.reps < lo) && topW > 0)
      return { t: 'dn', w: r1(Math.round(topW * 0.92 / 2.5) * 2.5), reps: lo, msg: `Две тренировки не дотягиваешь до ${lo} повторов. Сбрось вес до ${nf(Math.round(topW * 0.92 / 2.5) * 2.5, 1)} кг и проверь сон и еду.` };
  }
  return { t: 'keep', w: topW, reps: Math.max(...work.map(s => s.reps)), msg: `Прошлый раз: ${work.map(s => `${nf(s.w, 1)}×${s.reps}`).join(', ')}. Добей ${hi} повторов во всех подходах - и вес вверх.` };
}
// разгрузка: падение силы 3 тренировки подряд
function needDeload() {
  const ex = Object.keys(S.recs).sort((a, b) => S.sets.filter(s => s.ex == b).length - S.sets.filter(s => s.ex == a).length).slice(0, 4);
  let down = 0;
  for (const e of ex) {
    const h = exHistory(e, 4).map(ss => Math.max(...ss.map(s => +s.e1rm || e1rm(+s.w, s.reps)))).reverse();
    if (h.length >= 4 && h[1] < h[0] && h[2] < h[1] && h[3] < h[2]) down++;
  }
  return down >= 2;
}
// питание
function age() { return P().by ? new Date().getFullYear() - P().by : 25; }
function targets(k = dkey()) {
  const r = targets0(); if (DEMO || S.user) { const b = walkBonus(k); if (b > 0) { r.kcal += b; r.c += Math.round(b / 4); r.walk = b; } } return r;
}
function targets0() {
  const d = P(), w = bw(), h = +d.height || 175, sex = d.sex == 'f' ? -161 : 5;
  const bmr = 10 * w + 6.25 * h - 5 * age() + sex;
  const days = +d.days || 3, act = days <= 1 ? 1.3 : days <= 3 ? 1.45 : days <= 5 ? 1.6 : 1.75;
  let tdee = bmr * act, src = 'formula';
  const ad = adaptive(); if (ad) { tdee = ad.tdee; src = 'real'; }
  const g = d.goal || 'keep';
  const kcal = g == 'cut' ? tdee - Math.min(700, tdee * 0.2) : g == 'bulk' ? tdee * 1.1 : tdee;
  const p = w * (g == 'cut' ? 2.2 : g == 'bulk' ? 1.8 : 2), f = w * 0.9, c = Math.max(50, (kcal - p * 4 - f * 9) / 4);
  return { kcal: Math.round(kcal), p: Math.round(p), f: Math.round(f), c: Math.round(c), tdee: Math.round(tdee), bmr: Math.round(bmr), src, ad };
}
// тренд веса (сглаженный)
function trend() {
  if (!S.body.filter(b => b.weight).length) return [];
  const pts = S.body.filter(b => b.weight).map(b => ({ d: b.d, w: +b.weight }));
  const out = []; let e = pts[0].w, k = pts[0].d, i = 0;
  while (k <= pts[pts.length - 1].d) {
    if (pts[i] && pts[i].d == k) { e = e + 0.15 * (pts[i].w - e); out.push({ d: k, w: pts[i].w, t: e }); i++; } else out.push({ d: k, w: null, t: e });
    k = addDays(k, 1);
  }
  out[0].t = pts[0].w; return out;
}
function adaptive() {
  const tr = trend(); if (tr.length < 15) return null;
  const end = tr[tr.length - 1], st = tr[Math.max(0, tr.length - 22)], days = tr.length - 1 - Math.max(0, tr.length - 22);
  const ks = []; for (let k = st.d; k <= end.d; k = addDays(k, 1)) { const s = S.food.filter(f => f.d == k).reduce((a, f) => a + +f.kcal, 0); if (s > 600) ks.push(s); }
  if (ks.length < days * 0.6) return null;
  const avg = ks.reduce((a, b) => a + b, 0) / ks.length;
  return { tdee: avg - (end.t - st.t) * 7700 / days, avg, rate: (end.t - st.t) / days * 7 };
}
function forecast() {
  const tr = trend(), tw = +P().tw; if (tr.length < 10 || !tw) return null;
  const end = tr[tr.length - 1], st = tr[Math.max(0, tr.length - 15)], days = tr.length - 1 - Math.max(0, tr.length - 15);
  const rate = (end.t - st.t) / days; // кг в день
  const left = tw - end.t;
  if (Math.abs(left) < 0.3) return { done: true };
  if (!rate || Math.sign(rate) != Math.sign(left)) return { wrong: true, rate: rate * 7 };
  const n = Math.round(left / rate); if (n > 730) return { slow: true, rate: rate * 7 };
  return { date: addDays(dkey(), n), rate: rate * 7 };
}
function dayFood(k = S.fdate) { const L = S.food.filter(f => f.d == k); const t = L.reduce((a, f) => ({ kcal: a.kcal + +f.kcal, p: a.p + +f.p, f: a.f + +f.f, c: a.c + +f.c }), { kcal: 0, p: 0, f: 0, c: 0 }); return { L, t }; }

// ---------- сахар и гликемический индекс ----------
// окна тренировок дня: за час до начала и 2 часа после конца - быстрые углеводы уходят в гликоген мышц
function trainWin(k) {
  const out = S.works.filter(w => dkey(w.started_at) == k).map(w => { const a = new Date(w.started_at).getTime(), b = w.finished_at ? new Date(w.finished_at).getTime() : a + 90 * 6e4; return [a - 60 * 6e4, b + 120 * 6e4]; });
  if (S.w && dkey(S.w.started_at) == k) { const a = new Date(S.w.started_at).getTime(); out.push([a - 60 * 6e4, Date.now() + 120 * 6e4]); }
  return out;
}
function sugarDest(f, win) {
  const c = +f.c || 0, gi = +f.gi || 0; if (c < 5 || !gi) return null;
  const t = new Date(f.at || Date.now()).getTime();
  if (win.some(([a, b]) => t >= a && t <= b)) return ['mu2', 'в мышцы'];
  if (gi >= 70) return ['bl', 'в кровь'];
  if (gi >= 55) return ['md', 'средне'];
  return ['sl', 'плавно'];
}
function sugarDay(k = S.fdate) {
  const { L } = dayFood(k), win = trainWin(k), tg = targets();
  let su = 0, gl = 0, mus = 0, blood = 0;
  for (const f of L) { const fs = +f.s || 0; su += fs; gl += (+f.gi || 0) * (+f.c || 0) / 100; const d = sugarDest(f, win); if (d?.[0] == 'mu2') mus += fs; else if (d?.[0] == 'bl') blood += fs; }
  const extra = win.length ? 0.3 * bw() : 0;
  return { su, gl, mus, blood, train: win.length > 0, norm: Math.round(tg.kcal * 0.1 / 4 + extra), ideal: Math.round(tg.kcal * 0.05 / 4 + extra), extra: Math.round(extra) };
}
// ---------- поиск еды: свои блюда + USDA (2,7 тыс. продуктов, грузится в фоне) ----------
const fNorm = x => String(x || '').toLowerCase().replace(/ё/g, 'е');
const fWords = x => fNorm(x).split(/[^a-zа-я0-9%]+/).filter(w => w.length > 1 && !STOP.has(w));
function foodScore(f, q, qs) {
  const n = f._n || (f._n = fNorm(f.ru)), cur = f.src == 'usda' ? 0 : 1.5;
  if (n == q) return 12 + cur;
  if (n.startsWith(q)) return (/^[^ ,(]+/.exec(n)[0] == q ? 10.5 : 9) + cur - n.length / 200;
  const W = f._w || (f._w = fWords(f.ru + ' ' + (f.en || '')));
  let hit = 0, first = 0;
  for (const w of qs) { const st = w.length == 4 ? w.slice(0, 3) : stem(w); const i = W.findIndex(x => x.startsWith(st) || (st.length > 4 && x.startsWith(st.slice(0, -1)))); if (i >= 0) { hit++; if (i == 0) first = 1; } }
  if (!qs.length || hit < qs.length) return hit && qs.length > 2 && hit >= qs.length - 1 ? 2 + cur / 2 : 0;
  return 5 + first + cur - Math.min(1.5, W.length * 0.06);
}
function searchFood(q, lim = 40) {
  q = fNorm(q).trim().replace(/\s+/g, ' '); if (!q) return [];
  const qs = fWords(q);
  return FOODS.map(f => [f, foodScore(f, q, qs)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, lim).map(x => x[0]);
}
function findFood(name) {
  const q = fNorm(name).trim(); if (q.length < 3) return null;
  const qs = fWords(q), r = searchFood(q, 1)[0];
  return r && foodScore(r, q, qs) >= 5 ? r : null;
}
async function loadUsda() {
  if (FOODS.some(f => f.src == 'usda')) return;
  try {
    const U = await fetch('data/foods_usda.json').then(r => r.json());
    FOODS.push(...U.map(a => ({ id: a[0], ru: a[1], cat: a[2], k: a[3], p: a[4], f: a[5], c: a[6], s: a[7], gi: a[8], pg: a[9], pn: a[10], src: 'usda' })));
    if ($('#fq')) fList();
  } catch (e) { }
}
// сахар и ГИ для блюда, которое распознал ИИ: берём из базы похожего продукта, иначе осторожная оценка
function guessSG(name, c, g) { const m = findFood(name); if (m && m.c > 0) return { s: r1(Math.min(c, m.s * c / m.c)), gi: c >= 1 ? m.gi || 0 : 0 }; return { s: r1(c * 0.25), gi: c >= 5 ? 55 : 0 }; }
function sugarCard() {
  const d = sugarDay(), pct = d.su / Math.max(1, d.norm) * 100;
  const glL = d.gl < 80 ? ['низкая', 'var(--grn)'] : d.gl <= 120 ? ['средняя', 'var(--gold)'] : ['высокая', 'var(--red)'];
  let tip;
  if (!d.su) tip = 'Сахара сегодня пока нет. Фрукты и молочка тоже содержат сахар - это нормально.';
  else if (d.blood > d.norm * 0.5) tip = `${nf(d.blood)} г сахара ушло «в кровь»: быстрые углеводы вне тренировки дают скачок сахара и инсулина, лишнее легче уходит в жир. Переноси сладкое ближе к тренировке.`;
  else if (d.train && d.mus > 0) tip = `${nf(d.mus)} г сахара пришлось на окно тренировки - они пошли на восполнение гликогена в мышцах. Так и надо.`;
  else if (pct > 100) tip = 'Сахар выше нормы. Замени сладкое на фрукты или съешь его после тренировки.';
  else tip = d.train ? `Сегодня тренировка: норма выше на ${d.extra} г. Лучшее время для быстрых углеводов - за час до и 2 часа после.` : 'День без тренировки: держи сахар ближе к идеальной планке, быстрые углеводы сейчас мышцам не нужны.';
  return `<div class="card"><div class="row"><h3 class="sp">Сахар</h3><button class="b s g" style="height:26px;padding:0 8px" data-a="howSugar">как считаем</button></div>
    <div class="row" style="align-items:flex-end"><div class="big" style="font-size:30px" data-cnt="${Math.round(d.su)}">${nf(d.su)}</div><div class="mu sm" style="margin-bottom:6px">из ${d.norm} г${d.train ? ' · день тренировки' : ''}</div></div>
    <div class="bar" style="margin:8px 0"><i style="width:${Math.min(100, pct)}%;background:${pct > 100 ? 'var(--red)' : pct > 70 ? 'var(--gold)' : 'var(--grn)'}"></i></div>
    <div class="grid2"><div class="stat"><b style="color:var(--grn2)">${nf(d.mus)} г</b><span>в мышцы</span></div><div class="stat"><b style="color:var(--red2)">${nf(d.blood)} г</b><span>в кровь</span></div></div>
    <div class="xs mu" style="margin-top:8px">Гликемическая нагрузка дня: <b style="color:${glL[1]}">${nf(d.gl)} - ${glL[0]}</b></div>
    <div class="hint ${d.blood > d.norm * 0.5 || pct > 100 ? 'dn' : 'up'}" style="margin-top:8px">${esc(tip)}</div></div>`;
}

// ---------- квесты недели ----------
function weekStart() { const d = new Date(); const dd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dd); return dkey(d); }
function quests() {
  const ws = weekStart(), n = S.works.filter(w => dkey(w.started_at) >= ws).length, plan = +P().days || 3;
  const lag = lagging().list[0];
  const setsLag = lag ? S.sets.filter(s => dkey(s.at) >= ws && isEff(s) && (EX[s.ex]?.m?.[lag.m] || 0) >= 0.5).length : 0;
  const tg = targets(); let pd = 0; for (let k = ws; k <= dkey(); k = addDays(k, 1)) if (dayFood(k).t.p >= tg.p * 0.9) pd++;
  const prs = S.works.filter(w => dkey(w.started_at) >= ws).reduce((a, w) => a + (w.summary?.prs?.length || 0), 0);
  return [
    { i: '', t: `Проведи ${plan} тренировки`, v: n, max: plan },
    lag ? { i: '', t: `Подтяни отстающую: ${MN[lag.m]} - 8 подходов`, v: setsLag, max: 8 } : { i: '', t: 'Поставь личный рекорд', v: prs, max: 1 },
    { i: '', t: 'Белок в норме 4 дня', v: pd, max: 4 },
    { i: '', t: `${nf(STEP_GOAL())} шагов - 5 дней`, v: stepDays(ws), max: 5 }
  ];
}

// ---------- шаблоны программ ----------
const TPL = [
  { name: 'Фулбади 3 дня', days: [
    { name: 'День A', items: [['squat', 3, 6, 10], ['bench', 3, 6, 10], ['row', 3, 8, 12], ['lateral_raise', 3, 12, 15], ['ez_curl', 2, 10, 12]] },
    { name: 'День B', items: [['deadlift', 3, 5, 8], ['ohp', 3, 6, 10], ['lat_pulldown', 3, 8, 12], ['leg_curl_lying', 3, 10, 15], ['pushdown_rope', 2, 10, 15]] },
    { name: 'День C', items: [['leg_press', 3, 8, 12], ['db_incline', 3, 8, 12], ['seated_row', 3, 8, 12], ['face_pull', 3, 12, 15], ['hanging_leg_raise', 3, 10, 15]] }] },
  { name: 'Верх-низ 4 дня', days: [
    { name: 'Верх 1', items: [['bench', 4, 6, 8], ['row', 4, 6, 10], ['ohp', 3, 8, 10], ['pullup', 3, 6, 10], ['lateral_raise', 3, 12, 15], ['barbell_curl', 3, 8, 12]] },
    { name: 'Низ 1', items: [['squat', 4, 5, 8], ['rdl', 3, 8, 10], ['leg_press', 3, 10, 12], ['leg_curl_seated', 3, 10, 15], ['calf_standing', 4, 10, 15]] },
    { name: 'Верх 2', items: [['db_incline', 4, 8, 12], ['lat_pulldown', 4, 8, 12], ['db_ohp', 3, 8, 12], ['chest_supported_row', 3, 10, 12], ['french_press', 3, 10, 12], ['hammer_curl', 3, 10, 12]] },
    { name: 'Низ 2', items: [['deadlift', 3, 4, 6], ['bulgarian', 3, 8, 12], ['leg_extension', 3, 12, 15], ['hip_thrust', 3, 8, 12], ['calf_seated', 4, 12, 15], ['cable_crunch', 3, 12, 15]] }] },
  { name: 'Жим-тяга-ноги', days: [
    { name: 'Жим', items: [['bench', 4, 6, 10], ['incline_bench', 3, 8, 12], ['ohp', 3, 8, 10], ['lateral_raise', 4, 12, 15], ['pushdown_rope', 3, 10, 15], ['dips', 2, 8, 12]] },
    { name: 'Тяга', items: [['deadlift', 3, 4, 6], ['pullup', 4, 6, 10], ['row', 3, 8, 12], ['face_pull', 3, 12, 15], ['barbell_curl', 3, 8, 12], ['hammer_curl', 2, 10, 12]] },
    { name: 'Ноги', items: [['squat', 4, 6, 8], ['rdl', 3, 8, 10], ['leg_press', 3, 10, 12], ['leg_curl_lying', 3, 10, 15], ['calf_standing', 4, 10, 15], ['hanging_leg_raise', 3, 10, 15]] }] }
];
const tplToProg = t => ({ name: t.name, days: t.days.map(d => ({ name: d.name, items: d.items.filter(([e]) => EX[e]).map(([ex, sets, rmin, rmax]) => ({ ex, sets, rmin, rmax })) })) });

// плавный счёт чисел (data-cnt)
function countUp(root) {
  root.querySelectorAll('[data-cnt]').forEach(el => {
    const to = +el.dataset.cnt, pre = el.dataset.pre || '', post = el.dataset.post || '', t0 = performance.now(), D = 900;
    const st = () => { const k = Math.min(1, (performance.now() - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = pre + nf(to * e) + post; if (k < 1) requestAnimationFrame(st); };
    st();
  });
}
// ---------- шторка ----------
let sheetOnClose = null;
function sheet(html, onClose) {
  closeSheet(true);
  const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.id = 'sbg';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.id = 'sh';
  sh.innerHTML = `<div class="grab"></div>${html}`;
  bg.onclick = () => closeSheet();
  // шторка вырастает из места касания
  if (S.tapX != null && Date.now() - S.tapT < 600) sh.style.transformOrigin = `${Math.round(S.tapX / innerWidth * 100)}% 100%`;
  document.body.append(bg, sh);
  requestAnimationFrame(() => { bg.classList.add('on'); sh.classList.add('on'); });
  sheetOnClose = onClose || null;
  let y0 = null, dy = 0, t0 = 0;
  sh.addEventListener('touchstart', e => { if (sh.scrollTop > 0 || e.target.closest('input,textarea,select,canvas')) return; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 4) { sh.classList.add('drag'); sh.style.transform = `translateY(${dy}px)`; bg.style.opacity = Math.max(0.2, 1 - dy / 400); } }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 == null) return; const v = dy / Math.max(1, Date.now() - t0); y0 = null; sh.classList.remove('drag'); sh.style.transform = ''; bg.style.opacity = ''; if (dy > 120 || v > 0.6 && dy > 30) closeSheet(); });
  setTimeout(() => countUp(sh), 120);
  return sh;
}
function closeSheet(instant) {
  const bg = $('#sbg'), sh = $('#sh'); if (!sh) return;
  const cb = sheetOnClose; sheetOnClose = null;
  if (instant) { bg.remove(); sh.remove(); } else { bg.classList.remove('on'); sh.classList.remove('on'); setTimeout(() => { bg.remove(); sh.remove(); }, 250); }
  cb && cb();
}

// ---------- навигация ----------
const TABS = [['hero', t('Герой'), IC.hero], ['train', t('Тренировка'), IC.dumb], ['walk', t('Шаги'), IC.walk], ['food', t('Питание'), IC.food], ['prog', t('Прогресс'), IC.chart], ['coach', t('Тренер'), IC.ai]];
function nav() {
  const n = $('#nav'); n.classList.remove('hide');
  if (!n.querySelector('.pill')) n.innerHTML = `<div><i class="pill"></i>${TABS.map(([k, l, i]) => `<button data-a="tab" data-k="${k}">${i}<span>${l}</span></button>`).join('')}</div>`;
  const idx = TABS.findIndex(t => t[0] == S.tab), pill = n.querySelector('.pill'), bt = n.querySelectorAll('button');
  bt.forEach((b, i) => { const k = TABS[i][0]; b.classList.toggle('on', k == S.tab); b.classList.toggle('w', k == 'train' && !!S.w && S.tab == 'train'); b.querySelector('span').textContent = k == 'train' && S.w ? 'Идёт' : TABS[i][1]; });
  const b = bt[idx]; if (b) { pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft - 6}px)`; }
  pill.classList.toggle('w', S.tab == 'train' && !!S.w);
}
addEventListener('resize', () => { if (!$('#nav').classList.contains('hide')) nav(); });
function render() {
  if (S.body3d && S.tab != 'hero') { S.body3d.dispose(); S.body3d = null; }
  unmountWalk();
  const app = $('#app');
  if (!S.user && !DEMO) { $('#nav').classList.add('hide'); if (!$('#astage')) { unmountAuth(); app.innerHTML = authHtml(); } mountAuth(); tgPrep(); return; }
  unmountAuth();
  if (!P().weight) { $('#nav').classList.add('hide'); app.innerHTML = obHtml(); return; }
  nav();
  const f = { hero: heroHtml, train: trainHtml, walk: walkHtml, food: foodHtml, prog: progHtml, coach: coachHtml }[S.tab];
  app.innerHTML = f() + (S.q.length ? `<div class="off">Ждут отправки: ${S.q.length}. Отправлю, когда появится интернет</div>` : '');
  app.classList.remove('enter-r', 'enter-l');
  if (S.anim) { void app.offsetWidth; app.classList.add(S.anim); countUp(app); S.anim = null; }
  S.justDone = null;
  if (S.tab == 'hero') mountBody();
  if (S.tab == 'walk') mountWalk();
  if (S.tab == 'coach') { const c = $('#chatEnd'); c && c.scrollIntoView(); }
}

// ---------- ЭКРАН: ГЕРОЙ ----------
const LAT = { neck: 'Sternocleidomastoideus', chest_up: 'Pectoralis, pars clavicularis', chest: 'Pectoralis major', delt_f: 'Deltoideus anterior', delt_m: 'Deltoideus medius', delt_r: 'Deltoideus posterior', biceps: 'Biceps brachii', triceps: 'Triceps brachii', forearm: 'Flexores antebrachii', abs: 'Rectus abdominis', obliques: 'Obliquus externus', serratus: 'Serratus anterior', traps: 'Trapezius', midback: 'Rhomboidei', lats: 'Latissimus dorsi', lowback: 'Erector spinae', glutes: 'Gluteus maximus', glute_med: 'Gluteus medius', quads: 'Quadriceps femoris', adductors: 'Adductores', hams: 'Biceps femoris', calves: 'Gastrocnemius', tibialis: 'Tibialis anterior' };
const ATL = l => l >= 40 ? '#7a1414' : l >= 30 ? '#a3231f' : l >= 20 ? '#c0473a' : l >= 10 ? '#d9806c' : '#e6b8a6';
const REC = r => r < 40 ? '#e0533c' : r < 80 ? '#d9a441' : '#8fae7e';
const VOLC = v => v <= 0.01 ? '#cfc4b4' : v < 6 ? '#d9b98c' : v < 10 ? '#c99a52' : v <= 20 ? '#8fae7e' : '#e0533c';
function heroHtml() {
  const hl = heroLevel(), xp = (S.prof?.xp || 0) / 14, a = xpFor(hl), b = xpFor(hl + 1), pct = Math.max(0, Math.min(100, (xp - a) / (b - a) * 100));
  const rk = rankIdx(), { R } = recovery(), ready = MUSCLES.filter(m => !MINOR.has(m) && R[m] >= 85);
  const tired = MUSCLES.filter(m => R[m] < 40).length;
  const lag = lagging().list.slice(0, 3), tg = targets(), df = dayFood(dkey()).t, q = quests();
  const legend = S.mode == 'lvl' ? METAL.map((n, i) => `<div><i class="mt mt${i}"></i>${n}</div>`).join('')
    : S.mode == 'rec' ? [['#e0533c', t('устала')], ['#d9a441', t('восстанавливается')], ['#8fae7e', t('готова')]].map(([c, x]) => `<div><i style="background:${c}"></i>${x}</div>`).join('')
      : [['#cfc4b4', '0'], ['#d9b98c', '1-5'], ['#c99a52', '6-9'], ['#8fae7e', '10-20'], ['#e0533c', '20+']].map(([c, x]) => `<div><i style="background:${c}"></i>${x}</div>`).join('');
  const groups = readyGroups(ready);
  return `<div class="hhd"><div class="sp"><small>${RANKS[rk]} · ${t(S.side == 'back' ? 'вид сзади' : 'вид спереди')}</small><div class="nm">${esc(S.prof?.nick || 'Герой')}</div></div><span class="mtag mt mt${metalIdx(hl)}">${METAL[metalIdx(hl)]} · ${hl}</span></div>
  <div class="hxp"><i style="width:${pct}%"></i></div><div class="hxpl"><span>${t('Уровень {n}', { n: hl })}</span><span>${t('{a} / {b} опыта', { a: nf(xp), b: nf(b) })}</span></div>
  <div class="stage" id="stage"><div class="co hid" id="co"><svg id="coSvg"></svg><div id="coL"></div></div><div class="ov">
    <div class="side"><button class="ib" data-a="settings" aria-label="Настройки">${IC.gear}</button><button class="ib" data-a="view" aria-label="Повернуть">${IC.rot}</button><button class="ib" data-a="skins" aria-label="Облик героя">${IC.skin}</button><button class="ib" data-a="ar" aria-label="Герой в комнате">${IC.cam}</button><button class="ib" data-a="shareCard" aria-label="Поделиться">${IC.share}</button></div>
    <div class="leg">${legend}</div>
    <div class="modes seg">${[['lvl', t('Рейтинг')], ['rec', t('Восстановление')], ['vol', t('Объём')]].map(([k, l]) => `<button class="chip ${S.mode == k ? 'on' : ''}" data-a="mode" data-k="${k}">${l}${k == 'rec' && tired && S.mode != 'rec' ? ' <span class="rdot"></span>' : ''}</button>`).join('')}</div>
  </div></div>
  <div class="today"><div><small>${t(S.w ? 'Тренировка идёт' : 'Сегодня')}</small><b>${S.w ? esc(S.w.name || t('Тренировка')) : groups ? esc(groups) : t('День отдыха')}</b>${!S.w && tired ? `<div class="xs mu" style="margin-top:3px">${t('Устали: {n} {w}. Их не трогаем', { n: tired, w: LANG == 'en' ? (tired == 1 ? 'muscle' : 'muscles') : plural(tired, 'мышца', 'мышцы', 'мышц') })}</div>` : ''}</div>
    ${S.w ? `<button class="b p" data-a="tab" data-k="train">${t('Вернуться')}</button>` : `<button class="b p" data-a="dayWorkout">${t('Начать')}</button>`}</div>
  ${namazLine()}
  <div class="grid2" style="margin-top:6px">
    <div class="stat" data-a="tab" data-k="food"><b>${nf(df.kcal)}<span style="font:600 13px Manrope;color:var(--mu)"> / ${nf(tg.kcal)}</span></b><span>${t('ккал сегодня')}</span><div class="bar gold" style="margin-top:8px"><i style="width:${Math.min(100, df.kcal / tg.kcal * 100)}%"></i></div></div>
    <div class="stat" data-a="tab" data-k="food"><b>${nf(df.p)}<span style="font:600 13px Manrope;color:var(--mu)"> / ${tg.p} г</span></b><span>${t('белок')}</span><div class="bar grn" style="margin-top:8px"><i style="width:${Math.min(100, df.p / tg.p * 100)}%"></i></div></div>
  </div>
  ${heroWalk()}
  ${seasonCard()}
  <div class="card"><h3>${t('Готовы к работе')}</h3>${ready.length ? `<div class="chips" style="flex-wrap:wrap">${ready.map(m => `<button class="chip" data-a="muscle" data-k="${m}">${MN[m]}</button>`).join('')}</div>` : `<div class="mu sm">${t('Все крупные мышцы ещё восстанавливаются. Отдых - тоже прокачка.')}</div>`}</div>
  ${lag.length ? `<div class="card"><h3>${t('Отстают')}</h3>${lag.map(l => `<div class="li" data-a="muscle" data-k="${l.m}"><span class="dot" style="background:var(--amb)"></span><div class="sp"><b>${MN[l.m]}</b><div class="xs mu">${esc(l.why)}</div></div>${IC.fwd}</div>`).join('')}</div>` : ''}
  <div class="card"><div class="row"><h3 class="sp">${t('Квесты недели')}</h3><span class="tag">${t('до воскресенья')}</span></div>${q.map((x, i) => `<div class="quest"><div class="qi">${['I', 'II', 'III'][i] || i + 1}</div><div class="sp"><div class="sm" style="font-weight:700">${esc(x.t)}</div><div class="bar ${x.v >= x.max ? 'grn' : 'gold'}" style="margin-top:6px"><i style="width:${Math.min(100, x.v / x.max * 100)}%"></i></div></div><b class="sm">${Math.min(x.v, x.max)}/${x.max}</b></div>`).join('')}</div>`;
}
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const d = n % 10; return n > 10 && n < 20 ? c : d == 1 ? a : d >= 2 && d <= 4 ? b : c; };
function readyGroups(ready) {
  const G = [[t('Грудь'), ['chest']], [t('Спина'), ['lats', 'midback', 'traps']], [t('Ноги'), ['quads', 'hams', 'glutes']], [t('Плечи'), ['delt_m', 'delt_r', 'delt_f']], [t('Руки'), ['biceps', 'triceps']]];
  const ok = G.filter(([, ms]) => ms.filter(m => ready.includes(m)).length >= Math.ceil(ms.length / 2)).map(x => x[0]);
  return ok.slice(0, 2).map((x, i) => i && LANG != 'en' ? x.toLowerCase() : x).join(t(' и '));
}
function paintMap() {
  const map = {}, lv = levels(), { R } = recovery();
  const tiredPulse = { f: 0.35, a: 0.5, g: 0.3 }; // мягкое медленное «дыхание» вместо резкой вспышки
  if (S.mode == 'lvl') for (const m of MUSCLES) {
    map[m] = { color: ATL(lv[m]), emit: 0.04, glowColor: '#e0533c', glow: 0 };
    if (R[m] < 40) map[m].pulse = tiredPulse; // уставшие видны и в рейтинге
  }
  else if (S.mode == 'rec') for (const m of MUSCLES) {
    const r = R[m] / 100, c = r < 0.5 ? mix('#e0533c', '#d9a441', r * 2) : mix('#d9a441', '#8fae7e', (r - 0.5) * 2);
    map[m] = r < 0.4 ? { color: c, emit: 0.22, glowColor: '#e0533c', pulse: { f: 0.4, a: 0.7, g: 0.4 } } : { color: c, emit: 0.06 };
  }
  else { const wk = weekly(); for (const m of MUSCLES) { map[m] = { color: VOLC(wk[m]), emit: 0.05 }; if (R[m] < 40) map[m].pulse = tiredPulse, map[m].glowColor = '#e0533c'; } }
  map.chest_up = map.chest;
  return map;
}
function mix(a, b, k) { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const c = i => Math.round(((pa >> i) & 255) * (1 - k) + ((pb >> i) & 255) * k); return '#' + ((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0'); }
// подписи-выноски, как в анатомическом атласе: следуют за мышцами при вращении
const CO = { pick: [], at: 0, mode: null };
function coData(m) {
  const { R } = recovery(), lv = levels()[m] || 1;
  if (S.mode == 'rec') return { n: R[m], cls: 'rc', bg: REC(R[m]), sub: t(R[m] < 40 ? 'устала' : R[m] < 80 ? 'восстанавливается' : 'готова') };
  if (S.mode == 'vol') { const v = weekly()[m]; return { n: nf(v, 0), cls: 'vo', sub: t('подх. за неделю') }; }
  return { n: lv, cls: 'mt mt' + metalIdx(lv), sub: LAT[m], tired: R[m] < 40 };
}
function coFrame(list) {
  const box = $('#coL'), svg = $('#coSvg'), st = $('#stage'); if (!box || !st) return;
  const W = st.clientWidth, H = st.clientHeight, now = Date.now();
  const BK = new Set(['glutes', 'hams', 'lowback', 'lats', 'midback', 'traps', 'delt_r', 'triceps']), FR = new Set(['chest', 'chest_up', 'abs', 'quads', 'biceps', 'delt_f', 'obliques']);
  const vis = list.filter(p => p.f > 0.3 && !['neck', 'serratus', 'tibialis', 'glute_med', 'adductors', 'chest_up'].includes(p.m) && !(S.side == 'back' ? FR : BK).has(p.m));
  if (now - CO.at > 900 || CO.mode != S.mode || CO.pick.some(m => !vis.find(p => p.m == m))) {
    const { R } = recovery(), lv = levels(), wk = weekly();
    const score = S.mode == 'rec' ? m => -R[m] : S.mode == 'vol' ? m => wk[m] : m => lv[m];
    CO.pick = vis.map(p => p.m).sort((x, y) => score(y) - score(x)).slice(0, 6); CO.at = now; CO.mode = S.mode;
  }
  const pts = CO.pick.map(m => vis.find(p => p.m == m)).filter(Boolean);
  const cx = W / 2, L = [], Rr = [], TH = 0.3;
  // у парных мышц берём ту сторону, что ближе к своей колонке, чтобы линии не пересекали тело
  for (const p of pts) {
    const c = [p, p.alt].filter(q => q && q.f > TH);
    const l = c.find(q => q.x < cx), r = c.find(q => q.x >= cx);
    const goL = l && (!r || L.length <= Rr.length) && L.length < 3;
    const q = goL ? l : (r && Rr.length < 3) ? r : l || r; if (!q) continue;
    (q.x < cx && L.length < 3 ? L : Rr.length < 3 ? Rr : L).push({ m: p.m, x: q.x, y: q.y });
  }
  // справа сверху кнопки, поэтому правая колонка начинается ниже
  const lay = (col, top) => { col.sort((a, b) => a.y - b.y); let y = top; for (const p of col) { p.ly = Math.max(y, Math.min(H - 104, p.y)); y = p.ly + 52; } for (let i = col.length - 1; i >= 0; i--) { const lim = i == col.length - 1 ? H - 104 : col[i + 1].ly - 52; if (col[i].ly > lim) col[i].ly = lim; } };
  lay(L, 34); lay(Rr, 76);
  const lw = Math.min(140, W * 0.33);
  let html = '', path = '', i = 0;
  for (const [col, side] of [[L, 'l'], [Rr, 'r']]) for (const p of col) {
    const d = coData(p.m), lx = side == 'l' ? 10 : W - 10 - lw, ex = side == 'l' ? lx + lw + 4 : lx - 4;
    html += `<div class="cl ${side == 'r' ? 'r' : ''}" data-a="muscle" data-k="${p.m}" style="left:${Math.round(lx)}px;top:${Math.round(p.ly - 17)}px;width:${Math.round(lw)}px;animation-delay:${i++ * 45}ms"><span class="n ${d.cls}" ${d.bg ? `style="background:${d.bg}"` : ''}>${d.n}</span><span class="tx"><b>${MN[p.m]}${d.tired ? ' <span class="rdot"></span>' : ''}</b><i>${esc(d.sub)}</i></span></div>`;
    const mx = side == 'l' ? Math.min(p.x - 14, ex + 18) : Math.max(p.x + 14, ex - 18);
    path += `<path d="M${ex.toFixed(1)},${p.ly.toFixed(1)}L${mx.toFixed(1)},${p.ly.toFixed(1)}L${p.x.toFixed(1)},${p.y.toFixed(1)}"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.4"/>`;
  }
  // одни и те же подписи не пересоздаём: только двигаем, иначе они заново проявляются и мигают
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const want = [...tmp.children], have = new Map([...box.children].map(e => [e.dataset.k + (e.classList.contains('r') ? 'r' : 'l'), e]));
  const keep = new Set();
  for (const n of want) {
    const k = n.dataset.k + (n.classList.contains('r') ? 'r' : 'l'), o = have.get(k);
    if (o && o.innerHTML == n.innerHTML) { o.style.left = n.style.left; o.style.top = n.style.top; o.style.width = n.style.width; keep.add(o); }
    else { if (o) o.remove(); box.appendChild(n); keep.add(n); }
  }
  for (const e of [...box.children]) if (!keep.has(e)) e.remove();
  if (svg.dataset.p != path) { svg.innerHTML = path; svg.dataset.p = path; }
}
// подписи не бегают за моделью: пока её крутят, они плавно гаснут, а когда модель остановилась
// спереди или сзади - раскладываются заново и проявляются
const CT = { still: 0, shown: false, last: 0, near: 'front' };
function coTick(list, info) {
  const co = $('#co'); if (!co) return;
  const now = performance.now(), a = Math.abs(info.az), near = a < 0.42 ? 'front' : a > Math.PI - 0.42 ? 'back' : null;
  S.side = a < Math.PI / 2 ? 'front' : 'back';
  if (near != CT.near) {
    CT.near = near;
    const h = $('.hhd small'); if (h) h.textContent = `${RANKS[rankIdx()]} · ${t(near == 'back' ? 'вид сзади' : near ? 'вид спереди' : 'вид сбоку')}`;
  }
  // скорость камеры в конце плавной остановки скачет около порога: прячем подписи, только если
  // модель крутят дольше 150 мс подряд, а показываем после 260 мс покоя
  if (info.moving) { CT.still = 0; if (!CT.mv) CT.mv = now; if (CT.shown && now - CT.mv > 150) { CT.shown = false; co.classList.add('hid'); } if (CT.shown) return; return; }
  CT.mv = 0;
  if (!CT.still) CT.still = now;
  if (!CT.shown && now - CT.still > 260) { CO.at = 0; coFrame(list); CT.shown = true; CT.last = now; co.classList.remove('hid'); return; }
  if (CT.shown && (CO.mode != S.mode || now - CT.last > 1000)) { CT.last = now; coFrame(list); }
}
// нажатие на мышцу: рядом с пальцем всплывает её уровень
function tapBadge(m, pt) {
  const st = $('#stage'); if (!st) return; $('#tapb')?.remove(); clearTimeout(CT.tb);
  if (!m) { S.body3d?.select(null); return; }
  const lv = levels()[m] || 1, mi = metalIdx(lv), { R } = recovery(), W = st.clientWidth;
  const el = document.createElement('div'); el.id = 'tapb'; el.className = 'tapb'; el.dataset.a = 'muscle'; el.dataset.k = m;
  el.innerHTML = `<span class="n mt mt${mi}">${lv}</span><span class="tx"><b>${MN[m]}</b><i>${METAL[mi]} · ${t('силы')} ${R[m]}%</i></span><span class="go">›</span>`;
  const x = Math.max(10, Math.min(W - 210, pt.x - 100)), y = Math.max(8, pt.y - 74);
  el.style.left = x + 'px'; el.style.top = y + 'px'; st.appendChild(el);
  S.body3d?.flash(m);
  CT.tb = setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); if (S.body3d) S.body3d.select(null); }, 260); }, 3200);
}
function mountBody() {
  const el = $('#stage'); if (!el) return;
  try {
    if (S.body3d) S.body3d.dispose();
    CO.at = 0; CT.shown = false; CT.still = 0; CT.near = S.side || 'front';
    const common = { autoRotate: false, noIntro: !!S.seenIntro, dist: 4.7, ty: 0.93, onPick: (m, pt) => tapBadge(m && CH(m), pt), onFrame: (l, info) => coTick(l, info) };
    // настоящая анатомическая модель; если не загрузилась (старый телефон, нет сети) - своё тело в стиле атласа
    const old = LS.get('lite3d', 0);
    S.body3d = old ? createBody(el, { ...common, style: 'atlas', skin: 0xd9d0c1, ol: 0x0e0d0c })
      : createBody(el, { ...common, model: heroModel(), skinId: P().skin || 'atlas', shape: heroShape(), onSlow: () => LS.set('heroLo', 1),
        onError: () => { LS.set('lite3d', 1); if (S.tab == 'hero') { S.body3d?.dispose(); S.body3d = null; mountBody(); } } });
    S.seenIntro = true;
    S.body3d.paint(paintMap());
    S.body3d.shape?.(heroShape());
    if (S.flashAfter) { const list = S.flashAfter; S.flashAfter = null; list.forEach((m, i) => setTimeout(() => S.body3d?.flash(m), 300 + i * 250)); }
  } catch (e) { el.innerHTML = `<div class="empty">3D не запустилось на этом устройстве: ${esc(e.message)}</div>`; }
}
// форма тела героя: уровни мышц и примерный процент жира
// 3D-герой: мужская или женская модель по полу из анкеты
// слабый телефон (мало памяти или ядер, либо уже тормозило) - лёгкая версия модели
const heroLo = () => !!LS.get('heroLo') || (navigator.deviceMemory && navigator.deviceMemory < 4) || (navigator.hardwareConcurrency || 8) < 6;
const heroModel = () => `model/hero-${P().sex == 'f' ? 'f' : 'm'}${heroLo() ? '-lo' : ''}.glb?v=21`;
function bodyFat() {
  const d = P(), h = +d.height || 0, wst = [...S.body].reverse().find(b => +b.waist > 0)?.waist, f = d.sex == 'f';
  if (h && wst) return Math.max(5, Math.min(45, (f ? 76 : 64) - 20 * h / +wst));       // RFM: рост и талия
  const age = d.by ? new Date().getFullYear() - d.by : 25, bmi = h ? bw() / Math.pow(h / 100, 2) : 23;
  return Math.max(5, Math.min(45, 1.2 * bmi + 0.23 * age - (f ? 0 : 10.8) - 5.4));     // формула Дуренберга
}
function heroShape() { return { lv: levels(), bf: bodyFat(), f: P().sex == 'f', h: +P().height || 0 }; }
// почему мышца восстанавливается так быстро или медленно
function recWhy(m) {
  const sp = recSpeed()[m], nu = nutriSlow(), base = SMALL.has(m) ? 16 : 24, hl = halfLife(m), L = [];
  L.push(`Половина усталости уходит за ${nf(hl, 0)} ч (обычно ${base} ч).`);
  if (sp) L.push(sp.f < 0.95 ? `Ты восстанавливаешься быстрее среднего: в ${Math.round(sp.r * 100)}% случаев через 1-3 дня результат не падал (${sp.n} замеров).` : sp.f > 1.05 ? `Восстановление медленнее среднего: через 1-3 дня результат часто падал (${sp.n} замеров).` : `Скорость восстановления средняя (${sp.n} замеров).`);
  if (nu.why.length) L.push(`Замедляет: ${nu.why.join(' и ')} за последние дни (в среднем ${nu.kc} ккал, белок ${nu.pr} г).`);
  const sl = sleepSlow(); if (sl.why.length) L.push(`Ещё замедляет: ${sl.why.join(' и ')}.`); else if (sl.f < 1) L.push(`Сон ${nf(sl.avg, 1)} ч в среднем - восстановление чуть быстрее.`);
  L.push('Тяжёлый подход (до отказа, близко к рекорду) утомляет сильнее лёгкого. 100% усталости ≈ 6 тяжёлых подходов.');
  return `<details class="xs mu" style="margin-top:8px"><summary style="cursor:pointer">Как считается восстановление</summary><div style="margin-top:6px;line-height:1.5">${L.map(esc).join('<br>')}</div></details>`;
}
function openMuscle(m) {
  S.body3d?.select(m);
  const st = S.stats[m] || { xp: 0, level: 1 }, lv = st.level || 1, a = xpFor(lv), b = xpFor(lv + 1), pct = Math.max(0, Math.min(100, (st.xp - a) / (b - a) * 100));
  const { R, last } = recovery(), wk = weekly()[m], mi = metalIdx(lv);
  const best = EXL.filter(e => (e.m[m] || 0) >= 1).sort((x, y) => (S.recs[y.id] ? 1 : 0) - (S.recs[x.id] ? 1 : 0)).slice(0, 6);
  const myRecs = Object.values(S.recs).filter(r => (EX[r.ex]?.m?.[m] || 0) >= 1).sort((x, y) => y.e1rm - x.e1rm).slice(0, 3);
  let tip;
  if (R[m] < 60) tip = `Мышца ещё восстанавливается (${R[m]}%). Дай ей ${R[m] < 30 ? '1-2 дня' : 'день'}, качай другие.`;
  else if (!MINOR.has(m) && wk < 10) tip = `За неделю всего ${nf(wk, 1)} подх. Для роста нужно 10-20. Добавь 2-3 упражнения ниже.`;
  else if (wk > 20) tip = `${nf(wk, 1)} подходов за неделю - это много. Больше не всегда лучше: следи за восстановлением.`;
  else tip = 'Объём в норме. Повышай рабочий вес, когда добиваешь верх диапазона повторов.';
  const nxt = METAL_AT[mi + 1];
  sheet(`<div class="mc"><div class="bd mt mt${mi}"><div><b>${lv}</b><small>${METAL[mi].toUpperCase()}</small></div></div><div class="sp"><h2>${MN[m]}</h2><div class="lat">${LAT[m] || ''}</div>
      <div class="bar" style="margin-top:10px"><i style="width:${pct}%"></i></div><div class="xs mu" style="margin-top:5px">${nf(st.xp)} / ${nf(b)} опыта${nxt ? ` · ${METAL[mi + 1].toLowerCase()} с ${nxt} ур.` : ''}</div></div></div>
    <div class="grid2"><div class="stat"><b style="color:${REC(R[m])}">${R[m]}%</b><span>восстановление</span></div><div class="stat"><b>${nf(wk, 1)}</b><span>подходов за 7 дней</span></div></div>
    <div class="hint" style="margin-top:10px">${esc(tip)}</div>
    <div class="xs mu" style="margin-top:6px">${last[m] ? 'Последний раз качал ' + ago(last[m]) : 'Ещё не качал в последние дни'}</div>
    ${recWhy(m)}
    ${myRecs.length ? `<h3 style="margin-top:14px">Твои рекорды</h3>${myRecs.map(r => `<div class="li"><div class="sp">${esc(exName(r.ex))}</div><b>${nf(r.w, 1)}×${r.reps}</b><span class="xs mu">≈${nf(r.e1rm)} кг</span></div>`).join('')}` : ''}
    <h3 style="margin-top:14px">Лучшие упражнения</h3>${best.map(e => `<div class="li"><button class="ib" style="width:34px;height:34px;flex:none;font:italic 600 16px var(--serif)" data-a="exInfo" data-k="${e.id}">i</button><div class="sp">${esc(e.ru)}</div>${S.w ? `<button class="b s" data-a="addEx" data-k="${e.id}">${IC.plus}</button>` : ''}</div>`).join('')}`,
    () => S.body3d?.select(null));
}

// ---------- ЭКРАН: ТРЕНИРОВКА ----------
function trainHtml() {
  if (S.w) return activeHtml();
  const hist = S.works.slice(0, 25);
  return `<div class="top"><h1>${t('Тренировка')}</h1></div>
  ${logHtml()}${chatBar()}
  <button class="b p w" data-a="dayWorkout">${IC.fire} ${t('Тренировка дня')}</button>
  <div class="grid2" style="margin-top:10px"><button class="b" data-a="startEmpty">${IC.plus} ${t('Пустая')}</button><button class="b" data-a="textWorkout">${t('Текстом')}</button></div>
  <div class="card"><div class="row"><h3 class="sp">${t('Мои программы')}</h3><button class="b s" data-a="newProg">${IC.plus}</button></div>
    ${S.progs.length ? S.progs.map(p => `<div style="margin-top:10px"><div class="row"><b class="sp">${esc(p.name)}</b><button class="b s g" data-a="editProg" data-k="${p.id}">Изменить</button></div><div class="chips" style="margin-top:6px">${p.days.map((d, i) => `<button class="chip" data-a="startDay" data-k="${p.id}" data-i="${i}">▶ ${esc(d.name)}</button>`).join('')}</div></div>`).join('')
      : `<div class="mu sm" style="margin-bottom:8px">Выбери шаблон или собери свою программу с рабочими весами.</div>${TPL.map((t, i) => `<button class="opt" data-a="useTpl" data-k="${i}"><span class="e">${["I","II","III","IV","V"][i] || i + 1}</span><span class="sp"><b>${t.name}</b><div class="xs mu">${t.days.map(d => d.name).join(' · ')}</div></span>${IC.fwd}</button>`).join('')}`}
  </div>
  ${ciCard()}${weekNorm()}
  <div class="card"><h3>${t('История')}</h3>${hist.length ? hist.map(w => `<div class="li" data-a="openWork" data-k="${w.id}"><div class="sp"><b>${esc(w.name || 'Тренировка')}</b><div class="xs mu">${fdate(w.started_at)} · ${S.sets.filter(s => s.workout_id == w.id && s.kind != 'warm').length || ''} подх.</div></div><span class="tag" style="color:var(--gold)">+${nf(w.xp)} XP</span></div>`).join('') : '<div class="empty">Пока пусто. Первая тренировка - первый уровень.</div>'}</div>`;
}
// недельная норма: 10-20 рабочих подходов на мышцу за 7 дней
function weekNorm() {
  const wk = weekly(), M = ['chest', 'lats', 'midback', 'delt_m', 'delt_r', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'calves', 'abs'];
  const col = v => v < 10 ? 'var(--gold)' : v <= 20 ? 'var(--grn)' : 'var(--red)';
  const low = M.filter(m => wk[m] < 10).length;
  return `<div class="card"><div class="row"><h3 class="sp">Недельная норма</h3><span class="xs mu">10-20 подходов</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin-top:8px">${M.map(m => `<div data-a="muscle" data-k="${m}" style="cursor:pointer"><div class="row xs"><span class="sp">${MN[m]}</span><b style="color:${col(wk[m])}">${nf(wk[m], 0)}</b></div><div class="bar" style="height:5px;margin-top:3px;position:relative"><i style="width:${Math.min(100, wk[m] / 20 * 100)}%;background:${col(wk[m])}"></i><span style="position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:#ffffff40"></span></div></div>`).join('')}</div>
    <div class="xs mu" style="margin-top:8px">${low ? `Не добрано у ${low} мышц - жёлтые. Зелёный - в норме, красный - перебор.` : 'Все основные мышцы в норме. Так держать.'}</div></div>`;
}
function chatBar() {
  const mic = canVoice() ? `<button class="b" style="width:48px;padding:0;flex:none" data-a="voice" aria-label="Сказать голосом">${IC.mic}</button>` : '';
  return `<div class="wbar"><div class="row">${mic}<input class="in" id="wq" autocomplete="off" enterkeyhint="send" placeholder="${S.w ? 'Что сделал? «жим 80 на 8 три подхода»' : 'Напиши упражнение - тренировка начнётся'}" data-k13="wSend"><button class="b v" style="width:52px;padding:0;flex:none" data-a="wSend">→</button></div></div>`;
}
function logHtml() {
  const L = (S.w?.log || []).slice(-3); if (!L.length) return `<div class="hint">Пиши как в чате: «жим 80 на 8 три подхода», «присед 100 5х5», «подтягивания 10 8 7». Следующий подход того же упражнения - просто «85 на 6».</div>`;
  return `<div class="card" style="padding:10px 12px"><div class="chat">${L.map((m, i) => `<div class="msg u" style="font-size:14px">${esc(m.q)}</div><div class="msg a" style="font-size:13.5px">${esc(m.a)}${m.err && i == L.length - 1 && S.wPending?.sets?.length ? `<div class="chips" style="margin-top:8px;flex-wrap:wrap">${(m.sug || []).map(id => `<button class="chip" data-a="wSug" data-k="${id}">${esc(exName(id))}</button>`).join('')}<button class="chip" data-a="wPick">📋 Выбрать из списка</button></div>` : ''}${i == L.length - 1 && m.undo ? `<div style="margin-top:6px"><button class="b s g" style="height:28px;padding:0 8px" data-a="wUndo">↩ отменить</button></div>` : ''}</div>`).join('')}</div></div>`;
}
function activeHtml() {
  const w = S.w, min = Math.floor((Date.now() - new Date(w.started_at)) / 6e4);
  return `<div class="top"><div class="sp"><h1>${esc(w.name || 'Тренировка')}</h1><div class="xs mu" id="wtime">${min} мин · ${w.items.reduce((a, it) => a + it.sets.filter(s => s.done).length, 0)} подходов</div></div><button class="ib" data-a="cancelW">${IC.x}</button></div>
  ${namazBanner()}${logHtml()}
  ${w.items.map((it, i) => exCard(it, i)).join('')}
  <div class="grid2"><button class="b" data-a="pickEx">${IC.plus} Упражнение</button><button class="b" data-a="textWorkout">Текстом / голосом</button></div>
  <button class="b p w" style="margin-top:12px" data-a="finishW">${IC.check} Завершить тренировку</button>${chatBar()}`;
}
function exCard(it, i) {
  const sg = it.sg, step = EX[it.ex]?.step || 2.5, isBw = (EX[it.ex]?.bw || 0) > 0;
  return `<div class="exc" id="ex${i}"><div class="hd2"><b data-a="exInfo" data-k="${it.ex}">${esc(exName(it.ex))} <span class="mu" style="font-size:13px">ⓘ</span></b>
    <button class="ib" style="width:34px;height:34px" data-a="swapEx" data-i="${i}">${IC.swap}</button>
    ${EX[it.ex]?.eq == 'barbell' ? `<button class="ib" style="width:34px;height:34px" data-a="plates" data-i="${i}">${IC.plate}</button>` : ''}
    <button class="ib" style="width:34px;height:34px" data-a="rmEx" data-i="${i}">${IC.x}</button></div>
    ${sg ? `<div class="hint ${sg.t}">${esc(sg.msg)}</div>` : ''}
    <div class="setr xs mu" style="margin:2px 0"><span></span><span style="text-align:center">${isBw ? 'доп. вес, кг' : 'вес, кг'}</span><span style="text-align:center">повторы</span><span></span></div>
    ${it.sets.map((s, j) => `<div class="setr ${s.done ? 'done' : ''}${S.justDone == i + '-' + j ? ' just' : ''}"><span class="n ${s.kind == 'warm' ? 'wu' : ''}">${s.kind == 'warm' ? 'РАЗМ' : it.sets.filter((x, k) => k <= j && x.kind != 'warm').length}</span>
      <div class="num"><button data-a="inc" data-i="${i}" data-j="${j}" data-f="w" data-d="-${step || 1}">−</button><input inputmode="decimal" value="${s.w ?? ''}" placeholder="${s.pw ?? '0'}" data-in="set" data-i="${i}" data-j="${j}" data-f="w"><button data-a="inc" data-i="${i}" data-j="${j}" data-f="w" data-d="${step || 1}">+</button></div>
      <div class="num"><button data-a="inc" data-i="${i}" data-j="${j}" data-f="reps" data-d="-1">−</button><input inputmode="numeric" value="${s.reps ?? ''}" placeholder="${s.pr ?? '0'}" data-in="set" data-i="${i}" data-j="${j}" data-f="reps"><button data-a="inc" data-i="${i}" data-j="${j}" data-f="reps" data-d="1">+</button></div>
      <button class="ok ${s.done ? 'on' : ''}" data-a="done" data-i="${i}" data-j="${j}">${IC.check}</button></div>`).join('')}
    <div class="row" style="margin-top:6px"><button class="b s" data-a="addSet" data-i="${i}">${IC.plus} Подход</button>${it.sets.some(s => s.kind == 'warm') || !isCompound(it.ex) || isBw ? '' : `<button class="b s g" data-a="warmup" data-i="${i}">Разминка</button>`}<span class="sp"></span><span class="xs mu">${repRange(it.ex, it).join('-')} повт.</span></div></div>`;
}
function newItem(ex, n = 3, rmin, rmax) {
  const it = { ex, rmin, rmax, sets: [] }, sg = suggest(ex, it), h = exHistory(ex, 1)[0];
  it.sg = sg;
  for (let k = 0; k < n; k++) {
    const prev = h?.[k] || h?.[h.length - 1];
    it.sets.push({ w: sg && sg.t != 'keep' ? sg.w : prev ? +prev.w : null, reps: null, pw: prev ? +prev.w : '', pr: sg && sg.t != 'keep' ? sg.reps : prev?.reps || (rmin || ''), kind: 'work' });
  }
  return it;
}
function startW(name, items, extra = {}) {
  S.w = { id: uuid(), started_at: new Date().toISOString(), name, items, ...extra };
  LS.set('w', S.w); S.tab = 'train'; render(); vib(20);
}
const saveW = () => LS.set('w', S.w);
// умная тренировка дня: отдохнувшие мышцы + недобор недельной нормы + отстающие, объём по самочувствию
function dayPlan() {
  const { R } = recovery(), wk = weekly(), lag = lagging().list.map(x => x.m), rd = readiness(), fast = fasting();
  const groups = [['chest'], ['lats', 'midback'], ['quads', 'glutes'], ['hams'], ['delt_m', 'delt_f'], ['delt_r'], ['biceps'], ['triceps'], ['calves'], ['abs']];
  const BIG = { chest: 4, lats: 4, quads: 4, hams: 2.5, delt_m: 1.5 };
  const need = g => Math.max(0, 10 - Math.min(...g.map(m => wk[m] || 0)));
  const score = g => { const r = Math.min(...g.map(m => R[m])); if (r < 75) return -1; return (BIG[g[0]] || 0) + need(g) * 0.35 + (g.some(m => lag.includes(m)) ? 2 : 0) + r / 50; };
  const nG = rd.k == 'low' || fast ? 3 : 4, maxEx = rd.k == 'low' || fast ? 4 : rd.k == 'high' ? 6 : 5;
  const pick = groups.map(g => [g, score(g)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).slice(0, nG).map(x => x[0]);
  const fav = ex => (S.recs[ex] ? 3 : 0) + S.sets.filter(s => s.ex == ex).length / 10;
  const DEF = { chest: 'bench', lats: 'lat_pulldown', midback: 'seated_row', quads: 'squat', glutes: 'hip_thrust', hams: 'rdl', delt_m: 'lateral_raise', delt_f: 'ohp', delt_r: 'face_pull', biceps: 'barbell_curl', triceps: 'pushdown_rope', calves: 'calf_standing', abs: 'hanging_leg_raise' };
  const best = m => { const c = EXL.filter(e => (e.m[m] || 0) >= 1).sort((a, b) => fav(b.id) - fav(a.id) || (a.id == DEF[m] ? -1 : b.id == DEF[m] ? 1 : 0)); return fav(c[0]?.id) > 0 ? c[0].id : DEF[m] || c[0]?.id; };
  const items = [];
  for (const g of pick) {
    let sets = rd.k == 'low' || fast ? 2 : need(g) >= 6 ? 4 : 3;
    for (const m of g.slice(0, items.length < maxEx - 1 ? 2 : 1)) {
      const ex = best(m); if (!ex || !EX[ex] || items.find(x => x.ex == ex)) continue;
      items.push({ ex, sets, why: `${MN[m]}: восстановление ${R[m]}%, за неделю ${nf(wk[m] || 0, 0)} из 10 подх.` });
    }
  }
  const L = items.slice(0, maxEx).sort((a, b) => (isCompound(b.ex) ? 1 : 0) - (isCompound(a.ex) ? 1 : 0));
  L.forEach(x => {
    x.it = newItem(x.ex, x.sets);
    if (rd.k == 'low' || fast) { const st = EX[x.ex]?.step || 2.5; x.it.sets.forEach(s => { if (+s.w > 0) s.w = Math.max(st, Math.round(+s.w * 0.9 / st) * st); }); }
  });
  return { items: L, groups: pick, rd, fast };
}
// ---------- ЭКРАН: ПИТАНИЕ ----------
function ring(v, max, col, size = 118, sw = 11) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, k = Math.min(1, v / Math.max(1, max));
  return `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#2a2521" stroke-width="${sw}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${v > max * 1.1 ? '#e0533c' : col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c * k} ${c}"/></svg>`;
}
function foodHtml() {
  const tg = targets(S.fdate), { L, t: tt } = dayFood(), today = S.fdate == dkey(), win = trainWin(S.fdate);
  const left = { kcal: tg.kcal - tt.kcal, p: tg.p - tt.p };
  const hr = new Date().getHours();
  const dname = today ? t('Сегодня') : S.fdate == addDays(dkey(), -1) ? t('Вчера') : fdate(S.fdate);
  let eat = '';
  if (today && hr >= 14 && (left.p > 20 || left.kcal > 350)) eat = eatHint(left);
  else if (today && tt.kcal > tg.kcal * 1.1) eat = `<div class="hint dn">Перебор на ${nf(tt.kcal - tg.kcal)} ккал. Ничего страшного: завтра держи норму, не голодай.</div>`;
  const rm = P().ramadan;
  return `<div class="top"><button class="ib" data-a="fday" data-d="-1">${IC.back}</button><h1 style="text-align:center">${dname}</h1><button class="ib" data-a="fday" data-d="1" ${today ? 'disabled style="opacity:.3"' : ''}>${IC.fwd}</button></div>
  <div class="card"><div class="rings"><div class="ring">${ring(tt.kcal, tg.kcal, '#d6c3a0')}<div class="c"><div><b data-cnt="${Math.max(0, Math.round(left.kcal))}">${nf(Math.max(0, left.kcal))}</b><span class="xs mu">${t(left.kcal >= 0 ? 'осталось ккал' : 'перебор')}</span></div></div></div>
    <div class="macro">${[[t('Белок'), tt.p, tg.p, '#8fae7e'], [t('Жиры'), tt.f, tg.f, '#d6c3a0'], [t('Углеводы'), tt.c, tg.c, '#cfc6b8']].map(([n, v, m, c]) => `<div><div class="row"><span class="sp">${n}</span><span class="xs mu">${nf(v)} / ${m} г</span></div><div class="bar" style="margin-top:4px"><i style="width:${Math.min(100, v / m * 100)}%;background:${c}"></i></div></div>`).join('')}</div></div>
    <div class="xs mu" style="margin-top:10px">Норма ${nf(tg.kcal)} ккал${tg.walk ? ` (+${nf(tg.walk)} за <span data-a="tab" data-k="walk" style="color:var(--gold);font-weight:700">ходьбу</span>)` : ''} · ${tg.src == 'real' ? 'по твоим реальным данным веса и еды' : 'по формуле, через 2-3 недели подстрою под тебя'} <button class="b s g" style="height:24px;padding:0 6px" data-a="howCalc">как считаем</button></div>
    ${rm ? `<div class="hint" style="margin-top:8px">${today ? `Сухур до ${hm(ptDay().fajr)}, ифтар в ${hm(ptDay().maghrib)}. ` : ''}Режим Рамадана: сухур ≈ ${nf(tg.kcal * 0.4)} ккал (белок ${Math.round(tg.p * 0.4)} г), ифтар и вечер ≈ ${nf(tg.kcal * 0.6)} ккал. Тренировку лучше за час до ифтара или через 1-2 часа после.</div>` : ''}
    ${eat}</div>
  ${ramCard()}${sugarCard()}
  ${mealsList().map(([k, n]) => { const it = L.filter(f => f.meal == k), s = it.reduce((a, f) => a + +f.kcal, 0); return `<div class="meal"><h3>${n}</h3><span class="xs mu" style="margin-right:10px">${s ? nf(s) + ' ккал' : ''}</span><button class="b s" data-a="addFood" data-k="${k}">${IC.plus}</button></div>
    <div>${it.map(f => { const sg = sugarDest(f, win); return `<div class="fi"><div class="sp"><div>${esc(f.name)}${sg ? `<span class="sug ${sg[0]}">${sg[1]}</span>` : ''}</div><div class="xs mu"><span data-a="fTime" data-k="${f.id}" style="color:var(--blu);font-weight:700">${new Date(f.at || Date.now()).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span> · ${nf(f.g)} г · Б ${nf(f.p)} · Ж ${nf(f.f)} · У ${nf(f.c)}${+f.s ? ` · сахар ${nf(f.s, 1)}` : ''}${+f.gi && +f.c >= 1 ? ` · ГИ ${nf(f.gi)}` : ''}</div></div><span class="k">${nf(f.kcal)}</span><button class="ib" style="width:30px;height:30px;background:none;border:0" data-a="delFood" data-k="${f.id}">${IC.x}</button></div>`; }).join('')}</div>`; }).join('')}
  <div class="grid2" style="margin-top:14px"><button class="b v" data-a="addFood" data-k="${hr < 11 ? 'br' : hr < 16 ? 'lu' : hr < 21 ? 'di' : 'sn'}" data-t="photo">${IC.cam} ${t('Фото еды')}</button><button class="b" data-a="addFood" data-k="${hr < 11 ? 'br' : hr < 16 ? 'lu' : hr < 21 ? 'di' : 'sn'}" data-t="text">${t('Описать словами')}</button></div>`;
}
function eatHint(left) {
  const pf = ['cottage_cheese_5', 'chicken_breast_boiled', 'eggs_boiled', 'whey_protein', 'kefir_1', 'beef_boiled', 'tuna_canned', 'greek_yogurt'].map(id => FOODS.find(f => f.id == id)).filter(Boolean);
  const pool = pf.length >= 3 ? pf : FOODS.filter(f => f.p >= 15 && f.cat != 'sport').slice(0, 6);
  const need = Math.min(Math.max(left.p, 15), 45);
  const opts = pool.slice(0, 3).map(f => { const g = Math.round(Math.min(f.cat == 'sport' ? 60 : 300, Math.max(30, need / f.p * 100)) / 10) * 10; return `${esc(f.ru)} ${g} г (${nf(f.p * g / 100)} г белка, ${nf(f.k * g / 100)} ккал)`; });
  return `<div class="hint up" style="margin-top:8px"><b>Что доесть:</b> не хватает ${nf(Math.max(0, left.p))} г белка и ${nf(Math.max(0, left.kcal))} ккал.<br>Добери, например:<br>${opts.join('<br>')}</div>`;
}

// ---------- ЭКРАН: ПРОГРЕСС ----------
function lineChart(pts, opt = {}) {
  if (pts.length < 2) return '<div class="empty sm">Нужно хотя бы 2 записи для графика</div>';
  const W = 340, H = 150, pad = 26, ys = pts.flatMap(p => [p.y, p.t].filter(v => v != null));
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1) { hi += 0.5; lo -= 0.5; }
  const X = i => pad + (W - pad - 6) * i / (pts.length - 1), Y = v => H - 18 - (H - 30) * (v - lo) / (hi - lo), c = opt.c || '#cfc6b8';
  // плавная линия (кривые Безье через соседние точки)
  const smooth = P => P.map(([x, y], i) => { if (!i) return `M${x},${y}`; const [x0, y0] = P[i - 1], mx = (x0 + x) / 2; return `C${mx},${y0} ${mx},${y} ${x},${y}`; }).join('');
  const tP = pts.some(p => p.t != null) ? pts.map((p, i) => [X(i), Y(p.t)]) : pts.map((p, i) => p.y != null ? [X(i), Y(p.y)] : null).filter(Boolean);
  const lc = pts.some(p => p.t != null) || c == '#d6c3a0' ? 'var(--gold)' : 'var(--blu)', d = smooth(tP), gid = 'g' + Math.random().toString(36).slice(2, 7);
  const area = `<path d="${d}L${tP[tP.length - 1][0]},${Y(lo)}L${tP[0][0]},${Y(lo)}Z" fill="url(#${gid})"/>`;
  const dots = pts.map((p, i) => p.y != null ? `<circle cx="${X(i)}" cy="${Y(p.y)}" r="2.4" style="fill:${lc == 'var(--gold)' && !pts.some(p => p.t != null) ? lc : 'var(--blu)'}" opacity=".75"/>` : '').join('');
  const data = esc(JSON.stringify({ x: pts.map((p, i) => +X(i).toFixed(1)), y: pts.map(p => p.y), t: pts.map(p => p.t), yy: pts.map(p => +Y(p.t ?? p.y).toFixed(1)), d: pts.map(p => fdate(p.d)), u: opt.u || 'кг', w: W, h: H }));
  return `<div class="chw"><svg class="svgc" viewBox="0 0 ${W} ${H}" data-ch="${data}"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${lc}" stop-opacity=".28"/><stop offset="1" style="stop-color:${lc}" stop-opacity="0"/></linearGradient></defs>
  <text x="0" y="${Y(hi) + 4}" fill="#9b8f80" font-size="10">${nf(hi, 1)}</text><text x="0" y="${Y(lo) + 4}" fill="#9b8f80" font-size="10">${nf(lo, 1)}</text><line x1="${pad}" x2="${W}" y1="${Y(lo)}" y2="${Y(lo)}" style="stroke:var(--ln)"/><line x1="${pad}" x2="${W}" y1="${Y((hi + lo) / 2)}" y2="${Y((hi + lo) / 2)}" style="stroke:var(--ln)" stroke-dasharray="2 4"/>
  ${area}<path class="chl" pathLength="1" d="${d}" fill="none" style="stroke:${lc}" stroke-width="2.4" stroke-linecap="round"/>${dots}
  <g class="chc" style="opacity:0"><line class="chv" y1="6" y2="${Y(lo)}" stroke="#d6c3a0" stroke-opacity=".5"/><circle class="chp" r="5" style="fill:var(--bg)" stroke="#d9b45e" stroke-width="2.5"/></g>
  <text x="${pad}" y="${H - 2}" fill="#9b8f80" font-size="10">${fdate(pts[0].d)}</text><text x="${W}" y="${H - 2}" fill="#9b8f80" font-size="10" text-anchor="end">${fdate(pts[pts.length - 1].d)}</text></svg><div class="chtip"></div></div>`;
}
// палец по графику - точное значение в этот день
function chScrub(e) {
  const sv = e.target.closest?.('svg[data-ch]'); if (!sv) return;
  const D = sv._d || (sv._d = JSON.parse(sv.dataset.ch)), r = sv.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * D.w;
  let i = 0, best = 1e9; D.x.forEach((x, j) => { const k = Math.abs(x - px); if (k < best) { best = k; i = j; } });
  const g = sv.querySelector('.chc'), tip = sv.parentElement.querySelector('.chtip');
  g.style.opacity = 1; g.querySelector('.chv').setAttribute('x1', D.x[i]); g.querySelector('.chv').setAttribute('x2', D.x[i]);
  const cp = g.querySelector('.chp'); cp.setAttribute('cx', D.x[i]); cp.setAttribute('cy', D.yy[i]);
  tip.innerHTML = `<b>${D.y[i] != null ? nf(D.y[i], 1) + ' ' + D.u : '-'}</b>${D.t[i] != null ? `<span>тренд ${nf(D.t[i], 1)}</span>` : ''}<span>${D.d[i]}</span>`;
  const lx = D.x[i] / D.w * r.width; tip.style.left = Math.max(40, Math.min(r.width - 40, lx)) + 'px'; tip.classList.add('on');
  if (sv._i != i) { sv._i = i; vib(3); }
}
function chEnd(e) { document.querySelectorAll('.chtip.on').forEach(t => { t.classList.remove('on'); const g = t.parentElement.querySelector('.chc'); if (g) g.style.opacity = 0; }); }
addEventListener('pointerdown', e => { if (e.target.closest?.('svg[data-ch]')) chScrub(e); });
addEventListener('pointermove', e => { if (e.buttons || e.pointerType == 'mouse') { if (e.target.closest?.('svg[data-ch]')) chScrub(e); else if (e.pointerType == 'mouse') chEnd(); } });
addEventListener('pointerup', e => { if (e.pointerType != 'mouse') setTimeout(chEnd, 1200); });
// карта тренировок за год: квадрат = день, цвет = опыт
function yearHeat() {
  const by = {}; for (const w of S.works) { const k = dkey(w.started_at); by[k] = (by[k] || 0) + (+w.xp || 1); }
  const vals = Object.values(by); if (!vals.length) return '';
  const mx = Math.max(...vals), today = new Date(dkey() + 'T12:00'), wd = (today.getDay() + 6) % 7, start = new Date(today); start.setDate(start.getDate() - 7 * 25 - wd);
  const cs = 11, gp = 2.5, cols = 26; let cells = '', mon = '', lastM = -1, n = 0;
  for (let c = 0; c < cols; c++) for (let r = 0; r < 7; r++) {
    const d = new Date(start); d.setDate(d.getDate() + c * 7 + r); if (d > today) continue;
    const k = dkey(d), v = by[k] || 0; if (v) n++;
    const lv = v ? Math.min(4, Math.ceil(v / mx * 4)) : 0;
    cells += `<rect x="${c * (cs + gp)}" y="${14 + r * (cs + gp)}" width="${cs}" height="${cs}" rx="2.5" class="hm${lv}"><title>${fdate(k)}${v ? ` · +${nf(v)} опыта` : ''}</title></rect>`;
    if (r == 0 && d.getMonth() != lastM) { lastM = d.getMonth(); if (c < cols - 2) mon += `<text x="${c * (cs + gp)}" y="9" fill="#9b8f80" font-size="9">${MON[lastM].slice(0, 3).toLowerCase()}</text>`; }
  }
  const W = cols * (cs + gp), H = 14 + 7 * (cs + gp);
  return `<div class="card"><div class="row"><h3 class="sp">Полгода тренировок</h3><span class="xs mu">${n} ${plural(n, 'день', 'дня', 'дней')}</span></div><svg class="svgc hmap" viewBox="0 0 ${W} ${H}">${mon}${cells}</svg>
    <div class="row xs mu" style="margin-top:6px;gap:4px;justify-content:flex-end">меньше <i class="hmk hm0"></i><i class="hmk hm1"></i><i class="hmk hm2"></i><i class="hmk hm3"></i><i class="hmk hm4"></i> больше</div></div>`;
}
// мышцы по неделям: видно, кого забросил
function muscleHeat() {
  const weeks = 10, now = Date.now(), M = MUSCLES.filter(m => !MINOR.has(m)), G = M.map(() => Array(weeks).fill(0));
  for (const s of S.sets) { if (!isEff(s)) continue; const w = Math.floor((now - new Date(s.at)) / 6048e5); if (w < 0 || w >= weeks) continue; const mm = EX[s.ex]?.m || {}; M.forEach((m, i) => { if (mm[m]) G[i][weeks - 1 - w] += mm[m] >= 1 ? 1 : mm[m]; }); }
  if (!G.some(r => r.some(Boolean))) return '';
  const col = v => v <= 0.01 ? 'var(--hm0)' : v < 3 ? '#4a3a28' : v < 6 ? '#7a5a32' : v < 10 ? '#b98a46' : v <= 20 ? '#8fae7e' : '#e0533c';
  return `<div class="card"><h3>Мышцы по неделям</h3><div class="xs mu" style="margin-bottom:8px">Подходы за каждую неделю, справа - текущая. Зелёный - норма 10-20</div>
  <div class="mhm">${M.map((m, i) => `<span class="xs">${MN[m]}</span><div>${G[i].map((v, j) => `<i style="background:${col(v)};animation-delay:${(i * weeks + j) * 6}ms" title="${nf(v, 1)}"></i>`).join('')}</div>`).join('')}</div></div>`;
}
function progHtml() {
  const tr = trend().slice(-60), fc = forecast(), tw = +P().tw, last = S.body.filter(b => b.weight).slice(-1)[0];
  const wk = weekly(), recs = Object.values(S.recs).sort((a, b) => b.e1rm - a.e1rm);
  const sel = S.progEx || CALIB.find(e => S.recs[e]) || recs[0]?.ex;
  const exPts = sel ? exHistory(sel, 30).reverse().map(ss => ({ d: dkey(ss[0].at), y: Math.max(...ss.map(s => +s.e1rm || e1rm(+s.w + (EX[sel]?.bw || 0) * bw(), s.reps))) })) : [];
  let fcTxt = '';
  if (fc?.done) fcTxt = 'Цель по весу достигнута. Поставь новую в настройках.';
  else if (fc?.date) fcTxt = `При текущем темпе (${fc.rate > 0 ? '+' : ''}${nf(fc.rate, 2)} кг/нед) цель ${nf(tw, 1)} кг - <b>${fdate(fc.date + 'T12:00')}</b>`;
  else if (fc?.wrong) fcTxt = `Вес идёт не в сторону цели (${fc.rate > 0 ? '+' : ''}${nf(fc.rate, 2)} кг/нед). Проверь калории.`;
  else if (fc?.slow) fcTxt = 'Темп очень медленный, до цели больше двух лет. Чуть ужесточи калории.';
  else fcTxt = 'Взвешивайся утром натощак 3-7 раз в неделю - построю прогноз.';
  const boss = CALIB.map(e => { const r = S.recs[e]; if (!r) return null; const ratio = r.e1rm / bw(), k = stdRatio(e, ratio) ?? 0, nx = Math.min(5, Math.floor(k) + 1); const f = P().sex == 'f' ? (['squat', 'deadlift'].includes(e) ? 0.75 : e == 'pullup' ? 0.85 : 0.6) : 1; const need = STD[e][nx] * f * bw(); return { e, cur: r.e1rm, need, nx, done: k >= 5 }; }).filter(Boolean);
  return `<div class="top"><h1>Прогресс</h1></div>${duelCard()}
  <div class="card"><div class="row"><h3 class="sp">Вес</h3><button class="b s" data-a="addWeight">${IC.plus} Записать</button></div>
    <div class="row" style="margin:6px 0"><div class="big" style="font-size:30px">${last ? nf(last.weight, 1) : '-'}</div><div class="mu sm">кг ${tr.length ? `· тренд ${nf(tr[tr.length - 1].t, 1)}` : ''}${tw ? ` · цель ${nf(tw, 1)}` : ''}</div></div>
    ${lineChart(tr.map(p => ({ d: p.d, y: p.w, t: p.t })))}<div class="hint" style="margin-top:8px">${fcTxt}</div></div>
  <div class="card"><h3>Сила</h3>${recs.length ? `<div class="chips" style="margin-bottom:8px">${recs.slice(0, 12).map(r => `<button class="chip ${r.ex == sel ? 'on' : ''}" data-a="progEx" data-k="${r.ex}">${esc(exName(r.ex))}</button>`).join('')}</div>${lineChart(exPts, { c: '#d6c3a0', u: 'кг (1ПМ)' })}<div class="xs mu">Расчётный максимум на 1 повтор по формуле Эпли</div>` : '<div class="empty sm">Появится после первых тренировок</div>'}</div>
  ${boss.length ? `<div class="card"><h3>Боссы</h3><div class="xs mu" style="margin-bottom:6px">Силовые рубежи до следующего ранга</div>${boss.map(b => `<div class="quest"><div class="qi">${b.done ? '✓' : ['I', 'II', 'III', 'IV', 'V', 'VI'][b.nx]}</div><div class="sp"><div class="sm" style="font-weight:700">${esc(exName(b.e))}${b.done ? ' - побеждён' : `: ${nf(b.need)} кг на 1 раз → ${RANKS[b.nx]}`}</div><div class="bar gold" style="margin-top:6px"><i style="width:${Math.min(100, b.cur / b.need * 100)}%"></i></div></div><b class="sm">${nf(b.cur)}</b></div>`).join('')}</div>` : ''}
  ${muscleHeat()}${yearHeat()}
  <div class="card"><h3>Подходы за неделю</h3><div class="xs mu" style="margin-bottom:8px">Для роста 10-20 рабочих подходов на мышцу</div>${MUSCLES.filter(m => !['neck', 'tibialis', 'serratus'].includes(m)).map(m => `<div class="row" style="margin:5px 0"><span class="sm" style="width:128px">${MN[m]}</span><div class="bar sp"><i style="width:${Math.min(100, wk[m] / 20 * 100)}%;background:${wk[m] < 6 ? '#c99a52' : wk[m] <= 20 ? '#8fae7e' : '#e0533c'}"></i></div><span class="xs mu" style="width:30px;text-align:right">${nf(wk[m], 1)}</span></div>`).join('')}</div>
  <div class="card"><h3>Рекорды</h3>${recs.length ? recs.slice(0, 15).map(r => `<div class="li"><div class="sp">${esc(exName(r.ex))}<div class="xs mu">${r.at ? fdate(r.at) : 'калибровка'}</div></div><b>${nf(r.w, 1)}×${r.reps}</b><span class="xs mu" style="width:64px;text-align:right">≈${nf(r.e1rm)} кг</span></div>`).join('') : '<div class="empty sm">Пока нет</div>'}</div>`;
}

// ---------- ЭКРАН: ТРЕНЕР ----------
function insights() {
  const out = [], lag = lagging(), tg = targets(), yday = dayFood(addDays(dkey(), -1)).t;
  if (needDeload()) out.push({ i: '', c: 'dn', t: 'Сила падает третью тренировку подряд в нескольких упражнениях. Нужна разгрузочная неделя: те же упражнения, объём -40-50%, вес -10%.' });
  for (const l of lag.list.slice(0, 2)) out.push({ i: '', c: '', t: `${MN[l.m]} отстаёт: ${l.why}. Добавь 2 упражнения по 3-4 подхода.` });
  if (lag.pull > 0 && lag.push > lag.pull * 1.5) out.push({ i: '', c: 'dn', t: `Жимов (${nf(lag.push, 1)}) больше, чем тяг (${nf(lag.pull, 1)}). Для здоровых плеч держи примерно 1 к 1: добавь тяги и разведения в наклоне.` });
  const ups = Object.keys(S.recs).map(e => [e, suggest(e)]).filter(([, s]) => s?.t == 'up').slice(0, 3);
  for (const [e, s] of ups) out.push({ i: '', c: 'up', t: `${exName(e)}: ${s.msg}` });
  if (yday.kcal > 0 && yday.p < tg.p * 0.8) out.push({ i: '', c: 'dn', t: `Вчера белка ${nf(yday.p)} г из ${tg.p}. Без белка мышцы не растут, даже при идеальных тренировках.` });
  const ys = sugarDay(addDays(dkey(), -1)); if (ys.blood > ys.norm * 0.6) out.push({ i: '', c: 'dn', t: `Вчера ${nf(ys.blood)} г сахара ушло «в кровь» - сладкое вне тренировки. Переноси его в окно: за час до и 2 часа после зала.` });
  const lastW = S.works[0]; if (lastW && (Date.now() - new Date(lastW.started_at)) / 864e5 > 5) out.push({ i: '⏰', c: 'dn', t: `Последняя тренировка ${ago(lastW.started_at)}. Мышцы любят регулярность - хотя бы короткая сессия сегодня.` });
  if (!out.length) out.push({ i: '', c: 'up', t: S.works.length ? 'Всё по плану: объём в норме, перекосов нет. Продолжай добивать повторы и поднимать веса.' : 'Проведи первую тренировку - и я начну подсказывать, где добавить вес и что отстаёт.' });
  return out;
}
function coachHtml() {
  return `<div class="top"><h1>${t('ИИ-тренер')}</h1></div>
  <div class="card"><h3>${t('Разбор на сегодня')}</h3>${insights().map(x => `<div class="hint ${x.c}">${x.i} ${esc(x.t)}</div>`).join('')}</div>
  <div class="card"><h3>${t('Спроси тренера')}</h3><div class="chat">${S.chat.length ? S.chat.map(m => `<div class="msg ${m.r}">${esc(m.t)}</div>`).join('') : '<div class="mu sm">Например: «почему стоит жим?», «чем заменить присед, болит колено?», «составь тренировку на спину на 45 минут»</div>'}<div id="chatEnd"></div></div>
    <div class="row" style="margin-top:10px"><input class="in" id="cq" placeholder="${t('Вопрос тренеру')}" data-k13="ask"><button class="b v" data-a="ask" style="width:56px;padding:0">→</button></div>
    ${S.chat.length ? `<button class="b s g" style="margin-top:6px" data-a="clearChat">${t('Очистить чат')}</button>` : ''}${aiLimitNote()}</div>`;
}
function aiContext() {
  const d = P(), lv = levels(), wk = weekly(), tg = targets(), t = dayFood(dkey()).t;
  return [...(LANG != 'ru' ? [`Отвечай пользователю на языке: ${LANG == 'kk' ? 'казахский' : 'английский'}.`] : []), `Пол ${d.sex == 'f' ? 'ж' : 'м'}, ${age()} лет, рост ${d.height} см, вес ${bw()} кг, цель: ${{ cut: 'сушка', keep: 'поддержание', bulk: 'масса' }[d.goal || 'keep']}${d.tw ? ' до ' + d.tw + ' кг' : ''}, тренировок в неделю ${d.days || 3}, опыт ${d.exp || '-'}.`,
    `Уровень героя ${heroLevel()}, ранг ${RANKS[rankIdx()]}.`,
    'Уровни мышц: ' + MUSCLES.map(m => `${MN[m]} ${lv[m]}`).join(', '),
    'Подходов за 7 дней: ' + MUSCLES.map(m => `${MN[m]} ${nf(wk[m], 1)}`).join(', '),
    'Рекорды (≈1ПМ): ' + Object.values(S.recs).slice(0, 12).map(r => `${exName(r.ex)} ${r.w}×${r.reps} (${Math.round(r.e1rm)})`).join(', '),
    `Питание сегодня: ${Math.round(t.kcal)}/${tg.kcal} ккал, белок ${Math.round(t.p)}/${tg.p} г.`,
    'Последние тренировки: ' + S.works.slice(0, 4).map(w => `${fdate(w.started_at)} ${w.name || ''}: ` + [...new Set(S.sets.filter(s => s.workout_id == w.id).map(s => exName(s.ex)))].join(', ')).join('; ')].join('\n');
}

// ---------- ВХОД ----------
function authHtml() {
  const up = S.authMode == 'up';
  return `<div class="auth2">
  <div class="ahero"><div id="astage" class="astage"></div><div class="afade"></div>
    <div class="abrand"><div class="akick">${t('Фитнес-РПГ')}</div><div class="logo">SUPERHERO</div><div class="atag">${t('Качай мышцы - прокачивай героя')}</div></div></div>
  <div class="afeat"><div><b>23</b><span>${t('мышцы с уровнями')}</span></div><div><b>3D</b><span>${t('твой герой')}</span></div><div><b>${t('ИИ')}</b><span>${t('личный тренер')}</span></div><div><b>GPS</b><span>${t('шаги и маршрут')}</span></div></div>
  <div class="aform">
    <div class="aseg ${up ? 'up' : ''}" id="aseg"><i></i><button data-a="authMode" data-k="in">${t('Вход')}</button><button data-a="authMode" data-k="up">${t('Регистрация')}</button></div>
    <div id="tgw"><a class="tgb" href="#" data-a="tgGo"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M21.4 4.3 2.9 11.4c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.2-15c.3-1.3-.5-1.9-1.6-1.6zM8.9 14l9.3-5.9c.5-.3.9-.1.5.2l-7.9 7.2-.3 3.4z"/></svg> ${t('Продолжить с Telegram')}</a></div>
    <div class="aor"><span>${t('или по почте')}</span></div>
    <label class="afl"><input id="em" type="email" placeholder=" " autocomplete="email" inputmode="email"><span>${t('Почта')}</span></label>
    <label class="afl"><input id="pw" type="password" placeholder=" " autocomplete="${up ? 'new-password' : 'current-password'}"><span>${t('Пароль')}</span><button type="button" class="aeye" data-a="authEye" aria-label="${t('Показать пароль')}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></label>
    <div class="ahint" id="ahint">${up ? t('Пароль от 6 символов. После регистрации придёт письмо - подтверди почту.') : ''}</div>
    <button class="b p abtn" data-a="authGo" id="ago">${up ? t('Создать героя') : t('Войти')}</button>
    <button class="alnk ${up ? 'hid' : ''}" id="arst" data-a="authReset">${t('Забыли пароль?')}</button>
  </div>
  <a class="ademo" href="?demo">${t('Посмотреть демо без входа')} ${IC.fwd}</a>
  <div class="anote">${t('Вход общий с приложением Degirmen Navoi.')} <a href="privacy.html">${t('Политика данных')}</a></div></div>`;
}
// 3D-герой на экране входа: медленно крутится, мышцы окрашены как у прокачанного героя
function mountAuth() {
  const el = $('#astage'); if (!el || S.authBody) return;
  try {
    S.authBody = createBody(el, { style: 'atlas', skin: 0xd9d0c1, ol: 0x0e0d0c, autoRotate: true, noIntro: false, dist: 4.4, ty: 0.98 });
    const lv = { chest: 34, delt_f: 28, delt_m: 31, delt_r: 22, biceps: 36, triceps: 30, forearm: 18, abs: 26, obliques: 19, serratus: 14, traps: 27, midback: 24, lats: 33, lowback: 21, glutes: 29, glute_med: 16, quads: 38, adductors: 15, hams: 25, calves: 20, tibialis: 9, neck: 12 };
    const map = {}; for (const m of M3D) map[m] = { color: ATL(lv[m] ?? 24), emit: 0.05, glowColor: '#e0533c', glow: 0 };
    map.chest_up = map.chest; ['biceps', 'quads', 'chest'].forEach(m => { map[m] = { ...map[m], emit: 0.12, pulse: { f: 0.3, a: 0.35, g: 0.25 } }; });
    S.authBody.paint(map);
  } catch { el.remove(); }
}
function unmountAuth() { if (S.authBody) { try { S.authBody.dispose(); } catch { } S.authBody = null; } }
const TG = { L: null, prep: 0 };
async function tgPrep() {
  if (TG.L && Date.now() < TG.L.until - 20e3 || TG.prep) return; TG.prep = 1;
  try { const { data } = await sb.rpc('tg_login_start', { p_origin: location.origin + location.pathname }); if (data?.code) TG.L = { code: data.code, bot: data.bot, until: Date.now() + 5 * 60e3 }; } catch { }
  TG.prep = 0;
}
async function tgPoll() {
  const L = TG.L; if (!L) return;
  if (Date.now() > L.until) { TG.L = null; toast('Вход через Telegram не завершён', 1); render(); return; }
  let h = null; try { h = (await sb.rpc('tg_login_poll', { p_code: L.code })).data; } catch { }
  if (!h) { setTimeout(tgPoll, document.hidden ? 4000 : 2000); return; }
  TG.L = null; let r = await sb.auth.verifyOtp({ token_hash: h, type: 'magiclink' }); if (r.error) r = await sb.auth.verifyOtp({ token_hash: h, type: 'email' });
  if (r.error) toast('Вход не удался, попробуй ещё раз', 1);
}

// ---------- ЗНАКОМСТВО (онбординг) ----------
S.ob = LS.get('ob', { i: 0, d: { sex: 'm', goal: 'cut', days: 3, exp: 'mid', halal: true, calib: {} } });
const OB = ['nick', 'body', 'goal', 'train', 'calib', 'modes'];
function obHtml() {
  const o = S.ob, d = o.d, st = OB[o.i];
  const opt = (k, v, e, t, s) => `<button class="opt ${d[k] == v ? 'on' : ''}" data-a="obSet" data-k="${k}" data-v="${v}"><span class="e">${e}</span><span class="sp"><b>${t}</b>${s ? `<div class="xs mu">${s}</div>` : ''}</span></button>`;
  let body = '';
  if (st == 'nick') body = `<h1>Создадим героя</h1><div class="mu" style="margin:6px 0 10px">Как тебя звать в игре?</div><input class="in" data-in="ob" data-k="nick" value="${esc(d.nick || '')}" placeholder="Ник или имя">
    <label class="l">Пол</label>${opt('sex', 'm', 'М', 'Мужской')}${opt('sex', 'f', 'Ж', 'Женский')}`;
  if (st == 'body') body = `<h1>Твои параметры</h1><div class="mu" style="margin:6px 0">Нужны для расчёта калорий и силы</div>
    <label class="l">Год рождения</label><input class="in" inputmode="numeric" data-in="ob" data-k="by" value="${d.by || ''}" placeholder="например, 2005">
    <div class="grid2"><div><label class="l">Рост, см</label><input class="in" inputmode="numeric" data-in="ob" data-k="height" value="${d.height || ''}"></div><div><label class="l">Вес, кг</label><input class="in" inputmode="decimal" data-in="ob" data-k="weight" value="${d.weight || ''}"></div></div>`;
  if (st == 'goal') body = `<h1>Цель</h1>${opt('goal', 'cut', '−', 'Сушка', 'убрать жир, сохранить мышцы')}${opt('goal', 'keep', '=', 'Поддержание', 'рекомпозиция, сила')}${opt('goal', 'bulk', '+', 'Масса', 'набор мышц')}
    <label class="l">Целевой вес, кг (необязательно)</label><input class="in" inputmode="decimal" data-in="ob" data-k="tw" value="${d.tw || ''}">`;
  if (st == 'train') body = `<h1>Тренировки</h1><label class="l">Сколько раз в неделю</label><div class="chips">${[1, 2, 3, 4, 5, 6].map(n => `<button class="chip ${d.days == n ? 'on' : ''}" data-a="obSet" data-k="days" data-v="${n}">${n}</button>`).join('')}</div>
    <label class="l">Опыт</label>${opt('exp', 'new', 'I', 'Новичок', 'меньше года')}${opt('exp', 'mid', 'II', 'Средний', '1-3 года')}${opt('exp', 'pro', 'III', 'Опытный', '3+ лет')}`;
  if (st == 'calib') body = `<h1>Калибровка силы</h1><div class="mu sm" style="margin:6px 0 10px">Впиши рабочий вес и повторы в базовых упражнениях - стартовые уровни мышц поставлю по силе. Чего не делаешь - пропусти.</div>
    ${CALIB.map(e => `<div class="row" style="margin:8px 0"><span class="sp sm" style="font-weight:700">${esc(exName(e))}${e == 'pullup' ? '<div class="xs mu">доп. вес (0 - свой вес)</div>' : ''}</span><input class="in" style="width:84px;text-align:center" inputmode="decimal" placeholder="кг" data-in="obc" data-k="${e}" data-f="w" value="${d.calib?.[e]?.w ?? ''}"><span class="mu">×</span><input class="in" style="width:64px;text-align:center" inputmode="numeric" placeholder="раз" data-in="obc" data-k="${e}" data-f="reps" value="${d.calib?.[e]?.reps ?? ''}"></div>`).join('')}`;
  if (st == 'modes') body = `<h1>Последнее</h1>
    <button class="opt ${d.halal ? 'on' : ''}" data-a="obTog" data-k="halal"><span class="e" style="font-size:15px">حلال</span><span class="sp"><b>Халяль-режим</b><div class="xs mu">предупреждать о сомнительном составе</div></span></button>
    <button class="opt ${d.ramadan ? 'on' : ''}" data-a="obTog" data-k="ramadan"><span class="e">☾</span><span class="sp"><b>Режим Рамадана</b><div class="xs mu">делить калории на сухур и ифтар</div></span></button>
    <div class="hint" style="margin-top:12px">Приложение не заменяет врача. При боли и травмах - к специалисту.</div>`;
  return `<div style="padding-top:14px"><div class="step">${OB.map((x, i) => `<i class="${i <= o.i ? 'on' : ''}"></i>`).join('')}</div>${body}
  <div class="grid2" style="margin-top:20px">${o.i ? `<button class="b" data-a="obNav" data-d="-1">Назад</button>` : '<span></span>'}<button class="b p" data-a="obNav" data-d="1">${o.i == OB.length - 1 ? 'Создать героя' : 'Дальше'}</button></div></div>`;
}

// ---------- ДЕЙСТВИЯ ----------
const A = {
  tab(el) { const a = TABS.findIndex(t => t[0] == S.tab), b = TABS.findIndex(t => t[0] == el.dataset.k); S.anim = b < a ? 'enter-l' : 'enter-r'; S.tab = el.dataset.k; closeSheet(true); scrollTo(0, 0); render(); vib(6); },
  mode(el) { S.mode = el.dataset.k; document.querySelectorAll('.modes .chip').forEach(c => c.classList.toggle('on', c.dataset.k == S.mode)); CO.at = 0; S.body3d?.paint(paintMap()); const lg = $('.leg'); if (lg) { const tmp = document.createElement('div'); tmp.innerHTML = heroHtml(); lg.innerHTML = tmp.querySelector('.leg').innerHTML; } },
  view() { S.side = S.side == 'back' ? 'front' : 'back'; S.body3d?.view(S.side); CO.at = 0; },
  muscle(el) { $("#tapb")?.remove(); openMuscle(el.dataset.k); },
  // онбординг
  obSet(el) { const v = el.dataset.v; S.ob.d[el.dataset.k] = isNaN(+v) ? v : +v; LS.set('ob', S.ob); render(); },
  obTog(el) { S.ob.d[el.dataset.k] = !S.ob.d[el.dataset.k]; LS.set('ob', S.ob); render(); },
  async obNav(el) {
    const d = S.ob.d, st = OB[S.ob.i], dir = +el.dataset.d;
    if (dir > 0) {
      if (st == 'body') { if (!(+d.by > 1930 && +d.by < 2020)) return toast('Проверь год рождения', 1); if (!(+d.height > 120 && +d.height < 230)) return toast('Проверь рост', 1); if (!(+d.weight > 30 && +d.weight < 250)) return toast('Проверь вес', 1); }
      if (st == 'nick' && !(d.nick || '').trim()) return toast('Придумай ник', 1);
      if (S.ob.i == OB.length - 1) {
        const data = { ...d, by: +d.by, height: +d.height, weight: +d.weight, tw: +d.tw || null, calib: Object.fromEntries(Object.entries(d.calib || {}).filter(([, v]) => +v.reps > 0).map(([k, v]) => [k, { w: +v.w || 0, reps: +v.reps }])) };
        delete data.nick;
        el.disabled = true; el.textContent = 'Создаю...';
        try {
          if (DEMO) S.prof = { data, nick: d.nick, xp: 0, rank: 0 }; else await DB.saveProfile(data, d.nick.trim());
          LS.set('ob', null);
          if (!DEMO && d.weight) await DB.saveBody({ d: dkey(), weight: +d.weight }).catch(() => { });
          S.tab = 'hero'; render(); toast('Герой создан! Нажимай на мышцы');
        } catch (e) { toast('Не получилось сохранить: ' + e.message, 1); el.disabled = false; el.textContent = 'Создать героя'; }
        return;
      }
    }
    S.ob.i = Math.max(0, S.ob.i + dir); LS.set('ob', S.ob); render(); scrollTo(0, 0);
  },
  // вход
  tgGo(el, e) {
    e.preventDefault(); const L = TG.L;
    if (!L) { toast('Секунду, готовлю вход...'); tgPrep(); return; }
    setTimeout(tgPoll, 2500);
    const app = `tg://resolve?domain=${L.bot}&start=login_${L.code}`, web = `https://t.me/${L.bot}?start=login_${L.code}`;
    $('#tgw').innerHTML = `<a class="tgb" href="${web}" target="_blank">Подтверди вход в Telegram</a><div class="xs mu" style="text-align:center;margin-top:6px">Не открылся? Отправь боту @${esc(L.bot)} команду /start login_${L.code}</div>`;
    if (/iPhone|iPad|Android/i.test(navigator.userAgent)) location.href = app; else open(web, '_blank');
  },
  async login() { const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value }); if (error) toast('Неверная почта или пароль', 1); },
  async signup() { const em = $('#em').value.trim(), pw = $('#pw').value; if (pw.length < 6) return toast('Пароль от 6 символов', 1); const { data, error } = await sb.auth.signUp({ email: em, password: pw }); if (error) return toast(error.message, 1); if (!data.session) toast('Проверь почту и подтверди регистрацию'); },
  // тренировка
  dayWorkout() {
    if (S.w) { S.tab = 'train'; return render(); }
    if (needCheckin() && S.ciSkip != dkey()) return checkinSheet(() => A.dayWorkout());
    const pl = dayPlan();
    if (!pl.items.length) return toast('Все мышцы ещё восстанавливаются. Сегодня отдых или кардио', 1);
    const w = x => { const s0 = x.it.sets[0]; return (s0.w ? nf(s0.w, 1) + ' кг × ' : '') + (s0.pr || '8-12'); };
    sheet(`<h2>Тренировка дня</h2><div class="mu sm" style="margin:6px 0 10px">${esc(pl.rd.txt)}${pl.fast ? ' Пост: объём меньше, веса на 10% легче.' : ''}</div>
      ${pl.items.map(x => `<div class="li" style="align-items:flex-start"><span class="dot" style="background:var(--gold);margin-top:7px"></span><div class="sp"><b>${esc(exName(x.ex))}</b><div class="xs mu">${esc(x.why)}</div></div><div style="text-align:right"><b class="sm">${x.sets} × ${w(x)}</b>${x.it.sg?.t == 'up' ? '<div class="xs" style="color:var(--grn)">+ вес</div>' : ''}</div></div>`).join('')}
      <div class="xs mu" style="margin-top:8px">Веса - из твоих прошлых тренировок. Не было истории - подбери вес сам.</div>
      <button class="b p w" style="margin-top:14px" data-a="startPlan">${IC.fire} Начать</button><button class="b g w" style="margin-top:8px" data-a="ciOpen">Изменить самочувствие</button>`);
    S.plan = pl;
  },
  startPlan() { closeSheet(true); startCheck('Тренировка дня', S.plan.items.map(x => x.it)); },
  ciOpen() { checkinSheet(() => A.dayWorkout()); },
  startEmpty() { if (startCheck('Тренировка', [])) A.pickEx(); },
  startDay(el) {
    const p = S.progs.find(x => x.id == el.dataset.k), d = p.days[+el.dataset.i];
    startCheck(`${p.name}: ${d.name}`, d.items.map(it => { const n = newItem(it.ex, it.sets || 3, it.rmin, it.rmax); if (it.w && !n.sets[0].w) n.sets.forEach(s => s.w = +it.w); return n; }), { program_id: p.id, day_idx: +el.dataset.i });
  },
  async useTpl(el) { try { await DB.saveProg(tplToProg(TPL[+el.dataset.k])); render(); toast('Программа добавлена. Можно менять веса и упражнения'); } catch (e) { toast(e.message, 1); } },
  newProg() { editProg({ name: 'Моя программа', days: [{ name: 'День 1', items: [] }] }); },
  editProg(el) { editProg(JSON.parse(JSON.stringify(S.progs.find(x => x.id == el.dataset.k)))); },
  pickEx(el) { pickEx(ex => { S.w.items.push(newItem(ex, 3)); saveW(); render(); setTimeout(() => $('#ex' + (S.w.items.length - 1))?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }); },
  addEx(el) { S.w.items.push(newItem(el.dataset.k, 3)); saveW(); closeSheet(true); S.tab = 'train'; render(); toast('Добавлено в тренировку'); },
  rmEx(el) { S.w.items.splice(+el.dataset.i, 1); saveW(); render(); },
  addSet(el) { const it = S.w.items[+el.dataset.i], l = it.sets[it.sets.length - 1]; it.sets.push({ w: l?.w ?? null, reps: null, pw: l?.w ?? l?.pw ?? '', pr: l?.reps ?? l?.pr ?? '', kind: 'work' }); saveW(); render(); },
  inc(el) { const s = S.w.items[+el.dataset.i].sets[+el.dataset.j], f = el.dataset.f, d = +el.dataset.d; const cur = s[f] ?? (f == 'w' ? +s.pw || 0 : +s.pr || 0); s[f] = Math.max(0, r1(cur + d)); saveW(); const inp = el.parentNode.querySelector('input'); inp.value = s[f]; vib(8); },
  done(el) {
    const i = +el.dataset.i, j = +el.dataset.j, it = S.w.items[i], s = it.sets[j];
    if (!s.done) {
      if (s.w == null && s.pw !== '') s.w = +s.pw || 0;
      if (s.reps == null && s.pr !== '') s.reps = +s.pr || 0;
      if (!(s.reps > 0)) return toast('Впиши повторы', 1);
      s.done = true; s.at = new Date().toISOString(); vib([15, 40, 15]); S.justDone = i + '-' + j;
      if (s.kind != 'warm') startRest(isCompound(it.ex) ? 150 : 90);
      const e1 = e1rm((+s.w || 0) + (EX[it.ex]?.bw || 0) * bw(), s.reps), pr = S.recs[it.ex];
      if (pr && e1 > pr.e1rm + 0.05 && s.kind != 'warm') toast(`Новый рекорд: ${exName(it.ex)} ≈${nf(e1)} кг`);
    } else s.done = false;
    saveW(); render();
  },
  warmup(el) {
    const it = S.w.items[+el.dataset.i], W = +(it.sets.find(s => s.kind != 'warm')?.w ?? it.sets[0]?.pw) || 0;
    if (W < 30) return toast('Сначала впиши рабочий вес', 1);
    const r = x => Math.max(20, Math.round(W * x / 2.5) * 2.5);
    it.sets.unshift({ w: r(0.5), reps: 10, kind: 'warm' }, { w: r(0.7), reps: 5, kind: 'warm' }, { w: r(0.85), reps: 2, kind: 'warm' });
    saveW(); render();
  },
  plates(el) {
    const it = S.w.items[+el.dataset.i], s = it.sets.find(x => !x.done) || it.sets[0], W = +(s?.w ?? s?.pw) || 0;
    const side = (W - 20) / 2, P = [25, 20, 15, 10, 5, 2.5, 1.25], out = []; let rem = side;
    for (const p of P) while (rem >= p - 1e-6) { out.push(p); rem -= p; }
    sheet(`<h2>Блины на штангу</h2><div class="mu sm" style="margin:6px 0 12px">${nf(W, 1)} кг на олимпийском грифе 20 кг</div>${W <= 20 ? '<div class="empty">Только гриф</div>' : `<div class="big" style="font-size:24px">${out.join(' + ')}</div><div class="mu sm" style="margin-top:6px">на каждую сторону${rem > 0.01 ? `, остаток ${nf(rem * 2, 2)} кг не набрать` : ''}</div>`}`);
  },
  swapEx(el) {
    const i = +el.dataset.i, it = S.w.items[i], m = EX[it.ex]?.m || {}, main = Object.keys(m).filter(k => m[k] >= 1);
    const sim = e => { let s = 0; for (const k in m) s += Math.min(m[k], e.m[k] || 0); return s - Object.keys(e.m).filter(k => !m[k]).length * 0.3 + (S.recs[e.id] ? 0.5 : 0); };
    const alt = EXL.filter(e => e.id != it.ex && main.some(k => (e.m[k] || 0) >= 1)).sort((a, b) => sim(b) - sim(a)).slice(0, 10);
    sheet(`<h2>Чем заменить</h2><div class="mu sm" style="margin:6px 0">${esc(exName(it.ex))} → те же мышцы: ${main.map(k => MN[k]).join(', ')}</div>${alt.map(e => `<button class="opt" data-a="doSwap" data-i="${i}" data-k="${e.id}"><span class="sp"><b>${esc(e.ru)}</b><div class="xs mu">${S.recs[e.id] ? `твой рекорд ${nf(S.recs[e.id].w, 1)}×${S.recs[e.id].reps}` : e.eq}</div></span>${IC.swap}</button>`).join('')}`);
  },
  doSwap(el) { const i = +el.dataset.i, old = S.w.items[i]; S.w.items[i] = newItem(el.dataset.k, Math.max(1, old.sets.filter(s => !s.done).length || 3), old.rmin, old.rmax); saveW(); closeSheet(true); render(); },
  cancelW() { sheet(`<h2>Отменить тренировку?</h2><div class="mu" style="margin:8px 0 14px">Отмеченные подходы не сохранятся.</div><div class="grid2"><button class="b" data-a="closeSh">Нет</button><button class="b" style="color:var(--red)" data-a="cancelYes">Отменить</button></div>`); },
  cancelYes() { S.w = null; LS.set('w', null); stopRest(); closeSheet(true); render(); },
  closeSh() { closeSheet(); },
  async finishW(el) {
    const w = S.w, sets = [];
    w.items.forEach(it => it.sets.forEach(s => { if (s.done) sets.push({ ex: it.ex, w: +s.w || 0, reps: +s.reps || 0, kind: s.kind || 'work', at: s.at }); }));
    if (!sets.length) return toast('Нет отмеченных подходов. Нажми ✓ после каждого подхода', 1);
    const payload = { id: w.id, started_at: w.started_at, finished_at: new Date().toISOString(), name: w.name, program_id: w.program_id || null, day_idx: w.day_idx ?? null, tzo: new Date().getTimezoneOffset(), sets };
    el.disabled = true; el.textContent = 'Считаю опыт...';
    stopRest();
    // сохраняем веса в программу (последние рабочие)
    if (w.program_id) { const p = S.progs.find(x => x.id == w.program_id); if (p) { const d = p.days[w.day_idx]; d?.items.forEach(pi => { const it = w.items.find(x => x.ex == pi.ex); const top = it && Math.max(0, ...it.sets.filter(s => s.done && s.kind != 'warm').map(s => +s.w || 0)); if (top) pi.w = top; }); DB.saveProg(p).catch(() => { }); } }
    let res = null;
    const xp0 = +S.prof?.xp || 0;
    try { res = await DB.saveWorkout(payload); if (res && res.day && res.hero_xp != null) res.xp = Math.max(0, Math.round(res.hero_xp - xp0)); await DB.load(); }
    catch (e) {
      if (!navigator.onLine || /fetch|network/i.test(e.message)) { S.q.push(payload); LS.set('q', S.q); S.sets.push(...sets.map(s => ({ ...s, workout_id: w.id }))); toast('Нет интернета. Тренировка сохранена в телефоне и отправится позже'); }
      else { el.disabled = false; el.textContent = 'Завершить тренировку'; return toast('Ошибка сохранения: ' + e.message, 1); }
    }
    S.w = null; LS.set('w', null);
    if (res) res.tips = stopTips([...new Set(sets.map(s => s.ex))]).trim();
    showResult(res, sets.length);
  },
  async wSend(el) {
    const inp = $('#wq'), txt = (inp?.value || '').trim(); if (txt.length < 2) return;
    const lastEx = S.w?.items.slice().reverse().find(it => it.sets.some(st => st.done))?.ex || S.w?.items[S.w.items.length - 1]?.ex || null;
    let items = parseLog(txt, lastEx), btn = $('[data-a=wSend]');
    const bad = items.filter(x => !x.ex || !x.sets.length);
    if (!items.length || bad.length) {
      if (btn) btn.textContent = '…';
      try {
        const r = await DB.ai({ mode: 'parse', text: txt });
        const ai = (r.items || []).map(x => ({ name: x.name, ex: findEx(x.name), sets: (x.sets || []).filter(st => +st.reps > 0).map(st => ({ w: +st.w || 0, reps: +st.reps })) }));
        if (ai.length && ai.every(x => x.ex && x.sets.length)) items = ai;
      } catch (e) { }
      if (btn) btn.textContent = '→';
    }
    const ok = items.filter(x => x.ex && x.sets.length), miss = items.filter(x => !x.ex || !x.sets.length);
    if (!ok.length) {
      const q = miss[0]?.name || txt, sug = sugFor(q).map(id => EX[id]);
      S.wPending = { txt, sets: miss[0]?.sets?.length ? miss[0].sets : parseNums(txt.replace(/^\D+/, ''), false) };
      (S.w = S.w || { id: uuid(), started_at: new Date().toISOString(), name: 'Свободная тренировка', items: [], log: [] }).log = S.w.log || [];
      S.w.log.push({ q: txt, a: miss[0]?.ex && !miss[0].sets.length ? `Понял упражнение «${exName(miss[0].ex)}», но не вижу вес и повторы. Напиши, например: 80 на 8 три подхода` : `Не узнал упражнение «${q}». ${sug.length ? 'Это одно из этих?' : 'Попробуй написать иначе.'}`, sug: S.wPending.sets.length ? sug.map(e => e.id) : [], err: 1 });
      saveW(); S.tab = 'train'; render(); setTimeout(() => $('#wq')?.focus(), 50); return;
    }
    const r = logToWorkout(ok);
    S.w.log.push({ q: txt, a: r.text + (miss.length ? `\nНе понял: ${miss.map(m => m.name).join(', ')}` : '') + stopTips(ok.map(x => x.ex)), undo: r.undo });
    S.w.log = S.w.log.slice(-30); saveW(); vib([15, 40, 15]); startRest(isCompound(ok[ok.length - 1].ex) ? 150 : 90);
    S.tab = 'train'; render();
    setTimeout(() => { const c = $('#ex' + S.w.items.findIndex(it => it.ex == ok[ok.length - 1].ex)); c && c.scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#wq')?.focus(); }, 60);
  },
  wSug(el) {
    const p = S.wPending; if (!p) return;
    const r = logToWorkout([{ ex: el.dataset.k, sets: p.sets }]); S.wPending = null;
    const L = S.w.log[S.w.log.length - 1]; L.a = r.text; L.undo = r.undo; L.sug = []; L.err = 0;
    saveW(); vib(15); render();
  },
  wPick() { pickEx(ex => A.wSug({ dataset: { k: ex } })); },
  wUndo() {
    const L = S.w?.log?.[S.w.log.length - 1]; if (!L?.undo) return;
    for (const u of L.undo.slice().reverse()) {
      const i = S.w.items.findIndex(it => it.ex == u.ex); if (i < 0) continue;
      if (u.created) S.w.items.splice(i, 1); else S.w.items[i].sets = u.snap.slice(0, u.before).concat(u.snap.slice(u.before).filter(st => !st.done));
    }
    S.w.log.pop(); saveW(); stopRest(); render(); toast('Отменил последнюю запись');
  },
  async textWorkout() {
    sheet(`<h2>Тренировка текстом</h2><div class="mu sm" style="margin:6px 0 10px">Напиши или надиктуй микрофоном клавиатуры: «жим 80 на 8 три подхода, разводка 14 по 12, подтягивания 10 8 7»</div><textarea class="in" id="wt" rows="4"></textarea><button class="b v w" style="margin-top:10px" data-a="parseW">Разобрать</button>`);
    setTimeout(() => $('#wt')?.focus(), 300);
  },
  async parseW(el) {
    const txt = $('#wt').value.trim(); if (txt.length < 3) return;
    el.disabled = true; el.textContent = 'Разбираю...';
    let items = localParse(txt);
    if (!items.length || items.some(i => !i.ex)) {
      try { const r = await DB.ai({ mode: 'parse', text: txt }); items = (r.items || []).map(x => ({ ex: findEx(x.name), name: x.name, sets: (x.sets || []).map(s => ({ w: +s.w || 0, reps: +s.reps || 0 })) })); }
      catch (e) { if (!items.length) { el.disabled = false; el.textContent = 'Разобрать'; return toast(e.message, 1); } }
    }
    const ok = items.filter(i => i.ex && i.sets.length), bad = items.filter(i => !i.ex);
    if (!ok.length) { el.disabled = false; el.textContent = 'Разобрать'; return toast('Не узнал упражнения. Попробуй написать иначе', 1); }
    if (!S.w) S.w = { id: uuid(), started_at: new Date(Date.now() - 60 * 6e4).toISOString(), name: 'Тренировка', items: [] };
    const now = Date.now();
    ok.forEach(i => { const it = newItem(i.ex, 0); it.sets = i.sets.map((s, k) => ({ w: s.w, reps: s.reps, done: true, kind: 'work', at: new Date(now - (ok.length * 4 - k) * 9e4).toISOString() })); S.w.items.push(it); });
    saveW(); closeSheet(true); S.tab = 'train'; render();
    toast(bad.length ? `Не узнал: ${bad.map(b => b.name).join(', ')}` : `Добавлено ${ok.length} упр. Проверь и нажми «Завершить»`, !!bad.length);
  },
  openWork(el) {
    const w = S.works.find(x => x.id == el.dataset.k), ss = S.sets.filter(s => s.workout_id == w.id), by = {};
    ss.forEach(s => (by[s.ex] = by[s.ex] || []).push(s));
    sheet(`<h2>${esc(w.name || 'Тренировка')}</h2><div class="mu sm" style="margin:4px 0 10px">${new Date(w.started_at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} · +${nf(w.xp)} XP</div>
      ${Object.keys(by).length ? Object.entries(by).map(([e, l]) => `<div class="li"><div class="sp"><b>${esc(exName(e))}</b><div class="xs mu">${l.map(s => `${s.kind == 'warm' ? 'р ' : ''}${nf(s.w, 1)}×${s.reps}`).join(' · ')}</div></div></div>`).join('') : '<div class="mu sm">Подходы старше 70 дней не загружены</div>'}
      ${w.summary?.muscles?.length ? `<h3 style="margin-top:12px">Опыт по мышцам</h3>${w.summary.muscles.slice(0, 8).map(m => `<div class="row sm" style="margin:4px 0"><span class="sp">${MN[m.m]}</span><b style="color:var(--gold)">+${nf(m.gain)}</b></div>`).join('')}` : ''}
      <button class="b w" style="margin-top:14px;color:var(--red)" data-a="delWork" data-k="${w.id}">Удалить тренировку</button>`);
  },
  async delWork(el) { if (el.dataset.sure != '1') { el.dataset.sure = '1'; el.textContent = 'Точно удалить? Опыт пересчитается'; return; } try { await DB.delWorkout(el.dataset.k); closeSheet(true); render(); toast('Удалено, опыт пересчитан'); } catch (e) { toast(e.message, 1); } },
  // питание
  fday(el) { const n = addDays(S.fdate, +el.dataset.d); if (n > dkey()) return; S.fdate = n; render(); },
  addFood(el) { addFoodSheet(el.dataset.k, el.dataset.t); },
  async delFood(el) { try { await DB.delFood(el.dataset.k); render(); } catch (e) { toast(e.message, 1); } },
  howCalc() {
    const t = targets();
    sheet(`<h2>Как считаем норму</h2><div class="sm" style="line-height:1.6;margin-top:8px">Базовый обмен (формула Миффлина-Сан Жеора): <b>${nf(t.bmr)} ккал</b>.<br>С учётом тренировок расход: <b>${nf(t.tdee)} ккал</b>${t.src == 'real' ? ' - посчитан по твоим реальным данным: сколько ел и как менялся вес' : ''}.<br>Цель «${{ cut: 'сушка', keep: 'поддержание', bulk: 'масса' }[P().goal || 'keep']}» → <b>${nf(t.kcal)} ккал</b>.<br>Белок ${t.p} г (${nf(t.p / bw(), 1)} г/кг), жиры ${t.f} г, углеводы ${t.c} г.<br><br>Через 2-3 недели взвешиваний и записи еды приложение само узнает твой настоящий расход - это точнее любой формулы.</div>`);
  },
  howSugar() {
    const d = sugarDay();
    sheet(`<h2>Как считаем сахар</h2><div class="sm" style="line-height:1.6;margin-top:8px"><b>Норма</b> - не больше 10% калорий из сахара (это ${Math.round(targets().kcal * 0.1 / 4)} г при твоей норме), идеально - до 5% (${Math.round(targets().kcal * 0.05 / 4)} г). В день тренировки добавляем 0.3 г на кг веса (+${Math.round(0.3 * bw())} г): мышцам нужно восполнить гликоген.<br><br>
      <b>В мышцы</b> - быстрые углеводы, съеденные за час до тренировки и в течение 2 часов после. Мышцы после нагрузки сами забирают глюкозу.<br>
      <b>В кровь</b> - продукты с высоким гликемическим индексом (70+) вне тренировки: резкий скачок сахара и инсулина, потом голод, лишнее легче уходит в жир.<br>
      <b>Средне / плавно</b> - ГИ 55-69 и ниже 55: сахар поступает медленно.<br><br>
      <b>Гликемическая нагрузка</b> = ГИ × углеводы / 100 за день: до 80 - низкая, 80-120 - средняя, выше - высокая.<br><br>
      <span class="mu">Модель упрощённая: на скорость влияют порция, жир и белок в приёме пищи. Время приёма - когда ты его записал. Для блюд с фото сахар и ГИ оцениваются по похожим продуктам из базы.</span></div>`);
  },
  // прогресс
  addWeight() {
    const l = S.body.find(b => b.d == dkey()) || {};
    sheet(`<h2>Замеры сегодня</h2><label class="l">Вес, кг (утром натощак)</label><input class="in" id="bwv" inputmode="decimal" value="${l.weight || ''}">
      <div class="grid2"><div><label class="l">Талия, см</label><input class="in" id="bwa" inputmode="decimal" value="${l.waist || ''}"></div><div><label class="l">Сон, часов</label><input class="in" id="bsl" inputmode="decimal" value="${l.sleep || ''}"></div></div>
      <button class="b p w" style="margin-top:14px" data-a="saveWeight">Сохранить</button>`);
  },
  async saveWeight() {
    const w = +$('#bwv').value.replace(',', '.'), wa = +$('#bwa').value.replace(',', '.') || null, sl = +$('#bsl').value.replace(',', '.') || null;
    if (!(w > 30 && w < 250)) return toast('Проверь вес', 1);
    try {
      await DB.saveBody({ d: dkey(), weight: w, waist: wa, sleep: sl });
      if (Math.abs(w - bw()) >= 0.5) { const d = { ...P(), weight: w }; await DB.saveProfile(d); }
      closeSheet(true); render(); toast('Записал');
    } catch (e) { toast(e.message, 1); }
  },
  progEx(el) { S.progEx = el.dataset.k; render(); },
  // тренер
  async ask() {
    const q = $('#cq').value.trim(); if (q.length < 2) return;
    if (!qLeft()) return proSheet(`Бесплатно - ${FREE_Q} вопросов в день. Завтра лимит обновится, а в Pro вопросов без ограничений.`);
    if (!isPro()) LS.set('q_' + dkey(), qUsed() + 1);
    S.chat.push({ r: 'u', t: q }); S.chat.push({ r: 'a', t: '...' }); render();
    try { const r = await DB.ai({ mode: 'chat', text: q, context: aiContext(), history: S.chat.slice(-8, -2) }); S.chat[S.chat.length - 1].t = r.text; }
    catch (e) { S.chat[S.chat.length - 1].t = e.message; }
    S.chat = S.chat.slice(-30); LS.set('chat', S.chat); render();
  },
  clearChat() { S.chat = []; LS.set('chat', []); render(); },
  // настройки
  settings() {
    const d = P();
    sheet(`<h2>${t('Настройки')}</h2>
      <label class="l">${t('Язык')}</label><div class="chips">${LANGS.map(([k, n]) => `<button class="chip ${LANG == k ? 'on' : ''}" data-a="lang" data-k="${k}">${n}</button>`).join('')}</div>
      <label class="l">${t('Оформление')}</label><div class="chips">${[['dark', 'Тёмная'], ['light', 'Светлая'], ['auto', 'Как в телефоне']].map(([k, n]) => `<button class="chip ${(LS.get('theme', 'dark') || 'dark') == k ? 'on' : ''}" data-a="theme" data-k="${k}">${t(n)}</button>`).join('')}</div>
      <label class="row" style="margin-top:10px"><input type="checkbox" id="stsnd" ${d.sound !== false ? 'checked' : ''}> Звуки наград и вибрация</label>
      <label class="l">Ник</label><input class="in" id="stn" value="${esc(S.prof?.nick || '')}">
      <div class="grid2"><div><label class="l">Вес, кг</label><input class="in" id="stw" inputmode="decimal" value="${d.weight || ''}"></div><div><label class="l">Цель, кг</label><input class="in" id="sttw" inputmode="decimal" value="${d.tw || ''}"></div></div>
      <div class="grid2"><div><label class="l">Рост, см</label><input class="in" id="sth" inputmode="numeric" value="${d.height || ''}"></div><div><label class="l">Тренировок в неделю</label><input class="in" id="std" inputmode="numeric" value="${d.days || 3}"></div></div>
      <label class="l">Цель</label><select class="in" id="stg">${[['cut', 'Сушка'], ['keep', 'Поддержание'], ['bulk', 'Масса']].map(([k, n]) => `<option value="${k}" ${d.goal == k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label class="row" style="margin-top:12px"><input type="checkbox" id="str" ${d.ramadan ? 'checked' : ''}> Режим Рамадана</label>
      <label class="row" style="margin-top:8px"><input type="checkbox" id="sthl" ${d.halal ? 'checked' : ''}> Халяль-режим</label>
      <label class="row" style="margin-top:8px"><input type="checkbox" id="stnm" ${d.namaz ? 'checked' : ''}> Учитывать время намаза</label>
      <button class="li" style="width:100%;margin-top:10px;background:none;border-left:0;border-right:0;border-bottom:0;color:var(--tx)" data-a="pro"><div class="sp" style="text-align:left"><b>Superhero Pro</b><div class="xs mu">${isPro() ? 'включён' : '1 990 ₸ в месяц · есть код доступа?'}</div></div>${IC.fwd}</button>
      ${S.admin ? `<button class="li" style="width:100%;background:none;border-left:0;border-right:0;border-bottom:0;color:var(--tx)" data-a="admin"><div class="sp" style="text-align:left"><b>Админ-панель</b><div class="xs mu">люди, Pro, коды, журнал</div></div>${IC.fwd}</button>` : ''}
      <button class="b p w" style="margin-top:14px" data-a="saveSettings">Сохранить</button>
      <div class="card" style="margin-top:14px"><div class="row"><h3 class="sp">Уведомления</h3><span class="tag">${S.pushOn ? 'включены' : 'выключены'}</span></div>
        <div class="xs mu" style="margin-bottom:8px">Напомню добрать белок и сходить в зал. На iPhone работают, только если приложение добавлено на главный экран.</div>
        <div class="grid2"><div><label class="l">Белок, проверка в</label><select class="in" id="pnp">${[18, 19, 20, 21, 22].map(h => `<option value="${h}" ${(S.pushPrefs?.protein ?? 20) == h ? 'selected' : ''}>${h}:00</option>`).join('')}<option value="" ${S.pushPrefs && S.pushPrefs.protein == null ? 'selected' : ''}>не надо</option></select></div>
        <div><label class="l">Пора в зал, в</label><select class="in" id="pnt">${[8, 10, 12, 16, 17, 18, 19].map(h => `<option value="${h}" ${(S.pushPrefs?.train ?? 18) == h ? 'selected' : ''}>${h}:00</option>`).join('')}<option value="" ${S.pushPrefs && S.pushPrefs.train == null ? 'selected' : ''}>не надо</option></select></div></div>
        <button class="b v w" style="margin-top:10px" data-a="pushOn">${S.pushOn ? 'Сохранить время' : 'Включить уведомления'}</button></div>
      <div class="grid2" style="margin-top:10px"><button class="b" data-a="recalib">Калибровка</button><button class="b" data-a="exportData">Мои данные</button></div>
      ${DEMO ? '<a class="b w g" href="./" style="margin-top:10px;text-decoration:none">Выйти из демо</a>' : '<button class="b w g" style="margin-top:10px;color:var(--red)" data-a="logout">Выйти из аккаунта</button>'}
      <div class="xs mu" style="text-align:center;margin-top:10px">Superhero · v1 · данные видишь только ты<br><a href="privacy.html" target="_blank">Политика данных</a> · <a href="privacy.html#model" target="_blank">3D-модель: MakeHuman (CC0) и Écorché (CC BY-SA 4.0)</a> · <a href="/delete-account.html" target="_blank">Удаление аккаунта</a></div>`);
  },
  theme(el) {
    LS.set('theme', el.dataset.k); applyTheme();
    el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c == el)); vib(6);
  },
  async saveSettings(el) {
    const d = { ...P(), sound: $('#stsnd') ? $('#stsnd').checked : P().sound, weight: +$('#stw').value.replace(',', '.') || P().weight, tw: +$('#sttw').value.replace(',', '.') || null, height: +$('#sth').value || P().height, days: +$('#std').value || 3, goal: $('#stg').value, ramadan: $('#str').checked, halal: $('#sthl').checked, namaz: $('#stnm').checked };
    el.disabled = true;
    try { await DB.saveProfile(d, $('#stn').value.trim() || S.prof?.nick); closeSheet(true); render(); toast('Сохранено, опыт пересчитан'); } catch (e) { toast(e.message, 1); el.disabled = false; }
  },
  recalib() { S.ob = { i: 4, d: { ...P(), nick: S.prof?.nick, calib: P().calib || {} } }; LS.set('ob', S.ob); closeSheet(true); S.prof.data = { ...P(), weight: null }; render(); },
  exportData() {
    const blob = new Blob([JSON.stringify({ profile: S.prof, workouts: S.works, sets: S.sets, food: S.food, body: S.body, programs: S.progs }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'superhero-data.json'; a.click();
  },
  async logout() { await sb.auth.signOut(); location.reload(); },
  shareCard() { shareCard(); },
  async pushOn(el) {
    if (DEMO) return toast('В демо уведомления не работают', 1);
    if (window.SHApp) return toast('В приложении для Android напоминания с сервера пока не приходят. Конец отдыха - приходит. Для напоминаний о белке открой Superhero в Chrome', 1);
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast(/iPhone|iPad/.test(navigator.userAgent) ? 'Добавь приложение на главный экран: Поделиться → На экран «Домой»' : 'Этот браузер не умеет уведомления', 1);
    el.disabled = true;
    try {
      const perm = await Notification.requestPermission(); if (perm != 'granted') { el.disabled = false; return toast('Разреши уведомления в настройках браузера', 1); }
      const reg = await navigator.serviceWorker.ready, { data: key } = await sb.rpc('push_key'); if (!key) throw new Error('нет ключа');
      const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
      const v = id => $(id).value === '' ? null : +$(id).value, prefs = { protein: v('#pnp'), train: v('#pnt'), gap: 3 };
      const { error } = await sb.rpc('fit_push_save', { p_sub: sub.toJSON(), p_prefs: prefs }); if (error) throw error;
      S.pushOn = true; S.pushPrefs = prefs; LS.set('push', prefs); toast('Уведомления включены'); closeSheet(true);
    } catch (e) { toast('Не получилось: ' + e.message, 1); el.disabled = false; }
  },
  saveProg() { }, // заполняется в editProg
};

// ---------- выбор упражнения ----------
const POP = ['bench', 'squat', 'deadlift', 'ohp', 'row', 'pullup', 'lat_pulldown', 'incline_bench', 'db_bench', 'db_incline', 'leg_press', 'barbell_curl', 'db_curl', 'pushdown_rope', 'french_press', 'lateral_raise', 'dips', 'rdl', 'hip_thrust', 'seated_row', 'db_row', 'leg_extension', 'leg_curl_lying', 'calf_standing', 'hanging_leg_raise', 'crunch', 'plank', 'pushup', 'hammer_curl', 'face_pull', 'pec_deck', 'bulgarian', 'lunge_db'];
const norm = x => String(x || '').toLowerCase().replace(/ё/g, 'е');
// основа слова без окончания: «наклоне» и «наклонной» → «накло», «гантелей» → «гантел»
const stem = w => w.length <= 4 ? w : w.slice(0, Math.max(4, Math.ceil(w.length * 0.6)));
const STOP = new Set(['на', 'в', 'во', 'с', 'со', 'по', 'для', 'и', 'к', 'от', 'до', 'из', 'за', 'под']);
function exScore(e, q, qw) {
  const n = norm(e.ru), syn = e.syn.map(norm);
  if (n == q || syn.includes(q)) return 8;
  if (n.startsWith(q)) return 6;
  if (syn.some(x => x.startsWith(q))) return 5;
  if (n.includes(q)) return 4;
  const words = (n + ' ' + syn.join(' ') + ' ' + norm(e.en)).split(/[\s\-,()/«»"]+/).filter(Boolean);
  const qs = qw.filter(w => !STOP.has(w));
  if (!qs.length) return 0;
  const hit = qs.filter(w => { const st = stem(w); return words.some(x => x.startsWith(st)); }).length, cov = hit / qs.length;
  // фраза из синонимов целиком внутри запроса («подтягивания» в «подтягивания узким хватом»)
  const inSyn = syn.some(x => x.length > 6 && q.includes(x));
  // лишние слова в названии, которых нет в запросе: при равенстве выигрывает более точное упражнение
  const nw = n.split(/[\s\-,()/«»"]+/).filter(w => w.length > 1 && !STOP.has(w));
  const extra = nw.filter(w => !qs.some(x => w.startsWith(stem(x)) || x.startsWith(stem(w)))).length;
  if (cov == 1) return (qs.length > 1 ? 3.6 + Math.min(0.4, hit * 0.1) : 2.5) + (inSyn ? 0.3 : 0) - Math.min(0.5, extra * 0.1);
  if (inSyn) return cov >= 0.5 ? 2.4 + cov : 1 + cov;
  if (syn.some(x => x.includes(q))) return 2.4;
  if (qs.length > 1 && cov >= 0.5) return 1 + cov;  // частичное совпадение - для подсказок
  return 0;
}
function searchEx(q, m) {
  q = norm(q).trim().replace(/\s+/g, ' ');
  const qw = q.split(' ').filter(w => w.length > 1);
  let L = EXL;
  if (m) L = L.filter(e => (e.m[m] || 0) >= 1);
  const fav = e => S.sets.filter(s => s.ex == e.id).length + (S.w?.items.some(it => it.ex == e.id) ? 50 : 0);
  const pop = e => { const i = POP.indexOf(e.id); return i < 0 ? 99 : i; };
  if (q) L = L.map(e => [e, exScore(e, q, qw)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || fav(b[0]) - fav(a[0]) || pop(a[0]) - pop(b[0])).map(x => x[0]);
  else L = [...L].sort((a, b) => fav(b) - fav(a) || pop(a) - pop(b));
  return L.slice(0, 60);
}
function findEx(name) { const q = norm(name).trim(), qw = q.split(/\s+/).filter(w => w.length > 1), r = searchEx(q); return r[0] && exScore(r[0], q, qw) >= 2.4 ? r[0].id : null; }
function pickEx(cb) {
  S.pickCb = cb; S.pickM = null;
  const groups = ['chest', 'lats', 'midback', 'delt_m', 'delt_r', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'calves', 'abs'];
  sheet(`<h2>Упражнение</h2><input class="in" id="exq" placeholder="Поиск: жим, присед, бабочка..." data-in="exq" style="margin:10px 0">
    <div class="chips" id="exm">${groups.map(m => `<button class="chip" data-a="exM" data-k="${m}">${MN[m]}</button>`).join('')}</div><div id="exl" style="margin-top:6px"></div>`, () => { setTimeout(() => { if (!$('#exl')) S.pickCb = null; }, 400); });
  exList();
}
function exList() {
  const L = searchEx($('#exq')?.value || '', S.pickM);
  $('#exl').innerHTML = L.map(e => `<div class="li" data-a="exPick" data-k="${e.id}"><button class="ib" style="width:34px;height:34px;flex:none" data-a="exInfo" data-k="${e.id}">ⓘ</button><div class="sp"><b>${esc(e.ru)}</b><div class="xs mu">${Object.keys(e.m).filter(k => e.m[k] >= 1).map(k => MN[k]).join(', ')}${S.recs[e.id] ? ` · рекорд ${nf(S.recs[e.id].w, 1)}×${S.recs[e.id].reps}` : ''}</div></div>${IC.plus}</div>`).join('') || '<div class="empty">Не нашёл. Попробуй другое слово</div>';
}
A.exInfo = el => {
  const e = EX[el.dataset.k]; if (!e) return;
  const roles = [[1, 'основная', '#e0533c'], [0.5, 'помогает', '#d9a441'], [0.25, 'стабилизирует', '#cfc6b8']];
  const keep = S.pickCb ? { cb: S.pickCb, m: S.pickM } : null;
  sheet(`<h2>${esc(e.ru)}</h2><div class="xs mu" style="margin:4px 0">${esc(e.en || '')}</div>
    <div id="mini" style="height:330px;margin:4px -16px;position:relative"></div>
    ${roles.map(([k, n, c]) => { const ms = Object.keys(e.m).filter(m => e.m[m] == k); return ms.length ? `<div class="row" style="margin:6px 0"><span class="dot" style="background:${c}"></span><span class="sm" style="width:110px;font-weight:700">${n}</span><span class="sm mu sp">${ms.map(m => MN[m]).join(', ')}</span></div>` : ''; }).join('')}
    ${S.recs[e.id] ? `<div class="hint up">Твой рекорд: ${nf(S.recs[e.id].w, 1)}×${S.recs[e.id].reps} (≈${nf(S.recs[e.id].e1rm)} кг)</div>` : ''}
    ${S.w && !keep ? `<button class="b p w" style="margin-top:10px" data-a="addEx" data-k="${e.id}">${IC.plus} В тренировку</button>` : ''}`, () => { S.mini?.dispose(); S.mini = null; if (keep) setTimeout(() => pickEx(keep.cb), 300); });
  setTimeout(() => {
    const box = $('#mini'); if (!box) return;
    try {
      S.mini = createBody(box, { autoRotate: true, dist: 3.1 });
      const map = {}; for (const m of MUSCLES) { const k = e.m[m] || 0; map[m] = k >= 1 ? { color: '#e0533c', emit: 0.35, glowColor: '#f06a4a', pulse: { f: 0.9, a: 1.8, g: 0.8 }, wave: 1 } : k >= 0.5 ? { color: '#d9a441', emit: 0.25, glowColor: '#d6c3a0', pulse: { f: 0.6, a: 1, g: 0.35 } } : k > 0 ? { color: '#cfc6b8', emit: 0.2, pulse: { f: 0.4, a: 0.6, g: 0.15 } } : { color: '#2a2521', emit: 0.04 }; }
      S.mini.paint(map);
      const back = ['lats', 'midback', 'traps', 'delt_r', 'triceps', 'lowback', 'glutes', 'hams', 'calves', 'glute_med'].reduce((a, m) => a + (e.m[m] || 0), 0), front = Object.keys(e.m).reduce((a, m) => a + e.m[m], 0) - back;
      if (back > front) S.mini.view('back');
    } catch (er) { box.innerHTML = '<div class="empty">3D недоступно</div>'; }
  }, 260);
};
A.exM = el => { S.pickM = S.pickM == el.dataset.k ? null : el.dataset.k; document.querySelectorAll('#exm .chip').forEach(c => c.classList.toggle('on', c.dataset.k == S.pickM)); exList(); };
A.exPick = el => { const cb = S.pickCb; closeSheet(true); cb && cb(el.dataset.k); };

// ---------- разбор записи «как в чате» ----------
// «жим 80 на 8 три подхода», «присед 100 5х5», «подтягивания 10 8 7», «85 на 6» (продолжение прошлого упражнения)
const NUMW = { 'один': 1, 'одна': 1, 'одну': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'двенадцать': 12, 'пятнадцать': 15, 'двадцать': 20 };
const rep = (n, w, r) => Array(Math.max(1, Math.min(n, 20))).fill(0).map(() => ({ w, reps: r }));
function parseNums(src, isBw) {
  let s = ' ' + src.replace(/[×*]/g, 'x').replace(/(\d)\s*[xх]\s*(\d)/g, '$1x$2') + ' ', m;
  if ((m = s.match(/(\d+(?:\.\d+)?)x(\d+)x(\d+)/))) return rep(+m[3], +m[1], +m[2]);
  let nS = 0;
  if ((m = s.match(/(\d+)\s*(подход|сет)/))) { nS = +m[1]; s = s.replace(m[0], ' '); }
  if ((m = s.match(/(\d+(?:\.\d+)?)\s+(\d+)x(\d+)/)) && +m[1] > +m[2]) return rep(+m[2], +m[1], +m[3]);
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(x|на|по)\s*(\d+)/))) {
    const a = +m[1], b = +m[3];
    if (isBw && a <= 6 && !nS) return rep(a, 0, b);                       // «подтягивания 3 по 10»
    const rest = (s.slice(s.indexOf(m[0]) + m[0].length).match(/\d+/g) || []).map(Number).filter(r => r <= 50);
    if (!nS && rest.length) return [{ w: a, reps: b }, ...rest.map(r => ({ w: a, reps: r }))]; // «80 на 8 8 7»
    return rep(nS || 1, a, b);
  }
  const ns = (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!ns.length) return [];
  if (ns.length == 1) return rep(nS || 1, 0, ns[0]);
  if (ns[0] > 20 && ns.slice(1).every(r => r <= 50)) return nS && ns.length == 2 ? rep(nS, ns[0], ns[1]) : ns.slice(1).map(r => ({ w: ns[0], reps: r }));
  return ns.map(r => ({ w: 0, reps: r }));
}
function parseLog(txt, lastEx) {
  let t = norm(txt).replace(/(\d),(\d)/g, '$1.$2');
  for (const [w, n] of Object.entries(NUMW)) t = t.replace(new RegExp('(^|[\\s,])' + w + '(?=[\\s,]|$)', 'g'), '$1' + n);
  const raw = []; let carry = null;
  for (let part of t.split(/[\n;,]+|\s+(?:и|потом|затем|дальше)\s+(?=\D)/)) {
    part = part.replace(/(\d)\s*(кг|kg|килограмм[а-я]*)/g, '$1').replace(/(^|\s)(сделал[а-я]*|делал[а-я]*|еще|потом|затем|дальше|теперь|весом|вес|с|раз[а]?|повтор[а-я]*)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!part) continue;
    const i = part.search(/\d/);
    if (i < 0) { carry = { name: part, ex: findEx(part) }; raw.push({ ...carry, sets: [], only: 1 }); continue; }
    const name = part.slice(0, i).replace(/\s(на|по|x|х)\s*$/, '').trim();
    if (name.length >= 2) carry = { name, ex: findEx(name) };
    const ex = carry ? carry.ex : lastEx;
    raw.push({ name: carry ? carry.name : (lastEx ? exName(lastEx) : ''), ex, sets: parseNums(part.slice(i), (EX[ex]?.bw || 0) > 0) });
    if (ex) lastEx = ex;
  }
  const out = [];
  for (const x of raw) {
    const p = out[out.length - 1];
    if (p && p.name == x.name && p.ex == x.ex) { p.sets.push(...x.sets); continue; }
    if (x.only && x.ex) { out.push({ name: x.name, ex: x.ex, sets: [] }); continue; }
    out.push({ name: x.name, ex: x.ex, sets: x.sets });
  }
  return out.filter((x, k) => x.sets.length || !(x.ex && out[k + 1]?.ex == x.ex));
}
// подсказки, если название не узнали: по мышце из текста («задний бицепс» → бицепс бедра)
const MW = [[/бицепс бедра|задн[а-я]* бицепс|задн[а-я]* поверхн|бицепс ног/, 'hams'], [/трицепс/, 'triceps'], [/бицепс/, 'biceps'], [/груд/, 'chest'], [/широч|спин/, 'lats'], [/дельт|плеч/, 'delt_m'], [/квадр|передн[а-я]* поверхн/, 'quads'], [/ягод/, 'glutes'], [/икр|голен/, 'calves'], [/пресс/, 'abs'], [/предплеч/, 'forearm'], [/трапец/, 'traps'], [/ног/, 'quads']];
function sugFor(q) {
  q = norm(q);
  const L = searchEx(q.replace(/\d.*$/, '')).slice(0, 4).map(e => e.id);
  if (L.length) return L;
  const hit = MW.find(([re]) => re.test(q)); if (!hit) return [];
  const iso = /разгиб|сгиб|свед|развод|подъ[её]м|махи/.test(q);
  return searchEx('', hit[1]).sort((a, b) => (iso ? (a.kind == 'isolation' ? -1 : 0) - (b.kind == 'isolation' ? -1 : 0) : 0)).slice(0, 4).map(e => e.id);
}
// тренировочный день начинается в 04:00, чтобы ночная тренировка не делилась на два дня
function wDay(t) { const d = new Date(new Date(t).getTime() - 4 * 3600e3); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function sameDayDup(ws) { const seen = new Set(); for (const w of ws) { const k = wDay(w.started_at); if (seen.has(k)) return true; seen.add(k); } return false; }
// для старого окна «Тренировка текстом»
function localParse(txt) { const r = parseLog(txt, null); return r.every(x => x.sets.length) ? r : []; }

// записать разобранное в текущую тренировку
function logToWorkout(items) {
  if (!S.w) S.w = { id: uuid(), started_at: new Date().toISOString(), name: 'Свободная тренировка', items: [], log: [] };
  S.w.log = S.w.log || [];
  const undo = [], done = [], now = Date.now();
  items.forEach((x, k) => {
    let i = S.w.items.findIndex(it => it.ex == x.ex), created = false;
    if (i < 0) { S.w.items.push({ ex: x.ex, sets: [], sg: suggest(x.ex) }); i = S.w.items.length - 1; created = true; }
    const it = S.w.items[i], from = it.sets.length;
    // пустые незаполненные подходы из программы заполняем первыми
    let fill = it.sets.findIndex(st => !st.done);
    x.sets.forEach((st, j) => {
      const row = { w: st.w, reps: st.reps, done: true, kind: 'work', at: new Date(now - (x.sets.length - 1 - j) * 1000).toISOString() };
      if (fill >= 0 && fill < it.sets.length && !it.sets[fill].done) { it.sets[fill] = row; fill = it.sets.findIndex(s2 => !s2.done); }
      else it.sets.push(row);
    });
    undo.push({ ex: x.ex, created, before: from, snap: JSON.parse(JSON.stringify(it.sets)) });
    const pr = S.recs[x.ex], best = Math.max(...x.sets.map(st => e1rm((+st.w || 0) + (EX[x.ex]?.bw || 0) * bw(), st.reps)));
    done.push(`✓ ${exName(x.ex)}: ${x.sets.map(st => (st.w ? nf(st.w, 1) + '×' : '') + st.reps).join(', ')}${pr && best > pr.e1rm + 0.05 ? ' - рекорд!' : ''}`);
  });
  return { undo, text: done.join('\n') };
}
// ---------- добавление еды ----------
function addFoodSheet(meal, mode) {
  S.fMeal = meal;
  const recent = [...new Map(S.food.slice().reverse().map(f => [f.name, f])).values()].slice(0, 8);
  sheet(`<div class="row"><h2 class="sp">${(mealsList().find(m => m[0] == meal) || MEALS.find(m => m[0] == meal))[1]}</h2></div>
    <div class="chips" style="margin:10px 0">${[['s', 'Поиск'], ['photo', 'Фото'], ['bar', 'Штрихкод'], ['text', 'Словами'], ['man', 'Вручную']].map(([k, n]) => `<button class="chip ${(mode || 's') == k ? 'on' : ''}" data-a="fMode" data-k="${k}">${n}</button>`).join('')}</div>
    <div id="fbox"></div>`);
  S.fRecent = recent; fMode(mode || 's');
}
function fMode(k) {
  document.querySelectorAll('.sheet .chips .chip').forEach(c => c.classList.toggle('on', c.dataset.k == k));
  const b = $('#fbox');
  if (k == 's') { b.innerHTML = `<input class="in" id="fq" placeholder="Курица, плов, творог..." data-in="fq"><div id="fl" style="margin-top:6px"></div>`; fList(); setTimeout(() => $('#fq')?.focus(), 250); }
  if (k == 'photo') b.innerHTML = `<label class="b v w" style="height:120px;flex-direction:column">${IC.cam}<span>Сфотографировать тарелку или этикетку</span><input type="file" accept="image/*" capture="environment" class="hide" data-in="fphoto"></label><input class="in" id="fhint" placeholder="Подсказка: например «плов, большая порция»" style="margin-top:10px"><div id="fres"></div>`;
  if (k == 'bar') b.innerHTML = barHtml();
  if (k == 'text') b.innerHTML = `<textarea class="in" id="ftx" rows="3" placeholder="200 г курицы, тарелка риса и салат"></textarea><button class="b v w" style="margin-top:10px" data-a="fText">Посчитать</button><div id="fres"></div>`;
  if (k == 'man') b.innerHTML = `<input class="in" id="mn" placeholder="Название"><div class="grid2"><div><label class="l">Ккал</label><input class="in" id="mk" inputmode="decimal"></div><div><label class="l">Белок, г</label><input class="in" id="mp" inputmode="decimal"></div><div><label class="l">Жиры, г</label><input class="in" id="mf" inputmode="decimal"></div><div><label class="l">Углеводы, г</label><input class="in" id="mc" inputmode="decimal"></div><div><label class="l">из них сахар, г</label><input class="in" id="ms" inputmode="decimal"></div></div><button class="b p w" style="margin-top:12px" data-a="fMan">Добавить</button>`;
}
A.fMode = el => fMode(el.dataset.k);
A.fTime = el => {
  const f = S.food.find(x => x.id == el.dataset.k); if (!f) return;
  const t = new Date(f.at || Date.now()), hm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  sheet(`<h2>Когда съел?</h2><div class="mu sm" style="margin:6px 0 10px">${esc(f.name)}. От времени зависит, пойдёт сахар в мышцы или в кровь.</div><input class="in" type="time" id="ftm" value="${hm}" style="font-size:22px;text-align:center">
    <div class="chips" style="margin-top:10px">${[['-30 мин', -30], ['-1 ч', -60], ['-2 ч', -120], ['-3 ч', -180]].map(([n, m]) => `<button class="chip" data-a="fTimeQ" data-m="${m}">${n}</button>`).join('')}</div>
    <button class="b p w" style="margin-top:12px" data-a="fTimeSave" data-k="${f.id}">Сохранить</button>`);
};
A.fTimeQ = el => { const d = new Date(Date.now() + +el.dataset.m * 6e4); $('#ftm').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
A.fTimeSave = async el => {
  const f = S.food.find(x => x.id == el.dataset.k), [h, m] = $('#ftm').value.split(':').map(Number); if (isNaN(h)) return;
  const d = new Date(f.d + 'T00:00:00'); d.setHours(h, m, 0, 0); const at = d.toISOString();
  try { if (!DEMO) { const { error } = await sb.from('fit_food_log').update({ at }).eq('id', f.id); if (error) throw error; } f.at = at; closeSheet(true); render(); toast('Время обновлено'); } catch (e) { toast(e.message, 1); }
};
function fList() {
  const q = ($('#fq')?.value || '').trim().toLowerCase();
  let L;
  if (!q) L = S.fRecent.map(f => ({ rec: f }));
  else L = searchFood(q).map(f => ({ f }));
  $('#fl').innerHTML = (!q && L.length ? '<div class="xs mu" style="margin:6px 0">Недавние</div>' : '') + (L.map(x => x.f ? `<div class="li" data-a="fPick" data-k="${x.f.id}"><div class="sp"><b>${esc(x.f.ru)}</b><div class="xs mu">на 100 г: ${x.f.k} ккал · Б ${x.f.p} · Ж ${x.f.f} · У ${x.f.c}${x.f.gi ? ` · ГИ ${x.f.gi}` : ''}${x.f.src == 'usda' ? ' · USDA' : ''}</div></div>${IC.plus}</div>`
    : `<div class="li" data-a="fRe" data-k="${esc(x.rec.id)}"><div class="sp"><b>${esc(x.rec.name)}</b><div class="xs mu">${nf(x.rec.g)} г · ${nf(x.rec.kcal)} ккал</div></div>${IC.plus}</div>`).join('') || (q ? '<div class="empty sm">Нет в базе. Попробуй «Словами» или «Фото» - посчитает ИИ</div>' : '<div class="mu sm">Начни вводить название</div>')) + (q && L.some(x => x.f?.src == 'usda') ? '<div class="xs mu" style="margin:10px 0 4px;opacity:.7">USDA FoodData Central, перевод Begemotik-data (ODbL 1.0)</div>' : '');
}
A.fPick = el => {
  const f = FOODS.find(x => x.id == el.dataset.k);
  $('#fbox').innerHTML = `<h3>${esc(f.ru)}</h3><div class="xs mu" style="margin:4px 0 10px">${f.k} ккал · Б ${f.p} · Ж ${f.f} · У ${f.c} на 100 г</div>
    <label class="l">Сколько грамм</label><div class="row"><input class="in" id="fg" inputmode="decimal" value="${f.pg || 100}" data-in="fg" data-k="${f.id}"><button class="b s" data-a="fPortion" data-v="${f.pg}">${esc(f.pn || 'порция')} (${f.pg} г)</button></div>
    <div class="hint" id="fcalc" style="margin-top:10px"></div><button class="b p w" style="margin-top:10px" data-a="fAdd" data-k="${f.id}">Добавить</button>`;
  fCalc(f.id);
};
A.fPortion = el => { $('#fg').value = el.dataset.v; fCalc($('#fg').dataset.k); };
function fCalc(id) { const f = FOODS.find(x => x.id == id), g = +$('#fg').value.replace(',', '.') || 0; $('#fcalc').textContent = `${nf(f.k * g / 100)} ккал · Б ${nf(f.p * g / 100, 1)} · Ж ${nf(f.f * g / 100, 1)} · У ${nf(f.c * g / 100, 1)} · сахар ${nf((f.s || 0) * g / 100, 1)} г${f.gi ? ` · ГИ ${f.gi} (${f.gi >= 70 ? 'высокий' : f.gi >= 55 ? 'средний' : 'низкий'})` : ''}`; }
A.fAdd = async el => { const f = FOODS.find(x => x.id == el.dataset.k), g = +$('#fg').value.replace(',', '.') || 0; if (!g) return; await addRows([{ name: f.ru, g, kcal: r1(f.k * g / 100), p: r1(f.p * g / 100), f: r1(f.f * g / 100), c: r1(f.c * g / 100), s: r1((f.s || 0) * g / 100), gi: f.gi || 0, src: 'base', food_id: f.id }]); };
A.fRe = async el => { const f = S.food.find(x => x.id == el.dataset.k); await addRows([{ name: f.name, g: f.g, kcal: f.kcal, p: f.p, f: f.f, c: f.c, s: f.s || 0, gi: f.gi || 0, src: 'repeat', food_id: f.food_id }]); };
A.fMan = async () => { const n = $('#mn').value.trim(), k = +$('#mk').value.replace(',', '.'); if (!n || !k) return toast('Название и калории', 1); await addRows([{ name: n, g: 0, kcal: k, p: +$('#mp').value.replace(',', '.') || 0, f: +$('#mf').value.replace(',', '.') || 0, c: +$('#mc').value.replace(',', '.') || 0, s: +$('#ms').value.replace(',', '.') || 0, gi: 0, src: 'manual' }]); };
A.fText = async el => { const t = $('#ftx').value.trim(); if (t.length < 3) return; el.disabled = true; el.textContent = 'Считаю...'; try { aiFoodResult(await DB.kbju({ text: t })); } catch (e) { toast(e.message, 1); } el.disabled = false; el.textContent = 'Посчитать'; };
const HARAM = /свинин|бекон|ветчин|сало\b|вин[оа]\b|пиво|коньяк|водк|ликёр|ликер|ром\b|желатин|кармин|e120|e441|e542/i;
function aiFoodResult(r, photo) {
  if (!r?.food) { $('#fres').innerHTML = '<div class="empty">Не вижу тут еды. Попробуй сфотографировать ближе и при свете</div>'; return; }
  S.fAi = r.items;
  const warn = P().halal && r.items.some(i => HARAM.test(i.name)), cf = { high: 'высокая', mid: 'средняя', low: 'низкая' }[r.conf] || 'средняя';
  $('#fres').innerHTML = `<div class="enter-r"><h3 style="margin-top:4px">${esc(r.title || 'Что нашёл')}</h3>${r.descr ? `<div class="xs mu">${esc(r.descr)}</div>` : ''}
    ${photo ? '' : `<div class="big" style="font-size:34px;margin-top:8px" data-cnt="${r.tot?.kcal || 0}" data-post=" ккал">0</div>`}
    <div id="faT"></div>
    ${warn ? '<div class="hint dn">В составе может быть не халяль - проверь.</div>' : ''}
    ${r.items.map((i, k) => `<div class="fi"><input type="checkbox" checked id="fa${k}" data-in="faChk"><div class="sp">${esc(i.name)}${i.fid ? '<span class="fdb" title="' + esc(i.db || '') + '">база</span>' : '<span class="fdb ai">≈ ИИ</span>'}<div class="xs mu" id="fak${k}"></div></div><input class="in" style="width:76px;height:38px;text-align:center" inputmode="numeric" id="fag${k}" value="${i.g}" data-in="fag"><span class="xs mu">г</span></div>`).join('')}
    <div class="xs mu" style="margin-top:8px">Точность оценки: ${cf}${r.matched ? ` · ${r.matched} из ${r.items.length} сверено с базой` : ''}${r.grams2 ? ' · граммы оценены дважды' : ''}. Поправь граммы, если знаешь точнее.</div>
    ${r.note ? `<div class="xs mu" style="margin-top:4px">${esc(r.note)}</div>` : ''}
    ${photo && S.fImg ? `<div class="row" style="margin-top:10px"><input class="in sp" id="fhint2" placeholder="Что не так? «это говядина, не курица»"><button class="b s" data-a="fRedo">Пересчитать</button></div>` : ''}
    <button class="b p w" style="margin-top:12px" data-a="fAiAdd">Добавить отмеченное</button></div>`;
  aiTotals(); countUp($('#fres'));
}
A.fAiAdd = async () => { const rows = []; S.fAi.forEach((i, k) => { if (!$('#fa' + k).checked) return; const g = +$('#fag' + k).value.replace(',', '.') || i.g, m = i.g ? g / i.g : 1; const sg = i.s != null ? { s: r1(i.s * m), gi: i.gi || 0 } : guessSG(i.name, i.c * m, g); rows.push({ name: i.name, g, kcal: r1(i.kcal * m), p: r1(i.p * m), f: r1(i.f * m), c: r1(i.c * m), s: sg.s, gi: sg.gi, src: 'ai', food_id: i.fid || null }); }); if (rows.length) await addRows(rows); };
async function addRows(rows) { try { await DB.addFood(rows.map(r => ({ ...r, gi: (+r.c || 0) < 1 ? 0 : r.gi, meal: S.fMeal }))); closeSheet(true); render(); toast('Добавлено'); vib(15); } catch (e) { toast(e.message, 1); } }
async function photoToData(file) {
  const img = await createImageBitmap(file); const k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// ---------- фото-подсчёт: размытое фото, луч сканера, проценты до 100 ----------
function scanHtml(url) {
  return `<div class="scan" id="scan"><img src="${url}" alt=""><div class="sg"></div><div class="sl"></div>
    <div class="sc"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="#ffffff22"/><circle id="scr" cx="60" cy="60" r="52" stroke="var(--gold)" stroke-dasharray="327" stroke-dashoffset="327"/></svg><div class="pc" id="scp">0%</div><div class="st" id="scs">Ищу продукты на фото</div></div>
    <div class="tot" id="sctot"></div></div>`;
}
function scanRun() {
  const STEPS = [[0, 'Ищу продукты на фото'], [22, 'Оцениваю порции по тарелке'], [45, 'Перепроверяю граммы'], [62, 'Сверяю с базой продуктов'], [82, 'Считаю калории и БЖУ']];
  const t0 = performance.now(); let p = 0, stop = false, last = '';
  const draw = v => { const r = $('#scr'), t = $('#scp'), s = $('#scs'); if (!r) return; r.style.strokeDashoffset = 327 * (1 - v / 100); t.textContent = Math.floor(v) + '%'; const st = STEPS.filter(x => v >= x[0]).pop()[1]; if (st != last) { last = st; s.textContent = st; vib(6); } };
  const tick = () => { if (stop) return; const sec = (performance.now() - t0) / 1000; p = 96 * (1 - Math.exp(-sec / 7)); draw(p); requestAnimationFrame(tick); };
  tick();
  return {
    finish: ok => new Promise(res => {
      stop = true; const a = p, t1 = performance.now();
      const go = () => { const k = Math.min(1, (performance.now() - t1) / 450); draw(a + (100 - a) * (1 - Math.pow(1 - k, 3))); if (k < 1) return requestAnimationFrame(go); if (ok) { $('#scs') && ($('#scs').textContent = 'Готово'); vib([12, 40, 20]); } setTimeout(() => { $('#scan')?.classList.add('done'); res(); }, 250); };
      go();
    }),
    fail() { stop = true; $('#scan')?.classList.add('done'); }
  };
}
// пересчёт итога при правке граммов
function aiTotals() {
  if (!S.fAi) return;
  let t = { kcal: 0, p: 0, f: 0, c: 0 };
  S.fAi.forEach((i, k) => { const cb = $('#fa' + k); if (!cb?.checked) return; const g = +($('#fag' + k)?.value || '').replace(',', '.') || 0, m = i.g ? g / i.g : 1; t.kcal += i.kcal * m; t.p += i.p * m; t.f += i.f * m; t.c += i.c * m; const kc = $('#fak' + k); if (kc) kc.textContent = nf(i.kcal * m) + ' ккал · Б ' + nf(i.p * m, 1) + ' · Ж ' + nf(i.f * m, 1) + ' · У ' + nf(i.c * m, 1); });
  const box = $('#faT'); if (box) box.innerHTML = aiMac(t);
  const tot = $('#sctot'); if (tot) tot.innerHTML = `<b>${nf(t.kcal)}</b> <span>ккал</span>`;
}
function aiMac(t) {
  const sum = t.p * 4 + t.f * 9 + t.c * 4 || 1;
  return `<div class="mac"><div style="color:#ff8a7a"><b>${nf(t.p, 1)}</b><span>белки, г</span><i style="width:${Math.round(t.p * 400 / sum)}%"></i></div><div style="color:#ffcf6a"><b>${nf(t.f, 1)}</b><span>жиры, г</span><i style="width:${Math.round(t.f * 900 / sum)}%"></i></div><div style="color:#8ec7ff"><b>${nf(t.c, 1)}</b><span>углеводы, г</span><i style="width:${Math.round(t.c * 400 / sum)}%"></i></div></div>`;
}
A.fRedo = async el => {
  const h = $('#fhint2')?.value.trim(); if (!S.fImg || !h) return toast('Напиши, что поправить', 1);
  $('#fbox').innerHTML = scanHtml(S.fUrl) + '<div id="fres"></div>';
  const sc = scanRun();
  try { const r = await DB.kbju({ image: S.fImg, hint: h }); await sc.finish(r?.food); aiFoodResult(r, true); } catch (er) { sc.fail(); toast(er.message, 1); }
};

// ---------- редактор программы ----------
function editProg(p) {
  S.ep = p;
  const draw = () => {
    const sh = $('#sh'); if (!sh) return;
    sh.innerHTML = `<div class="grab"></div><h2>Программа</h2><input class="in" style="margin:10px 0" value="${esc(p.name)}" data-in="epName">
    ${p.days.map((d, i) => `<div class="card" style="padding:12px"><div class="row"><input class="in" style="height:40px" value="${esc(d.name)}" data-in="epDay" data-i="${i}"><button class="ib" data-a="epDelDay" data-i="${i}">${IC.x}</button></div>
      ${d.items.map((it, j) => `<div class="row" style="margin-top:8px"><div class="sp sm"><b>${esc(exName(it.ex))}</b></div><input class="in" style="width:46px;height:38px;text-align:center;padding:0" inputmode="numeric" value="${it.sets}" data-in="epIt" data-i="${i}" data-j="${j}" data-f="sets" title="подходы"><span class="xs mu">×</span><input class="in" style="width:62px;height:38px;text-align:center;padding:0" value="${it.rmin}-${it.rmax}" data-in="epIt" data-i="${i}" data-j="${j}" data-f="rr"><input class="in" style="width:58px;height:38px;text-align:center;padding:0" inputmode="decimal" placeholder="кг" value="${it.w || ''}" data-in="epIt" data-i="${i}" data-j="${j}" data-f="w"><button class="ib" style="width:30px;height:30px" data-a="epDelIt" data-i="${i}" data-j="${j}">${IC.x}</button></div>`).join('')}
      <button class="b s" style="margin-top:8px" data-a="epAddIt" data-i="${i}">${IC.plus} Упражнение</button></div>`).join('')}
    <button class="b w" data-a="epAddDay">${IC.plus} День</button>
    <div class="xs mu" style="margin:8px 0">Подходы × диапазон повторов × рабочий вес. Вес обновится сам после каждой тренировки.</div>
    <div class="grid2"><button class="b" style="color:var(--red)" data-a="epDel">${p.id ? 'Удалить' : 'Отмена'}</button><button class="b p" data-a="epSave">Сохранить</button></div>`;
  };
  S.epDraw = draw;
  sheet(''); draw();
}
A.epAddDay = () => { S.ep.days.push({ name: 'День ' + (S.ep.days.length + 1), items: [] }); S.epDraw(); };
A.epDelDay = el => { S.ep.days.splice(+el.dataset.i, 1); S.epDraw(); };
A.epDelIt = el => { S.ep.days[+el.dataset.i].items.splice(+el.dataset.j, 1); S.epDraw(); };
A.epAddIt = el => { const i = +el.dataset.i, p = S.ep; pickEx(ex => { const [a, b] = repRange(ex); p.days[i].items.push({ ex, sets: 3, rmin: a, rmax: b }); editProg(p); }); };
A.epSave = async el => { el.disabled = true; try { await DB.saveProg(S.ep); closeSheet(true); render(); toast('Программа сохранена'); } catch (e) { toast(e.message, 1); el.disabled = false; } };
A.epDel = async () => { if (S.ep.id) { S.ep.archived = true; await DB.saveProg(S.ep).catch(e => toast(e.message, 1)); } closeSheet(true); render(); };

// ---------- отдых между подходами ----------
let restTick = 0, actx = null;
function startRest(sec) {
  if (window.Notification && Notification.permission == 'default' && !LS.get('askedN', 0)) { LS.set('askedN', 1); Notification.requestPermission().catch(() => { }); }
  S.rest = { end: Date.now() + sec * 1000, total: sec };
  let el = $('#rest'); if (!el) { el = document.createElement('div'); el.id = 'rest'; el.className = 'rest'; document.body.appendChild(el); }
  el.innerHTML = `<b id="rt"></b><div class="sp"><div class="xs mu">Отдых</div><div class="bar gold" style="margin-top:4px"><i id="rb"></i></div></div><button class="b s" data-a="restAdd">+30</button><button class="b s" data-a="restStop">Хватит</button>`;
  clearInterval(restTick); restTick = setInterval(restUpd, 250); restUpd();
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { }
}
function restUpd() {
  if (!S.rest) return;
  const left = Math.max(0, S.rest.end - Date.now());
  const rt = $('#rt'), rb = $('#rb'); if (rt) rt.textContent = `${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`; if (rb) rb.style.width = (100 - left / (S.rest.total * 1000) * 100) + '%';
  if (left <= 0) { beep(); vib([200, 100, 200]); stopRest(); toast('Отдых закончен - следующий подход!'); if (document.hidden && window.SHApp) { try { SHApp.notify('Отдых закончен', 'Следующий подход!'); } catch { } } else if (document.hidden && window.Notification?.permission == 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Отдых закончен', { body: 'Следующий подход!', tag: 'fit-rest', icon: 'icon-192.png', vibrate: [200, 100, 200] })).catch(() => { }); }
}
function beep() { try { if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.6); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.6); } catch { } }
function stopRest() { S.rest = null; clearInterval(restTick); $('#rest')?.remove(); }
A.restAdd = () => { if (S.rest) { S.rest.end += 30000; S.rest.total += 30; } };
A.restStop = () => stopRest();

// ---------- итог тренировки ----------
function showResult(res, nsets) {
  if (!res) { S.tab = 'train'; render(); return; }
  const ups = (res.muscles || []).filter(m => m.lv > m.lv0), heroUp = res.hero > res.hero0;
  S.flashAfter = (res.muscles || []).slice(0, 8).map(m => m.m);
  S.tab = 'hero'; render();
  const newSkins = skinsCheck();
  if (heroUp) reward('level', `${res.hero}`, 'Новый уровень героя', 'Тело стало сильнее - посмотри, как выросли мышцы');
  else if ((res.prs || []).length) reward('pr', '★', 'Личный рекорд', res.prs.map(p => `${exName(p.ex)}: ${nf(p.w, 1)}×${p.reps}`).slice(0, 2).join(' · '));
  else if (ups.length) reward('level', `${ups[0].lv}`, `${MN[ups[0].m]}: новый уровень`, ups.length > 1 ? `и ещё ${ups.length - 1} ${plural(ups.length - 1, 'мышца', 'мышцы', 'мышц')}` : 'Продолжай в том же духе');
  if (newSkins.length) setTimeout(() => reward('skin', '◆', `Новый облик: ${SKIN_INFO[newSkins[0]].n}`, 'Надень его в «Облик героя»'), heroUp || ups.length || (res.prs || []).length ? 2600 : 0);
  sheet(`<div style="text-align:center"><div class="xs mu">${res.day ? 'Добавлено к тренировке дня' : 'Тренировка завершена'} · ${nsets} подходов</div><div class="big pop" style="font-size:52px;margin:6px 0" data-cnt="${res.xp}" data-pre="+" data-post=" XP">+0 XP</div>
    ${heroUp ? `<div class="lvup pop" style="font-size:16px">ГЕРОЙ ДОСТИГ ${res.hero} УРОВНЯ</div>` : ''}</div>
    ${res.tips ? `<div class="hint dn" style="white-space:pre-line;margin-bottom:10px">${esc(res.tips)}</div>` : ''}
    ${ups.length ? `<div class="card" style="border-color:#d6c3a055"><h3>Новый уровень</h3>${ups.map(m => `<div class="res-m"><span class="dot" style="background:${lvColor(m.lv)[1]}"></span><span class="sp">${MN[m.m]}</span><span class="lvup">${m.lv0} → ${m.lv}</span></div>`).join('')}</div>` : ''}
    ${(res.prs || []).length ? `<div class="card"><h3>Личные рекорды</h3>${res.prs.map(p => `<div class="res-m"><span class="sp">${esc(exName(p.ex))}</span><b>${nf(p.w, 1)}×${p.reps}</b><span class="xs mu">≈${nf(p.e1rm)} кг</span></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Опыт по мышцам</h3>${(res.muscles || []).slice(0, 10).map(m => `<div class="res-m"><span class="sp sm">${MN[m.m]}</span><div class="bar gold" style="width:40%"><i style="width:${Math.min(100, m.gain / Math.max(...res.muscles.map(x => x.gain)) * 100)}%"></i></div><b class="sm" style="width:46px;text-align:right">+${nf(m.gain)}</b></div>`).join('')}</div>
    <div class="grid2"><button class="b" data-a="storyRes">${IC.share} Сторис</button><button class="b p" data-a="closeSh">Круто!</button></div>`);
  S.lastRes = { res, n: nsets };
  vib([30, 60, 30, 60, 80]);
}

// ---------- карточка героя для сторис ----------
async function shareCard() {
  if (!S.body3d) { S.tab = 'hero'; render(); await new Promise(r => setTimeout(r, 800)); }
  const shot = S.body3d?.shot(); if (!shot) return;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  const g = x.createRadialGradient(540, 700, 50, 540, 900, 1100); g.addColorStop(0, '#26201b'); g.addColorStop(1, '#070606'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  const img = new Image(); img.src = shot; await img.decode();
  const k = Math.min(1000 / img.width, 1250 / img.height), iw = img.width * k, ih = img.height * k; x.drawImage(img, (1080 - iw) / 2, 250, iw, ih);
  await document.fonts.ready;
  const hl = heroLevel(), mi = metalIdx(hl), sp = seasonPts(), me = board('fr').find(z => z.me), d = new Date();
  x.textAlign = 'center'; x.fillStyle = '#9b8f80'; x.font = '700 30px Manrope, sans-serif';
  x.fillText([...'SUPERHERO'].join(' ') + '  ·  ' + t('Сезон').toUpperCase() + ' ' + MON[d.getMonth()].toUpperCase(), 540, 120);
  x.fillStyle = '#ece6dc'; x.font = '700 96px "Cormorant Garamond", serif'; x.fillText(S.prof?.nick || t('Герой'), 540, 1560);
  // металлический жетон уровня
  const mg = x.createLinearGradient(380, 1600, 700, 1680); const MG = [['#6e6b66', '#bdb9b1'], ['#7a4a22', '#d9a06a'], ['#7f8790', '#eef1f4'], ['#9a6d12', '#f6d77f'], ['#3f6b78', '#d4f0f6'], ['#7a1414', '#f06a4a']][mi];
  mg.addColorStop(0, MG[0]); mg.addColorStop(0.45, MG[1]); mg.addColorStop(0.72, MG[0]); mg.addColorStop(1, MG[1]);
  x.fillStyle = mg; x.beginPath(); x.roundRect(360, 1600, 360, 76, 38); x.fill();
  x.fillStyle = '#141210'; x.font = '800 32px Manrope, sans-serif'; x.fillText(`${METAL[mi].toUpperCase()} · ${hl}`, 540, 1650);
  const top = MUSCLES.map(m => [m, S.stats[m]?.level || 1]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  x.fillStyle = '#cfc6b8'; x.font = 'italic 500 42px "Cormorant Garamond", serif'; x.fillText(top.map(([m, l]) => `${MN[m]} ${l}`).join('   ·   '), 540, 1750);
  x.fillStyle = '#d6c3a0'; x.font = '700 32px Manrope, sans-serif'; x.fillText(`${nf(sp.total)} ${t('очков')}  ·  ${t('{p} место из {n} среди друзей', { p: me.pl, n: board('fr').length })}`, 540, 1810);
  x.fillStyle = '#6f665b'; x.font = '600 28px Manrope, sans-serif'; x.fillText('degirmen-navoi.kz/fit', 540, 1880);
  await shareCanvas(c, 'superhero.png', 'Мой герой в Superhero');
}
// поделиться картинкой: в APK - системное окно, в браузере - share или скачивание
async function shareCanvas(c, name, text) {
  if (window.SHApp?.shareImage) { try { SHApp.shareImage(c.toDataURL('image/png'), text || ''); return; } catch (e) { } }
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: text || 'Superhero' }); return; } } catch (e) { if (e.name == 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
}
// ================= СТОРИС 9:16: итог тренировки и недели =================
function storyBase(title) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  const g = x.createRadialGradient(540, 760, 60, 540, 900, 1200); g.addColorStop(0, '#2a221c'); g.addColorStop(0.6, '#120f0d'); g.addColorStop(1, '#050404'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  // тонкая золотая рамка
  x.strokeStyle = '#d6c3a033'; x.lineWidth = 2; x.strokeRect(36, 36, 1008, 1848);
  x.textAlign = 'center'; x.fillStyle = '#9b8f80'; x.font = '700 30px Manrope, sans-serif';
  x.fillText(`S U P E R H E R O   ·   ${title}   ·   ${new Date().toLocaleDateString(LANG == 'ru' ? 'ru-RU' : LANG, { day: 'numeric', month: 'long' }).toUpperCase()}`, 540, 112);
  return { c, x };
}
async function storyHero(x, y0, h) {
  if (!S.body3d) return;
  try { await S.body3d.ready; } catch (e) { }
  const shot = S.body3d.shot(); if (!shot) return;
  const img = new Image(); img.src = shot; await img.decode();
  // обрезаем пустоту вокруг героя по прозрачности
  const t = document.createElement('canvas'), sc = 0.25; t.width = img.width * sc | 0; t.height = img.height * sc | 0; const tx = t.getContext('2d'); tx.drawImage(img, 0, 0, t.width, t.height);
  const D = tx.getImageData(0, 0, t.width, t.height).data; let x0 = t.width, x1 = 0, y1 = 0, yy0 = t.height;
  for (let y = 0; y < t.height; y++) for (let i = 0; i < t.width; i++) if (D[(y * t.width + i) * 4 + 3] > 40) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < yy0) yy0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) { x0 = 0; yy0 = 0; x1 = t.width; y1 = t.height; }
  const sx = x0 / sc, sy = yy0 / sc, sw = (x1 - x0 + 1) / sc, sh = (y1 - yy0 + 1) / sc;
  const k = Math.min(980 / sw, h / sh), iw = sw * k, ih = sh * k; x.drawImage(img, sx, sy, sw, sh, (1080 - iw) / 2, y0 + (h - ih) / 2, iw, ih);
}
function storyStats(x, y, L) {
  const w = 1080 / L.length;
  L.forEach(([v, l], i) => { const cx = w * i + w / 2; x.fillStyle = '#f3ece2'; x.font = '700 64px "Cormorant Garamond", serif'; x.fillText(v, cx, y); x.fillStyle = '#9b8f80'; x.font = '600 26px Manrope, sans-serif'; x.fillText(l, cx, y + 44); });
}
async function storyWorkout(res, nsets) {
  await document.fonts.ready;
  const { c, x } = storyBase('ТРЕНИРОВКА');
  await storyHero(x, 160, 1100);
  const gold = x.createLinearGradient(300, 1290, 780, 1390); gold.addColorStop(0, '#a5772e'); gold.addColorStop(0.5, '#f6dc96'); gold.addColorStop(1, '#a5772e');
  x.fillStyle = gold; x.font = '700 170px "Cormorant Garamond", serif'; x.fillText(`+${nf(res.xp)}`, 540, 1400);
  x.fillStyle = '#cfc6b8'; x.font = '600 32px Manrope, sans-serif'; x.fillText('ОПЫТА', 540, 1450);
  storyStats(x, 1570, [[String(nsets), plural(nsets, 'подход', 'подхода', 'подходов')], [String((res.prs || []).length), 'рекордов'], [String(res.hero || heroLevel()), 'уровень героя']]);
  const top = (res.muscles || []).slice(0, 3).map(m => `${MN[m.m]} +${nf(m.gain)}`).join('   ·   ');
  x.fillStyle = '#d6c3a0'; x.font = 'italic 500 42px "Cormorant Garamond", serif'; if (top) x.fillText(top, 540, 1720);
  if ((res.prs || []).length) { const p = res.prs[0]; x.fillStyle = '#ff9a6a'; x.font = '700 32px Manrope, sans-serif'; x.fillText(`Рекорд: ${exName(p.ex)} ${nf(p.w, 1)}×${p.reps}`, 540, 1780); }
  x.fillStyle = '#6f665b'; x.font = '600 28px Manrope, sans-serif'; x.fillText('degirmen-navoi.kz/fit', 540, 1860);
  await shareCanvas(c, 'superhero-workout.png', 'Моя тренировка в Superhero');
}
async function storyWeek() {
  await document.fonts.ready;
  if (!S.body3d) { S.tab = 'hero'; render(); await new Promise(r => setTimeout(r, 900)); }
  const { c, x } = storyBase('НЕДЕЛЯ');
  await storyHero(x, 160, 1080);
  const wk0 = Date.now() - 7 * 864e5, W = S.works.filter(w => new Date(w.started_at) >= wk0), xp = W.reduce((a, w) => a + (+w.xp || 0), 0);
  const sets = S.sets.filter(s => new Date(s.at) >= wk0 && isEff(s)).length, wk = weekly();
  const gold = x.createLinearGradient(300, 1290, 780, 1390); gold.addColorStop(0, '#a5772e'); gold.addColorStop(0.5, '#f6dc96'); gold.addColorStop(1, '#a5772e');
  x.fillStyle = gold; x.font = '700 150px "Cormorant Garamond", serif'; x.fillText(`${nf(xp)} XP`, 540, 1390);
  x.fillStyle = '#cfc6b8'; x.font = '600 32px Manrope, sans-serif'; x.fillText('ЗА 7 ДНЕЙ', 540, 1440);
  const me = (S.board?.list || []).slice().sort((a, b) => b.wk - a.wk), pl = me.findIndex(z => z.me) + 1;
  storyStats(x, 1560, [[String(W.length), plural(W.length, 'тренировка', 'тренировки', 'тренировок')], [String(sets), 'рабочих подходов'], [pl && me.length > 1 ? `${pl}/${me.length}` : String(heroLevel()), pl && me.length > 1 ? 'место в дуэли' : 'уровень героя']]);
  const top = Object.entries(wk).filter(([m]) => !MINOR.has(m)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, v]) => `${MN[m]} ${nf(v, 0)}`).join('   ·   ');
  x.fillStyle = '#d6c3a0'; x.font = 'italic 500 42px "Cormorant Garamond", serif'; if (top) x.fillText(top + ' подх.', 540, 1710);
  x.fillStyle = '#6f665b'; x.font = '600 28px Manrope, sans-serif'; x.fillText('degirmen-navoi.kz/fit', 540, 1860);
  await shareCanvas(c, 'superhero-week.png', 'Моя неделя в Superhero');
}
A.storyWeek = () => storyWeek().catch(e => toast(e.message, 1));
A.storyRes = () => S.lastRes && storyWorkout(S.lastRes.res, S.lastRes.n).catch(e => toast(e.message, 1));

// ================= ГЕРОЙ В КОМНАТЕ (камера + герой поверх) =================
A.ar = async () => {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Камера недоступна на этом устройстве', 1);
  const el = document.createElement('div'); el.id = 'ar'; el.className = 'ar';
  el.innerHTML = `<video id="arv" autoplay playsinline muted></video><div id="arStage" class="ar-st"></div>
    <div class="ar-top"><button class="ib" data-a="arClose" aria-label="Закрыть">${IC.x}</button><span class="xs">Палец - повернуть, два пальца - размер и сдвиг</span></div>
    <div class="ar-bot"><button class="ar-shot" data-a="arShot" aria-label="Сделать снимок"><i></i></button></div>`;
  document.body.appendChild(el); document.body.classList.add('noscroll');
  try {
    S.arStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    $('#arv').srcObject = S.arStream;
  } catch (e) { A.arClose(); return toast(window.SHApp && !SHApp.shareImage ? 'Обнови приложение Superhero - в новой версии есть камера' : 'Нет доступа к камере', 1); }
  S.body3d?.dispose(); S.body3d = null;
  S.arBody = createBody($('#arStage'), { model: heroModel(), skinId: P().skin || 'atlas', autoRotate: false, noIntro: true, noDisc: true, noAura: true, dist: 7, ty: 1.2, pan: true });
  S.arBody.paint(paintMap()); S.arBody.shape?.(heroShape());
};
A.arClose = () => {
  S.arStream?.getTracks().forEach(t => t.stop()); S.arStream = null;
  S.arBody?.dispose(); S.arBody = null; $('#ar')?.remove(); document.body.classList.remove('noscroll'); render();
};
A.arShot = async () => {
  const v = $('#arv'), cv = $('#arStage canvas'); if (!v || !cv) return;
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  // видео как на экране (обрезка по центру)
  const vw = v.videoWidth || W, vh = v.videoHeight || H, k = Math.max(W / vw, H / vh); x.drawImage(v, (W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k);
  const img = new Image(); img.src = S.arBody.shot(); await img.decode();
  const k2 = Math.max(W / img.width, H / img.height); x.drawImage(img, (W - img.width * k2) / 2, (H - img.height * k2) / 2, img.width * k2, img.height * k2);
  x.fillStyle = '#ffffffcc'; x.font = '700 30px Manrope, sans-serif'; x.textAlign = 'center'; x.fillText('S U P E R H E R O', W / 2, H - 70);
  $('#ar').classList.add('flash'); setTimeout(() => $('#ar')?.classList.remove('flash'), 250); vib(15); sfx('pr');
  await shareCanvas(c, 'superhero-ar.png', 'Мой герой в Superhero');
};


// ---------- тема ----------
function applyTheme() {
  let th = LS.get('theme', 'dark') || 'dark'; if (th == 'auto') th = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const r = document.documentElement; r.classList.add('thx'); r.dataset.theme = th; setTimeout(() => r.classList.remove('thx'), 450);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th == 'light' ? '#f4efe7' : '#0a0908');
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (LS.get('theme') == 'auto') applyTheme(); });
// ---------- касания: волна от пальца, свайп между вкладками ----------
document.addEventListener('pointerdown', e => {
  S.tapX = e.clientX; S.tapT = Date.now();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = e.target.closest('.b,.chip,.stat,.li,.opt'); if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), d = Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), Math.max(e.clientY - r.top, r.bottom - e.clientY)) * 2;
  const w = document.createElement('i'); w.className = 'rpl'; w.style.cssText = `left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px;width:${d}px;height:${d}px`;
  if (getComputedStyle(el).position == 'static') el.style.position = 'relative';
  el.style.overflow = 'hidden'; el.appendChild(w); setTimeout(() => w.remove(), 600);
}, { passive: true });
{
  let sx = null, sy = 0, dx = 0, lock = 0, t0 = 0;
  const app = () => $('#app'), noSwipe = el => el.closest('canvas,input,textarea,select,.stage,.ar,.seg,.chips,.hsc,.wmap,.leaflet-container,[data-noswipe]') || [...(function* () { for (let n = el; n && n != document.body; n = n.parentElement) yield n; })()].some(n => n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX));
  addEventListener('touchstart', e => {
    sx = null; if (e.touches.length != 1 || $('#sh') || $('#ar') || $('#rw') || !S.user && !DEMO || !$('#app').contains(e.target) || noSwipe(e.target)) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; lock = 0; t0 = Date.now();
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (sx == null) return; const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
    if (!lock) { if (Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.4) lock = 1; else if (Math.abs(y) > 10) { sx = null; return; } else return; }
    const i = TABS.findIndex(t => t[0] == S.tab), edge = (x > 0 && i == 0) || (x < 0 && i == TABS.length - 1);
    dx = edge ? x * 0.25 : x; const a = app(); a.style.transition = 'none'; a.style.transform = `translate3d(${dx}px,0,0)`; a.style.opacity = 1 - Math.min(0.35, Math.abs(dx) / innerWidth);
  }, { passive: true });
  addEventListener('touchend', () => {
    if (sx == null || !lock) { sx = null; return; } sx = null;
    const a = app(), i = TABS.findIndex(t => t[0] == S.tab), v = Math.abs(dx) / Math.max(1, Date.now() - t0), go = Math.abs(dx) > innerWidth * 0.28 || v > 0.5 && Math.abs(dx) > 50;
    const j = dx < 0 ? i + 1 : i - 1;
    a.style.transition = 'transform .35s var(--spring),opacity .3s'; a.style.transform = ''; a.style.opacity = '';
    setTimeout(() => { a.style.transition = ''; }, 360);
    if (go && j >= 0 && j < TABS.length) { a.style.transition = ''; A.tab({ dataset: { k: TABS[j][0] } }); }
  });
}

// ---------- события ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const f = A[el.dataset.a]; if (f) f(el, e);
});
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset.in; if (!k) return;
  if (k == 'set') { const s = S.w.items[+el.dataset.i].sets[+el.dataset.j]; const v = el.value.replace(',', '.'); s[el.dataset.f] = v === '' ? null : +v; saveW(); }
  if (k == 'ob') { S.ob.d[el.dataset.k] = el.value; LS.set('ob', S.ob); }
  if (k == 'obc') { S.ob.d.calib = S.ob.d.calib || {}; const c = S.ob.d.calib[el.dataset.k] = S.ob.d.calib[el.dataset.k] || {}; c[el.dataset.f] = el.value.replace(',', '.'); LS.set('ob', S.ob); }
  if (k == 'exq') exList();
  if (k == 'fq') fList();
  if (k == 'fg') fCalc(el.dataset.k);
  if (k == 'fag' || k == 'faChk') aiTotals();
  if (k == 'fbg') barCalc();
  if (k == 'epName') S.ep.name = el.value;
  if (k == 'epDay') S.ep.days[+el.dataset.i].name = el.value;
  if (k == 'epIt') { const it = S.ep.days[+el.dataset.i].items[+el.dataset.j], v = el.value; if (el.dataset.f == 'sets') it.sets = +v || 3; if (el.dataset.f == 'w') it.w = +v.replace(',', '.') || null; if (el.dataset.f == 'rr') { const m = v.match(/(\d+)\D+(\d+)/); if (m) { it.rmin = +m[1]; it.rmax = +m[2]; } } }
});
document.addEventListener('change', async e => {
  if (e.target.dataset.in == 'fbar' && e.target.files[0]) return barPhoto(e.target.files[0]);
  const el = e.target; if (el.dataset.in != 'fphoto' || !el.files[0]) return;
  const file = el.files[0], hint = $('#fhint')?.value || '';
  S.fUrl && URL.revokeObjectURL(S.fUrl); S.fUrl = URL.createObjectURL(file);
  $('#fbox').innerHTML = scanHtml(S.fUrl) + '<div id="fres"></div>';
  const sc = scanRun();
  try {
    S.fImg = await photoToData(file);
    const r = await DB.kbju({ image: S.fImg, hint });
    await sc.finish(r?.food);
    aiFoodResult(r, true);
  } catch (er) { sc.fail(); toast(er.message, 1); }
});
document.addEventListener('keydown', e => { if (e.key == 'Enter' && e.target.dataset.k13) { e.preventDefault(); A[e.target.dataset.k13](e.target); } });
setInterval(() => { const t = $('#wtime'); if (t && S.w) t.textContent = `${Math.floor((Date.now() - new Date(S.w.started_at)) / 6e4)} мин · ${S.w.items.reduce((a, it) => a + it.sets.filter(s => s.done).length, 0)} подходов`; }, 30000);

// ---------- демо-режим ----------
function demoLoad() {
  if (S.prof) return;
  S.user = { id: 'demo' };
  S.admin = new URLSearchParams(location.search).has('admin') || location.hostname != 'degirmen-navoi.kz';
  const DF = new URLSearchParams(location.search).get('demo') == 'f';   // /fit/?demo=f - женское демо
  S.prof = { nick: DF ? 'Демо-героиня' : 'Демо-герой', data: { sex: DF ? 'f' : 'm', by: 2007, height: DF ? 165 : 178, weight: DF ? 58 : 77, tw: DF ? 55 : 72, goal: 'cut', days: 3, exp: 'mid', halal: true, namaz: true, city: 'almaty' }, xp: 0, rank: 0 };
  const now = Date.now(), day = 864e5, plan = [['bench', 80, 8], ['incline_bench', 60, 10], ['lateral_raise', 12, 14], ['pushdown_rope', 30, 12], ['row', 70, 10], ['lat_pulldown', 65, 10], ['barbell_curl', 35, 10], ['squat', 100, 6], ['rdl', 90, 8], ['calf_standing', 80, 12]];
  const days = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9]];
  let k = 0;
  for (let d = 18.6; d >= 0.1; d -= 2.3) {
    const id = uuid(), at = now - d * day, items = days[k % 3]; k++;
    S.works.unshift({ id, started_at: new Date(at).toISOString(), name: ['Верх: жим', 'Спина', 'Ноги'][(k - 1) % 3], xp: 0 });
    items.forEach((i, ii) => { const [ex, w, r] = plan[i], prog = Math.floor((20 - d) / 5) * (EX[ex]?.step || 2.5); for (let s = 0; s < 3; s++) S.sets.push({ workout_id: id, ex, w: w + prog, reps: r - (s == 2 ? 1 : 0), kind: 'work', at: new Date(at + (ii * 3 + s) * 1.6e5).toISOString() }); });
  }
  for (let d = 18; d >= 0; d--) { S.body.push({ d: addDays(dkey(), -d), weight: r1(78.4 - (18 - d) * 0.07 + Math.sin(d) * 0.3) }); }
  ['br', 'lu', 'di'].forEach((m, i) => { const f = FOODS[[60, 120, 200][i] % FOODS.length]; S.food.push({ id: uuid(), d: dkey(), meal: m, name: f.ru, g: f.pg, kcal: r1(f.k * f.pg / 100), p: r1(f.p * f.pg / 100), f: r1(f.f * f.pg / 100), c: r1(f.c * f.pg / 100), s: r1((f.s || 0) * f.pg / 100), gi: f.gi || 0, at: new Date(Date.now() - (3 - i) * 3 * 36e5).toISOString() }); });
  demoCalc();
}
function demoCalc() {
  const acc = {}, best = {}; let bonus = 0;
  const ws = [...S.works].sort((a, b) => a.started_at < b.started_at ? -1 : 1);
  for (const w of ws) {
    const cnt = {}; let wxp = 0, ne = 0;
    for (const s of S.sets.filter(x => x.workout_id == w.id)) {
      const ex = EX[s.ex]; if (!ex) continue;
      const ew = +s.w + ex.bw * bw(), e1 = e1rm(ew, s.reps); s.e1rm = e1;
      if (isEff(s)) { ne++; const pb = best[s.ex] || 0, f = !pb ? 1 : ew / pb >= 0.75 ? 1.2 : ew / pb >= 0.6 ? 1 : 0.8; for (const k in ex.m) { if ((cnt[k] || 0) < 10) { acc[k] = (acc[k] || 0) + 10 * ex.m[k] * f; cnt[k] = (cnt[k] || 0) + 1; wxp += 10 * ex.m[k] * f; } } }
      if (e1 > (best[s.ex] || 0)) { if (best[s.ex]) { bonus += 50; wxp += 50; } best[s.ex] = e1; S.recs[s.ex] = { ex: s.ex, e1rm: r1(e1), w: s.w, reps: s.reps, at: s.at }; }
    }
    if (ne >= 3) { bonus += 30; wxp += 30; }
    w.xp = Math.round(wxp);
  }
  // в демо даём герою стартовые уровни, чтобы цвета было видно
  const base = { chest: 3600, delt_f: 2400, delt_m: 1300, triceps: 1900, biceps: 1700, lats: 2600, midback: 1900, quads: 3600, glutes: 3400, hams: 1500, abs: 900, calves: 600, traps: 1500, lowback: 1600, forearm: 700, delt_r: 500 };
  let tot = bonus;
  for (const m of MUSCLES) { const x = (acc[m] || 0) + (base[m] || 150); tot += x; S.stats[m] = { muscle: m, xp: r1(x), level: lvlOf(x) }; }
  S.prof.xp = tot;
  let rk = 0, n = 0; for (const e of CALIB) if (best[e]) { const r = stdRatio(e, best[e] / bw()); if (r != null) { rk += r; n++; } } S.prof.rank = n ? rk / n : 0;
}
function demoSave(w) {
  const before = Object.fromEntries(MUSCLES.map(m => [m, { ...S.stats[m] }])), h0 = heroLevel(), r0 = { ...S.recs };
  S.works.unshift({ id: w.id, started_at: w.started_at, name: w.name, xp: 0 });
  S.sets.push(...w.sets.map(s => ({ ...s, workout_id: w.id })));
  demoCalc();
  const muscles = MUSCLES.map(m => ({ m, gain: r1(S.stats[m].xp - before[m].xp), lv0: before[m].level, lv: S.stats[m].level, xp: S.stats[m].xp })).filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain);
  const prs = Object.values(S.recs).filter(r => r0[r.ex] && r.e1rm > r0[r.ex].e1rm);
  const res = { xp: S.works[0].xp, muscles, prs, hero0: h0, hero: heroLevel() };
  S.works[0].summary = res; return res;
}


// ---------- НАМАЗ И РАМАДАН ----------
// Время считается на телефоне по методу ДУМК (фаджр 15°, иша 15°, аср по ханафитскому мазхабу)
const PR5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const hm = d => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' });
const nmzOn = () => !!P().namaz;
function ptDay(k = dkey()) { const c = CITIES[P().city || 'almaty'] || CITIES.almaty; return prayerTimes(new Date(k + 'T12:00:00'), c[1], c[2], 5); }
function nextPrayer(now = Date.now()) {
  for (const k of [dkey(), addDays(dkey(), 1)]) { const t = ptDay(k); for (const p of PR5) if (+t[p] > now - 20 * 6e4) return { p, t: t[p], live: +t[p] <= now }; }
  return null;
}
// идёт ли время намаза: за 10 минут до и 20 минут после начала
function prayerNow(now = Date.now()) { const n = nextPrayer(now); return n && +n.t - 10 * 6e4 <= now && now <= +n.t + 20 * 6e4 ? n : null; }
// лучшее окно для зала сегодня: самый длинный промежуток между намазами, не короче часа
function trainWindow(now = Date.now()) {
  if (fasting()) { const m = +ptDay().maghrib, a = m - 75 * 6e4, b = m - 10 * 6e4; if (now < b) return { a: Math.max(now, a), b, iftar: 1 }; const a2 = m + 90 * 6e4, b2 = +ptDay().isha - 10 * 6e4; if (now < b2 && b2 - Math.max(now, a2) >= 40 * 6e4) return { a: Math.max(now, a2), b: b2 }; }
  const t = ptDay(), pts = [+t.sunrise + 20 * 6e4, ...PR5.slice(1).map(p => +t[p]), new Date(dkey() + 'T23:00:00+05:00').getTime()];
  let best = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = Math.max(now, i == 0 ? pts[i] : pts[i] + 20 * 6e4), b = pts[i + 1] - 10 * 6e4;
    if (b - a >= 60 * 6e4 && (!best || b - a > best.b - best.a)) best = { a, b };
    if (best && i >= 0 && now < pts[i + 1] && b - a >= 75 * 6e4) break; // ближайшее хорошее окно важнее самого длинного
  }
  return best;
}
const inMin = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} ${t('мин')}` : `${Math.floor(m / 60)} ${t('ч')} ${m % 60 ? m % 60 + ' ' + t('мин') : ''}`.trim(); };
function namazLine() {
  if (!nmzOn()) return '';
  const n = nextPrayer(); if (!n) return '';
  const w = trainWindow();
  return `<div class="nmz" data-a="namaz"><span class="cr">☾</span><div class="sp">${n.live ? t('Сейчас {p}, с {t}', { p: PRAYER_NAMES[n.p], t: hm(n.t) }) : t('{p} в {t} · через {d}', { p: PRAYER_NAMES[n.p], t: hm(n.t), d: inMin(+n.t - Date.now()) })}${w ? `<div class="xs mu">${t('Окно для зала: {a}-{b}', { a: hm(new Date(w.a)), b: hm(new Date(w.b)) })}</div>` : ''}</div>${IC.fwd}</div>`;
}
function ramadanInfo() {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' });
    const part = d => Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
    const now = new Date(), p = part(now);
    if (+p.month == 9) return { now: true, day: +p.day };
    for (let i = 1; i < 400; i++) { const d = new Date(Date.now() + i * 864e5); if (+part(d).month == 9) return { now: false, in: i, start: d }; }
  } catch { }
  return null;
}
function namazSheet() {
  const t = ptDay(), c = CITIES[P().city || 'almaty'] || CITIES.almaty, n = nextPrayer(), rm = ramadanInfo(), w = trainWindow();
  sheet(`<h2>Время намаза</h2><div class="xs mu" style="margin:4px 0 12px">${c[0]} · сегодня · по методу ДУМК</div>
    ${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(p => `<div class="li pt ${n && n.p == p ? 'on' : ''}"><div class="sp">${PRAYER_NAMES[p]}${p == 'fajr' && P().ramadan ? ' <span class="xs mu">· конец сухура</span>' : p == 'maghrib' && P().ramadan ? ' <span class="xs mu">· ифтар</span>' : ''}</div><b>${hm(t[p])}</b></div>`).join('')}
    ${w ? `<div class="hint up" style="margin-top:12px">Лучшее окно для тренировки сегодня: ${hm(new Date(w.a))}-${hm(new Date(w.b))}. В это время не попадёт ни один намаз.</div>` : ''}
    <div class="hint" style="margin-top:8px">Во время намаза тренировку не начинаю: спрошу, начать ли после. Если намаз наступит посреди тренировки - напомню заранее.</div>
    ${rm ? `<div class="card"><h3>Рамадан</h3><div class="sm mu">${rm.now ? `Идёт ${rm.day}-й день Рамадана.` : `Начнётся примерно через ${rm.in} ${plural(rm.in, 'день', 'дня', 'дней')}, ${rm.start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}. Точную дату объявит ДУМК.`}</div>
      <div class="sm" style="margin-top:8px">В режиме Рамадана еда делится на сухур и ифтар, тренировка - за час до ифтара или через 1-2 часа после, а между ифтаром и сном я напомню про воду.</div>
      <button class="b ${P().ramadan ? '' : 'p'} w" style="margin-top:10px" data-a="ramTog">${P().ramadan ? 'Выключить режим Рамадана' : 'Включить режим Рамадана'}</button></div>` : ''}
    <label class="l">Город</label><select class="in" id="ncity" data-a2="setCity">${Object.entries(CITIES).map(([k, v]) => `<option value="${k}" ${(P().city || 'almaty') == k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
    <div class="xs mu" style="margin-top:10px">Время считается на телефоне по координатам города и совпадает с расписанием ДУМК с точностью до минуты. Сверяйся с мечетью своего района.</div>`);
  const sel = $('#ncity'); if (sel) sel.onchange = async () => { await saveData({ city: sel.value }); closeSheet(true); render(); namazSheet(); };
}
async function saveData(patch) { const d = { ...P(), ...patch }; if (DEMO) { S.prof.data = d; return; } await DB.saveProfile(d); }
function mealsList() { return (P().ramadan ? [['br', 'Сухур'], ['di', 'Ифтар'], ['sn', 'После ифтара'], ['lu', 'Днём']] : MEALS).map(([k, n]) => [k, t(n)]); }
// мягкая проверка перед стартом тренировки
const startW0 = startW;
function startCheck(name, items, extra = {}) {
  const n = nmzOn() && !extra.force && prayerNow();
  if (!n) { startW0(name, items, extra); return true; }
  S.pend = [name, items, extra];
  sheet(`<h2>Сейчас ${PRAYER_NAMES[n.p]}</h2><div class="mu" style="margin:6px 0 14px">Намаз ${n.live ? 'начался' : 'начнётся'} в ${hm(n.t)}. Начнём тренировку после него? Ничего не потеряется.</div>
    <button class="b p w" data-a="afterNamaz">Начну после намаза</button><button class="b g w" style="margin-top:8px" data-a="startAnyway">Всё равно начать</button>`);
  return false;
}
function namazBanner() {
  if (!nmzOn() || !S.w) return '';
  const n = nextPrayer(), d = n ? +n.t - Date.now() : 1e9;
  if (d > 15 * 6e4 || d < -20 * 6e4) return '';
  return `<div class="nmz warn"><span class="cr">☾</span><div class="sp">${d > 0 ? `Через ${inMin(d)} ${PRAYER_NAMES[n.p]} (${hm(n.t)}). Доделай подход и сделай паузу` : `Время ${PRAYER_NAMES[n.p]}. Таймер подождёт`}</div></div>`;
}

// ---------- СЕЗОНЫ ----------
// Сезон = календарный месяц. Очки сезона обнуляются 1-го числа, уровни мышц остаются.
const MON = LANG != 'ru' ? MON_L[LANG] : ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
function seasonPts(mk = dkey().slice(0, 7)) {
  const ws = S.works.filter(w => dkey(w.started_at).slice(0, 7) == mk), days = new Set(ws.map(w => dkey(w.started_at))).size;
  const prs = ws.reduce((a, w) => a + (w.summary?.prs?.length || 0), 0), plan = +P().days || 3;
  const wk = {}; for (const w of ws) { const d = new Date(dkey(w.started_at) + 'T12:00:00'), m = addDays(dkey(d), -((d.getDay() + 6) % 7)); wk[m] = (wk[m] || 0) + 1; }
  const weeks = Object.values(wk).filter(n => n >= plan).length;
  return { total: days * 10 + prs * 5 + weeks * 25, days, prs, weeks };
}
const seed = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ h >>> 15, 2246822507), h ^= h >>> 13, (h >>> 0) / 4294967296)); };
function board(kind) {
  const me = seasonPts().total, mk = dkey().slice(0, 7), r = seed(kind + mk);
  const names = kind == 'gym' ? ['Арман', 'Данияр', 'Айгерим', 'Тимур', 'Нурсултан', 'Алия', 'Ерлан', 'Мадина', 'Бекзат', 'Санжар', 'Дана', 'Ильяс', 'Руслан', 'Асель'] : (S.friends?.length ? S.friends : ['Арман', 'Данияр', 'Айгерим', 'Тимур', 'Алия', 'Ерлан', 'Санжар']);
  const day = new Date().getDate();
  if (!DEMO) return [{ n: S.prof?.nick || 'Ты', pts: me, lv: heroLevel(), me: true, pl: 1 }]; // настоящий рейтинг друзей появится вместе с сервером
  const K = kind == 'gym' ? [2.4, 2.1, 1.9, 1.7, 1.5, 1.35, 1.2, 1.1, 0.9, 0.8, 0.6, 0.5, 0.4, 0.3] : [1.6, 1.3, 0.9, 0.7, 0.6, 0.4, 0.3];
  const base = Math.max(me, 20), list = names.map((n, i) => ({ n, pts: Math.round((K[i] ?? 0.3) * base * (0.95 + r() * 0.1)), lv: 4 + Math.floor(r() * 30) }));
  list.push({ n: S.prof?.nick || 'Ты', pts: me, lv: heroLevel(), me: true });
  return list.sort((a, b) => b.pts - a.pts).map((x, i) => ({ ...x, pl: i + 1 }));
}
function seasonCard() {
  const d = new Date(), left = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate(), sp = seasonPts(), b = board('fr'), me = b.find(x => x.me);
  return `<div class="season" data-a="season"><div class="sp"><small>${t('Сезон')} · ${MON[d.getMonth()]} · ${t('ещё {n} {w}', { n: left, w: LANG == 'en' ? (left == 1 ? 'day' : 'days') : plural(left, 'день', 'дня', 'дней') })}</small><b>${nf(sp.total)} <span>${t('очков')}</span></b><div class="xs mu">${t('{p} место из {n} среди друзей', { p: me.pl, n: b.length })}</div></div><div class="medal mt mt${me.pl == 1 ? 3 : me.pl == 2 ? 2 : me.pl == 3 ? 1 : 0}">${me.pl}</div></div>`;
}
function seasonSheet(kind = S.bkind || 'fr') {
  S.bkind = kind;
  const d = new Date(), sp = seasonPts(), b = board(kind), code = 'SH-' + String(S.user?.id || 'demo00').replace(/-/g, '').slice(0, 6).toUpperCase();
  sheet(`<div class="row"><h2 class="sp">Сезон · ${MON[d.getMonth()]}</h2><span class="tag">${nf(sp.total)} очков</span></div>
    <div class="modes seg st"><button class="chip ${kind == 'fr' ? 'on' : ''}" data-a="board" data-k="fr">${t('Друзья')}</button><button class="chip ${kind == 'gym' ? 'on' : ''}" data-a="board" data-k="gym">${t('Мой зал')}</button></div>
    <div style="margin-top:10px">${b.slice(0, 10).map(x => `<div class="li lb ${x.me ? 'me' : ''}"><span class="pl ${x.pl <= 3 ? `mt mt${4 - x.pl}` : ''}">${x.pl}</span><div class="sp"><b>${esc(x.n)}</b><div class="xs mu">${x.lv} уровень</div></div><b>${nf(x.pts)}</b></div>`).join('')}
    ${b.find(x => x.me).pl > 10 ? `<div class="li lb me"><span class="pl">${b.find(x => x.me).pl}</span><div class="sp"><b>Ты</b></div><b>${nf(sp.total)}</b></div>` : ''}</div>
    <div class="card"><h3>Как набрать очки</h3>
      <div class="li"><div class="sp">День с тренировкой</div><b>+10</b><span class="xs mu">${sp.days}</span></div>
      <div class="li"><div class="sp">Личный рекорд</div><b>+5</b><span class="xs mu">${sp.prs}</span></div>
      <div class="li"><div class="sp">Неделя по плану</div><b>+25</b><span class="xs mu">${sp.weeks}</span></div>
      <div class="xs mu" style="margin-top:8px">Очки за стабильность и рост твоих же весов, а не за то, кто сильнее. Новичок может обогнать опытного. 1-го числа очки обнуляются, уровни мышц остаются.</div></div>
    <div class="card"><h3>Награда</h3><div class="sm mu">Топ-3 среди друзей получают медаль сезона: золото, серебро или бронзу. Она остаётся на карточке героя навсегда.</div>
      <div class="row" style="margin-top:10px;gap:8px">${[3, 2, 1].map((m, i) => `<div class="medal mt mt${m}">${i + 1}</div>`).join('')}<span class="sp"></span><span class="xs mu">Ноябрь: <b style="color:var(--tx)">серебро</b></span></div></div>
    <div class="card"><h3>Позвать друга</h3><div class="sm mu" style="margin-bottom:8px">Твой код для друзей. Друг вводит его у себя - и вы в одном рейтинге.</div>
      <div class="row"><div class="code sp">${code}</div><button class="b s" data-a="copyCode" data-k="${code}">Скопировать</button></div>
      <div class="row" style="margin-top:8px"><input class="in sp" id="fcode" placeholder="Код друга, например SH-4F2A9C"><button class="b s" data-a="addFriend">Добавить</button></div></div>`);
}

// ---------- ПОДПИСКА И ЛИМИТ ТРЕНЕРА ----------
const FREE_Q = 5;
const isPro = () => DEMO ? !!LS.get('pro', null) : !!S.pro?.pro;
const qUsed = () => LS.get('q_' + dkey(), 0);
// пока оплаты нет, на живом сайте лимит не включаем: в демо показываем, как он будет работать
const PAY_LIVE = false;
const qLeft = () => isPro() || (!PAY_LIVE && !DEMO) ? Infinity : Math.max(0, FREE_Q - qUsed());
function proSheet(why) {
  sheet(`<div class="pro"><small>Superhero Pro</small><h2>${t('Тренер без ограничений')}</h2>
    ${why ? `<div class="hint dn" style="margin:8px 0">${esc(why)}</div>` : ''}
    <div class="li"><div class="sp">Вопросы ИИ-тренеру</div><span class="mu">${FREE_Q} в день</span><b>без лимита</b></div>
    <div class="li"><div class="sp">Разбор еды по фото</div><span class="mu">есть</span><b>есть</b></div>
    <div class="li"><div class="sp">Сезоны и рейтинг друзей</div><span class="mu">есть</span><b>есть</b></div>
    <div class="li"><div class="sp">Медаль сезона на карточке</div><span class="mu">есть</span><b>есть</b></div>
    <div class="price"><b>1 990 ₸</b><span>${t('в месяц')}</span></div>
    <button class="b p w" data-a="buyPro">${t('Оформить Pro')}</button>
    <div class="xs mu" style="text-align:center;margin-top:8px">Отмена в любой момент. Тренировки, питание и герой бесплатны всегда.</div>
    <div class="card"><h3>${t('Есть код доступа?')}</h3><div class="row"><input class="in sp" id="pcode" placeholder="Код" autocapitalize="characters"><button class="b s" data-a="redeem">${t('Применить')}</button></div></div></div>`);
}
async function redeem(code) {
  code = code.trim().toUpperCase(); if (!code) return;
  if (DEMO) { if (code == 'SEMYA') { LS.set('pro', { src: 'code', at: Date.now() }); return true; } return false; }
  try { const { data, error } = await sb.rpc('fit_redeem_code', { p_code: code }); if (error) throw error; if (data) { const r = await sb.rpc('fit_my_pro'); S.pro = r.data || { pro: true }; return true; } return false; }
  catch (e) { toast(e.message || 'Не получилось', 1); return null; }
}
function aiLimitNote() { return isPro() || qLeft() === Infinity ? (isPro() ? '<div class="xs mu" style="margin-top:6px">Pro: вопросов без лимита. Тренер не врач: при боли - к специалисту.</div>' : '<div class="xs mu" style="margin-top:6px">Тренер не врач: при боли - к специалисту.</div>') : isPro() ? '<div class="xs mu" style="margin-top:6px">Pro: вопросов без лимита. Тренер не врач: при боли - к специалисту.</div>' : `<div class="xs mu" style="margin-top:6px">${t('Осталось {n} из {m} вопросов сегодня', { n: qLeft(), m: FREE_Q })} · <button class="lnk" data-a="pro">${t('безлимит в Pro')}</button>. Тренер не врач: при боли - к специалисту.</div>`; }

Object.assign(A, {
  namaz() { namazSheet(); },
  lang(el) { LS.set('lang', el.dataset.k); location.reload(); },
  async ramTog() { await saveData({ ramadan: !P().ramadan }); closeSheet(true); render(); toast(P().ramadan ? 'Режим Рамадана включён' : 'Режим Рамадана выключен'); },
  afterNamaz() { const n = prayerNow(); closeSheet(true); S.pend = null; toast(n ? `Хорошо. Жду тебя после ${PRAYER_NAMES[n.p]}` : 'Хорошо'); },
  startAnyway() { closeSheet(true); const [a, b, c] = S.pend || []; S.pend = null; if (a) startW0(a, b, { ...c, force: true }); },
  season() { seasonSheet(); },
  board(el) { closeSheet(true); seasonSheet(el.dataset.k); },
  copyCode(el) { try { navigator.clipboard.writeText(el.dataset.k); toast('Код скопирован'); } catch { toast(el.dataset.k); } },
  addFriend() { const v = $('#fcode').value.trim().toUpperCase(); if (!/^SH-[0-9A-F]{6}$/.test(v)) return toast('Код выглядит как SH-4F2A9C', 1); if (!DEMO) return toast('Рейтинг друзей включится после обновления сервера', 1); S.friends = [...(S.friends || board('fr').filter(x => !x.me).map(x => x.n)), 'Друг ' + v.slice(3, 6)]; closeSheet(true); seasonSheet('fr'); toast('Друг добавлен'); },
  pro() { proSheet(); },
  buyPro() { toast('Оплата появится позже. Сейчас это предпросмотр'); },
  async redeem() { const r = await redeem($('#pcode').value); if (r) { closeSheet(true); render(); toast('Pro включён. Спасибо!'); } else if (r === false) toast('Код не подошёл', 1); }
});

// ---------- АДМИН-ПАНЕЛЬ (только аккаунт владельца; сервер сам проверяет права в каждой функции) ----------
const ADM = { tab: 'u', users: null, codes: null, log: null, u: null, cur: null, del: null };
const admDemo = {
  fit_admin_users: () => [
    { id: 'demo', nick: 'Демо-герой', email: 'owner@example.com', level: 14, xp: 5120, bonus_xp: 0, workouts: 31, last: new Date().toISOString(), pro: true, pro_until: null, pro_src: 'owner', ai_today: 3, admin: true },
    { id: 'd2', nick: 'Ахмед', email: 'ahmed@example.com', level: 9, xp: 2380, bonus_xp: 0, workouts: 12, last: new Date(Date.now() - 864e5).toISOString(), pro: true, pro_until: new Date(Date.now() + 20 * 864e5).toISOString(), pro_src: 'code:SH-SEMYA1', ai_today: 0 },
    { id: 'd3', nick: 'Тимур', email: 'timur@example.com', level: 4, xp: 610, bonus_xp: 50, workouts: 3, last: new Date(Date.now() - 6 * 864e5).toISOString(), pro: false, ai_today: 1, ai_limit: 5 }],
  fit_admin_user: (a) => ({ profile: { nick: admDemo.fit_admin_users().find(x => x.id == a.p_user)?.nick, bonus_xp: 0, level: 9, xp: 2380, data: { weight: 80, height: 180, goal: 'bulk', days: 3 } }, muscles: Object.entries(S.stats || {}).map(([m, x]) => ({ m, xp: Math.round(x.xp), lv: x.level })).sort((a, b) => b.xp - a.xp), records: Object.values(S.recs || {}).slice(0, 8), workouts: (S.works || []).slice(0, 8).map(w => ({ id: w.id, name: w.name, started_at: w.started_at, xp: Math.round(w.xp || 0), sets: S.sets.filter(s => s.workout_id == w.id).length })), body: [{ d: dkey(), weight: 80 }], food: [{ d: dkey(), kcal: 2350, p: 160, n: 6 }], codes: ['SH-SEMYA1'] }),
  fit_admin_codes: () => [{ code: 'SH-SEMYA1', days: 30, max_uses: 5, used: 2, note: 'семья', created_at: new Date().toISOString() }],
  fit_admin_log_list: () => [{ at: new Date().toISOString(), action: 'pro_on', who: 'Ахмед', detail: { days: 30 } }, { at: new Date(Date.now() - 36e5).toISOString(), action: 'code_add', who: null, detail: { code: 'SH-SEMYA1', days: 30, uses: 5 } }],
};
async function adm(fn, args = {}) {
  if (DEMO) return admDemo[fn] ? admDemo[fn](args) : fn == 'fit_admin_code_add' ? (args.p_code || 'SH-' + Math.random().toString(16).slice(2, 8).toUpperCase()) : null;
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message == 'forbidden' ? 'Нет прав админа' : error.message);
  return data;
}
const admAgo = t => { if (!t) return '-'; const d = (Date.now() - new Date(t)) / 864e5; return d < 1 ? 'сегодня' : d < 2 ? 'вчера' : Math.floor(d) + ' дн. назад'; };
const admPro = u => u.admin ? 'владелец' : u.pro ? (u.pro_until ? 'Pro до ' + fdate(u.pro_until) : 'Pro навсегда') : 'обычный';
const ACT_RU = { pro_on: 'выдал Pro', pro_off: 'забрал Pro', ai_limit: 'лимит тренера', edit: 'правка профиля', workout_del: 'удалил тренировку', code_add: 'создал код', code_del: 'удалил код' };
function admMuscles(list) {
  const m = Object.fromEntries((list || []).map(x => [x.m, { ...x }]));
  if (m.chest_up) { const a = m.chest, b = m.chest_up; const xp = Math.max(a?.xp || 0, b.xp || 0, ((a?.xp || 0) + (b.xp || 0)) / 1.5); m.chest = { m: 'chest', xp: Math.round(xp), lv: lvlOf(xp) }; delete m.chest_up; }
  return Object.values(m).sort((a, b) => b.xp - a.xp);
}
async function adminSheet(tab) {
  if (tab) ADM.tab = tab;
  const tabs = `<div class="chips" style="margin:8px 0 12px">${[['u', 'Люди'], ['c', 'Коды'], ['l', 'Журнал']].map(([k, n]) => `<button class="chip ${ADM.tab == k ? 'on' : ''}" data-a="admTab" data-k="${k}">${n}</button>`).join('')}</div>`;
  sheet(`<h2>Админ-панель</h2>${tabs}<div id="admBody"><div class="empty sm">Загружаю…</div></div>`);
  try {
    let h = '';
    if (ADM.tab == 'u') {
      ADM.users = await adm('fit_admin_users') || [];
      h = `<div class="xs mu" style="margin-bottom:6px">Всего: ${ADM.users.length} · Pro: ${ADM.users.filter(u => u.pro).length}</div>` + ADM.users.map(u => `<button class="li" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;color:var(--tx);text-align:left" data-a="admUser" data-k="${u.id}"><div class="sp"><b>${esc(u.nick || 'без ника')}</b><div class="xs mu">${esc(u.email || '')} · ${admAgo(u.last)}</div></div><div style="text-align:right"><div class="sm">ур. ${u.level ?? 1} · ${u.workouts} трен.</div><div class="xs ${u.pro ? '' : 'mu'}" style="${u.pro ? 'color:var(--gold)' : ''}">${admPro(u)}</div></div></button>`).join('');
    } else if (ADM.tab == 'c') {
      ADM.codes = await adm('fit_admin_codes') || [];
      h = `<div class="card"><h3>Новый код</h3>
        <input class="in" id="acCode" placeholder="Код (пусто - придумаю сам)" autocapitalize="characters">
        <div class="grid2" style="margin-top:8px"><div><label class="l">Дней Pro (0 - навсегда)</label><input class="in" id="acDays" inputmode="numeric" value="30"></div><div><label class="l">Сколько человек</label><input class="in" id="acUses" inputmode="numeric" value="1"></div></div>
        <input class="in" id="acNote" placeholder="Для кого (заметка)" style="margin-top:8px">
        <button class="b p w" style="margin-top:10px" data-a="admCodeAdd">Создать код</button></div>
        ${ADM.codes.length ? ADM.codes.map(c => `<div class="li"><div class="sp"><b>${esc(c.code)}</b><div class="xs mu">${c.days ? c.days + ' дн.' : 'навсегда'} · использован ${c.used} из ${c.max_uses}${c.note ? ' · ' + esc(c.note) : ''}</div></div><button class="b s g" data-a="copyCode" data-k="${esc(c.code)}">копир.</button><button class="b s g" style="color:var(--red)" data-a="admCodeDel" data-k="${esc(c.code)}">${ADM.del == 'c:' + c.code ? 'точно?' : 'удалить'}</button></div>`).join('') : '<div class="empty sm">Кодов пока нет</div>'}`;
    } else {
      ADM.log = await adm('fit_admin_log_list', { p_limit: 100 }) || [];
      h = ADM.log.length ? ADM.log.map(l => `<div class="li"><div class="sp"><b>${ACT_RU[l.action] || esc(l.action)}</b>${l.who ? ' · ' + esc(l.who) : ''}<div class="xs mu">${esc(Object.entries(l.detail || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => k + ': ' + v).join(', '))}</div></div><span class="xs mu">${fdate(l.at)} ${new Date(l.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') : '<div class="empty sm">Пока пусто</div>';
    }
    const b = $('#admBody'); if (b) b.innerHTML = h;
  } catch (e) { const b = $('#admBody'); if (b) b.innerHTML = `<div class="empty sm">${esc(e.message)}</div>`; }
}
async function adminUser(id) {
  ADM.cur = id;
  const u = (ADM.users || []).find(x => x.id == id) || { id };
  sheet(`<div class="row"><button class="ib" data-a="admTab" data-k="u" aria-label="Назад">${IC.back || '‹'}</button><h2 class="sp">${esc(u.nick || 'Пользователь')}</h2></div><div id="admU"><div class="empty sm">Загружаю…</div></div>`);
  try {
    const d = ADM.u = await adm('fit_admin_user', { p_user: id });
    const pr = d.profile || {}, pd = pr.data || {};
    const h = `<div class="xs mu">${[esc(u.email || ''), u.joined ? 'с нами с ' + fdate(u.joined) : '', 'был ' + admAgo(u.last)].filter(Boolean).join(' · ')}</div>
      <div class="grid2" style="margin-top:10px"><div class="card" style="margin:0"><div class="xs mu">Уровень</div><b style="font-size:22px">${pr.level ?? 1}</b><div class="xs mu">${nf(pr.xp)} опыта</div></div><div class="card" style="margin:0"><div class="xs mu">Тренировок</div><b style="font-size:22px">${u.workouts ?? d.workouts.length}</b><div class="xs mu">ИИ сегодня: ${u.ai_today ?? 0}</div></div></div>
      <div class="card"><div class="row"><h3 class="sp">Pro</h3><span class="tag">${admPro(u)}</span></div>
        ${u.admin ? '<div class="xs mu">Это твой аккаунт, у него всё без лимитов.</div>' : `<div class="chips" style="flex-wrap:wrap"><button class="chip" data-a="admPro" data-k="30">30 дней</button><button class="chip" data-a="admPro" data-k="90">90 дней</button><button class="chip" data-a="admPro" data-k="365">год</button><button class="chip" data-a="admPro" data-k="0">навсегда</button>${u.pro ? `<button class="chip" style="color:var(--red)" data-a="admProOff">${ADM.del == 'pro' ? 'точно забрать?' : 'забрать Pro'}</button>` : ''}</div>
        <label class="l">Лимит вопросов тренеру в день (пусто - как у всех)</label><div class="row"><input class="in sp" id="auLim" inputmode="numeric" value="${u.ai_limit ?? ''}"><button class="b s" data-a="admLimit">OK</button></div>`}</div>
      <div class="card"><h3>Профиль</h3><div class="xs mu" style="margin-bottom:6px">Вес ${pd.weight || '-'} кг · рост ${pd.height || '-'} см · цель ${({ cut: 'сушка', keep: 'поддержание', bulk: 'масса' })[pd.goal] || '-'} · ${pd.days || '-'} трен./нед.</div>
        <div class="grid2"><div><label class="l">Ник</label><input class="in" id="auNick" value="${esc(pr.nick || '')}"></div><div><label class="l">Бонус опыта</label><input class="in" id="auBonus" inputmode="decimal" value="${pr.bonus_xp ?? 0}"></div></div>
        <button class="b w" style="margin-top:8px" data-a="admEdit">Сохранить профиль</button></div>
      <div class="card"><h3>Мышцы</h3>${admMuscles(d.muscles).map(m => `<div class="li"><div class="sp">${esc(MN[m.m] || m.m)}</div><b>ур. ${m.lv}</b><span class="xs mu" style="width:64px;text-align:right">${nf(m.xp)} xp</span></div>`).join('') || '<div class="empty sm">Нет данных</div>'}</div>
      <div class="card"><h3>Рекорды</h3>${d.records.map(r => `<div class="li"><div class="sp">${esc(exName(r.ex))}</div><b>${nf(r.w, 1)}×${r.reps}</b><span class="xs mu" style="width:64px;text-align:right">≈${nf(r.e1rm)} кг</span></div>`).join('') || '<div class="empty sm">Нет</div>'}</div>
      <div class="card"><h3>Тренировки</h3>${d.workouts.map(w => `<div class="li"><div class="sp">${esc(w.name || 'Тренировка')}<div class="xs mu">${fdate(w.started_at)} · ${w.sets} подх. · ${nf(w.xp)} xp</div></div><button class="b s g" style="color:var(--red)" data-a="admWDel" data-k="${w.id}">${ADM.del == 'w:' + w.id ? 'точно?' : 'удалить'}</button></div>`).join('') || '<div class="empty sm">Нет</div>'}</div>
      <div class="card"><h3>Вес</h3>${d.body.map(b => `<div class="li"><div class="sp">${fdate(b.d)}</div><b>${b.weight ? nf(b.weight, 1) + ' кг' : '-'}</b>${b.waist ? `<span class="xs mu">талия ${nf(b.waist, 1)}</span>` : ''}</div>`).join('') || '<div class="empty sm">Нет</div>'}</div>
      <div class="card"><h3>Питание, 14 дней</h3>${d.food.map(f => `<div class="li"><div class="sp">${fdate(f.d)}</div><b>${nf(f.kcal)} ккал</b><span class="xs mu">белок ${nf(f.p)} г</span></div>`).join('') || '<div class="empty sm">Нет</div>'}</div>
      ${d.codes.length ? `<div class="xs mu" style="text-align:center">Коды: ${d.codes.map(esc).join(', ')}</div>` : ''}`;
    const b = $('#admU'); if (b) b.innerHTML = h;
  } catch (e) { const b = $('#admU'); if (b) b.innerHTML = `<div class="empty sm">${esc(e.message)}</div>`; }
}
async function admDo(fn, args, ok, back) {
  try { await adm(fn, args); ADM.del = null; toast(ok); if (DEMO) return; ADM.users = await adm('fit_admin_users'); back(); }
  catch (e) { toast(e.message, 1); }
}
Object.assign(A, {
  admin() { ADM.del = null; adminSheet('u'); },
  admTab(el) { ADM.del = null; adminSheet(el.dataset.k); },
  admUser(el) { ADM.del = null; adminUser(el.dataset.k); },
  admPro(el) { const n = +el.dataset.k; admDo('fit_admin_set_pro', { p_user: ADM.cur, p_days: n, p_note: null }, n ? `Pro выдан на ${n} дн.` : 'Pro выдан навсегда', () => adminUser(ADM.cur)); },
  admProOff() { if (ADM.del != 'pro') { ADM.del = 'pro'; return adminUser(ADM.cur); } admDo('fit_admin_revoke_pro', { p_user: ADM.cur }, 'Pro забран', () => adminUser(ADM.cur)); },
  admLimit() { const v = $('#auLim').value.trim(); admDo('fit_admin_set_ai_limit', { p_user: ADM.cur, p_limit: v === '' ? null : Math.max(0, parseInt(v) || 0) }, 'Лимит сохранён', () => adminUser(ADM.cur)); },
  admEdit() { admDo('fit_admin_edit', { p_user: ADM.cur, p_nick: $('#auNick').value, p_bonus_xp: +$('#auBonus').value.replace(',', '.') || 0 }, 'Профиль сохранён, опыт пересчитан', () => adminUser(ADM.cur)); },
  admWDel(el) { const k = 'w:' + el.dataset.k; if (ADM.del != k) { ADM.del = k; el.textContent = 'точно?'; return; } admDo('fit_admin_delete_workout', { p_user: ADM.cur, p_id: el.dataset.k }, 'Тренировка удалена, уровни пересчитаны', () => adminUser(ADM.cur)); },
  async admCodeAdd() { try { const c = await adm('fit_admin_code_add', { p_code: $('#acCode').value.trim(), p_days: parseInt($('#acDays').value) || 0, p_uses: parseInt($('#acUses').value) || 1, p_note: $('#acNote').value.trim() || null }); try { navigator.clipboard.writeText(c); } catch { } toast(`Код ${c} создан и скопирован`); adminSheet('c'); } catch (e) { toast(e.message.includes('duplicate') ? 'Такой код уже есть' : e.message.includes('bad_code') ? 'Код: только латиница, цифры и дефис' : e.message, 1); } },
  admCodeDel(el) { const k = 'c:' + el.dataset.k; if (ADM.del != k) { ADM.del = k; el.textContent = 'точно?'; return; } admDo('fit_admin_code_del', { p_code: el.dataset.k }, 'Код удалён', () => adminSheet('c')); },
});

// ---------- запуск ----------
// ---------- ШАГИ И МАРШРУТЫ (как в Strava) ----------
// В Android-приложении шаги и маршрут пишет служба в фоне (TrackService): GPS включается сам, когда человек идёт.
// В браузере фон невозможен: маршрут пишется, только пока экран открыт (кнопка «Начать прогулку»).
// Калории: чистый расход сверх покоя - ходьба ≈ 0,5 ккал на кг веса за км, бег ≈ 1 ккал на кг за км.
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'; // при большом числе пользователей заменить на платные карты (MapTiler, 2ГИС)
const LEAF = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
const STEP_GOAL = () => +P().stepGoal || 8000;
const stride = () => (+P().height || 175) * 0.415 / 100; // длина шага, м
const NAT = () => { try { return !!(window.SHApp && SHApp.trkStatus); } catch { return false; } };
const OLDAPP = () => !!window.SHApp && !NAT();
const W = { day: dkey(), rows: [], steps: {}, loaded: 0, st: null, sync: LS.get('wsync', {}), live: LS.get('wlive', null), map: null, lay: null, me: null, watch: null, wake: null, timer: 0, sel: null, demo: null };
const CHINA = /xiaomi|redmi|poco|huawei|honor|oppo|realme|oneplus|vivo|iqoo|meizu/;
function wStatus() { if (!NAT()) return null; try { W.st = JSON.parse(SHApp.trkStatus()); } catch { W.st = null; } return W.st; }
function kmS(m) { return nf(m / 1000, m < 10000 ? 2 : 1); }
function durS(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; }
function paceS(m, s) { if (m < 50) return '-'; const p = s / (m / 1000); return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')}`; }
function hav(a, b) { const R = 6371000, r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[2] - a[2]) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
// калории за отрезок: бег от 7,5 км/ч
function segKcal(dist, dur) { const v = dur > 0 ? dist / dur * 3.6 : 4.5; const run = v >= 7.5; return { kcal: bw() * dist / 1000 * (run ? 1 : 0.5), run, v }; }

// точки из файла Android: время,шир,долг,точность,скорость,высота,отрезок,режим
function parsePts(csv) {
  const out = []; if (!csv) return out;
  for (const l of csv.split('\n')) { const a = l.split(','); if (a.length < 8) continue; const p = [+a[0], +a[1], +a[2], +a[3], +a[4], +a[5], +a[6], a[7]]; if (p[1] && p[2]) out.push(p); }
  return out.sort((a, b) => a[0] - b[0]);
}
// режем точки на отрезки: новый отрезок при новом включении GPS, паузе больше 3 мин или поездке на транспорте
function segments(pts) {
  const segs = []; let cur = null;
  for (const p of pts) {
    const prev = cur && cur.pts[cur.pts.length - 1];
    if (prev) {
      const d = hav(prev, p), dt = (p[0] - prev[0]) / 1000;
      if (p[6] != prev[6] || p[7] != prev[7] || dt > 180) cur = null;
      else if (dt > 0 && d / dt > 7) { cur.car = (cur.car || 0) + d; continue; } // быстрее 25 км/ч - транспорт, не считаем
      else if (d < 2) continue;
    }
    if (!cur) { cur = { seg: p[6], mode: p[7], pts: [] }; segs.push(cur); }
    cur.pts.push(p);
  }
  return segs.map(s => {
    let dist = 0; for (let i = 1; i < s.pts.length; i++) dist += hav(s.pts[i - 1], s.pts[i]);
    const t0 = s.pts[0][0], t1 = s.pts[s.pts.length - 1][0], dur = (t1 - t0) / 1000, k = segKcal(dist, dur);
    return { id: `${dkey(t0)}-${s.mode}${s.seg}-${t0}`.slice(0, 60), d: dkey(t0), kind: s.mode == 'm' ? (k.run ? 'run' : 'walk') : k.run ? 'run' : 'auto', t0, t1, dur, dist, kcal: k.kcal, pts: s.pts, manual: s.mode == 'm' };
  }).filter(s => s.manual ? s.dist >= 30 : s.dist >= 150 && s.dur >= 60); // мелочь по двору и шум GPS не считаем
}
// упрощение линии (Дуглас-Пекер) - на сервер уходит в 5-10 раз меньше точек
function simplify(pts, tol = 4) {
  if (pts.length < 3) return pts;
  const lat0 = pts[0][1] * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
  const xy = pts.map(p => [p[2] * kx, p[1] * ky]), keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1; const [x1, y1] = xy[a], [x2, y2] = xy[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((y2 - y1) * xy[i][0] - (x2 - x1) * xy[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}
const packPath = s => simplify(s.pts).map(p => [Math.round((p[0] - s.t0) / 1000), +p[1].toFixed(5), +p[2].toFixed(5)]);
const unpack = r => (r.path || []).map(p => [new Date(r.started_at).getTime() + p[0] * 1000, p[1], p[2]]);

// день: шаги, км, калории, отрезки
function dayWalk(k = W.day) {
  const c = W.cache?.[k]; if (c && Date.now() - c.at < 2500 && !W.live) return c.v;
  const v = dayWalk0(k); (W.cache ||= {})[k] = { at: Date.now(), v }; return v;
}
function dayWalk0(k) {
  let steps = 0, hours = null, segs = [], src = 'none';
  const st = NAT() && k == dkey() ? wStatus() : null;
  if (NAT()) {
    try { const j = JSON.parse(SHApp.trkDay(k)); segs = segments(parsePts(j.pts)); if (j.steps >= 0) steps = j.steps; if (j.hours) hours = j.hours.split(',').map(Number); src = 'app'; } catch { }
    if (st && k == dkey()) steps = st.steps;
  }
  const row = W.steps[k];
  if (row && (!steps || src != 'app')) { steps = Math.max(steps, row.steps || 0); hours = hours || row.hours; }
  // отрезки с сервера (с других устройств и из браузера), которых нет в телефоне
  const have = new Set(segs.map(s => s.id));
  for (const r of W.rows.filter(r => r.d == k && !have.has(r.id))) segs.push({ id: r.id, d: r.d, kind: r.kind, t0: new Date(r.started_at).getTime(), t1: new Date(r.ended_at).getTime(), dur: (new Date(r.ended_at) - new Date(r.started_at)) / 1000, dist: +r.dist_m, kcal: +r.kcal, pts: r.path ? unpack(r) : null, manual: r.kind != 'auto', srv: 1 });
  if (W.live && dkey(W.live.t0) == k) { const lv = liveSeg(); if (lv) segs.push(lv); }
  segs.sort((a, b) => a.t0 - b.t0);
  const gps = segs.reduce((a, s) => a + s.dist, 0);
  if (!steps) steps = Math.round(gps / stride());
  const dist = Math.max(gps, steps * stride());
  const kcal = segs.reduce((a, s) => a + s.kcal, 0) + Math.max(0, dist - gps) / 1000 * bw() * 0.5;
  const mins = segs.reduce((a, s) => a + s.dur, 0) / 60;
  return { k, steps, dist, kcal: Math.round(kcal), mins, segs, hours: hours && hours.length == 24 ? hours : null };
}
// прибавка к норме еды: в формулу уже заложены ~3000 шагов бытовой ходьбы; при норме «по реальным данным» - средние шаги за 2 недели
function walkBonus(k = dkey()) {
  if (P().walkAdd === false) return 0;
  const d = dayWalk(k);
  let base = 3000 * stride() / 1000 * bw() * 0.5;
  if (targets0().src == 'real') { const ks = []; for (let i = 1; i <= 14; i++) { const r = W.steps[addDays(k, -i)]; if (r) ks.push(+r.kcal || 0); } if (ks.length >= 5) base = ks.reduce((a, b) => a + b, 0) / ks.length; }
  return Math.max(0, Math.round(d.kcal - base));
}

// ---------- сервер ----------
async function walkLoad(force) {
  if (DEMO) { if (!W.demo) walkDemo(); return; }
  if (!S.user || (!force && Date.now() - W.loaded < 60000)) return;
  W.loaded = Date.now();
  const since = addDays(dkey(), -60);
  const [a, b] = await Promise.all([
    sb.from('fit_walks').select('id,d,kind,started_at,ended_at,dist_m,steps,kcal,path,src').gte('d', addDays(dkey(), -21)).order('started_at'),
    sb.from('fit_steps').select('d,steps,dist_m,kcal,hours').gte('d', since)
  ]);
  if (!a.error) W.rows = a.data || [];
  W.cache = {};
  if (!b.error) W.steps = Object.fromEntries((b.data || []).map(r => [r.d, r]));
}
// отправка дней из телефона на сервер (только изменившихся)
async function walkSync() {
  if (DEMO || !S.user || !navigator.onLine || W.syncing) return;
  W.syncing = true;
  try {
    const days = NAT() ? JSON.parse(SHApp.trkDays() || '[]') : [];
    if (!days.includes(dkey())) days.push(dkey());
    for (const k of days.filter(k => k >= addDays(dkey(), -14))) {
      const dw = dayWalk(k), sig = `${dw.steps}|${Math.round(dw.dist)}|${dw.segs.length}`;
      if (W.sync[k] == sig) continue;
      const own = dw.segs.filter(s => !s.srv && s.pts && !s.live);
      if (own.length) {
        const rows = own.map(s => ({ id: s.id, d: s.d, kind: s.kind, started_at: new Date(s.t0).toISOString(), ended_at: new Date(s.t1).toISOString(), dist_m: Math.round(s.dist), steps: Math.round(s.dist / stride()), kcal: Math.round(s.kcal), path: packPath(s), src: NAT() ? 'app' : 'web' }));
        const { error } = await sb.from('fit_walks').upsert(rows, { onConflict: 'user_id,id' }); if (error) throw error;
      }
      if (dw.steps || dw.dist) {
        const row = { d: k, steps: Math.min(200000, dw.steps), dist_m: Math.round(dw.dist), kcal: dw.kcal, hours: dw.hours || [], src: NAT() ? 'app' : 'web', updated_at: new Date().toISOString() };
        const { error } = await sb.from('fit_steps').upsert(row, { onConflict: 'user_id,d' }); if (error) throw error;
        W.steps[k] = row;
      }
      W.sync[k] = sig;
    }
    for (const k in W.sync) if (k < addDays(dkey(), -20)) delete W.sync[k];
    LS.set('wsync', W.sync);
  } catch (e) { console.warn('walkSync', e); }
  W.syncing = false;
}

// ---------- запись в браузере (без приложения) ----------
function liveSeg() {
  const L = W.live; if (!L || L.pts.length < 1) return null;
  let dist = 0; for (let i = 1; i < L.pts.length; i++) dist += hav(L.pts[i - 1], L.pts[i]);
  const dur = (Date.now() - L.t0) / 1000, k = segKcal(dist, dur);
  return { id: L.id, d: dkey(L.t0), kind: k.run ? 'run' : 'walk', t0: L.t0, t1: Date.now(), dur, dist, kcal: k.kcal, pts: L.pts, manual: true, live: 1 };
}
function webWatch(on) {
  if (!navigator.geolocation) return;
  if (on && W.watch == null) W.watch = navigator.geolocation.watchPosition(pos => {
    const c = pos.coords, p = [Date.now(), c.latitude, c.longitude, Math.round(c.accuracy || 99), c.speed ?? -1, Math.round(c.altitude || 0), 1, 'm'];
    W.me = p;
    if (W.live && c.accuracy <= 50) { const l = W.live.pts[W.live.pts.length - 1]; const d = l ? hav(l, p) : 99, dt = l ? (p[0] - l[0]) / 1000 : 1; if (!l || (d >= Math.max(3, c.accuracy * 0.4) && d / Math.max(1, dt) < 7)) { W.live.pts.push(p); LS.set('wlive', W.live); } }
    walkTick();
  }, e => { if (e.code == 1) { W.denied = true; walkTick(); } }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  if (!on && W.watch != null) { navigator.geolocation.clearWatch(W.watch); W.watch = null; }
}
async function wakeOn(on) { try { if (on && 'wakeLock' in navigator && !W.wake) W.wake = await navigator.wakeLock.request('screen'); if (!on && W.wake) { W.wake.release(); W.wake = null; } } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible' && W.live && !NAT()) { W.wake = null; wakeOn(true); } });

// ---------- экран ----------
function bars24(h) {
  const mx = Math.max(500, ...h), nowH = new Date().getHours();
  return `<div class="wbars">${h.map((v, i) => `<i style="height:${Math.max(2, v / mx * 100)}%" class="${v >= mx * 0.6 && v > 0 ? 'hi' : ''}${W.day == dkey() && i > nowH ? ' fu' : ''}" title="${i}:00 - ${nf(v)}"></i>`).join('')}</div><div class="wbl"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>`;
}
function week7() {
  const out = []; for (let i = 6; i >= 0; i--) { const k = addDays(W.day, -i); const s = k == dkey() || (NAT() && i < 45) ? dayWalk(k).steps : +(W.steps[k]?.steps || 0); out.push([k, s]); }
  const mx = Math.max(STEP_GOAL(), ...out.map(x => x[1])), g = STEP_GOAL() / mx * 100;
  return `<div class="wk7"><b style="bottom:${g}%"></b>${out.map(([k, s]) => `<div data-a="wDay" data-k="${k}" class="${k == W.day ? 'on' : ''}"><i style="height:${Math.max(2, s / mx * 100)}%" class="${s >= STEP_GOAL() ? 'ok' : ''}"></i><span>${new Date(k + 'T12:00').toLocaleDateString('ru-RU', { weekday: 'short' })}</span></div>`).join('')}</div>`;
}
function setupItems() {
  const s = W.st; if (!s) return [];
  const p = s.perm || {}, cn = CHINA.test(s.maker || '');
  const it = [];
  if (!p.loc && !p.coarse) it.push(['loc', 'Доступ к геолокации', 'Без него маршрут не пишется', 'Разрешить']);
  else if (!p.loc) it.push(['loc', 'Точная геолокация', 'Сейчас доступ только к примерному месту - маршрут будет кривой', 'Включить']);
  if (s.locOn === false) it.push(['gps', 'Геолокация в телефоне выключена', 'Включи её в шторке или в настройках', 'Открыть']);
  if (!p.act) it.push(['act', 'Физическая активность', 'Нужна, чтобы считать шаги датчиком телефона (почти без расхода батареи)', 'Разрешить']);
  if (!p.bg && s.store != 'play') it.push(['bg', 'Геолокация «всегда»', 'Чтобы маршрут писался после перезагрузки и без открытия приложения. Выбери «Разрешить в любом режиме»', 'Настроить']);
  if (!p.notif) it.push(['notif', 'Уведомления', 'Шагомер работает через постоянное уведомление, без него Android может его закрыть', 'Разрешить']);
  if (!s.batt) it.push(['battery', 'Батарея без ограничений', 'Иначе телефон «усыпит» шагомер через несколько минут', 'Снять']);
  if (cn && !s.autostartDone) it.push(['autostart', 'Автозапуск', /xiaomi|redmi|poco/.test(s.maker) ? 'Xiaomi: включи Superhero в списке «Автозапуск»' : /huawei|honor/.test(s.maker) ? 'Huawei/Honor: «Запуск приложений» → Superhero → вручную, включи все три переключателя' : /vivo|iqoo/.test(s.maker) ? 'Vivo: «Фоновый запуск» / «Автозапуск» → Superhero' : 'Oppo/Realme: «Автозапуск» → Superhero', 'Открыть']);
  if (cn && /xiaomi|redmi|poco|huawei|honor/.test(s.maker) && !s.powerDone) it.push(['power', 'Экономия энергии', /xiaomi|redmi|poco/.test(s.maker) ? 'Xiaomi: «Контроль активности» → «Нет ограничений»' : 'Huawei: «Батарея» → «Запуск приложений» → Superhero', 'Открыть']);
  return it;
}
function walkHtml() {
  const today = W.day == dkey(), dw = dayWalk(), goal = STEP_GOAL(), st = NAT() ? (W.st || wStatus()) : null;
  const dname = today ? t('Сегодня') : W.day == addDays(dkey(), -1) ? t('Вчера') : fdate(W.day + 'T12:00');
  const live = W.live ? liveSeg() : null, manual = st?.manual;
  const setup = setupItems(), cn = st && CHINA.test(st.maker || '');
  const bonus = today ? walkBonus() : 0;
  const ring2 = `<div class="ring wring">${ring(Math.min(dw.steps, goal), goal, dw.steps >= goal ? '#8fae7e' : '#d6c3a0', 140, 9)}<div class="c"><div><b id="wSteps">${nf(dw.steps)}</b><span class="xs mu">${t('из {n} шагов', { n: nf(goal) })}</span></div></div></div>`;
  let liveBox = '';
  if (today && (manual || live)) {
    const seg = manual ? dw.segs.filter(s => s.manual && s.t0 >= st.manualStart - 5000).reduce((a, s) => ({ dist: a.dist + s.dist, kcal: a.kcal + s.kcal }), { dist: 0, kcal: 0 }) : live;
    const t0 = manual ? st.manualStart : W.live.t0, dur = (Date.now() - t0) / 1000;
    liveBox = `<div class="wlive"><div class="row"><span class="wrec"></span><b class="sp">${t('Прогулка идёт')}</b><span class="xs mu">${new Date(t0).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="wgrid"><div><b id="wlT">${durS(dur)}</b><span>${t('время')}</span></div><div><b id="wlD">${kmS(seg?.dist || 0)}</b><span>${t('км')}</span></div><div><b id="wlP">${paceS(seg?.dist || 0, dur)}</b><span>${t('мин/км')}</span></div><div><b id="wlK">${nf(seg?.kcal || 0)}</b><span>${t('ккал')}</span></div></div>
      <button class="b p" style="width:100%;margin-top:10px" data-a="wStop">${t('Завершить')}</button></div>`;
  }
  return `<div class="top"><button class="ib" data-a="wDayN" data-d="-1">${IC.back}</button><h1 style="text-align:center">${dname}</h1><button class="ib" data-a="wDayN" data-d="1" ${today ? 'disabled style="opacity:.3"' : ''}>${IC.fwd}</button></div>
  ${OLDAPP() ? `<div class="hint dn">${t('Обнови приложение Superhero: в новой версии шаги и маршрут пишутся в фоне.')} <a href="superhero.apk" style="font-weight:700">${t('Скачать')}</a></div>` : ''}
  <div class="wtop">${ring2}<div class="wnums"><div><b id="wKm">${kmS(dw.dist)}</b><span>${t('км')}</span></div><div><b id="wKc">${nf(dw.kcal)}</b><span>${t('ккал сожжено')}</span></div><div><b>${nf(dw.mins)}</b><span>${t('мин в пути')}</span></div></div></div>
  ${today && bonus > 0 ? `<div class="hint up" style="margin-top:10px">${t('Норма еды на сегодня выросла на {n} ккал за ходьбу', { n: nf(bonus) })}</div>` : ''}
  ${liveBox || (today ? `<button class="b p wgo" data-a="wGo">${IC.walk} ${t('Начать прогулку')}</button>` : '')}
  ${setup.length ? `<div class="card wset"><div class="row"><h3 class="sp">${t('Настрой шагомер')}</h3><span class="tag">${setup.length}</span></div><div class="xs mu" style="margin-bottom:6px">${cn ? t('На твоём телефоне система сама закрывает фоновые приложения. Пройди эти шаги один раз - и шаги будут считаться весь день.') : t('Один раз - и шаги будут считаться весь день.')}</div>
    ${setup.map(([k, n, d, b]) => `<div class="li"><div class="sp"><b class="sm">${n}</b><div class="xs mu">${d}</div></div><button class="b s v" data-a="wFix" data-k="${k}">${b}</button></div>`).join('')}
    ${cn ? `<div class="xs mu" style="margin-top:8px">${t('Ещё совет: открой недавние приложения, потяни карточку Superhero вниз и нажми на замок - так система её не закроет.')}</div>` : ''}</div>` : ''}
  <div class="card" style="padding-bottom:0"><div class="row"><h3 class="sp">${t('Маршрут')}</h3>${st ? `<span class="xs mu">${st.gps ? `<span class="wdot on"></span>${t('GPS пишет')}` : st.run ? `<span class="wdot"></span>${t('ждёт движения')}` : t('выключен')}</span>` : ''}</div>
    <div id="wmap" class="wmap">${dw.segs.length || today ? '' : `<div class="empty sm">${t('В этот день маршрутов нет')}</div>`}</div>
    <div class="wtl ${dw.segs.some(x => x.pts && x.pts.length > 1) ? '' : 'hid'}" id="wtl"><button class="wplay ${W.play ? 'on' : ''}" id="wplay" data-a="wPlay" aria-label="${t('Проиграть маршрут')}"><svg viewBox="0 0 24 24" class="pl"><path d="M8 5v14l11-7z" fill="currentColor"/></svg><svg viewBox="0 0 24 24" class="pa"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg></button><div class="sp"><input type="range" id="wtr" min="0" max="1000" step="1" value="${W.tv ?? 1000}"><div class="row xs mu"><span id="wtt" class="sp"></span><span id="wtd"></span></div></div></div>
    <div class="xs mu" style="margin:6px 0 2px">${W.sel ? t('Показана одна прогулка. Нажми на неё в списке ещё раз, чтобы увидеть весь день.') : t('Двигай полоску - увидишь, где ты был в каждую минуту.')}</div></div>
  ${dw.segs.length ? `<div class="card"><h3>${t('Прогулки')}</h3>${dw.segs.slice().reverse().map(s => `<div class="li" data-a="wSeg" data-k="${esc(s.id)}"><span class="dot" style="background:${s.kind == 'run' ? 'var(--red)' : 'var(--gold)'}"></span><div class="sp"><b class="sm">${s.kind == 'run' ? t('Бег') : s.manual ? t('Прогулка') : t('Ходьба')} · ${kmS(s.dist)} ${t('км')}</b><div class="xs mu">${new Date(s.t0).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}-${new Date(s.t1).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} · ${durS(s.dur)} · ${paceS(s.dist, s.dur)} ${t('мин/км')}</div></div><span class="k">${nf(s.kcal)}</span></div>`).join('')}</div>` : ''}
  ${dw.hours ? `<div class="card"><h3>${t('Когда ходил')}</h3>${bars24(dw.hours)}</div>` : ''}
  <div class="card"><h3>${t('Неделя')}</h3>${week7()}</div>
  <div class="card"><h3>${t('Настройки')}</h3>
    ${NAT() ? `<div class="li" data-a="wAuto"><div class="sp"><b class="sm">${t('Шагомер в фоне')}</b><div class="xs mu">${t('Считает шаги весь день, GPS включается сам, когда идёшь')}</div></div><span class="sw ${st?.auto ? 'on' : ''}"><i></i></span></div>` : `<div class="hint">${t('В браузере маршрут пишется, только пока экран открыт. Для фона установи Android-приложение.')} <a href="superhero.apk" style="font-weight:700">${t('Скачать')}</a></div>`}
    <div class="li" data-a="wAdd"><div class="sp"><b class="sm">${t('Прибавлять к норме еды')}</b><div class="xs mu">${t('Прошёл больше обычного - можно больше съесть')}</div></div><span class="sw ${P().walkAdd !== false ? 'on' : ''}"><i></i></span></div>
    <div class="li" data-a="wGoal"><div class="sp"><b class="sm">${t('Цель шагов в день')}</b></div><b>${nf(goal)}</b></div>
    <div class="xs mu" style="margin-top:8px">${t('Калории: ходьба ≈ 0,5 ккал на кг веса за км, бег ≈ 1 ккал. Считаем только то, что сверх расхода в покое. Маршруты видишь только ты.')}</div></div>`;
}

async function loadLeaflet() {
  if (window.L) return window.L;
  if (!W.lp) W.lp = new Promise((ok, no) => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LEAF + 'leaflet.css'; document.head.appendChild(c);
    const s = document.createElement('script'); s.src = LEAF + 'leaflet.js'; s.onload = () => ok(window.L); s.onerror = no; document.head.appendChild(s);
  });
  return W.lp;
}
function unmountWalk() { W.play = 0; if (W.map) { try { W.map.remove(); } catch { } W.map = null; W.lay = null; W.lay2 = null; W.meL = null; W.sig = null; W.centered = 0; } clearInterval(W.timer); W.timer = 0; if (!W.live) webWatch(false); }
async function mountWalk() {
  const el = $('#wmap'); if (!el) return;
  if (W.day == dkey()) webWatch(true); // показываем, где ты сейчас
  try { await loadLeaflet(); } catch { el.innerHTML = `<div class="empty sm">${t('Карта не загрузилась, нет интернета')}</div>`; return; }
  if (!$('#wmap') || S.tab != 'walk') return;
  if (W.map) { try { W.map.remove(); } catch { } }
  const L = window.L;
  W.map = L.map(el, { zoomControl: false, attributionControl: true, preferCanvas: true }).setView([43.238, 76.889], 13);
  W.map.attributionControl.setPrefix('');
  L.tileLayer(TILE, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(W.map);
  W.lay = L.layerGroup().addTo(W.map);
  drawRoute(true);
  clearInterval(W.timer); W.timer = setInterval(walkTick, 5000);
}
// маршрут дня или выбранной прогулки: старт, финиш, пройденная часть и бегунок по полоске времени
function trackOf(dw) {
  const segs = (W.sel ? dw.segs.filter(s => s.id == W.sel) : dw.segs).filter(s => s.pts && s.pts.length > 1);
  const P = []; let vt = 0, d = 0;
  for (const s of segs) s.pts.forEach((p, i) => { if (i) { vt += (p[0] - s.pts[i - 1][0]) / 1000; d += hav(s.pts[i - 1], p); } P.push({ t: p[0], vt, d, ll: [p[1], p[2]], seg: s.id, first: !i }); });
  return { P, segs, T: vt, D: d };
}
const pin = (cls, txt) => window.L.divIcon({ className: '', html: `<div class="wpin ${cls}"><i></i><span>${txt}</span></div>`, iconSize: [0, 0], iconAnchor: [0, 0] });
const hhmm = t => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
function drawRoute(fit) {
  const L = window.L; if (!W.map || !L) return;
  const dw = dayWalk(), tr = trackOf(dw);
  let me = null;
  if (W.day == dkey()) { const last = W.me || (dw.segs.length && dw.segs[dw.segs.length - 1].pts?.slice(-1)[0]); if (last && Date.now() - last[0] < 10 * 6e4) me = [last[1], last[2]]; }
  const sig = `${tr.P.length}|${W.sel}|${dw.segs.length}`;
  if (!fit && sig == W.sig) { drawMe(me); return; }
  W.sig = sig; W.tr = tr;
  W.lay.clearLayers();
  for (const s of dw.segs) {
    if (!s.pts || s.pts.length < 2) continue;
    const ll = s.pts.map(p => [p[1], p[2]]), on = !W.sel || W.sel == s.id;
    L.polyline(ll, { color: '#000', weight: 7, opacity: on ? .3 : .08 }).addTo(W.lay);
    L.polyline(ll, { color: s.kind == 'run' ? '#e0533c' : '#d6c3a0', weight: on ? 4 : 3, opacity: on ? .38 : .18, lineJoin: 'round' }).addTo(W.lay);
  }
  // старт и финиш
  const P = tr.P;
  if (P.length) {
    const live = tr.segs.some(s => s.live) || (W.st?.manual && tr.segs.slice(-1)[0]?.manual);
    const loop = P.length > 1 && !live && hav([0, ...P[0].ll], [0, ...P[P.length - 1].ll]) < 60; // круг: старт и финиш в одном месте
    L.marker(P[0].ll, { icon: pin('st', loop ? `${t('Старт')} ${hhmm(P[0].t)} · ${t('финиш')} ${hhmm(P[P.length - 1].t)}` : `${t('Старт')} ${hhmm(P[0].t)}`), interactive: false, zIndexOffset: 500 }).addTo(W.lay);
    if (P.length > 1 && !live && !loop) L.marker(P[P.length - 1].ll, { icon: pin('fn', `${t('Финиш')} ${hhmm(P[P.length - 1].t)}`), interactive: false, zIndexOffset: 400 }).addTo(W.lay);
    for (let i = 1; i < P.length; i++) if (P[i].first) L.circleMarker(P[i].ll, { radius: 4, color: '#0a0908', weight: 2, fillColor: '#8fae7e', fillOpacity: 1, interactive: false }).addTo(W.lay);
  } else if (W.live && W.live.pts.length == 1) {
    const p = W.live.pts[0]; L.marker([p[1], p[2]], { icon: pin('st', `${t('Старт')} ${hhmm(p[0])}`), interactive: false }).addTo(W.lay);
  }
  scrub(W.tv ?? 1000);
  drawMe(me);
  const tl = $('#wtl'); if (tl) tl.classList.toggle('hid', P.length < 2);
  if (fit) {
    const pts = P.length ? P.map(x => x.ll) : me ? [me] : null;
    if (pts && pts.length > 1) W.map.fitBounds(pts, { padding: [36, 30], maxZoom: 17 }); else if (pts) W.map.setView(pts[0], 16);
  }
}
function drawMe(me) {
  const L = window.L; if (!W.map || !L) return;
  if (W.meL) { W.meL.forEach(x => x.remove()); W.meL = null; }
  if (!me) return;
  W.meL = [L.circleMarker(me, { radius: 16, stroke: false, fillColor: '#d6c3a0', fillOpacity: .16, interactive: false }).addTo(W.map), L.circleMarker(me, { radius: 6, color: '#0a0908', weight: 2, fillColor: '#f5f0e8', fillOpacity: 1, interactive: false }).addTo(W.map)];
  if (!W.centered && !W.tr?.P.length) { W.centered = 1; W.map.setView(me, 16); } // маршрута ещё нет - показываем, где ты
}
// полоска времени: 0 - старт, 1000 - конец; пройденная часть яркая, бегунок показывает время и расстояние
function scrub(v) {
  const L = window.L, tr = W.tr; if (!W.map || !L || !tr) return;
  W.tv = v;
  if (!W.lay2) W.lay2 = L.layerGroup().addTo(W.map);
  W.lay2.clearLayers();
  const P = tr.P; if (P.length < 2) return;
  const target = tr.T * v / 1000;
  let i = 1; while (i < P.length - 1 && P[i].vt < target) i++;
  const a = P[i - 1], b = P[i], k = b.vt > a.vt ? Math.min(1, Math.max(0, (target - a.vt) / (b.vt - a.vt))) : 1;
  const cur = [a.ll[0] + (b.ll[0] - a.ll[0]) * k, a.ll[1] + (b.ll[1] - a.ll[1]) * k], tm = a.t + (b.t - a.t) * k, dist = a.d + (b.d - a.d) * k;
  // пройденное - отдельными линиями по отрезкам
  let line = [];
  const flush = () => { if (line.length > 1) { const seg = tr.segs.find(s => s.id == line.seg); L.polyline(line, { color: seg?.kind == 'run' ? '#e0533c' : '#e9d9b8', weight: 4.5, opacity: 1, lineJoin: 'round', interactive: false }).addTo(W.lay2); } };
  for (let j = 0; j < i; j++) { if (P[j].first && line.length) { flush(); line = []; } line.seg = P[j].seg; line.push(P[j].ll); }
  if (!b.first || k == 0) line.push(cur); flush();
  if (v < 1000) L.circleMarker(cur, { radius: 8, color: '#0a0908', weight: 3, fillColor: '#f5f0e8', fillOpacity: 1, interactive: false }).addTo(W.lay2);
  const set = (id, x) => { const e = $('#' + id); if (e) e.textContent = x; };
  set('wtt', v >= 1000 ? `${hhmm(P[0].t)} - ${hhmm(P[P.length - 1].t)}` : hhmm(tm));
  set('wtd', v >= 1000 ? `${kmS(tr.D)} ${t('км')}` : `${kmS(dist)} ${t('км от старта')}`);
  const r = $('#wtr'); if (r && +r.value != v) r.value = v;
}
document.addEventListener('input', e => { if (e.target.id == 'wtr') { W.play = 0; scrub(+e.target.value); const pb = $('#wplay'); if (pb) pb.classList.remove('on'); } });
A.wPlay = el => {
  if (W.play) { W.play = 0; el.classList.remove('on'); return; }
  el.classList.add('on'); vib(8);
  let v = W.tv >= 1000 ? 0 : W.tv || 0; const t0 = performance.now(), v0 = v, dur = 9000 * (1000 - v0) / 1000; const id = W.play = Math.random();
  const step = now => { if (W.play != id || S.tab != 'walk') return; v = Math.min(1000, v0 + (now - t0) / Math.max(1, dur) * (1000 - v0)); scrub(v); if (v < 1000) requestAnimationFrame(step); else { W.play = 0; el.classList.remove('on'); } };
  requestAnimationFrame(step);
};
// раз в 5 секунд обновляем цифры и линию без перерисовки экрана
function walkTick() {
  if (S.tab != 'walk' || !$('#wmap')) return;
  const before = W.st ? `${W.st.manual}|${W.st.gps}|${JSON.stringify(W.st.perm)}|${W.st.batt}|${W.st.locOn}` : '';
  if (NAT()) wStatus();
  const after = W.st ? `${W.st.manual}|${W.st.gps}|${JSON.stringify(W.st.perm)}|${W.st.batt}|${W.st.locOn}` : '';
  if (before != after) { const y = scrollY; render(); scrollTo(0, y); return; }
  const dw = dayWalk(), set = (id, v) => { const e = $('#' + id); if (e) e.textContent = v; };
  set('wSteps', nf(dw.steps)); set('wKm', kmS(dw.dist)); set('wKc', nf(dw.kcal));
  const st = W.st;
  if (W.live || st?.manual) {
    const t0 = st?.manual ? st.manualStart : W.live.t0, dur = (Date.now() - t0) / 1000;
    const seg = st?.manual ? dw.segs.filter(s => s.manual && s.t0 >= t0 - 5000).reduce((a, s) => ({ dist: a.dist + s.dist, kcal: a.kcal + s.kcal }), { dist: 0, kcal: 0 }) : liveSeg() || { dist: 0, kcal: 0 };
    set('wlT', durS(dur)); set('wlD', kmS(seg.dist)); set('wlP', paceS(seg.dist, dur)); set('wlK', nf(seg.kcal));
  }
  drawRoute(!!(W.live || st?.manual));
}

// ---------- действия ----------
A.wDay = el => { W.day = el.dataset.k; W.sel = null; W.tv = 1000; render(); };
A.wDayN = el => { const k = addDays(W.day, +el.dataset.d); if (k > dkey()) return; W.day = k; W.sel = null; W.tv = 1000; render(); };
A.wSeg = el => { W.sel = W.sel == el.dataset.k ? null : el.dataset.k; W.tv = 1000; W.play = 0; const y = scrollY; render(); scrollTo(0, y); $('#wmap')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
A.wGo = async () => {
  vib(20); W.cache = {};
  if (NAT()) {
    const s = W.st || wStatus();
    if (!s?.perm?.loc && !s?.perm?.coarse) { SHApp.trkPerm('loc'); return toast(t('Разреши геолокацию и нажми ещё раз')); }
    try { SHApp.trkSetup(JSON.stringify({ weight: bw(), height: +P().height || 175 })); W.st = JSON.parse(SHApp.trkWalk(true)); } catch { }
    toast(t('Прогулка началась. Можно убрать телефон в карман'));
  } else {
    if (!navigator.geolocation) return toast(t('Браузер не умеет геолокацию'), 1);
    W.live = { id: `${dkey()}-w-${Date.now()}`, t0: Date.now(), pts: [] }; LS.set('wlive', W.live);
    webWatch(true); wakeOn(true);
    toast(t('Прогулка началась. Не закрывай экран - в браузере запись идёт, только пока он открыт'));
  }
  render();
};
A.wStop = async () => {
  vib([30, 40, 30]); W.cache = {};
  if (NAT()) { try { W.st = JSON.parse(SHApp.trkWalk(false)); } catch { } }
  else if (W.live) {
    const s = liveSeg(); W.live = null; LS.set('wlive', null); wakeOn(false);
    if (s && s.dist >= 30 && !DEMO && S.user) { try { const { error } = await sb.from('fit_walks').upsert({ id: s.id, d: s.d, kind: s.kind, started_at: new Date(s.t0).toISOString(), ended_at: new Date(s.t1).toISOString(), dist_m: Math.round(s.dist), steps: Math.round(s.dist / stride()), kcal: Math.round(s.kcal), path: packPath(s), src: 'web' }, { onConflict: 'user_id,id' }); if (error) throw error; await walkLoad(true); } catch (e) { toast(t('Не сохранилось, проверь интернет'), 1); } }
    else if (s && DEMO) W.rows.push({ id: s.id, d: s.d, kind: s.kind, started_at: new Date(s.t0).toISOString(), ended_at: new Date(s.t1).toISOString(), dist_m: s.dist, kcal: s.kcal, path: packPath(s) });
  }
  const dw = dayWalk(), last = dw.segs.filter(s => s.manual).slice(-1)[0];
  if (last) toast(`${t('Готово')}: ${kmS(last.dist)} ${t('км')} · ${nf(last.kcal)} ${t('ккал')}`); else toast(t('Прогулка завершена'));
  render(); walkSync();
};
A.wFix = el => {
  const k = el.dataset.k;
  if (['loc', 'act', 'bg', 'notif'].includes(k)) SHApp.trkPerm(k);
  else SHApp.trkOpen(k);
  if (k == 'bg') toast(t('Выбери «Разрешить в любом режиме»'));
  if (k == 'autostart' || k == 'power') setTimeout(() => { wStatus(); }, 800);
};
A.wAuto = () => { const on = !(W.st?.auto); SHApp.trkAuto(on); setTimeout(() => { wStatus(); render(); }, 400); toast(on ? t('Шагомер включён') : t('Шагомер выключен')); };
A.wAdd = async () => { await saveData({ walkAdd: P().walkAdd === false }); render(); };
A.wGoal = () => {
  sheet(`<h2>${t('Цель шагов в день')}</h2><div class="chips" style="flex-wrap:wrap;margin:12px 0">${[5000, 6000, 8000, 10000, 12000, 15000].map(n => `<button class="chip ${STEP_GOAL() == n ? 'on' : ''}" data-a="wGoalSet" data-k="${n}">${nf(n)}</button>`).join('')}</div><div class="xs mu">${t('Для похудения хорошо 8-10 тысяч, для здоровья - от 7 тысяч.')}</div>`);
};
A.wGoalSet = async el => { await saveData({ stepGoal: +el.dataset.k }); closeSheet(true); render(); };

// события из Android-приложения: вернулись в приложение, дали разрешение, нажали на уведомление
window.shTrk = (ev, arg) => {
  if (ev == 'open' && arg) { if (S.tab != arg) { S.tab = arg; closeSheet(true); render(); } return; }
  wStatus();
  if (S.tab == 'walk') { const y = scrollY; render(); scrollTo(0, y); }
  walkSync();
};
// обычная синхронизация: при открытии и раз в 2 минуты, пока приложение на экране
setInterval(() => { if (document.visibilityState == 'visible') walkSync(); }, 120000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible') { walkLoad().then(walkSync).catch(() => { }); } });
if (W.live && !NAT()) { webWatch(true); wakeOn(true); } // запись в браузере продолжается после перезагрузки страницы

// демо: выдуманный маршрут у Навои
function walkDemo() {
  const t0 = new Date(); t0.setHours(Math.max(8, t0.getHours() - 3), 10, 0, 0);
  const pts = []; let la = 43.2153, lo = 76.8705;
  for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 2; la = 43.2153 + Math.sin(a) * 0.0065 + Math.sin(a * 5) * 0.0004; lo = 76.8705 + Math.cos(a) * 0.009 - 0.009; pts.push([+t0 + i * 15000, la, lo]); }
  const r = { id: dkey() + '-demo', d: dkey(), kind: 'walk', started_at: new Date(t0).toISOString(), ended_at: new Date(+t0 + 159 * 15000).toISOString(), dist_m: 0, kcal: 0, path: pts.map(p => [(p[0] - +t0) / 1000, p[1], p[2]]) };
  let dist = 0; for (let i = 1; i < pts.length; i++) dist += hav([0, pts[i - 1][1], pts[i - 1][2]], [0, pts[i][1], pts[i][2]]);
  r.dist_m = dist; r.kcal = segKcal(dist, 159 * 15).kcal;
  W.rows = [r]; W.demo = 1;
  const h = Array(24).fill(0); [[8, 900], [9, 400], [12, 1300], [13, 600], [18, 2100], [19, 700]].forEach(([i, v]) => h[i] = v);
  for (let i = 1; i < 10; i++) W.steps[addDays(dkey(), -i)] = { steps: 4000 + (i * 2731 % 7000), kcal: 120 + (i * 53 % 200), hours: h };
  W.steps[dkey()] = { steps: 6100, kcal: 0, hours: h };
}

// карточка шагов на экране «Герой» и квест
function heroWalk() {
  const dw = dayWalk(dkey()), g = STEP_GOAL();
  if (!dw.steps && !NAT() && !DEMO) return `<div class="stat wstat" data-a="tab" data-k="walk"><div class="row"><span class="sp">${t('Шаги и маршрут')}</span>${IC.fwd}</div><span>${t('Запиши прогулку - посчитаю км и калории')}</span></div>`;
  return `<div class="stat wstat" data-a="tab" data-k="walk"><div class="row"><b class="sp">${nf(dw.steps)}<span style="font:600 13px Manrope;color:var(--mu)"> / ${nf(g)} ${t('шагов')}</span></b><span class="xs mu">${kmS(dw.dist)} ${t('км')} · ${nf(dw.kcal)} ${t('ккал')}</span></div><div class="bar ${dw.steps >= g ? 'grn' : 'gold'}" style="margin-top:8px"><i style="width:${Math.min(100, dw.steps / g * 100)}%"></i></div></div>`;
}
function stepDays(ws) { let n = 0; for (let k = ws; k <= dkey(); k = addDays(k, 1)) { const s = k == dkey() || NAT() ? dayWalk(k).steps : +(W.steps[k]?.steps || 0); if (s >= STEP_GOAL()) n++; } return n; }

// экран входа: действия
A.authMode = el => {
  const up = el.dataset.k == 'up'; S.authMode = up ? 'up' : 'in'; vib(6);
  $('#aseg')?.classList.toggle('up', up);
  const g = $('#ago'); if (g) g.textContent = up ? t('Создать героя') : t('Войти');
  const h = $('#ahint'); if (h) h.textContent = up ? t('Пароль от 6 символов. После регистрации придёт письмо - подтверди почту.') : '';
  $('#arst')?.classList.toggle('hid', up);
  $('#pw')?.setAttribute('autocomplete', up ? 'new-password' : 'current-password');
};
A.authEye = el => { const p = $('#pw'); if (!p) return; p.type = p.type == 'password' ? 'text' : 'password'; el.classList.toggle('on', p.type == 'text'); };
A.authGo = async el => {
  const em = $('#em').value.trim(), pw = $('#pw').value;
  if (!/^\S+@\S+\.\S+$/.test(em)) { $('#em').closest('.afl').classList.add('err'); return toast(t('Проверь почту'), 1); }
  if (pw.length < 6) { $('#pw').closest('.afl').classList.add('err'); return toast(t('Пароль от 6 символов'), 1); }
  el.disabled = true; const old = el.textContent; el.textContent = '...';
  try { await (S.authMode == 'up' ? A.signup() : A.login()); } finally { el.disabled = false; el.textContent = old; }
};
A.authReset = async () => {
  const em = $('#em').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(em)) { $('#em').focus(); return toast(t('Впиши почту, и я пришлю ссылку для нового пароля')); }
  const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
  toast(error ? t('Не получилось, попробуй позже') : t('Ссылка для нового пароля отправлена на почту'), !!error);
};
document.addEventListener('focusin', e => { const f = e.target.closest?.('.afl'); if (f) f.classList.remove('err'); });



// ================= НАГРАДЫ: искры на герое, медаль, вибрация, звук интерфейса =================
let AC = null;
function sfx(kind) {
  // короткий «вжух» и звон без мелодии: шум + один затухающий тон
  try {
    if (P().sound === false) return;
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const a = AC, t0 = a.currentTime;
    const n = a.createBufferSource(), b = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(600, t0); f.frequency.exponentialRampToValueAtTime(4200, t0 + 0.4); f.Q.value = 0.8;
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    n.buffer = b; n.connect(f).connect(g).connect(a.destination); n.start(t0);
    const o = a.createOscillator(), og = a.createGain(); o.type = 'sine'; o.frequency.value = kind == 'pr' ? 1320 : kind == 'duel' ? 990 : 1180;
    og.gain.setValueAtTime(0.0001, t0 + 0.32); og.gain.exponentialRampToValueAtTime(0.12, t0 + 0.34); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
    o.connect(og).connect(a.destination); o.start(t0 + 0.3); o.stop(t0 + 1.5);
  } catch (e) { }
}
function reward(kind, big, title, sub) {
  $('#rw')?.remove();
  const el = document.createElement('div'); el.id = 'rw'; el.className = 'rw ' + kind;
  el.innerHTML = `<div class="rw-in"><div class="coin"><div class="face"><b>${esc(big)}</b></div><div class="shine"></div></div><div class="rw-t">${esc(title)}</div><div class="rw-s">${esc(sub || '')}</div><button class="b p" data-a="rwClose">Забрать</button></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
  vib(kind == 'pr' ? [20, 50, 20, 50, 120] : [40, 70, 40, 70, 160]); sfx(kind);
  const go = () => S.body3d?.celebrate?.(kind);
  if (S.body3d?.ready) S.body3d.ready.then(() => setTimeout(go, 150)); else go();
}
A.rwClose = () => { const el = $('#rw'); if (!el) return; el.classList.remove('on'); setTimeout(() => el.remove(), 300); };

// ================= ОБЛИК ГЕРОЯ (скины за достижения) =================
const SKIN_INFO = {
  atlas: { n: 'Атлас', d: 'Классический анатомический', ok: () => true },
  bronze: { n: 'Бронза', d: 'Уровень героя 5', ok: () => heroLevel() >= 5 },
  steel: { n: 'Сталь', d: 'Уровень героя 10', ok: () => heroLevel() >= 10 },
  gold: { n: 'Золото', d: 'Уровень героя 20', ok: () => heroLevel() >= 20 },
  obsidian: { n: 'Обсидиан', d: 'Уровень героя 30', ok: () => heroLevel() >= 30 },
  flame: { n: 'Пламя', d: '4 недели подряд по 2+ тренировки', ok: () => weekStreak() >= 4 },
  champion: { n: 'Чемпион', d: 'Выиграй недельную дуэль с другом', ok: () => !!LS.get('champ', 0) },
  legend: { n: 'Легенда', d: 'Ранг «Легенда» по силе', ok: () => rankIdx() >= 5 }
};
const SKIN_COL = { atlas: '#efe6d6', bronze: '#b57d4c', steel: '#9fb0c4', gold: '#e0b85a', obsidian: '#2a2428', flame: '#ff7a2a', champion: '#9a6cff', legend: '#f3d98a' };
// недели подряд, где было 2+ тренировки (текущая неделя не обязательна, если ещё идёт)
function weekStreak() {
  const wk = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
  const cnt = {}; for (const w of S.works) { const k = wk(w.started_at); cnt[k] = (cnt[k] || 0) + 1; }
  let n = 0, k = wk(Date.now()); if ((cnt[k] || 0) < 2) k -= 7 * 864e5;
  while ((cnt[k] || 0) >= 2) { n++; k -= 7 * 864e5; }
  return n;
}
// какие облики открылись впервые
function skinsCheck() {
  const seen = LS.get('skinsSeen', ['atlas']), now = Object.keys(SKIN_INFO).filter(k => SKIN_INFO[k].ok()), fresh = now.filter(k => !seen.includes(k));
  if (fresh.length) LS.set('skinsSeen', [...new Set([...seen, ...fresh])]);
  return fresh;
}
A.skins = () => {
  const cur = P().skin || 'atlas';
  sheet(`<h2>Облик героя</h2><div class="mu sm" style="margin:6px 0 12px">Открывается за уровни, серии тренировок и победы в дуэлях.</div>
    <div class="skins">${Object.entries(SKIN_INFO).map(([k, v]) => { const ok = v.ok(); return `<button class="skn ${k == cur ? 'on' : ''} ${ok ? '' : 'lock'}" data-a="skinSet" data-k="${k}" ${ok ? '' : 'aria-disabled="true"'}><i style="background:${SKIN_COL[k]}"></i><b>${v.n}</b><span>${ok ? (k == cur ? 'надет' : 'открыт') : '🔒 ' + v.d}</span></button>`; }).join('')}</div>`);
};
A.skinSet = async el => {
  const k = el.dataset.k; if (!SKIN_INFO[k]?.ok()) return toast(SKIN_INFO[k]?.d || '', 1);
  S.body3d?.skin?.(k); vib(10);
  document.querySelectorAll('.skn').forEach(b => b.classList.toggle('on', b.dataset.k == k));
  try { await DB.saveProfile({ ...P(), skin: k }); } catch (e) { toast(e.message, 1); }
};
// ================= СОН И САМОЧУВСТВИЕ =================
const FEEL = ['', 'Разбит', 'Устал', 'Нормально', 'Бодро', 'Огонь'];
function todayBody() { return S.body.find(b => b.d == dkey()) || null; }
function needCheckin() { const b = todayBody(); return !b || (b.sleep == null && b.feel == null); }
// сон последних 3 ночей и самочувствие сегодня - в скорость восстановления
function sleepSlow() {
  const L = S.body.filter(b => b.sleep != null && +b.sleep > 0 && b.d >= addDays(dkey(), -2)).map(b => +b.sleep), tb = todayBody(), why = [];
  let f = 1, avg = 0;
  if (L.length) { avg = L.reduce((a, b) => a + b, 0) / L.length; if (avg < 6) { f *= 1.2; why.push(`мало сна (${nf(avg, 1)} ч)`); } else if (avg < 7) { f *= 1.1; why.push(`недосып (${nf(avg, 1)} ч)`); } else if (avg >= 8) f *= 0.95; }
  if (tb?.feel && tb.feel <= 2) { f *= 1.1; why.push('плохое самочувствие'); }
  return { f, why, avg };
}
// готовность к тренировке: low / norm / high
function readiness() {
  const b = todayBody(), sl = b?.sleep != null ? +b.sleep : null, fe = b?.feel || null;
  if ((fe && fe <= 2) || (sl != null && sl < 6)) return { k: 'low', txt: `Лёгкий день: ${fe && fe <= 2 ? 'самочувствие ' + FEEL[fe].toLowerCase() : 'спал ' + nf(sl, 1) + ' ч'}. Меньше подходов и упражнений, веса на 10% легче - так не загонишь себя.` };
  if (fe >= 4 && (sl == null || sl >= 7.5)) return { k: 'high', txt: `Ты в форме${sl ? ', спал ' + nf(sl, 1) + ' ч' : ''}. Полная тренировка: отдохнувшие мышцы и те, что недобрали за неделю.` };
  return { k: 'norm', txt: 'Собрал из отдохнувших мышц и тех, что недобрали недельную норму.' };
}
function checkinSheet(next) {
  const b = todayBody();
  S.ciNext = next || null; S.ci = { sleep: b?.sleep != null ? +b.sleep : null, feel: b?.feel || null };
  sheet(`<h2>Как ты сегодня?</h2><div class="mu sm" style="margin:6px 0 12px">10 секунд - и план, и восстановление подстроятся под тебя.</div>
    <label class="l">Сколько спал</label><div class="chips" id="ciS">${[5, 6, 7, 8, 9, 10].map(h => `<button class="chip" data-a="ciSet" data-f="sleep" data-v="${h}">${h} ч</button>`).join('')}</div>
    <label class="l" style="margin-top:14px">Самочувствие</label><div class="chips" id="ciF">${[1, 2, 3, 4, 5].map(v => `<button class="chip" data-a="ciSet" data-f="feel" data-v="${v}">${FEEL[v]}</button>`).join('')}</div>
    <button class="b p w" style="margin-top:16px" data-a="ciSave">Готово</button>${next ? '<button class="b g w" style="margin-top:8px" data-a="ciSkip">Пропустить</button>' : ''}`);
  ciMark();
}
function ciMark() { document.querySelectorAll('#ciS .chip').forEach(c => c.classList.toggle('on', +c.dataset.v == S.ci.sleep)); document.querySelectorAll('#ciF .chip').forEach(c => c.classList.toggle('on', +c.dataset.v == S.ci.feel)); }
A.ciSet = el => { S.ci[el.dataset.f] = S.ci[el.dataset.f] == +el.dataset.v ? null : +el.dataset.v; ciMark(); vib(6); };
A.ciSave = async () => {
  if (S.ci.sleep == null && S.ci.feel == null) return toast('Отметь сон или самочувствие', 1);
  try { await DB.saveBody({ d: dkey(), sleep: S.ci.sleep, feel: S.ci.feel }); } catch (e) { return toast(e.message, 1); }
  const nx = S.ciNext; S.ciNext = null; closeSheet(true); render(); if (nx) setTimeout(nx, 320); else toast('Записал');
};
A.ciSkip = () => { S.ciSkip = dkey(); const nx = S.ciNext; S.ciNext = null; closeSheet(true); if (nx) setTimeout(nx, 320); };
A.ciCard = () => checkinSheet(null);
function ciCard() {
  const b = todayBody();
  if (needCheckin()) return `<div class="card row" data-a="ciCard" style="cursor:pointer"><div class="sp"><b>Как спал и как самочувствие?</b><div class="xs mu">Отметь - и «Тренировка дня» подстроит объём и веса</div></div>${IC.fwd}</div>`;
  const rd = readiness();
  return `<div class="card row" data-a="ciCard" style="cursor:pointer;padding:12px 16px"><div class="sp xs mu">Сегодня: ${b.sleep != null ? `сон <b style="color:var(--tx)">${nf(b.sleep, 1)} ч</b>` : ''}${b.sleep != null && b.feel ? ' · ' : ''}${b.feel ? `<b style="color:var(--tx)">${FEEL[b.feel]}</b>` : ''} · ${rd.k == 'low' ? 'лёгкий день' : rd.k == 'high' ? 'полная сила' : 'обычный день'}</div><span class="xs mu">изменить</span></div>`;
}

// ================= ГОЛОСОВОЙ ВВОД =================
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function canVoice() { return !!(window.SHApp?.listen || SR); }
window.shVoice = (txt, err) => {
  $('[data-a=voice]')?.classList.remove('on');
  if (err || !txt) return err && toast('Не получилось распознать. Попробуй ещё раз или микрофон клавиатуры', 1);
  const i = $('#wq'); if (!i) return;
  i.value = String(txt).replace(/(\d)\s*[хx]\s*(\d)/gi, '$1х$2'); vib(10); A.wSend();
};
A.voice = el => {
  if (window.SHApp?.listen) { try { if (SHApp.listen('Скажи подход: «жим 80 на 8»')) return; } catch (e) { } }
  if (!SR) return toast('Голос недоступен. Нажми микрофон на клавиатуре', 1);
  try {
    const r = new SR(); r.lang = 'ru-RU'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = e => window.shVoice(e.results[0][0].transcript);
    r.onerror = () => window.shVoice('', 1); r.onend = () => el.classList.remove('on');
    el.classList.add('on'); vib(12); r.start();
  } catch (e) { toast('Голос недоступен на этом устройстве', 1); }
};

// ================= ШТРИХКОД =================
function barHtml() {
  return `<label class="b v w" style="height:110px;flex-direction:column">${IC.bar}<span>Сфотографировать штрихкод</span><input type="file" accept="image/*" capture="environment" class="hide" data-in="fbar"></label>
    <div class="row" style="margin-top:10px"><input class="in sp" id="fcode" inputmode="numeric" placeholder="или введи цифры под штрихкодом" data-k13="barFind"><button class="b s" data-a="barFind">Найти</button></div><div id="fres"></div>`;
}
let ZX = null;
async function decodeBar(file) {
  const bmp = await createImageBitmap(file);
  if ('BarcodeDetector' in window) {
    try { const d = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }), r = await d.detect(bmp); if (r[0]?.rawValue) return r[0].rawValue; } catch (e) { }
  }
  if (!ZX) ZX = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; sc.onload = () => res(window.ZXing); sc.onerror = rej; document.head.appendChild(sc); });
  const Z = await ZX, hints = new Map([[Z.DecodeHintType.TRY_HARDER, true]]), rd = new Z.MultiFormatReader(); rd.setHints(hints);
  // пробуем в нескольких масштабах и поворотах: штрихкод на фото бывает мелким или боком
  for (const sz of [1200, 800, 1600]) for (const rot of [0, 90]) {
    const k = Math.min(1, sz / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'), w = bmp.width * k, h = bmp.height * k;
    c.width = rot ? h : w; c.height = rot ? w : h; const x = c.getContext('2d');
    if (rot) { x.translate(c.width / 2, c.height / 2); x.rotate(Math.PI / 2); x.drawImage(bmp, -w / 2, -h / 2, w, h); } else x.drawImage(bmp, 0, 0, w, h);
    try { const src = new Z.HTMLCanvasElementLuminanceSource(c), r = rd.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(src))); if (r?.getText()) return r.getText(); } catch (e) { }
  }
  return null;
}
async function barPhoto(file) {
  $('#fres').innerHTML = '<div class="loader" style="min-height:90px"><div class="spin"></div><div class="xs">Читаю штрихкод...</div></div>';
  let code = null; try { code = await decodeBar(file); } catch (e) { }
  if (!code) { $('#fres').innerHTML = '<div class="hint dn" style="margin-top:10px">Не разглядел штрихкод. Сфотографируй ближе, ровно и при свете, или введи цифры вручную.</div>'; return; }
  $('#fcode').value = code; barFind(code);
}
A.barFind = () => { const c = ($('#fcode')?.value || '').replace(/\D/g, ''); if (c.length < 8) return toast('В штрихкоде 8-13 цифр', 1); barFind(c); };
async function barFind(code) {
  $('#fres').innerHTML = '<div class="loader" style="min-height:90px"><div class="spin"></div><div class="xs">Ищу продукт ' + esc(code) + '...</div></div>';
  let p = null;
  try { const j = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_ru,brands,nutriments,serving_quantity,quantity,image_front_small_url`).then(r => r.json()); if (j.status == 1) p = j.product; } catch (e) { }
  const n = p?.nutriments || {}, k = +n['energy-kcal_100g'] || (+n['energy_100g'] ? +n['energy_100g'] / 4.184 : 0);
  if (!p || !k) { $('#fres').innerHTML = `<div class="hint dn" style="margin-top:10px">${p ? 'Продукт есть, но без калорий.' : 'Этого штрихкода нет в открытой базе Open Food Facts.'} Сфотографируй таблицу пищевой ценности на упаковке - посчитаю по ней.</div><button class="b v w" style="margin-top:8px" data-a="fMode" data-k="photo">${IC.cam} Фото этикетки</button>`; return; }
  S.fBar = { code, name: (p.product_name_ru || p.product_name || 'Продукт ' + code).trim() + (p.brands ? ` (${String(p.brands).split(',')[0].trim()})` : ''), k: Math.round(k), p: r1(+n.proteins_100g || 0), f: r1(+n.fat_100g || 0), c: r1(+n.carbohydrates_100g || 0), s: r1(+n.sugars_100g || 0), sv: Math.round(+p.serving_quantity || 0) };
  const b = S.fBar;
  $('#fres').innerHTML = `<div class="enter-r" style="margin-top:12px"><div class="row">${p.image_front_small_url ? `<img src="${esc(p.image_front_small_url)}" style="width:54px;height:54px;object-fit:contain;border-radius:10px;background:#fff">` : ''}<div class="sp"><b>${esc(b.name)}</b><div class="xs mu">на 100 г: ${b.k} ккал · Б ${b.p} · Ж ${b.f} · У ${b.c} · сахар ${b.s}</div></div></div>
    <label class="l" style="margin-top:10px">Сколько грамм</label><div class="row"><input class="in" id="fbg" inputmode="decimal" value="${b.sv || 100}" data-in="fbg">${b.sv ? `<button class="b s" data-a="fbgSet" data-v="${b.sv}">порция ${b.sv} г</button>` : ''}${p.quantity ? `<button class="b s" data-a="fbgSet" data-v="${parseFloat(p.quantity) || 100}">вся упаковка</button>` : ''}</div>
    <div class="hint" id="fbcalc" style="margin-top:10px"></div><button class="b p w" style="margin-top:10px" data-a="barAdd">Добавить</button><div class="xs mu" style="margin-top:6px;opacity:.7">Данные: Open Food Facts (ODbL)</div></div>`;
  barCalc();
}
function barCalc() { const b = S.fBar, g = +($('#fbg')?.value || '').replace(',', '.') || 0, el = $('#fbcalc'); if (el && b) el.textContent = `${nf(b.k * g / 100)} ккал · Б ${nf(b.p * g / 100, 1)} · Ж ${nf(b.f * g / 100, 1)} · У ${nf(b.c * g / 100, 1)} · сахар ${nf(b.s * g / 100, 1)} г`; }
A.fbgSet = el => { $('#fbg').value = el.dataset.v; barCalc(); };
A.barAdd = async () => { const b = S.fBar, g = +($('#fbg')?.value || '').replace(',', '.') || 0; if (!b || !g) return; const c = r1(b.c * g / 100); await addRows([{ name: b.name, g, kcal: r1(b.k * g / 100), p: r1(b.p * g / 100), f: r1(b.f * g / 100), c, s: r1(b.s * g / 100), gi: guessSG(b.name, c, g).gi, src: 'barcode', food_id: 'off:' + b.code }]); };

// ================= РАМАДАН =================
// пост сегодня: режим включён и сейчас Рамадан
function fasting() { if (!P().ramadan) return false; const r = ramadanInfo(); return !!(r && r.now); }
function waterGet() { return +LS.get('water_' + dkey(), 0) || 0; }
A.water = el => { const v = Math.max(0, Math.min(20, waterGet() + +el.dataset.d)); LS.set('water_' + dkey(), v); vib(8); const y = scrollY; render(); scrollTo(0, y); };
function ramCard() {
  const rm = ramadanInfo(); if (!rm) return '';
  if (!P().ramadan) {
    if (!rm.now && rm.in > 14) return '';
    return `<div class="card"><div class="row"><span style="font-size:22px">☾</span><div class="sp"><b>${rm.now ? `Идёт Рамадан, ${rm.day}-й день` : `Рамадан через ${rm.in} ${plural(rm.in, 'день', 'дня', 'дней')}`}</b><div class="xs mu">Включить режим поста: сухур и ифтар, вода, тренировка перед ифтаром</div></div></div><button class="b p w" style="margin-top:10px" data-a="ramTog">Включить режим Рамадана</button></div>`;
  }
  if (S.fdate != dkey()) return '';
  const t = ptDay(), now = Date.now(), fj = +t.fajr, mg = +t.maghrib, w = waterGet(), tg = targets();
  let line;
  if (now < fj) line = `Сухур до <b>${hm(t.fajr)}</b> · осталось ${inMin(fj - now)}`;
  else if (now < mg) line = `До ифтара <b>${inMin(mg - now)}</b> · ${hm(t.maghrib)}`;
  else line = `Ифтар был в ${hm(t.maghrib)} · сухур завтра до ${hm(ptDay(addDays(dkey(), 1)).fajr)}`;
  const tw = trainWindow();
  return `<div class="card"><div class="row"><span style="font-size:22px">☾</span><div class="sp">${line}<div class="xs mu">${rm.now ? `${rm.day}-й день Рамадана` : 'Режим Рамадана'} · белок: сухур ${Math.round(tg.p * 0.4)} г, вечером ${Math.round(tg.p * 0.6)} г</div></div></div>
    ${tw ? `<div class="xs mu" style="margin-top:8px">Тренировка: ${hm(new Date(tw.a))}-${hm(new Date(tw.b))}${tw.iftar ? ' - перед ифтаром, сразу после поешь' : ' - после ифтара'}</div>` : ''}
    <div class="row" style="margin-top:10px"><div class="sp"><b>Вода: ${w} из 10 стаканов</b><div class="xs mu">${now >= mg || now < fj ? 'пей понемногу от ифтара до сухура' : 'днём пост - пить начнёшь с ифтара'}</div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, w * 10)}%;background:var(--blu)"></i></div></div><button class="ib" data-a="water" data-d="-1">−</button><button class="b s" data-a="water" data-d="1">+ стакан</button></div></div>`;
}

// ================= ДУЭЛИ С ДРУЗЬЯМИ =================
async function boardLoad(force) {
  if (S.boardBusy || (!force && S.board && Date.now() - S.boardAt < 60e3)) return;
  S.boardBusy = 1;
  try {
    if (DEMO) S.board = { list: [{ id: 'me', nick: S.prof?.nick || 'Герой', level: heroLevel(), wk: 640, pwk: 900, n: 3, me: true }, { id: 'a', nick: 'Аким', level: 14, wk: 720, pwk: 650, n: 3 }, { id: 'b', nick: 'Абылай', level: 9, wk: 310, pwk: 980, n: 2 }], code: 'DEMO42' };
    else { const [b, c] = await Promise.all([sb.rpc('fit_friends_board'), S.fcode ? Promise.resolve({ data: S.fcode }) : sb.rpc('fit_friend_code')]); if (b.error) throw b.error; S.board = b.data; S.fcode = c.data; S.board.code = c.data; }
    S.boardAt = Date.now();
    duelRewards();
  } catch (e) { S.board = S.board || { list: [], err: 1 }; }
  S.boardBusy = 0;
  setTimeout(() => { if (S.tab == 'prog' && !$('#sh')) { const y = scrollY; render(); scrollTo(0, y); } }, 0);
}
// награды дуэлей: победа прошлой недели (облик «Чемпион») и лидерство в текущей
function duelRewards() {
  const L = S.board?.list || []; if (L.length < 2) return;
  const me = L.find(x => x.me); if (!me) return;
  const wk = String(S.board.week || '').slice(0, 10);
  if (+me.pwk > 0 && +me.pwk >= Math.max(...L.map(x => +x.pwk)) && LS.get('champW', '') != wk) {
    LS.set('champW', wk); const first = !LS.get('champ', 0); LS.set('champ', 1);
    return setTimeout(() => reward('duel', '♛', 'Победа в дуэли недели', first ? 'Открыт облик «Чемпион»' : 'Ты снова лучший среди друзей'), 400);
  }
  if (+me.wk > 0 && +me.wk >= Math.max(...L.map(x => +x.wk)) && LS.get('leadW', '') != wk) { LS.set('leadW', wk); setTimeout(() => reward('duel', '1', 'Ты лидер недели', 'Удержи первое место до воскресенья'), 400); }
}
function duelCard() {
  if (!S.user && !DEMO) return '';
  if (!S.board) { boardLoad(); return '<div class="card"><h3>Дуэли недели</h3><div class="xs mu">Загружаю...</div></div>'; }
  if (Date.now() - (S.boardAt || 0) > 60e3) boardLoad();
  const L = (S.board.list || []).slice().sort((a, b) => b.wk - a.wk), me = L.find(x => x.me), max = Math.max(1, ...L.map(x => +x.wk));
  const now = new Date(), dleft = (8 - (now.getDay() || 7)) % 7 || 7;
  let head = '';
  if (L.length < 2) head = '<div class="sm mu">Добавь друзей по коду и соревнуйтесь: кто за неделю наберёт больше опыта. Видно только ник, уровень и опыт - веса, еда и замеры остаются твоими.</div>';
  else {
    const i = L.indexOf(me), rival = i == 0 ? L[1] : L[i - 1], d = Math.abs(+me.wk - +rival.wk);
    head = `<div class="hint ${i == 0 ? 'up' : ''}">${i == 0 ? `Ты лидер недели! Второе место (${esc(rival.nick)}) отстаёт на ${nf(d)} XP.` : `${esc(rival.nick)} впереди на ${nf(d)} XP - это примерно ${Math.max(1, Math.ceil(d / 45))} ${plural(Math.max(1, Math.ceil(d / 45)), 'рабочий подход', 'рабочих подхода', 'рабочих подходов')}.`} До конца недели ${dleft} ${plural(dleft, 'день', 'дня', 'дней')}.</div>`;
  }
  return `<div class="card"><div class="row"><h3 class="sp">Дуэли недели</h3><button class="b s" data-a="friendAdd">${IC.plus} Друг</button></div>${head}
    ${L.length > 1 ? L.map((x, k) => `<div class="row" style="margin-top:10px;${x.me ? 'font-weight:800' : ''}"><span style="width:22px;color:${k == 0 ? 'var(--gold)' : 'var(--mu)'}">${k + 1}</span><div class="sp"><div class="row"><span class="sp">${esc(x.nick)}${x.me ? ' (ты)' : ''} <span class="xs mu">ур. ${x.level || 1}</span></span><b class="sm">${nf(x.wk)} XP</b></div><div class="bar" style="height:5px;margin-top:4px"><i style="width:${Math.round(x.wk / max * 100)}%;background:${x.me ? 'var(--gold)' : 'var(--mu)'}"></i></div><div class="xs mu" style="margin-top:2px">${x.n} трен. на этой неделе · прошлая ${nf(x.pwk)} XP</div></div>${!x.me && !DEMO ? `<button class="ib" style="width:28px;height:28px" data-a="friendRm" data-k="${x.id}" aria-label="Убрать">${IC.x}</button>` : ''}</div>`).join('') : ''}
    <div class="row" style="margin-top:12px"><div class="xs mu sp">Твой код: <b style="color:var(--tx);letter-spacing:1px">${esc(S.board.code || '...')}</b> · <span data-a="friendShare" style="color:var(--gold);font-weight:700;cursor:pointer">отправить другу</span></div><button class="b s" data-a="storyWeek">${IC.share} Сторис недели</button></div></div>`;
}
A.friendAdd = () => sheet(`<h2>Добавить друга</h2><div class="mu sm" style="margin:6px 0 12px">Попроси у друга код из «Прогресс → Дуэли недели» или отправь ему свой.</div><input class="in" id="frc" placeholder="Код друга, например KMK8VM" autocapitalize="characters" data-k13="friendGo"><button class="b p w" style="margin-top:10px" data-a="friendGo">Добавить</button><button class="b g w" style="margin-top:8px" data-a="friendShare">Отправить свой код</button>`);
A.friendGo = async () => {
  const c = ($('#frc')?.value || '').trim(); if (c.length < 4) return toast('Введи код', 1);
  if (DEMO) return toast('В демо друзей не добавить', 1);
  const { data, error } = await sb.rpc('fit_friend_add', { p_code: c });
  if (error) return toast(error.message, 1);
  if (!data?.ok) return toast(data?.err == 'self' ? 'Это твой код' : data?.err == 'too_many' ? 'Максимум 50 друзей' : 'Код не найден', 1);
  closeSheet(true); toast(`${data.nick} теперь в твоих дуэлях`); vib([15, 40, 15]); boardLoad(true);
};
A.friendRm = async el => { if (!confirm('Убрать из дуэлей?')) return; await sb.rpc('fit_friend_remove', { p_id: el.dataset.k }); boardLoad(true); };
A.friendShare = async () => {
  const code = S.board?.code || S.fcode; if (!code) return;
  const url = `https://degirmen-navoi.kz/fit/?friend=${code}`, txt = `Давай соревноваться в Superhero: кто за неделю наберёт больше опыта. Мой код: ${code}`;
  try { if (navigator.share) return await navigator.share({ title: 'Superhero', text: txt, url }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(txt + ' ' + url); toast('Скопировал приглашение'); } catch (e) { toast('Код: ' + code); }
};
// ссылка-приглашение ?friend=CODE: добавляем после входа
async function friendFromLink() {
  const c = new URLSearchParams(location.search).get('friend'); if (!c || !S.user) return;
  history.replaceState(null, '', location.pathname);
  const { data } = await sb.rpc('fit_friend_add', { p_code: c });
  if (data?.ok) toast(`${data.nick} теперь в твоих дуэлях`); else if (data?.err == 'not_found') toast('Код приглашения не найден', 1);
}

if (new URLSearchParams(location.search).has('demo')) { window.SH = S; window.SHA = A; setTimeout(() => { window.SHrw = reward; }, 0); }   // для проверок в демо
async function boot() {
  try {
    const [ex, fd] = await Promise.all([fetch('data/exercises.json').then(r => r.json()), fetch('data/foods.json').then(r => r.json())]);
    EXL = ex.map(foldEx); EX = Object.fromEntries(EXL.map(e => [e.id, e])); FOODS = fd; setTimeout(loadUsda, 1500);
  } catch (e) { $('#app').innerHTML = '<div class="empty">Нет интернета для первого запуска. Подключись и обнови страницу.</div>'; return; }
  if (DEMO) { await DB.load(); walkDemo(); if (location.hash == '#walk') S.tab = 'walk'; S.anim = 'enter-r'; render(); return; }
  const c = LS.get('cache', null);
  const { data: { session } } = await sb.auth.getSession();
  S.user = session?.user || null;
  if (S.user && c) { Object.assign(S, { pro: c.pro, prof: c.prof, stats: c.stats, recs: c.recs, works: c.works, sets: c.sets, progs: c.progs, food: c.food, body: c.body }); render(); }
  if (S.user) { try { await DB.load(); } catch (e) { if (!c) toast('Нет связи с сервером', 1); } }
  if (location.hash == '#walk') { S.tab = 'walk'; history.replaceState(null, '', location.pathname + location.search); }
  S.anim = 'enter-r'; render(); flushQ(); friendFromLink().catch(() => { });
  walkLoad(true).then(() => { walkSync(); if (S.tab == 'walk' || S.tab == 'hero') { const y = scrollY; if (S.tab == 'walk') { render(); scrollTo(0, y); } } }).catch(() => { });
  sb.auth.onAuthStateChange(async (ev, ses) => {
    const was = S.user?.id; S.user = ses?.user || null;
    if (S.user && S.user.id != was) { try { await DB.load(); } catch { } render(); flushQ(); }
    if (!S.user && was) render();
  });
}
// обновления: проверяем новую версию при каждом открытии; если она пришла - перезагружаемся сразу
// (в первые секунды после запуска) или при следующем возвращении в приложение, чтобы не сбить тренировку
if ('serviceWorker' in navigator && !DEMO) {
  const t0 = Date.now(), had = !!navigator.serviceWorker.controller; let fresh = false;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible') { if (fresh) location.reload(); else reg.update().catch(() => { }); } });
  }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || fresh) return; fresh = true; if (Date.now() - t0 < 6000) location.reload(); });
}
// клавиатура: если окно не сжалось само, поднимаем шторку и строку ввода над клавиатурой
{
  const R = document.documentElement, vv = window.visualViewport;
  const kb = () => { if (!vv) return; const h = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)); R.style.setProperty('--kb', (h > 60 ? h : 0) + 'px'); R.style.setProperty('--vvh', Math.round(vv.height) + 'px'); };
  if (vv) { vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); kb(); }
  const isIn = t => t && t.matches && t.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea');
  document.addEventListener('focusin', e => { if (!isIn(e.target)) return; R.classList.add('typing'); setTimeout(() => { kb(); if (e.target.closest('.sheet')) e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 350); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isIn(document.activeElement)) R.classList.remove('typing'); kb(); }, 100));
}
boot();
