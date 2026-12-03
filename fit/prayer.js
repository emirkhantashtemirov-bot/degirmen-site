// Время намаза. Метод ДУМК (Духовное управление мусульман Казахстана): фаджр 15°, иша 15°, аср по ханафитскому мазхабу.
// Считается прямо на телефоне по координатам города, без интернета.
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
function sun(jd) {
  const D = jd - 2451545.0, g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360), e = 23.439 - 0.00000036 * D;
  const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
}
const julian = (y, m, d) => { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; };
export const CITIES = {
  almaty: ['Алматы', 43.238, 76.946], astana: ['Астана', 51.169, 71.449], shymkent: ['Шымкент', 42.317, 69.596], karaganda: ['Караганда', 49.806, 73.085],
  aktobe: ['Актобе', 50.283, 57.167], taraz: ['Тараз', 42.9, 71.367], pavlodar: ['Павлодар', 52.287, 76.967], oskemen: ['Усть-Каменогорск', 49.948, 82.628],
  semey: ['Семей', 50.411, 80.228], atyrau: ['Атырау', 47.117, 51.883], kostanay: ['Костанай', 53.214, 63.624], kyzylorda: ['Кызылорда', 44.853, 65.509],
  oral: ['Уральск', 51.233, 51.367], aktau: ['Актау', 43.65, 51.167], turkestan: ['Туркестан', 43.297, 68.252], taldykorgan: ['Талдыкорган', 45.017, 78.383],
  petropavl: ['Петропавловск', 54.875, 69.162], kokshetau: ['Кокшетау', 53.283, 69.4], zhezkazgan: ['Жезказган', 47.783, 67.767], ekibastuz: ['Экибастуз', 51.729, 75.322]
};
// tz - смещение от UTC в часах (Казахстан с 2024 года живёт по UTC+5)
export function prayerTimes(date, lat, lng, tz = 5) {
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / 360;
  const at = (t, f) => { const s = sun(jd + t / 24); return f(s); };
  const noon = t => at(t, s => fix(12 - s.eqt, 24));
  const angleT = (ang, t, ccw) => at(t, s => { const n = noon(t), x = (-Math.sin(rad(ang)) - Math.sin(rad(s.decl)) * Math.sin(rad(lat))) / (Math.cos(rad(s.decl)) * Math.cos(rad(lat))); const h = deg(Math.acos(Math.max(-1, Math.min(1, x)))) / 15; return n + (ccw ? -h : h); });
  const asrT = (k, t) => at(t, s => { const a = -deg(Math.atan(1 / (k + Math.tan(rad(Math.abs(lat - s.decl)))))); return angleT(a, t, false); });
  let T = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) {
    const d = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v / 24]));
    T = { fajr: angleT(15, d.fajr * 24, true), sunrise: angleT(0.833, d.sunrise * 24, true), dhuhr: noon(d.dhuhr * 24), asr: asrT(2, d.asr * 24), maghrib: angleT(0.833, d.maghrib * 24, false), isha: angleT(15, d.isha * 24, false) };
  }
  const out = {};
  for (const k in T) { const h = T[k] + tz - lng / 15; const mins = Math.round(h * 60); out[k] = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, mins - tz * 60)); }
  return out;
}
export const PRAYER_NAMES = { fajr: 'Фаджр', sunrise: 'Восход', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша' };
