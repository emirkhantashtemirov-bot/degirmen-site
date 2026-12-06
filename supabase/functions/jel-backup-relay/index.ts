// Пересылка ежедневной копии базы кассы Jel POS владельцу в Telegram (06.12.2026).
// Вызывает функция jel-backup из проекта кассы (ljfecyyghnjqhwoazcao) раз в сутки.
// Принимает только временную ссылку на файл из закрытого хранилища кассы (jel-backups),
// поэтому чужой файл через неё не прислать. Отправляет файл боту @degirmennavoiconsult_bot
// в чат владельца-разработчика (tg_chats, имя «Эмирхан»), если его нет - всем активным владельцам.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const SRC = "https://ljfecyyghnjqhwoazcao.supabase.co/storage/v1/object/sign/jel-backups/daily/";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ ok: false }, 400); }
  const url = String(b.url || ""), name = String(b.name || ""), caption = String(b.caption || "").slice(0, 1000);
  if (!url.startsWith(SRC) || url.includes("..") || !/^jel-backup-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name)) return json({ ok: false }, 403);

  const f = await fetch(url);
  if (!f.ok) return json({ ok: false, step: "download", status: f.status }, 502);
  const buf = await f.arrayBuffer();
  if (buf.byteLength > 45 * 1024 * 1024) return json({ ok: false, step: "size" }, 413);

  const { data: chats } = await db.from("tg_chats").select("chat_id,name").eq("active", true);
  const all = (chats || []) as { chat_id: number; name: string }[];
  const dev = all.filter((c) => (c.name || "").toLowerCase().startsWith("эмирхан"));
  let sent = 0;
  for (const c of dev.length ? dev : all) {
    const fd = new FormData();
    fd.append("chat_id", String(c.chat_id));
    fd.append("caption", caption);
    fd.append("disable_notification", "true");
    fd.append("document", new Blob([buf], { type: "application/gzip" }), name);
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: "POST", body: fd });
    if (r.ok) sent++;
  }
  return json({ ok: sent > 0, sent });
});
