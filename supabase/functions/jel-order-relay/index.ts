// Отчёты из кассы Jel POS - владельцам в Telegram и в «Отчёт дня» приложения (06-07.12.2026).
// Считает касса (функция jel-supply в проекте кассы ljfecyyghnjqhwoazcao): заявка в Degirmen, утренний отчёт,
// закупы за день, «Отчёт дня». Сюда она присылает только случайный номер. Всё остальное функция забирает из кассы сама
// (pos_supply_run_text, номер живёт 30 минут), поэтому чужие данные через неё не прислать. Каждый номер - один раз.
// Без chat - всем активным владельцам (tg_chats), с chat (/order, /report, /zakup) - только в этот чат, если это владелец.
// kind fin: записывает день в «Отчёт дня» через fin_as от имени владельца, если день не заполнен вручную или по фото
// и не закрыт. Заменяет старые рассылки nexus по Paloma и закупы из бота (cron nexus-order, nexus-morning, buy-daily сняты).
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const JEL_RPC = "https://ljfecyyghnjqhwoazcao.supabase.co/rest/v1/rpc/pos_supply_run_text";
const JEL_KEY = "sb_publishable_2gisixNvqKX8BkhTLPLZEw_f3XZ4AUJ"; // публичный ключ кассы, он же в коде кассы на сайте
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ ok: false }, 400); }
  const id = String(b.id || "");
  if (!UUID.test(id)) return json({ ok: false }, 400);

  // одна рассылка на номер
  const { data: seen } = await db.from("paloma_config").select("v").eq("k", "jel_supply_sent").maybeSingle();
  let sent: string[] = [];
  try { sent = Array.isArray(seen?.v) ? seen!.v : JSON.parse(seen?.v ?? "[]"); } catch { sent = []; }
  if (sent.includes(id)) return json({ ok: false, step: "dup" }, 409);

  const r = await fetch(JEL_RPC, { method: "POST", headers: { apikey: JEL_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: id }) });
  if (!r.ok) return json({ ok: false, step: "fetch", status: r.status }, 502);
  const run = await r.json();
  if (!run?.text) return json({ ok: false, step: "notfound" }, 404);
  await db.from("paloma_config").upsert({ k: "jel_supply_sent", v: JSON.stringify([id, ...sent].slice(0, 50)) });

  if (run.kind === "fin") {
    const f = run.fin, d = String(f?.day || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !f?.p) return json({ ok: false, step: "fin_data" }, 400);
    const { data: own } = await db.from("tg_chats").select("user_id,name").eq("active", true);
    const dev = (own || []).find((c: any) => String(c.name || "").toLowerCase().startsWith("эмирхан")) || (own || [])[0];
    if (!dev?.user_id) return json({ ok: false, step: "no_owner" }, 500);
    const { data: cur } = await db.from("fin_days").select("note,src,status,kaspi,cash_sales").eq("d", d).maybeSingle();
    if (cur?.status === "closed") return json({ ok: true, skip: "closed" });
    if (cur && !String(cur.note || "").startsWith("из кассы Jel") && (cur.kaspi != null || cur.cash_sales != null)) return json({ ok: true, skip: "manual" });
    const { error } = await db.rpc("fin_as", { p_user: dev.user_id, p_op: "save", p_d: d, p: f.p });
    return json({ ok: !error, day: d, error: error?.message ?? null }, error ? 500 : 200);
  }

  const { data: chats } = await db.from("tg_chats").select("chat_id").eq("active", true);
  const all = (chats || []).map((c: any) => Number(c.chat_id));
  const to = typeof run.chat === "number" ? all.filter((c) => c === run.chat) : all;
  let n = 0;
  for (const chat_id of to) {
    const t = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id, text: String(run.text).slice(0, 4000), parse_mode: "HTML", disable_web_page_preview: true }),
    });
    if (t.ok) n++;
  }
  return json({ ok: n > 0, sent: n });
});
