// Дневник питания: фото или описание еды → состав, граммы и КБЖУ.
// 1-й проход: модель со зрением находит на фото компоненты и оценивает граммы.
// 2-й проход (только фото): та же модель ещё раз оценивает граммы уже известного списка - берём среднее, так меньше разброс.
// 3-й проход: для каждого продукта ищем кандидатов в нашей базе (свои блюда + USDA, ~3200 позиций),
//   текстовая модель выбирает подходящий или даёт справочные цифры на 100 г; умножение на граммы - в коде.
// Затем сервер проверяет числа: калории сходятся с БЖУ (4/9/4), нет абсурдных значений.
// Доступ: любой вошедший гость (не киоск), лимит в день. Ничего не сохраняет - человек проверяет и сохраняет сам.
// Режим проверки для разработчика: {test:1, token:<trigger_token>, wiki|url|image|text} без входа и лимита.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const GROQ = Deno.env.get("GROQ_API_KEY") ?? "";
const VISION = "qwen/qwen3.8-27b";
const TEXTM = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"];
const LIMIT = { guest: 20, cashier: 60, admin: 60 } as Record<string, number>;
const SITE = "https://degirmen-navoi.kz/fit/data/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const LANG: Record<string, string> = { ru: "русском", kk: "казахском", en: "английском" };

const KITCHEN = `Учитывай кухни Казахстана, Средней Азии, России и Турции: плов, манты, лагман, бешбармак, самса, баурсаки, шашлык, куырдак, сорпа, казы, курт, донер (в лаваше, батоне, на тарелке), искендер, лахмаджун, пиде, борщ, пельмени, вареники, гречка, оливье, сырники, айран, кумыс. Типичные порции: плов 350–400 г, манты 1 шт ≈ 50–60 г, лагман 450–500 г, самса 1 шт ≈ 100–120 г, баурсак 1 шт ≈ 25–30 г, шашлык 1 шампур ≈ 150–180 г мяса, донер в лаваше 380–520 г, тарелка супа 300–350 г, гарнир на тарелке 150–200 г, куриная грудка 1 шт ≈ 150–200 г, яйцо ≈ 50 г, ломтик хлеба ≈ 30 г, чай без сахара ≈ 0 ккал.`;
const SIZE = `Как оценивать вес: сначала найди масштаб - тарелка (обычная плоская 24–26 см, глубокая 20–22 см), вилка 19–20 см, ложка, стакан 250 мл, ладонь, упаковка, телефон. Оцени площадь, которую занимает продукт, и высоту слоя, переведи объём в граммы по плотности (рис и гречка ≈ 0,8–0,9 г/см³, мясо ≈ 1,0, салат из листьев ≈ 0,3, суп ≈ 1,0). Не занижай: люди чаще недооценивают порции.`;

const SYS_PHOTO = (lang: string) => `Ты опытный нутрициолог. На фото еда или напиток. Найди каждый компонент и оцени его вес в граммах. ${SIZE} ${KITCHEN}
Верни ТОЛЬКО JSON:
{"food":true,"title":"короткое название приёма пищи (до 40 символов)","descr":"1–2 предложения: что видно и как приготовлено","items":[{"name":"","g":0,"kcal":0,"p":0,"f":0,"c":0}],"conf":"high|mid|low","note":"что сильнее всего может сдвинуть оценку (скрытое масло, соус, сахар) - коротко или пустая строка"}
Правила: name - простое название продукта со способом приготовления («рис варёный», «куриное бедро жареное», «салат из огурцов и помидоров»); g - съедобная часть в граммах (напитки - мл как граммы); масло, соусы, сахар - отдельными компонентами, если они заметны или почти наверняка есть; не больше 12 компонентов; одинаковые куски объединяй («манты, 5 шт»); если на фото упаковка с таблицей пищевой ценности - бери цифры с неё; если на фото не еда - {"food":false,"items":[]}; p, f, c - граммы белков, жиров, углеводов; все тексты - на ${LANG[lang] || "русском"} языке.`;

const SYS_GRAMS = `Ты нутрициолог. На фото еда, список её компонентов уже известен. Независимо оцени вес каждого компонента в граммах. ${SIZE}
Верни ТОЛЬКО JSON: {"g":[0,0]} - ровно столько чисел, сколько компонентов, в том же порядке.`;

const SYS_TEXT = (lang: string) => `Ты опытный нутрициолог. Человек описал словами, что он съел. Разбери на компоненты, оцени граммы (если количество не указано - бери обычную порцию), посчитай КБЖУ. ${KITCHEN}
Верни ТОЛЬКО JSON:
{"food":true,"title":"короткое название (до 40 символов)","descr":"одно предложение: как ты понял описание и какие порции взял","items":[{"name":"","g":0,"kcal":0,"p":0,"f":0,"c":0}],"conf":"high|mid|low","note":""}
Правила: name - простое название продукта со способом приготовления; не больше 12 компонентов; если описание не про еду - {"food":false,"items":[]}; все тексты - на ${LANG[lang] || "русском"} языке.`;

const SYS_CALC = `Ты нутрициолог-аналитик. Тебе дан список продуктов: название, вес и кандидаты из справочной базы (id, название, ккал/белки/жиры/углеводы на 100 г).
Для КАЖДОГО продукта: если среди кандидатов есть тот же продукт с тем же способом приготовления (или очень близкий) - верни его id в "pick". Если подходящего нет - "pick": null и дай справочную пищевую ценность НА 100 Г сам (USDA, таблицы химического состава), учитывая способ приготовления (жареное - с маслом, варёное и т.д.). Вес не пересчитывай - умножит программа.
Верни ТОЛЬКО JSON: {"items":[{"pick":"id или null","kcal100":0,"p100":0,"f100":0,"c100":0}]} - ровно столько элементов, сколько продуктов, в том же порядке.`;

type Item = { name: string; g: number; kcal: number; p: number; f: number; c: number; fid?: string; s?: number; gi?: number; db?: string };
type Food = { id: string; ru: string; k: number; p: number; f: number; c: number; s: number; gi: number; src: string; w?: string[] };
const num = (x: unknown, max: number) => { const n = Number(String(x ?? "").replace(",", ".")); return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0; };
const r1 = (x: number) => Math.round(x * 10) / 10;

// ---------- справочная база (та же, что в приложении) ----------
let FOODS: Food[] | null = null;
const STOP = new Set(["на", "в", "во", "с", "со", "по", "для", "и", "к", "от", "до", "из", "за", "под", "шт", "г"]);
const norm = (x: string) => String(x || "").toLowerCase().replace(/ё/g, "е");
const words = (x: string) => norm(x).split(/[^a-zа-я0-9%]+/).filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w: string) => w.length <= 4 ? (w.length == 4 ? w.slice(0, 3) : w) : w.slice(0, Math.max(4, Math.ceil(w.length * 0.6)));
async function foods(): Promise<Food[]> {
  if (FOODS) return FOODS;
  try {
    const [a, b] = await Promise.all([fetch(SITE + "foods.json", { signal: AbortSignal.timeout(8000) }).then((r) => r.json()), fetch(SITE + "foods_usda.json", { signal: AbortSignal.timeout(8000) }).then((r) => r.json())]);
    const L: Food[] = [
      ...a.map((f: Record<string, unknown>) => ({ id: String(f.id), ru: String(f.ru), k: Number(f.k), p: Number(f.p), f: Number(f.f), c: Number(f.c), s: Number(f.s || 0), gi: Number(f.gi || 0), src: "base" })),
      ...b.map((x: unknown[]) => ({ id: String(x[0]), ru: String(x[1]), k: Number(x[3]), p: Number(x[4]), f: Number(x[5]), c: Number(x[6]), s: Number(x[7] || 0), gi: Number(x[8] || 0), src: "usda" })),
    ];
    for (const f of L) f.w = words(f.ru);
    FOODS = L;
    return L;
  } catch (_) { return []; }   // не запоминаем ошибку - в следующий раз попробуем снова
}
function cands(all: Food[], name: string, n = 6) {
  const qs = words(name).map(stem);
  if (!qs.length) return [];
  return all.map((f) => {
    let hit = 0, first = 0;
    qs.forEach((st, k) => { const i = f.w!.findIndex((x) => x.startsWith(st)); if (i >= 0) { hit++; if (i == 0 && k == 0) first = 1; } });
    return [f, hit ? hit / qs.length + first * 0.3 + (f.src == "base" ? 0.2 : 0) - f.w!.length * 0.02 : 0] as [Food, number];
  }).filter((x) => x[1] >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
}

function parseJson(txt: string) {
  txt = String(txt || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
  const s = txt.indexOf("{"), e = txt.lastIndexOf("}");
  return JSON.parse(txt.slice(s, e + 1));
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function groq(model: string, messages: unknown[], tokens = 2500, temp = 0.2) {
  const base: Record<string, unknown> = { model, temperature: temp, max_tokens: tokens, messages };
  if (model.startsWith("openai/gpt-oss")) base.reasoning_effort = "low";
  let fmt = true, tries = 0;
  while (true) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${GROQ}`, "Content-Type": "application/json" },
      body: JSON.stringify(fmt ? { ...base, response_format: { type: "json_object" } } : base), signal: AbortSignal.timeout(50000),
    });
    if (r.ok) { const j = await r.json(); return parseJson(j.choices?.[0]?.message?.content || ""); }
    const t = await r.text();
    if (r.status === 400 && fmt) { fmt = false; continue; }
    if (r.status === 429 && tries++ < 2) {
      const m = t.match(/try again in ([\d.]+)(ms|s)/i), ra = Number(r.headers.get("retry-after") || 0);
      const wait = m ? Number(m[1]) * (m[2] == "ms" ? 1 : 1000) : ra ? ra * 1000 : 6000;
      await sleep(Math.min(Math.max(wait + 300, 800), 15000)); continue;
    }
    throw new Error(`${model}:${r.status}:${t.slice(0, 200)}`);
  }
}
async function gemini(key: string, prompt: string, b64: string, mime: string) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(45000),
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" } }),
  });
  if (!r.ok) throw new Error("gemini:" + r.status);
  const j = await r.json();
  return parseJson(j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "");
}

function clean(raw: { items?: unknown[] }): Item[] {
  return (Array.isArray(raw?.items) ? raw.items : []).slice(0, 15).map((x) => {
    const o = (x || {}) as Record<string, unknown>;
    return { name: String(o.name || "").trim().slice(0, 60), g: Math.round(num(o.g, 3000)), kcal: num(o.kcal, 4000), p: num(o.p, 400), f: num(o.f, 400), c: num(o.c, 600) };
  }).filter((i) => i.name);
}
function fix(items: Item[]) {
  for (const i of items) {
    const calc = 4 * i.p + 4 * i.c + 9 * i.f;
    if (!i.fid && calc > 0 && (i.kcal <= 0 || Math.abs(i.kcal - calc) / Math.max(i.kcal, calc) > 0.3)) i.kcal = calc;
    if (i.g > 0 && i.kcal / i.g > 9.5) i.kcal = Math.round(i.g * 9);
    i.kcal = Math.round(i.kcal); i.p = r1(i.p); i.f = r1(i.f); i.c = r1(i.c);
    if (i.s != null) i.s = r1(i.s);
  }
  const tot = items.reduce((a, i) => ({ g: a.g + i.g, kcal: a.kcal + i.kcal, p: a.p + i.p, f: a.f + i.f, c: a.c + i.c }), { g: 0, kcal: 0, p: 0, f: 0, c: 0 });
  return { items, tot: { g: tot.g, kcal: Math.round(tot.kcal), p: r1(tot.p), f: r1(tot.f), c: r1(tot.c) } };
}
function b64(buf: Uint8Array) { let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s); }
async function fetchImg(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "DegirmenKBJU/1.0 (test)" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("img:" + r.status);
  const mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
  return `data:${mime};base64,${b64(new Uint8Array(await r.arrayBuffer()))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    let uid: string | null = null, role = "guest";
    if (body.test) {
      const { data } = await db.from("paloma_config").select("v").eq("k", "trigger_token").maybeSingle();
      if (!data || body.token !== data.v) return json({ error: "forbidden" }, 403);
    } else {
      const { data } = await db.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
      if (!data?.user) return json({ error: "login" }, 401);
      uid = data.user.id;
      const { data: p } = await db.from("profiles").select("role").eq("id", uid).maybeSingle();
      role = String(p?.role || "guest");
      if (role === "kiosk") return json({ error: "forbidden" }, 403);
      const a = new Date(Date.now() + 5 * 3600e3), mid = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) - 5 * 3600e3);
      const { count } = await db.from("nutri_calls").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("at", mid.toISOString());
      if ((count || 0) >= (LIMIT[role] ?? 20)) return json({ error: "limit", limit: LIMIT[role] ?? 20 }, 429);
    }
    if (!GROQ) return json({ error: "no_key" }, 500);
    const lang = ["ru", "kk", "en"].includes(body.lang) ? body.lang : "ru";
    const hint = String(body.hint || "").trim().slice(0, 200);
    let img = String(body.image || "");
    if (body.test && body.wiki) {
      const w = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=thumbnail&pithumbsize=1024&titles=${encodeURIComponent(body.wiki)}`, { headers: { "User-Agent": "DegirmenKBJU/1.0 (test)" } })).json();
      const pg = Object.values(w?.query?.pages || {})[0] as { thumbnail?: { source?: string } };
      if (!pg?.thumbnail?.source) return json({ error: "no_wiki_image" }, 400);
      img = await fetchImg(pg.thumbnail.source);
    } else if (body.test && body.url) img = await fetchImg(String(body.url));
    const text = String(body.text || "").trim().slice(0, 500);
    const kind = img ? "photo" : "text";
    if (img && (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 4_000_000)) return json({ error: "bad_image" }, 400);
    if (!img && text.length < 2) return json({ error: "empty" }, 400);
    const fdb = foods();   // грузим базу параллельно с первым проходом

    const log = (ok: boolean) => uid ? db.from("nutri_calls").insert({ user_id: uid, kind, ok }) : Promise.resolve();
    let raw: Record<string, unknown> | null = null, model = "", err = "";
    const gk = Deno.env.get("GEMINI_API_KEY") || (await db.from("paloma_config").select("v").eq("k", "gemini_key").maybeSingle()).data?.v || "";
    if (img) {
      const prompt = SYS_PHOTO(lang) + (hint ? `\nПодсказка от человека: ${hint}` : "");
      if (gk) { try { raw = await gemini(gk, prompt, img.split(",")[1], img.slice(5, img.indexOf(";"))); model = "gemini-2.5-flash"; } catch (e) { err += " " + (e as Error).message; } }
      if (!raw) {
        try {
          raw = await groq(VISION, [{ role: "system", content: prompt }, { role: "user", content: [{ type: "text", text: "Разбери еду на фото и верни JSON." + (hint ? " Подсказка: " + hint : "") }, { type: "image_url", image_url: { url: img } }] }]);
          model = VISION;
        } catch (e) { err += " " + (e as Error).message; }
      }
    } else {
      for (const m of TEXTM) {
        try { raw = await groq(m, [{ role: "system", content: SYS_TEXT(lang) }, { role: "user", content: text + (hint ? `\nУточнение: ${hint}` : "") }]); model = m; break; }
        catch (e) { err += " " + (e as Error).message; }
      }
    }
    if (!raw) { await log(false); return json({ error: "ai_failed", detail: err.trim().slice(0, 500) }, 502); }
    if (raw.food === false) { await log(true); return json({ ok: true, food: false, model }); }
    let items = clean(raw as { items?: unknown[] });
    if (!items.length) { await log(false); return json({ ok: true, food: false, model }); }
    const g1 = items.map((i) => i.g);

    // 2-й проход по фото: независимая оценка граммов, берём среднее (сильный разброс - доверяем меньшей поправке)
    let grams2 = false;
    const pGrams = img ? groq(VISION, [{ role: "system", content: SYS_GRAMS }, { role: "user", content: [{ type: "text", text: "Компоненты: " + items.map((i, k) => `${k + 1}) ${i.name}`).join("; ") + (hint ? ". Подсказка: " + hint : "") }, { type: "image_url", image_url: { url: img } }] }], 600, 0.4).catch(() => null) : Promise.resolve(null);

    // 3-й проход: сверка с базой
    const all = await fdb;
    const C = items.map((i) => cands(all, i.name));
    const pCalc = groq(TEXTM[0], [{ role: "system", content: SYS_CALC }, { role: "user", content: JSON.stringify(items.map((i, k) => ({ name: i.name, g: i.g, cands: C[k].map((f) => ({ id: f.id, n: f.ru, k: f.k, p: f.p, f: f.f, c: f.c })) }))) }], 2500).catch(() => null);
    const [gr, calc] = await Promise.all([pGrams, pCalc]);

    if (gr && Array.isArray(gr.g) && gr.g.length === items.length) {
      items.forEach((i, k) => {
        const b = Math.round(num(gr.g[k], 3000));
        if (!b || !i.g) return;
        const ratio = b / i.g;
        if (ratio > 0.4 && ratio < 2.5) { const ng = Math.round((i.g + b) / 2), m = ng / i.g; i.g = ng; i.kcal *= m; i.p *= m; i.f *= m; i.c *= m; }
      });
      grams2 = true;
    }
    let matched = 0;
    const arr = Array.isArray(calc?.items) ? calc.items : [];
    if (arr.length === items.length) {
      items = items.map((i, k) => {
        const o = arr[k] || {}, m = i.g / 100;
        if (!i.g) return i;
        const pick = o.pick && C[k].find((f) => f.id == String(o.pick));
        if (pick) { matched++; return { ...i, kcal: pick.k * m, p: pick.p * m, f: pick.f * m, c: pick.c * m, s: pick.s * m, gi: pick.gi, fid: pick.id, db: pick.ru }; }
        const k100 = num(o.kcal100, 900), p100 = num(o.p100, 100), f100 = num(o.f100, 100), c100 = num(o.c100, 100);
        if (k100 + p100 + f100 + c100 <= 0) return i;
        return { ...i, kcal: k100 * m, p: p100 * m, f: f100 * m, c: c100 * m };
      });
    }
    const res = fix(items);
    await log(true);
    return json({
      ok: true, food: true, model, calc: arr.length ? TEXTM[0] : "", grams2, matched, g1,
      title: String(raw.title || res.items[0]?.name || "").trim().slice(0, 60),
      descr: String(raw.descr || "").trim().slice(0, 300),
      note: String(raw.note || "").trim().slice(0, 200),
      conf: ["high", "mid", "low"].includes(String(raw.conf)) ? raw.conf : "mid",
      ...res,
    });
  } catch (e) { return json({ error: (e as Error).message }, 500); }
});
